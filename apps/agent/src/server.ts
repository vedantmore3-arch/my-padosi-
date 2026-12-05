import { config } from "dotenv";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

const apiBaseUrl = process.env.PADOSI_API_URL ?? "http://localhost:3001/api";

async function apiRequest(path: string, token: string): Promise<unknown> {
  const baseUrl = apiBaseUrl.endsWith("/") ? apiBaseUrl : `${apiBaseUrl}/`;
  const response = await fetch(new URL(path, baseUrl), {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Padosi API returned ${response.status}: ${body}`);
  }
  return response.json();
}

serveStdio(() => {
  const server = new McpServer({
    name: "padosi-community",
    version: "0.1.0",
  });

  server.registerTool(
    "search_nearby_listings",
    {
      description:
        "Search actual available listings in the authenticated resident's verified society.",
      inputSchema: z.object({ query: z.string().max(200).default("") }),
    },
    async ({ query }) => {
      const token = process.env.PADOSI_SESSION_TOKEN;
      if (!token) {
        throw new Error("Set PADOSI_SESSION_TOKEN to an authenticated session.");
      }
      const result = await apiRequest(
        `listings?q=${encodeURIComponent(query)}`,
        token,
      );
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: { listings: result },
      };
    },
  );

  server.registerTool(
    "create_listing_draft",
    {
      description:
        "Validate and return a listing draft. It does not publish or message residents.",
      inputSchema: z.object({
        title: z.string().trim().min(3).max(120),
        category: z.string().trim().min(2).max(50),
        description: z.string().max(2000).default(""),
        type: z.enum(["BORROW", "RENT", "SELL", "GIVEAWAY", "SERVICE"]),
      }),
    },
    async (draft) => ({
      content: [
        {
          type: "text",
          text: `Draft only; nothing was published. Review and explicitly confirm in Padosi: ${JSON.stringify(draft)}`,
        },
        { type: "resource_link", uri: "padosi://draft/listing", name: "Listing draft" },
      ],
      structuredContent: { draft, published: false },
    }),
  );

  return server;
});
