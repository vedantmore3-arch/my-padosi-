import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { parseIntent } from "@padosi/shared";
import { z } from "zod";
import { AuthGuard, VerifiedResidentGuard } from "../auth/auth.guard.js";
import type { AuthenticatedRequest } from "../auth/auth.types.js";
import { ListingsService } from "../listings/listings.service.js";

const messageSchema = z.object({ message: z.string().trim().min(1).max(500) });

@ApiTags("assistant")
@Controller("assistant")
@UseGuards(AuthGuard, VerifiedResidentGuard)
export class AssistantController {
  constructor(private readonly listings: ListingsService) {}

  @Post("chat")
  @ApiOperation({
    summary: "Deterministic text fallback with live society inventory",
  })
  async chat(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ): Promise<{ mode: "deterministic-demo"; reply: string; listings?: unknown[] }> {
    const parsed = messageSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }

    const intent = parseIntent(parsed.data.message);
    if (intent.kind === "search") {
      const matches = await this.listings.search(request.user!, intent.query);
      return {
        mode: "deterministic-demo",
        reply:
          matches.length === 0
            ? "I could not find a matching available listing in your society right now."
            : `I found ${matches.length} available listing${matches.length === 1 ? "" : "s"} in your society. Would you like to contact an owner?`,
        listings: matches,
      };
    }
    if (intent.kind === "offer") {
      return {
        mode: "deterministic-demo",
        reply:
          "I can help prepare a listing draft. Please use the listing form to review and publish it; nothing has been posted.",
      };
    }
    if (intent.kind === "activity") {
      return {
        mode: "deterministic-demo",
        reply:
          "I can prepare an activity request. I will not publish it or contact anyone unless you explicitly confirm.",
      };
    }
    return {
      mode: "deterministic-demo",
      reply:
        "I am using a local deterministic demo fallback, not a live AI model. Try asking for an item or an activity.",
    };
  }
}
