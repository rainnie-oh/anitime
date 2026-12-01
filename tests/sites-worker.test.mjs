import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import worker, { resetReactionLimits } from "../worker/index.js";
import { applyMigrations, sqliteD1 } from "../server/reactions.mjs";

// A D1 binding backed by in-memory SQLite with the same drizzle/ migrations Sites applies.
function reactionEnv() {
  const db = new DatabaseSync(":memory:");
  applyMigrations(db);
  resetReactionLimits();
  return {
    DB: sqliteD1(db),
    ASSETS: { fetch: async () => new Response("asset should not be hit", { status: 500 }) },
  };
}

function visitor(env) {
  let cookie = null;
  const send = async (method, body, query = "") => {
    const response = await worker.fetch(
      new Request("https://example.test/api/reactions" + query, {
        method,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(body !== undefined ? { "content-type": "application/json", origin: "https://example.test" } : {}),
        },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      }),
      env,
    );
    const set = response.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: response.status, body: await response.json(), set };
  };
  return {
    get: (work) => send("GET", undefined, "?work=" + encodeURIComponent(work)),
    post: (work, reaction) => send("POST", { work, reaction }),
    raw: (body) => send("POST", body),
  };
}

const zero = { love: 0, hype: 0, tears: 0, brain: 0, crown: 0 };

test("serves existing static assets without a fallback", async () => {
  const calls = [];
  const response = await worker.fetch(new Request("https://example.test/assets/app.js"), {
    ASSETS: {
      fetch: async (request) => {
        calls.push(new URL(request.url).pathname);
        return new Response("asset", { status: 200 });
      },
    },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["/assets/app.js"]);
});

test("falls back to index.html for an unknown app route", async () => {
  const calls = [];
  const response = await worker.fetch(
    new Request("https://example.test/flow/step-two?source=share", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async (request) => {
          const url = new URL(request.url);
          calls.push(url.pathname + url.search);
          return new Response(url.pathname === "/index.html" ? "app" : "missing", {
            status: url.pathname === "/index.html" ? 200 : 404,
          });
        },
      },
    },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["/flow/step-two?source=share", "/index.html"]);
});

test("does not turn missing API or write requests into the app shell", async () => {
  for (const request of [
    new Request("https://example.test/api/missing", { headers: { accept: "application/json" } }),
    new Request("https://example.test/flow", { method: "POST", headers: { accept: "text/html" } }),
  ]) {
    let calls = 0;
    const response = await worker.fetch(request, {
      ASSETS: {
        fetch: async () => {
          calls += 1;
          return new Response("missing", { status: 404 });
        },
      },
    });

    assert.equal(response.status, 404);
    assert.equal(calls, 1);
  }
});

test("reactions: a new visitor gets zero counts and an anonymous HttpOnly cookie", async () => {
  const a = visitor(reactionEnv());
  const first = await a.get("work-1");
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { work: "work-1", counts: zero, mine: null });
  assert.match(first.set, /^anitime_visitor=[a-f0-9]{32}; .*HttpOnly; SameSite=Lax; Secure$/);
  const again = await a.get("work-1");
  assert.equal(again.set, null);
});

test("reactions: set, replace and withdraw keep one reaction per visitor per work", async () => {
  const env = reactionEnv();
  const a = visitor(env), b = visitor(env);

  let r = await a.post("work-1", "love");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { work: "work-1", counts: { ...zero, love: 1 }, mine: "love" });

  r = await b.post("work-1", "love");
  assert.deepEqual(r.body.counts, { ...zero, love: 2 });

  r = await a.post("work-1", "crown");
  assert.deepEqual(r.body, { work: "work-1", counts: { ...zero, love: 1, crown: 1 }, mine: "crown" });

  r = await a.post("work-1", "crown");
  assert.deepEqual(r.body.counts, { ...zero, love: 1, crown: 1 }, "setting the same key again is idempotent");

  r = await a.post("work-1", null);
  assert.deepEqual(r.body, { work: "work-1", counts: { ...zero, love: 1 }, mine: null });

  r = await b.get("work-1");
  assert.deepEqual(r.body, { work: "work-1", counts: { ...zero, love: 1 }, mine: "love" });

  r = await b.get("work-2");
  assert.deepEqual(r.body, { work: "work-2", counts: zero, mine: null }, "counts are per work");
});

test("reactions: rejects unknown keys, bad work ids and malformed writes", async () => {
  const env = reactionEnv();
  const a = visitor(env);
  assert.equal((await a.post("work-1", "laugh")).status, 400);
  assert.equal((await a.post("work-1", "__proto__")).status, 400);
  assert.equal((await a.post("../etc", "love")).status, 400);
  assert.equal((await a.post(42, "love")).status, 400);
  assert.equal((await a.get("")).status, 400);
  assert.equal((await a.get("x".repeat(65))).status, 400);
  assert.equal((await a.raw("{not json")).status, 400);
  assert.equal((await a.raw("x".repeat(2000))).status, 413);
  assert.deepEqual((await a.get("work-1")).body.counts, zero);

  const crossSite = await worker.fetch(
    new Request("https://example.test/api/reactions", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.test" },
      body: JSON.stringify({ work: "work-1", reaction: "love" }),
    }),
    env,
  );
  assert.equal(crossSite.status, 403);
  const form = await worker.fetch(
    new Request("https://example.test/api/reactions", { method: "POST", body: "work=work-1&reaction=love" }),
    env,
  );
  assert.equal(form.status, 415);
  const del = await worker.fetch(new Request("https://example.test/api/reactions", { method: "DELETE" }), env);
  assert.equal(del.status, 405);
  assert.deepEqual((await a.get("work-1")).body.counts, zero);
});

test("reactions: forged visitor cookies are replaced, not trusted", async () => {
  const env = reactionEnv();
  const response = await worker.fetch(
    new Request("https://example.test/api/reactions?work=work-1", { headers: { cookie: "anitime_visitor=x' OR 1=1" } }),
    env,
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /^anitime_visitor=[a-f0-9]{32};/);
});

test("reactions: rate-limits rapid writes from one visitor", async () => {
  const a = visitor(reactionEnv());
  const statuses = [];
  for (let i = 0; i < 32; i += 1) statuses.push((await a.post("work-1", i % 2 ? "love" : null)).status);
  assert.deepEqual(statuses.slice(0, 30), Array(30).fill(200));
  assert.deepEqual(statuses.slice(30), [429, 429]);
});

test("reactions: answers 503 when the D1 binding is missing", async () => {
  const response = await worker.fetch(new Request("https://example.test/api/reactions?work=work-1"), {
    ASSETS: { fetch: async () => new Response("", { status: 404 }) },
  });
  assert.equal(response.status, 503);
});

test("emits the files required by Sites packaging", async () => {
  await access(new URL("../dist/client/index.html", import.meta.url));
  await access(new URL("../dist/server/index.js", import.meta.url));
  await access(new URL("../dist/.openai/hosting.json", import.meta.url));
  await access(new URL("../dist/.openai/drizzle/meta/_journal.json", import.meta.url));
  await access(new URL("../dist/.openai/drizzle/0000_visitor_reactions.sql", import.meta.url));
});
