import { Module } from "@nestjs/common";
import { AssistantModule } from "./assistant/assistant.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { ListingsModule } from "./listings/listings.module.js";
import { ReservationsModule } from "./reservations/reservations.module.js";
import { SocietiesModule } from "./societies/societies.module.js";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    SocietiesModule,
    ListingsModule,
    ReservationsModule,
    AssistantModule,
    HealthModule,
  ],
})
export class AppModule {}
