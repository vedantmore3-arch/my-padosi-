import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Req,
  UseGuards,
} from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import { AuthGuard } from "../auth/auth.guard.js";
import type { AuthenticatedRequest } from "../auth/auth.types.js";
import { DatabaseService } from "../database/database.service.js";
import { memberships, users } from "../database/schema.js";

@Controller("society")
@UseGuards(AuthGuard)
export class SocietiesController {
  constructor(private readonly database: DatabaseService) {}

  @Get("membership")
  membership(@Req() request: AuthenticatedRequest) {
    return {
      status: request.user?.membershipStatus,
      role: request.user?.role,
      societyId: request.user?.societyId,
    };
  }

  @Get("memberships/pending")
  async pending(@Req() request: AuthenticatedRequest) {
    if (request.user?.role !== "SOCIETY_ADMIN" && request.user?.role !== "PLATFORM_ADMIN") {
      throw new ForbiddenException("Society administrator access is required.");
    }
    return this.database.db
      .select({
        id: memberships.id,
        displayName: users.displayName,
        createdAt: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          eq(memberships.societyId, request.user.societyId),
          eq(memberships.status, "PENDING"),
        ),
      );
  }

  @Patch("memberships/:membershipId/verify")
  async verifyMembership(
    @Req() request: AuthenticatedRequest,
    @Param("membershipId") membershipId: string,
  ) {
    if (request.user?.role !== "SOCIETY_ADMIN" && request.user?.role !== "PLATFORM_ADMIN") {
      throw new ForbiddenException("Society administrator access is required.");
    }
    const updated = await this.database.db
      .update(memberships)
      .set({ status: "VERIFIED" })
      .where(
        and(
          eq(memberships.id, membershipId),
          eq(memberships.societyId, request.user.societyId),
          eq(memberships.status, "PENDING"),
        ),
      )
      .returning({ id: memberships.id, status: memberships.status });
    if (updated.length === 0) {
      throw new ForbiddenException(
        "Membership was not found in your society or is no longer pending.",
      );
    }
    return updated[0];
  }
}
