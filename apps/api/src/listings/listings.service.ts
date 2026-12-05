import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  and,
  asc,
  eq,
  gt,
  ilike,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { NodePgTransaction } from "drizzle-orm/node-postgres";
import {
  keywordsFromQuery,
  listingSchema,
  requestSchema,
} from "@padosi/shared";
import { createHash, randomBytes } from "node:crypto";
import type { AuthContext } from "../auth/auth.types.js";
import { DatabaseService } from "../database/database.service.js";
import {
  communityRequests,
  confirmations,
  listings,
  memberships,
  users,
} from "../database/schema.js";
import * as schema from "../database/schema.js";

type PadosiTransaction = NodePgTransaction<
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

@Injectable()
export class ListingsService {
  constructor(private readonly database: DatabaseService) {}

  async ensureVerified(user: AuthContext): Promise<void> {
    const [membership] = await this.database.db
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, user.userId),
          eq(memberships.societyId, user.societyId),
          eq(memberships.status, "VERIFIED"),
        ),
      )
      .limit(1);
    if (!membership) {
      throw new ConflictException("A verified society membership is required.");
    }
  }

  async createListing(
    user: AuthContext,
    input: {
      title: string;
      description: string;
      category: string;
      type: "BORROW" | "RENT" | "SELL" | "GIVEAWAY" | "SERVICE";
      pricePaise: number;
      securityDepositPaise: number;
    },
  ) {
    await this.ensureVerified(user);
    return this.prepareAction(user, "PUBLISH_LISTING", input);
  }

  async publishListing(user: AuthContext, token: string) {
    return this.database.db.transaction(async (tx) => {
      const input = await this.consumeAction(
        tx,
        user,
        token,
        "PUBLISH_LISTING",
        listingSchema,
      );
      const [created] = await tx
        .insert(listings)
        .values({ societyId: user.societyId, ownerId: user.userId, ...input })
        .returning();
      if (!created) {
        throw new Error("Listing creation did not return a created listing.");
      }
      return created;
    });
  }

  async search(user: AuthContext, query = "") {
    await this.ensureVerified(user);
    const words = keywordsFromQuery(query);
    const wordFilters = words.map((word) =>
      or(
        ilike(listings.title, `%${word}%`),
        ilike(listings.description, `%${word}%`),
        ilike(listings.category, `%${word}%`),
      ),
    );
    const matchingRows = await this.database.db
      .select({
        id: listings.id,
        title: listings.title,
        description: listings.description,
        category: listings.category,
        type: listings.type,
        pricePaise: listings.pricePaise,
        securityDepositPaise: listings.securityDepositPaise,
        ownerDisplayName: users.displayName,
        createdAt: listings.createdAt,
      })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.ownerId))
      .where(
        and(
          eq(listings.societyId, user.societyId),
          eq(listings.status, "AVAILABLE"),
          ...(wordFilters.length === 0 ? [] : [or(...wordFilters)]),
        ),
      )
      .orderBy(asc(listings.createdAt))
      .limit(50);

    return matchingRows.map((row) => ({
      ...row,
      matchReasons:
        words.length === 0
          ? ["Available in your verified society"]
          : [
              ...new Set(
                words
                  .filter((word) =>
                    `${row.title} ${row.description} ${row.category}`
                      .toLocaleLowerCase("en-IN")
                      .includes(word),
                  )
                  .map((word) => `Matches "${word}"`),
              ),
              "Available in your verified society",
            ],
    }));
  }

  async createRequest(
    user: AuthContext,
    input: {
      title: string;
      category: string;
      budgetPaise: number;
      neededBy?: string;
    },
  ) {
    await this.ensureVerified(user);
    return this.prepareAction(user, "PUBLISH_REQUEST", input);
  }

  async publishRequest(user: AuthContext, token: string) {
    return this.database.db.transaction(async (tx) => {
      const input = await this.consumeAction(
        tx,
        user,
        token,
        "PUBLISH_REQUEST",
        requestSchema,
      );
      const [created] = await tx
        .insert(communityRequests)
        .values({
          societyId: user.societyId,
          requesterId: user.userId,
          title: input.title,
          category: input.category,
          budgetPaise: input.budgetPaise,
          neededBy: input.neededBy ? new Date(input.neededBy) : null,
        })
        .returning();
      if (!created) {
        throw new Error("Request creation did not return a created request.");
      }
      return created;
    });
  }

  async matchRequest(user: AuthContext, requestId: string) {
    await this.ensureVerified(user);
    const [request] = await this.database.db
      .select()
      .from(communityRequests)
      .where(
        and(
          eq(communityRequests.id, requestId),
          eq(communityRequests.societyId, user.societyId),
        ),
      )
      .limit(1);
    if (!request) {
      throw new NotFoundException("Request was not found in your society.");
    }
    const matches = await this.database.db
      .select({
        id: listings.id,
        title: listings.title,
        category: listings.category,
        type: listings.type,
        pricePaise: listings.pricePaise,
        ownerDisplayName: users.displayName,
      })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.ownerId))
      .where(
        and(
          eq(listings.societyId, user.societyId),
          eq(listings.status, "AVAILABLE"),
          or(
            ilike(listings.category, request.category),
            ilike(listings.title, `%${request.category}%`),
          ),
          sql`${listings.pricePaise} <= ${request.budgetPaise}`,
        ),
      )
      .limit(20);
    return matches.map((listing) => ({
      ...listing,
      matchReasons: [
        `Same society as "${request.title}"`,
        `Category: ${request.category}`,
        "Within the request budget",
        "Currently available",
      ],
    }));
  }

  async nearSociety(user: AuthContext, latitude: number, longitude: number, radiusMeters: number) {
    await this.ensureVerified(user);
    const rows = await this.database.db.execute(sql`
      SELECT id
      FROM societies
      WHERE id = ${user.societyId}::uuid
        AND ST_DWithin(
          location,
          ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography,
          ${radiusMeters}
        )
    `);
    return { nearby: rows.rows.length > 0, radiusMeters };
  }

  private async prepareAction(
    user: AuthContext,
    action: "PUBLISH_LISTING" | "PUBLISH_REQUEST",
    payload: Record<string, unknown>,
  ) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.database.db.insert(confirmations).values({
      userId: user.userId,
      action,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      payload,
      expiresAt,
    });
    return {
      confirmationToken: token,
      expiresAt,
      preview: payload,
      requiresExplicitConfirmation: true,
    };
  }

  private async consumeAction<T>(
    tx: PadosiTransaction,
    user: AuthContext,
    token: string,
    action: "PUBLISH_LISTING" | "PUBLISH_REQUEST",
    schema: {
      safeParse: (
        input: unknown,
      ) =>
        | { success: true; data: T }
        | { success: false; error: { message: string } };
    },
  ): Promise<T> {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [confirmation] = await tx
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.userId, user.userId),
          eq(confirmations.action, action),
          eq(confirmations.tokenHash, tokenHash),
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
    const parsed = schema.safeParse(confirmation.payload);
    if (!parsed.success) {
      throw new Error(`Stored ${action} payload failed validation.`);
    }
    await tx
      .update(confirmations)
      .set({ consumedAt: new Date() })
      .where(eq(confirmations.id, confirmation.id));
    return parsed.data;
  }
}
