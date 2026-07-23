import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ApiKeyGuard } from "./auth.guard";
import { HealthController } from "./health.controller";
import { IngestController } from "./ingest.controller";
import { InsightsController } from "./insights.controller";
import { ItemsController } from "./items.controller";

@Module({
  controllers: [HealthController, IngestController, ItemsController, InsightsController],
  providers: [{ provide: APP_GUARD, useClass: ApiKeyGuard }],
})
export class AppModule {}
