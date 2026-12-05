import { z } from "zod";

export const registerSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(12).max(128),
  displayName: z.string().trim().min(1).max(80),
  inviteCode: z.string().trim().min(1).max(80),
});

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export const listingSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).optional().default(""),
  category: z.string().trim().min(2).max(50),
  type: z.enum(["BORROW", "RENT", "SELL", "GIVEAWAY", "SERVICE"]),
  pricePaise: z.number().int().min(0).max(100_000_000).default(0),
  securityDepositPaise: z.number().int().min(0).max(100_000_000).default(0),
});

export const requestSchema = z.object({
  title: z.string().trim().min(3).max(120),
  category: z.string().trim().min(2).max(50),
  budgetPaise: z.number().int().min(0).max(100_000_000).default(0),
  neededBy: z.iso.datetime().optional(),
});

export const reservationPrepareSchema = z.object({
  listingId: z.uuid(),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
});

export type ListingDraft = z.infer<typeof listingSchema>;
export type Intent =
  | { kind: "search"; query: string }
  | { kind: "offer"; query: string }
  | { kind: "activity"; query: string }
  | { kind: "unknown"; query: string };

const normalize = (value: string): string =>
  value.toLocaleLowerCase("en-IN").normalize("NFKC").trim();

export function parseIntent(message: string): Intent {
  const query = message.trim().slice(0, 500);
  const normalized = normalize(query);
  if (
    /\b(chahiye|need|looking for|borrow|rent karna|khoj|dhund|find)\b/.test(
      normalized,
    )
  ) {
    return { kind: "search", query };
  }
  if (/\b(dena chahta|lend|offer|rent pe dena|sell|give away)\b/.test(normalized)) {
    return { kind: "offer", query };
  }
  if (/\b(badminton|football|cricket|play|partner|activity)\b/.test(normalized)) {
    return { kind: "activity", query };
  }
  return { kind: "unknown", query };
}

export function keywordsFromQuery(query: string): string[] {
  const ignored = new Set([
    "mujhe", "chahiye", "kal", "ke", "liye", "hai", "please", "need", "want",
    "to", "borrow", "a", "an", "the", "for", "my", "in", "our", "society",
  ]);
  return normalize(query)
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !ignored.has(word));
}
