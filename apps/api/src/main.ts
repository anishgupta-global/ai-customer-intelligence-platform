import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { env, logger } from "@acip/shared";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  app.setGlobalPrefix("v1", { exclude: ["healthz", "metrics"] });

  const swaggerConfig = new DocumentBuilder()
    .setTitle("AI Customer Intelligence Platform")
    .setDescription(
      "Autonomous customer-feedback intelligence. Auth: Authorization: Bearer <api-key> (or x-api-key header / ?key= query).",
    )
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, swaggerConfig));

  await app.listen(env.API_PORT);
  logger.info({ port: env.API_PORT, docs: `/docs` }, "API listening");
}

bootstrap().catch((err) => {
  logger.error(err, "API failed to start");
  process.exit(1);
});
