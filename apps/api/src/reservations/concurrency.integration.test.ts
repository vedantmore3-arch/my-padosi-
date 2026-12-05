import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { ConflictException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service.js";
import { listings, memberships, societies, users } from "../database/schema.js";
import type { AuthContext } from "../auth/auth.types.js";
import { ReservationsService } from "./reservations.service.js";

test(
  "PostgreSQL permits exactly one overlapping reservation for a listing",
  { skip: process.env.PADOSI_RUN_DB_TESTS !== "1" },
  async () => {
    const database = new DatabaseService();
    const societyId = randomUUID();
    const userIds = Array.from({ length: 10 }, () => randomUUID());
    const listingId = randomUUID();
    const suffix = randomUUID();

    try {
      await database.db.insert(societies).values({
        id: societyId,
        name: "Concurrency test society",
        inviteCode: `test-${suffix}`,
        location: "SRID=4326;POINT(77.5946 12.9716)",
      });
      await database.db.insert(users).values(
        userIds.map((id, index) => ({
          id,
          email: `reservation-${index}-${suffix}@padosi.test`,
          displayName: `Test resident ${index}`,
          passwordHash: "unused-test-hash",
        })),
      );
      await database.db.insert(memberships).values(
        userIds.map((userId) => ({
          userId,
          societyId,
          status: "VERIFIED" as const,
        })),
      );
      await database.db.insert(listings).values({
        id: listingId,
        societyId,
        ownerId: userIds[0]!,
        title: `Concurrent reservation test ${suffix}`,
        category: "Test",
        type: "BORROW",
      });

      const service = new ReservationsService(database);
      const residents: AuthContext[] = userIds.slice(1).map((userId) => ({
        userId,
        societyId,
        displayName: "Test resident",
        role: "RESIDENT",
        membershipStatus: "VERIFIED",
      }));
      const startAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const endAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const outcomes = await Promise.allSettled(
        residents.map(async (resident, index) => {
          const prepared = await service.prepare(resident, {
            listingId,
            startAt,
            endAt,
          });
          return service.request(
            resident,
            prepared.confirmationToken,
            `concurrency-${suffix}-${index}`,
          );
        }),
      );
      const succeeded = outcomes.filter((outcome) => outcome.status === "fulfilled");
      const rejected = outcomes.filter((outcome) => outcome.status === "rejected");
      assert.equal(succeeded.length, 1, "exactly one overlapping reservation must succeed");
      assert.equal(rejected.length, residents.length - 1);
      for (const outcome of rejected) {
        assert.ok(outcome.reason instanceof ConflictException);
      }
    } finally {
      await database.db.delete(societies).where(eq(societies.id, societyId));
      await database.db.delete(users).where(inArray(users.id, userIds));
      await database.onModuleDestroy();
    }
  },
);
