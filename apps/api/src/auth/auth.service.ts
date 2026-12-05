import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { argon2id, hash, verify } from "argon2";
import { and, eq, gt, isNull } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseService } from "../database/database.service.js";
import {
  memberships,
  sessions,
  societies,
  users,
} from "../database/schema.js";
import type { AuthContext } from "./auth.types.js";

const digest = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

export type IssuedSession = {
  token: string;
  expiresAt: Date;
  user: AuthContext;
};

@Injectable()
export class AuthService {
  constructor(private readonly database: DatabaseService) {}

  async register(input: {
    email: string;
    password: string;
    displayName: string;
    inviteCode: string;
  }): Promise<IssuedSession> {
    const email = input.email.toLocaleLowerCase("en-US");
    const inviteHash = digest(input.inviteCode);
    const passwordHash = await hash(input.password, { type: argon2id });
    try {
      const registered = await this.database.db.transaction(async (tx) => {
        const duplicate = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);
        if (duplicate.length > 0) {
          throw new ConflictException(
            "An account with this email already exists.",
          );
        }

        const [society] = await tx
          .select({ id: societies.id })
          .from(societies)
          .where(eq(societies.inviteCode, inviteHash))
          .limit(1);
        if (!society) {
          throw new UnauthorizedException(
            "The society invitation code is invalid.",
          );
        }

        const [createdUser] = await tx
          .insert(users)
          .values({
            email,
            displayName: input.displayName,
            passwordHash,
          })
          .returning({ id: users.id, displayName: users.displayName });
        if (!createdUser) {
          throw new Error("User registration did not return a created account.");
        }
        await tx.insert(memberships).values({
          userId: createdUser.id,
          societyId: society.id,
          status: "PENDING",
        });
        return { ...createdUser, societyId: society.id };
      });

      return this.createSession(
        registered.id,
        registered.societyId,
        registered.displayName,
        "RESIDENT",
        "PENDING",
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        throw new ConflictException("An account with this email already exists.");
      }
      throw error;
    }
  }

  async login(input: {
    email: string;
    password: string;
  }): Promise<IssuedSession> {
    const email = input.email.toLocaleLowerCase("en-US");
    const [user] = await this.database.db
      .select({
        id: users.id,
        displayName: users.displayName,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!user || !(await verify(user.passwordHash, input.password))) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    const [membership] = await this.database.db
      .select({
        societyId: memberships.societyId,
        role: memberships.role,
        status: memberships.status,
      })
      .from(memberships)
      .where(eq(memberships.userId, user.id))
      .orderBy(memberships.createdAt)
      .limit(1);
    if (!membership) {
      throw new UnauthorizedException("Join a society before signing in.");
    }

    return this.createSession(
      user.id,
      membership.societyId,
      user.displayName,
      membership.role,
      membership.status,
    );
  }

  async authenticate(token: string): Promise<AuthContext | null> {
    const now = new Date();
    const [record] = await this.database.db
      .select({
        userId: users.id,
        societyId: sessions.societyId,
        displayName: users.displayName,
        role: memberships.role,
        membershipStatus: memberships.status,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .innerJoin(
        memberships,
        and(
          eq(memberships.userId, sessions.userId),
          eq(memberships.societyId, sessions.societyId),
        ),
      )
      .where(
        and(
          eq(sessions.tokenHash, digest(token)),
          gt(sessions.expiresAt, now),
          isNull(sessions.revokedAt),
        ),
      )
      .limit(1);
    if (!record) {
      return null;
    }
    return {
      userId: record.userId,
      societyId: record.societyId,
      displayName: record.displayName,
      role: record.role,
      membershipStatus: record.membershipStatus,
    };
  }

  async logout(token: string): Promise<void> {
    await this.database.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.tokenHash, digest(token)));
  }

  private async createSession(
    userId: string,
    societyId: string,
    displayName: string,
    role: AuthContext["role"],
    membershipStatus: AuthContext["membershipStatus"],
  ): Promise<IssuedSession> {
    const token = randomBytes(32).toString("base64url");
    const configuredTtl = Number(process.env.SESSION_TTL_HOURS ?? "168");
    const ttlHours =
      Number.isFinite(configuredTtl) && configuredTtl > 0
        ? Math.min(configuredTtl, 24 * 30)
        : 168;
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
    await this.database.db.insert(sessions).values({
      userId,
      societyId,
      tokenHash: digest(token),
      expiresAt,
    });
    return {
      token,
      expiresAt,
      user: { userId, societyId, displayName, role, membershipStatus },
    };
  }
}
