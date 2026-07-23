import { existsSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { logger } from "@acip/shared";
import { db, pool } from "./client";

/**
 * Apply committed SQL migrations. Run as a release step before new code serves
 * traffic. Generate migrations first with `pnpm db:generate`; for local dev,
 * `pnpm db:push` syncs the schema directly without migration files.
 */
async function main() {
  const folder = join(__dirname, "..", "drizzle");
  if (!existsSync(folder)) {
    logger.warn(
      "no migrations found — run `pnpm db:generate`, or use `pnpm db:push` for development",
    );
    await pool.end();
    return;
  }
  await migrate(db, { migrationsFolder: folder });
  logger.info("migrations applied");
  await pool.end();
}

main().catch((err) => {
  logger.error(err, "migration failed");
  process.exit(1);
});
