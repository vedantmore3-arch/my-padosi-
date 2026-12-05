import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import type { AuthContext } from "../auth/auth.types.js";
import { DatabaseService } from "../database/database.service.js";
import {
  confirmations,
  listings,
  memberships,
  reservations,
} from "../database/schema.js";
import { canTransitionReservation } from "./state-machine.js";

const digest = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

function postgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  if ("cause" in error) {
    return postgresErrorCode(error.cause);
  }
  return undefined;
}

@Injectable()
export class ReservationsService {
  constructor(private readonly database: DatabaseService) {}

  async prepare(
    user: AuthContext,
    input: { listingId: string; startAt: string; endAt: string },
  ) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const now = Date.now();
    if (
      Number.isNaN(startAt.valueOf()) ||
      Number.isNaN(endAt.valueOf()) ||
      startAt.valueOf() <= now ||
      endAt <= startAt ||
      endAt.valueOf() <= now ||
      endAt.valueOf() - startAt.valueOf() > 30 * 24 * 60 * 60 * 1000
    ) {
      throw new ConflictException(
        "Choose a future reservation window no longer than 30 days.",
      );
    }

    const [listing] = await this.database.db
      .select({
        id: listings.id,
        societyId: listings.societyId,
        ownerId: listings.ownerId,
        title: listings.title,
        status: listings.status,
      })
      .from(listings)
      .innerJoin(
        memberships,
        and(
          eq(memberships.userId, user.userId),
          eq(memberships.societyId, user.societyId),
          eq(memberships.status, "VERIFIED"),
        ),
      )
      .where(
        and(
          eq(listings.id, input.listingId),
          eq(listings.societyId, user.societyId),
        ),
      )
      .limit(1);
    if (!listing || listing.status !== "AVAILABLE") {
      throw new NotFoundException("Available listing was not found in your society.");
    }
    if (listing.ownerId === user.userId) {
      throw new ForbiddenException("You cannot reserve your own listing.");
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.database.db.insert(confirmations).values({
      userId: user.userId,
      action: "REQUEST_RESERVATION",
      tokenHash: digest(token),
      payload: {
        listingId: listing.id,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
      },
      expiresAt,
    });
    return {
      confirmationToken: token,
      expiresAt,
      summary: `Request "${listing.title}" from ${startAt.toISOString()} until ${endAt.toISOString()}.`,
      requiresExplicitConfirmation: true,
    };
  }

