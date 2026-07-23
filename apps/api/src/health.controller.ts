import { Controller, Get } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { db } from "@acip/db";

@Controller("healthz")
export class HealthController {
  @Get()
  async health() {
    let database = "ok";
    try {
      await db.execute(sql`SELECT 1`);
    } catch {
      database = "unreachable";
    }
    return { status: database === "ok" ? "ok" : "degraded", database };
  }
}
