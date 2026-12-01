#!/usr/bin/env node
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const index = path.join(dist, "client", "index.html");
const worker = path.join(root, "worker", "index.js");
const hosting = path.join(root, ".openai", "hosting.json");
// D1 migrations (drizzle layout: NNNN_name.sql + meta/_journal.json); Sites applies them before uploading the Worker.
const migrations = path.join(root, "drizzle");

for (const file of [index, worker, hosting]) {
  if (!existsSync(file)) throw new Error("Missing Sites build input: " + file);
}

mkdirSync(path.join(dist, "server"), { recursive: true });
mkdirSync(path.join(dist, ".openai"), { recursive: true });
copyFileSync(worker, path.join(dist, "server", "index.js"));
copyFileSync(hosting, path.join(dist, ".openai", "hosting.json"));
rmSync(path.join(dist, ".openai", "drizzle"), { recursive: true, force: true });
if (existsSync(migrations)) cpSync(migrations, path.join(dist, ".openai", "drizzle"), { recursive: true });

console.log("Prepared Sites build: dist/server/index.js, dist/.openai/hosting.json and dist/.openai/drizzle");