  async request(user: AuthContext, token: string, idempotencyKey: string) {
    if (!/^[\w.-]{8,128}$/.test(idempotencyKey)) {
      throw new ConflictException("A valid Idempotency-Key header is required.");
    }
    try {
      return await this.database.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(reservations)
          .where(
            and(
              eq(reservations.borrowerId, user.userId),
              eq(reservations.idempotencyKey, idempotencyKey),
            ),
          )
          .limit(1);
        if (existing) {
          if (existing.confirmationTokenHash !== digest(token)) {
            throw new ConflictException(
              "This idempotency key was already used for a different confirmation.",
            );
          }
          return existing;
        }

        const [confirmation] = await tx
          .select()
          .from(confirmations)
          .where(
            and(
              eq(confirmations.userId, user.userId),
              eq(confirmations.action, "REQUEST_RESERVATION"),
              eq(confirmations.tokenHash, digest(token)),
              gt(confirmations.expiresAt, new Date()),
              isNull(confirmations.consumedAt),
            ),
          )
          .for("update")
          .limit(1);
        if (!confirmation) {
          throw new ForbiddenException(
            "Confirmation is invalid, expired, or already used.",
          );
        }

        const payload = confirmation.payload;
        const listingId = payload.listingId;
        const startValue = payload.startAt;
        const endValue = payload.endAt;
        if (
          typeof listingId !== "string" ||
          typeof startValue !== "string" ||
          typeof endValue !== "string"
        ) {
          throw new Error("Stored confirmation payload failed validation.");
        }

        const [listing] = await tx
          .select()
          .from(listings)
          .where(
            and(
              eq(listings.id, listingId),
              eq(listings.societyId, user.societyId),
              eq(listings.status, "AVAILABLE"),
            ),
          )
          .for("update")
          .limit(1);
        if (!listing) {
          throw new NotFoundException("Listing is no longer available.");
        }
        if (listing.ownerId === user.userId) {
          throw new ForbiddenException("You cannot reserve your own listing.");
        }

        await tx
          .update(confirmations)
          .set({ consumedAt: new Date() })
          .where(eq(confirmations.id, confirmation.id));
        const [created] = await tx
          .insert(reservations)
          .values({
            listingId: listing.id,
            societyId: user.societyId,
            borrowerId: user.userId,
            ownerId: listing.ownerId,
            startAt: new Date(startValue),
            endAt: new Date(endValue),
            idempotencyKey,
            confirmationTokenHash: digest(token),
          })
          .returning();
        if (!created) {
          throw new Error("Reservation insert did not return a created record.");
        }
        return created;
      });
    } catch (error) {
      const code = postgresErrorCode(error);
      if (code === "23P01") {
        throw new ConflictException(
          "This listing is already reserved for part of that time window.",
        );
      }
      if (code === "23505") {
        const [existing] = await this.database.db
          .select()
          .from(reservations)
          .where(
            and(
              eq(reservations.borrowerId, user.userId),
              eq(reservations.idempotencyKey, idempotencyKey),
            ),
          )
          .limit(1);
        if (existing) {
          if (existing.confirmationTokenHash === digest(token)) {
            return existing;
          }
          throw new ConflictException(
            "This idempotency key was already used for a different confirmation.",
          );
        }
        throw new ConflictException("The confirmation token has already been used.");
      }
      throw error;
    }
  }

  async history(user: AuthContext) {
    return this.database.db
      .select()
      .from(reservations)
      .where(
        and(
          eq(reservations.societyId, user.societyId),
          or(
            eq(reservations.borrowerId, user.userId),
            eq(reservations.ownerId, user.userId),
          ),
        ),
      );
  }

  async accept(user: AuthContext, reservationId: string) {
    return this.transition(
      user,
      reservationId,
      "REQUESTED",
      "ACCEPTED",
      "owner",
    );
  }

  async schedulePickup(user: AuthContext, reservationId: string) {
    return this.transition(
      user,
      reservationId,
      "CONFIRMED",
      "PICKUP_SCHEDULED",
      "participant",
    );
  }

  async confirm(user: AuthContext, reservationId: string) {
    return this.transition(
      user,
      reservationId,
      "ACCEPTED",
      "CONFIRMED",
      "borrower",
    );
  }

  async verifyPickup(user: AuthContext, reservationId: string) {
    return this.transition(
      user,
      reservationId,
      "PICKUP_SCHEDULED",
      "ACTIVE",
      "owner",
    );
  }

  async requestReturn(user: AuthContext, reservationId: string) {
    return this.transition(
      user,
      reservationId,
      "ACTIVE",
      "RETURN_REQUESTED",
      "borrower",
    );
  }

  async confirmReturn(user: AuthContext, reservationId: string) {
    return this.transition(
      user,
      reservationId,
      "RETURN_REQUESTED",
      "COMPLETED",
      "owner",
    );
  }

  private async transition(
    user: AuthContext,
    reservationId: string,
    from: "REQUESTED" | "ACCEPTED" | "CONFIRMED" | "PICKUP_SCHEDULED" | "ACTIVE" | "RETURN_REQUESTED",
    to: "ACCEPTED" | "CONFIRMED" | "PICKUP_SCHEDULED" | "ACTIVE" | "RETURN_REQUESTED" | "COMPLETED",
    actor: "owner" | "borrower" | "participant",
  ) {
    if (!canTransitionReservation(from, to, actor)) {
      throw new ConflictException(
        `Reservation transition ${from} → ${to} is not defined.`,
      );
    }
    const actorFilter =
      actor === "owner"
        ? eq(reservations.ownerId, user.userId)
        : actor === "borrower"
          ? eq(reservations.borrowerId, user.userId)
          : or(
              eq(reservations.ownerId, user.userId),
              eq(reservations.borrowerId, user.userId),
            );
    const [updated] = await this.database.db
      .update(reservations)
      .set({ state: to })
      .where(
        and(
          eq(reservations.id, reservationId),
          eq(reservations.societyId, user.societyId),
          eq(reservations.state, from),
          actorFilter,
        ),
      )
      .returning();
    if (!updated) {
      throw new ConflictException(
        `Reservation transition ${from} → ${to} is not allowed for this user.`,
      );
    }
    return updated;
  }
}
