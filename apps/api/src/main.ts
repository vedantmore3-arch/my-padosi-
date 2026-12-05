import "reflect-metadata";
import { config } from "dotenv";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import {
  NestNodeApplication,
  NodeAdapter,
} from "@nestjs/platform-node";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AppModule } from "./app.module.js";

config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env"),
});

const port = Number(process.env.PORT ?? "3001");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}
if (
  process.env.NODE_ENV === "production" &&
  process.env.SESSION_COOKIE_SECURE !== "true"
) {
  throw new Error("SESSION_COOKIE_SECURE must be true in production.");
}

const app = await NestFactory.create<NestNodeApplication>(
  AppModule,
  new NodeAdapter(),
);
app.setGlobalPrefix("api");
app.enableCors({
  origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  credentials: true,
});
const openApi = new DocumentBuilder()
  .setTitle("Padosi API")
  .setDescription("Society-scoped listings, requests, and reservations.")
  .setVersion("0.1.0")
  .build();
SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, openApi));
app.enableShutdownHooks();
await app.listen(port, "0.0.0.0");
console.info(`Padosi API listening on http://localhost:${port}/api`);
