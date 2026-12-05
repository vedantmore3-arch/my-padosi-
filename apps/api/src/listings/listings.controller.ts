import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  listingSchema,
  requestSchema,
} from "@padosi/shared";
import { ZodError } from "zod";
import { z } from "zod";
import { AuthGuard, VerifiedResidentGuard } from "../auth/auth.guard.js";
import type { AuthenticatedRequest } from "../auth/auth.types.js";
import { ListingsService } from "./listings.service.js";

function parseBody<T>(
  schema: {
    safeParse: (
      input: unknown,
    ) => { success: true; data: T } | { success: false; error: ZodError };
  },
  body: unknown,
): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.flatten());
  }
  return parsed.data;
}

const confirmationSchema = z.object({
  confirmationToken: z.string().min(20).max(100),
});

@ApiTags("community")
@Controller()
@UseGuards(AuthGuard, VerifiedResidentGuard)
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get("listings")
  @ApiOperation({ summary: "Search available listings in the current society" })
  search(@Req() request: AuthenticatedRequest, @Query("q") query = "") {
    return this.listingsService.search(request.user!, query);
  }

  @Post("listings/prepare")
  @ApiOperation({ summary: "Create a short-lived listing confirmation preview" })
  prepareListing(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.listingsService.createListing(
      request.user!,
      parseBody(listingSchema, body),
    );
  }

  @Post("listings")
  @ApiOperation({ summary: "Publish a listing using its bound confirmation token" })
  publishListing(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = parseBody(confirmationSchema, body);
    return this.listingsService.publishListing(
      request.user!,
      input.confirmationToken,
    );
  }

  @Post("requests/prepare")
  @ApiOperation({ summary: "Create a short-lived request confirmation preview" })
  prepareRequest(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.listingsService.createRequest(
      request.user!,
      parseBody(requestSchema, body),
    );
  }

  @Post("requests")
  @ApiOperation({ summary: "Publish a request using its bound confirmation token" })
  publishRequest(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = parseBody(confirmationSchema, body);
    return this.listingsService.publishRequest(
      request.user!,
      input.confirmationToken,
    );
  }

  @Get("requests/:requestId/matches")
  @ApiOperation({ summary: "Find explainable same-society listing matches" })
  matchRequest(
    @Req() request: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.listingsService.matchRequest(request.user!, requestId);
  }
}
