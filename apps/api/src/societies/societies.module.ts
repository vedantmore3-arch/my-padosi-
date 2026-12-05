import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { SocietiesController } from "./societies.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [SocietiesController],
})
export class SocietiesModule {}
