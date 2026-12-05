import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { ListingsModule } from "../listings/listings.module.js";
import { AssistantController } from "./assistant.controller.js";

@Module({
  imports: [AuthModule, ListingsModule],
  controllers: [AssistantController],
})
export class AssistantModule {}
