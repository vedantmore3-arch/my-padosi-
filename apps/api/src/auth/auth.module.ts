import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthGuard, VerifiedResidentGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, VerifiedResidentGuard],
  exports: [AuthService, AuthGuard, VerifiedResidentGuard],
})
export class AuthModule {}
