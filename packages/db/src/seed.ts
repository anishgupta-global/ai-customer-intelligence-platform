import { logger } from "@acip/shared";
import { pool } from "./client";
import { ensureDefaultOrg } from "./org";

async function main() {
  const orgId = await ensureDefaultOrg();
  logger.info({ orgId }, "default org ready");
  await pool.end();
}

main().catch((err) => {
  logger.error(err, "seed failed");
  process.exit(1);
});
