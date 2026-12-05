import { sql } from "drizzle-orm";
import {
  customType,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const geography = customType<{ data: string; driverData: string }>({
  dataType: () => "geography(Point,4326)",
});

export const membershipStatus = pgEnum("membership_status", [
  "PENDING",
  "VERIFIED",
  "REJECTED",
]);
export const membershipRole = pgEnum("membership_role", [
  "RESIDENT",
  "SOCIETY_ADMIN",
  "PLATFORM_ADMIN",
]);
export const listingType = pgEnum("listing_type", [
  "BORROW",
  "RENT",
  "SELL",
  "GIVEAWAY",
  "SERVICE",
]);
export const listingStatus = pgEnum("listing_status", [
  "AVAILABLE",
  "INACTIVE",
]);
export const reservationState = pgEnum("reservation_state", [
  "REQUESTED",
  "ACCEPTED",
  "CONFIRMED",
  "PICKUP_SCHEDULED",
  "ACTIVE",
  "RETURN_REQUESTED",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "EXPIRED",
  "DISPUTED",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 254 }).notNull(),
    displayName: varchar("display_name", { length: 80 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("users_email_unique").on(sql`lower(${table.email})`)],
);

export const societies = pgTable(
  "societies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    inviteCode: varchar("invite_code", { length: 80 }).notNull(),
    location: geography("location").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("societies_invite_code_unique").on(table.inviteCode)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    societyId: uuid("society_id")
      .references(() => societies.id, { onDelete: "cascade" })
      .notNull(),
    status: membershipStatus("status").default("PENDING").notNull(),
    role: membershipRole("role").default("RESIDENT").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("memberships_user_society_unique").on(table.userId, table.societyId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    societyId: uuid("society_id")
      .references(() => societies.id, { onDelete: "cascade" })
      .notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("sessions_token_hash_unique").on(table.tokenHash)],
);

export const listings = pgTable("listings", {
  id: uuid("id").defaultRandom().primaryKey(),
  societyId: uuid("society_id")
    .references(() => societies.id, { onDelete: "cascade" })
    .notNull(),
  ownerId: uuid("owner_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  category: varchar("category", { length: 50 }).notNull(),
  type: listingType("type").notNull(),
  pricePaise: integer("price_paise").notNull().default(0),
  securityDepositPaise: integer("security_deposit_paise")
    .notNull()
    .default(0),
  status: listingStatus("status").default("AVAILABLE").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const communityRequests = pgTable("community_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  societyId: uuid("society_id")
    .references(() => societies.id, { onDelete: "cascade" })
    .notNull(),
  requesterId: uuid("requester_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  category: varchar("category", { length: 50 }).notNull(),
  budgetPaise: integer("budget_paise").notNull().default(0),
  neededBy: timestamp("needed_by", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const confirmations = pgTable(
  "confirmations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    action: varchar("action", { length: 40 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("confirmations_token_hash_unique").on(table.tokenHash)],
);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listingId: uuid("listing_id")
      .references(() => listings.id, { onDelete: "cascade" })
      .notNull(),
    societyId: uuid("society_id")
      .references(() => societies.id, { onDelete: "cascade" })
      .notNull(),
    borrowerId: uuid("borrower_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    ownerId: uuid("owner_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    state: reservationState("state").default("REQUESTED").notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    confirmationTokenHash: varchar("confirmation_token_hash", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("reservations_borrower_idempotency_unique").on(
      table.borrowerId,
      table.idempotencyKey,
    ),
    uniqueIndex("reservations_confirmation_token_unique").on(
      table.confirmationTokenHash,
    ),
  ],
);
