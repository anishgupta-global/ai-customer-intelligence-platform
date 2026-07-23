import { Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { desc, eq, inArray } from "drizzle-orm";
import { db, enrichments, feedbackItems } from "@acip/db";

@Controller("items")
export class ItemsController {
  @Get()
  async list(@Query("limit") limitRaw?: string, @Query("offset") offsetRaw?: string) {
    const limit = Math.min(Math.max(Number(limitRaw) || 50, 1), 200);
    const offset = Math.max(Number(offsetRaw) || 0, 0);
    const items = await db
      .select()
      .from(feedbackItems)
      .orderBy(desc(feedbackItems.createdAt))
      .limit(limit)
      .offset(offset);
    const ids = items.map((i) => i.id);
    const enriched = ids.length
      ? await db.select().from(enrichments).where(inArray(enrichments.itemId, ids))
      : [];
    const byId = new Map(enriched.map((e) => [e.itemId, e]));
    return {
      items: items.map((item) => ({ ...item, enrichment: byId.get(item.id) ?? null })),
      limit,
      offset,
    };
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const [item] = await db.select().from(feedbackItems).where(eq(feedbackItems.id, id)).limit(1);
    if (!item) throw new NotFoundException("item not found");
    const [enrichment] = await db
      .select()
      .from(enrichments)
      .where(eq(enrichments.itemId, id))
      .limit(1);
    return { ...item, enrichment: enrichment ?? null };
  }
}
