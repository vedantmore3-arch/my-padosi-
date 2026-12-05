import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../database/database.service.js";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: "Check API and database readiness" })
  async check() {
    try {
      await this.database.pool.query("SELECT 1");
      return { status: "ok", database: "available" };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown database error";
      throw new ServiceUnavailableException({
        status: "unavailable",
        database: "unavailable",
        reason,
      });
    }
  }
}
