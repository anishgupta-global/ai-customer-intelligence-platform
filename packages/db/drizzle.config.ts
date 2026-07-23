import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "drizzle-kit";

// drizzle-kit runs standalone, so load the monorepo root .env here.
for (const file of [path.resolve(".env"), path.resolve("../../.env")]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

export default defineConfig({
  dialect: "postgresql",
  // Absolute paths so `drizzle-kit` works regardless of the cwd it is invoked from.
  schema: path.join(__dirname, "src/schema.ts"),
  out: path.join(__dirname, "drizzle"),
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/acip",
  },
});
