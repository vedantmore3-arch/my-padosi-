import { config } from "dotenv";
import { hash } from "argon2";
import { and, eq } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseService } from "../src/database/database.service.js";
import {
  listings,
  memberships,
  users,
} from "../src/database/schema.js";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

if (process.env.NODE_ENV === "production") {
  throw new Error("The demo seed command is disabled in production.");
}

const inviteCode = process.env.DEMO_INVITE_CODE;
if (!inviteCode) {
  throw new Error("Set DEMO_INVITE_CODE before running the demo seed.");
}
const inviteHash = createHash("sha256").update(inviteCode).digest("hex");
const database = new DatabaseService();

async function seedResident(
  email: string,
  displayName: string,
  societyId: string,
  role: "RESIDENT" | "SOCIETY_ADMIN",
): Promise<{ id: string; password: string }> {
  const password = randomBytes(24).toString("base64url");
  const passwordHash = await hash(password);
  const [existing] = await database.db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const resident = existing
    ? (
        await database.db
          .update(users)
          .set({ displayName, passwordHash })
          .where(eq(users.id, existing.id))
          .returning({ id: users.id })
      )[0]
    : (
        await database.db
          .insert(users)
          .values({ email, displayName, passwordHash })
          .returning({ id: users.id })
      )[0];
  if (!resident) {
    throw new Error(`Could not create demo account ${email}.`);
  }
  await database.db
    .insert(memberships)
    .values({
      userId: resident.id,
      societyId,
      status: "VERIFIED",
      role,
    })
    .onConflictDoUpdate({
      target: [memberships.userId, memberships.societyId],
      set: { status: "VERIFIED", role },
    });
  return { id: resident.id, password };
}

try {
  const societyResult = await database.pool.query<{ id: string }>(
    `INSERT INTO societies (name, invite_code, location)
     VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography)
     ON CONFLICT (invite_code) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    ["Padosi Demo Society", inviteHash, 77.5946, 12.9716],
  );
  const societyId = societyResult.rows[0]?.id;
  if (!societyId) {
    throw new Error("Could not create the demo society.");
  }

  const admin = await seedResident(
    "demo-admin@padosi.test",
    "Demo Society Admin",
    societyId,
    "SOCIETY_ADMIN",
  );
  const resident = await seedResident(
    "demo-resident@padosi.test",
    "Demo Resident",
    societyId,
    "RESIDENT",
  );

  const seededListings = [
    {
      title: "Scientific calculator",
      description: "Demo item, available to borrow for exam preparation.",
      category: "Study",
      type: "BORROW" as const,
      ownerId: admin.id,
      pricePaise: 0,
      securityDepositPaise: 0,
    },
    {
      title: "Cordless drilling machine",
      description: "Demo tool, available for short rentals.",
      category: "Tools",
      type: "RENT" as const,
      ownerId: resident.id,
      pricePaise: 5000,
      securityDepositPaise: 20000,
    },
  ];
  for (const item of seededListings) {
    const [existing] = await database.db
      .select({ id: listings.id })
      .from(listings)
      .where(
        and(
          eq(listings.societyId, societyId),
          eq(listings.title, item.title),
          eq(listings.ownerId, item.ownerId),
        ),
      )
      .limit(1);
    if (!existing) {
      await database.db.insert(listings).values({
        ...item,
        societyId,
      });
    }
  }

  console.info("DEMO ONLY: Padosi Demo Society and listings are ready.");
  console.info(`Invite code: ${inviteCode}`);
  console.info(`Admin login: demo-admin@padosi.test / ${admin.password}`);
  console.info(`Resident login: demo-resident@padosi.test / ${resident.password}`);
  console.info("Seeded demo passwords are random and printed only for this run.");
} finally {
  await database.onModuleDestroy();
}
