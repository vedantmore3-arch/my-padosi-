import type { IncomingMessage } from "node:http";

export type AuthContext = {
  userId: string;
  societyId: string;
  displayName: string;
  role: "RESIDENT" | "SOCIETY_ADMIN" | "PLATFORM_ADMIN";
  membershipStatus: "PENDING" | "VERIFIED" | "REJECTED";
};

export type AuthenticatedRequest = IncomingMessage & {
  user?: AuthContext;
  sessionToken?: string;
};
