import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { reservationPrepareSchema } from "@padosi/shared";
import { ZodError, z } from "zod";
import { AuthGuard, VerifiedResidentGuard } from "../auth/auth.guard.js";
import type { AuthenticatedRequest } from "../auth/auth.types.js";
import { ReservationsService } from "./reservations.service.js";

const confirmationSchema = z.object({
  confirmationToken: z.string().min(20).max(100),
});

function parse<T>(
  schema: {
    safeParse: (
      input: unknown,
    ) => { success: true; data: T } | { success: false; error: ZodError };
  },
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.flatten());
  }
  return parsed.data;
}

@ApiTags("reservations")
@Controller("reservations")
@UseGuards(AuthGuard, VerifiedResidentGuard)
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get()
  history(@Req() request: AuthenticatedRequest) {
    return this.reservationsService.history(request.user!);
  }

  @Post("prepare")
  @ApiOperation({ summary: "Prepare a reservation requiring explicit confirmation" })
  prepare(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.reservationsService.prepare(
      request.user!,
      parse(reservationPrepareSchema, body),
    );
  }

  @Post()
  @ApiOperation({ summary: "Create a confirmed, idempotent reservation request" })
  create(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
  ) {
    const input = parse(confirmationSchema, body);
    return this.reservationsService.request(
      request.user!,
      input.confirmationToken,
      idempotencyKey ?? "",
    );
  }

  @Post(":reservationId/accept")
  accept(
    @Req() request: AuthenticatedRequest,
    @Param("reservationId") reservationId: string,
  ) {
    return this.reservationsService.accept(request.user!, reservationId);
  }

  @Post(":reservationId/schedule-pickup")
  schedulePickup(
    @Req() request: AuthenticatedRequest,
    @Param("reservationId") reservationId: string,
  ) {
    return this.reservationsService.schedulePickup(request.user!, reservationId);
  }

  @Post(":reservationId/confirm")
  confirm(
    @Req() request: AuthenticatedRequest,
    @Param("reservationId") reservationId: string,
  ) {
    return this.reservationsService.confirm(request.user!, reservationId);
  }

  @Post(":reservationId/verify-pickup")
  verifyPickup(
    @Req() request: AuthenticatedRequest,
    @Param("reservationId") reservationId: string,
  ) {
    return this.reservationsService.verifyPickup(request.user!, reservationId);
  }

  @Post(":reservationId/request-return")
  requestReturn(
    @Req() request: AuthenticatedRequest,
    @Param("reservationId") reservationId: string,
  ) {
    return this.reservationsService.requestReturn(request.user!, reservationId);
  }

  @Post(":reservationId/confirm-return")
  confirmReturn(
    @Req() request: AuthenticatedRequest,
    @Param("reservationId") reservationId: string,
  ) {
    return this.reservationsService.confirmReturn(request.user!, reservationId);
  }
}
