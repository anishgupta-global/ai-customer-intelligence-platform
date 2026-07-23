import "reflect-metadata";
import helmet from "helmet";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { env, logger } from "@acip/shared";
import { AppModule } from "./app.module";

async function bootstrap() {
  // rawBody: true captures the unparsed body for webhook HMAC verification.
  const app = await NestFactory.create(AppModule, { cors: true, rawBody: true });
  app.use(helmet());
  app.setGlobalPrefix("v1", { exclude: ["healthz", "metrics"] });
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle("AI Customer Intelligence Platform")
    .setDescription(
      "Autonomous customer-feedback intelligence. Auth: Authorization: Bearer <api-key> (or x-api-key header).",
    )
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, swaggerConfig));

  const server = await app.listen(env.API_PORT);
  server.setTimeout(30_000);
  logger.info({ port: env.API_PORT, docs: "/docs" }, "API listening");

  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.on(sig, async () => {
      logger.info({ sig }, "shutting down API");
      await app.close();
      process.exit(0);
    });
  }
}

bootstrap().catch((err) => {
  logger.error(err, "API failed to start");
  process.exit(1);
});
