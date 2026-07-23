import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { env, logger } from "@acip/shared";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  app.setGlobalPrefix("v1", { exclude: ["healthz"] });
  await app.listen(env.API_PORT);
  logger.info({ port: env.API_PORT }, "API listening");
}

bootstrap().catch((err) => {
  logger.error(err, "API failed to start");
  process.exit(1);
});
