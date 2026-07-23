import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AdminController } from "./admin.controller";
import { ApiKeyGuard } from "./auth.guard";
import { ConnectorsController } from "./connectors.controller";
import { CopilotController } from "./copilot.controller";
import { CostController } from "./cost.controller";
import { HealthController } from "./health.controller";
import { IngestController } from "./ingest.controller";
import { InsightsController } from "./insights.controller";
import { ItemsController } from "./items.controller";
import { KeysController } from "./keys.controller";
import { MetricsController } from "./metrics.controller";
import { RateLimitGuard } from "./ratelimit.guard";
import { RecommendationsController } from "./recommendations.controller";

@Module({
  controllers: [
    HealthController,
    MetricsController,
    IngestController,
    ItemsController,
    InsightsController,
    RecommendationsController,
    ConnectorsController,
    CopilotController,
    CostController,
    KeysController,
    AdminController,
  ],
  providers: [
    // Rate limit before auth so floods are rejected before any DB lookup.
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})
export class AppModule {}
