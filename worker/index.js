// Sites Worker: static assets with an index.html fallback, plus the visitor-reactions API backed by D1 (env.DB).
// This file is copied as-is to dist/server/index.js, so it must stay self-contained (no local imports).

export const REACTION_KEYS = ["love", "hype", "tears", "brain", "crown"];
const WORK_ID = /^[A-Za-z0-9_-]{1,64}$/;
const VISITOR_ID = /^[a-f0-9]{32}$/;
const VISITOR_COOKIE = "anitime_visitor";
const VISITOR_MAX_AGE = 60 * 60 * 24 * 400;
// Best-effort write limit per visitor and per client address, held in this isolate's memory only.
const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60_000;
const writes = new Map();

function json(status, value, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function readVisitor(request) {
  const value = request.headers.get("cookie")?.match(/(?:^|;\s*)anitime_visitor=([^;]+)/)?.[1];
  return value && VISITOR_ID.test(value) ? value : null;
}

function newVisitorId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function visitorCookie(id, request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${VISITOR_COOKIE}=${id}; Path=/; Max-Age=${VISITOR_MAX_AGE}; HttpOnly; SameSite=Lax${secure}`;
}

function limited(keys, now = Date.now()) {
  for (const [key, entry] of writes) if (entry.reset <= now) writes.delete(key);
  if (keys.some((key) => (writes.get(key)?.count || 0) >= WRITE_LIMIT)) return true;
  for (const key of keys) {
    const entry = writes.get(key) || { count: 0, reset: now + WRITE_WINDOW_MS };
    entry.count += 1;
    writes.set(key, entry);
  }
  return false;
}

export function resetReactionLimits() {
  writes.clear();
}

async function reactionState(db, work, visitor) {
  const { results = [] } = await db
    .prepare("SELECT reaction, COUNT(*) AS n FROM reactions WHERE work_id = ? GROUP BY reaction")
    .bind(work)
    .all();
  const counts = Object.fromEntries(REACTION_KEYS.map((key) => [key, 0]));
  for (const row of results) if (row.reaction in counts) counts[row.reaction] = Number(row.n);
  const row = visitor
    ? await db.prepare("SELECT reaction FROM reactions WHERE work_id = ? AND visitor_id = ?").bind(work, visitor).first()
    : null;
  return { work, counts, mine: row?.reaction ?? null };
}

// GET  /api/reactions?work=ID           -> { work, counts: {love,hype,tears,brain,crown}, mine: key|null }
// POST /api/reactions {work, reaction}  -> same shape; reaction is a key to set/replace it, or null to withdraw.
// Visitors are anonymous: a random id in the HttpOnly `anitime_visitor` cookie, issued on first contact.
export async function handleReactions(request, env) {
  if (!env.DB) return json(503, { error: "回應暫時無法使用" });
  const method = request.method;
  if (!["GET", "POST"].includes(method)) return json(405, { error: "不支援的請求" }, { Allow: "GET, POST" });

  let visitor = readVisitor(request);
  const headers = {};
  if (!visitor) {
    visitor = newVisitorId();
    headers["Set-Cookie"] = visitorCookie(visitor, request);
  }

  try {
    if (method === "GET") {
      const work = new URL(request.url).searchParams.get("work") || "";
      if (!WORK_ID.test(work)) return json(400, { error: "作品不存在" }, headers);
      return json(200, await reactionState(env.DB, work, visitor), headers);
    }

    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return json(403, { error: "請求來源不匹配" }, headers);
    if (!request.headers.get("content-type")?.includes("application/json")) return json(415, { error: "請求格式無效" }, headers);
    const text = await request.text();
    if (text.length > 1024) return json(413, { error: "請求格式無效" }, headers);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: "請求格式無效" }, headers);
    }
    const work = body?.work;
    const reaction = body?.reaction ?? null;
    if (typeof work !== "string" || !WORK_ID.test(work)) return json(400, { error: "作品不存在" }, headers);
    if (reaction !== null && !REACTION_KEYS.includes(reaction)) return json(400, { error: "不支援的回應" }, headers);

    const address = request.headers.get("cf-connecting-ip");
    if (limited(["v:" + visitor, ...(address ? ["ip:" + address] : [])])) {
      return json(429, { error: "操作太頻繁，請稍後再試" }, { ...headers, "Retry-After": "60" });
    }

    // the (work_id, visitor_id) primary key keeps it to one reaction per visitor per work
    if (reaction) {
      await env.DB
        .prepare(
          "INSERT INTO reactions (work_id, visitor_id, reaction, updated_at) VALUES (?, ?, ?, ?) " +
            "ON CONFLICT (work_id, visitor_id) DO UPDATE SET reaction = excluded.reaction, updated_at = excluded.updated_at",
        )
        .bind(work, visitor, reaction, Date.now())
        .run();
    } else {
      await env.DB.prepare("DELETE FROM reactions WHERE work_id = ? AND visitor_id = ?").bind(work, visitor).run();
    }
    return json(200, await reactionState(env.DB, work, visitor), headers);
  } catch (error) {
    console.error("reactions", error);
    return json(500, { error: "回應暫時無法使用" }, headers);
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === "/api/reactions") return handleReactions(request, env);

    const response = await env.ASSETS.fetch(request);
    const acceptsHtml = request.headers.get("accept")?.includes("text/html");

    if (response.status !== 404 || !acceptsHtml || !["GET", "HEAD"].includes(request.method)) {
      return response;
    }

    const indexUrl = new URL(request.url);
    indexUrl.pathname = "/index.html";
    indexUrl.search = "";
    return env.ASSETS.fetch(new Request(indexUrl, request));
  },
};
