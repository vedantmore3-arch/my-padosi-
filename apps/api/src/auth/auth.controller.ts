import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { parse, serialize } from "cookie";
import type { ServerResponse } from "node:http";
import type { ZodType } from "zod";
import { loginSchema, registerSchema } from "@padosi/shared";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import type { AuthenticatedRequest } from "./auth.types.js";

function parseInput<T>(schema: ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.flatten());
  }
  return parsed.data;
}

function setSessionCookie(response: ServerResponse, token: string, expiresAt: Date): void {
  response.setHeader(
    "Set-Cookie",
    serialize("padosi_session", token, {
      httpOnly: true,
      secure: process.env.SESSION_COOKIE_SECURE === "true",
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    }),
  );
}

function clearSessionCookie(response: ServerResponse): void {
  response.setHeader(
    "Set-Cookie",
    serialize("padosi_session", "", {
      httpOnly: true,
      secure: process.env.SESSION_COOKIE_SECURE === "true",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    }),
  );
}

@ApiTags("authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  @ApiOperation({ summary: "Register and request society membership" })
  async register(
    @Body() body: unknown,
    @Res() response: ServerResponse,
  ): Promise<void> {
    const input = parseInput(registerSchema, body);
    const result = await this.authService.register(input);
    setSessionCookie(response, result.token, result.expiresAt);
    response.statusCode = 201;
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({
        user: result.user,
        message: "Membership request submitted; society admin verification is required.",
      }),
    );
  }

  @Post("login")
  @ApiOperation({ summary: "Create a secure server-side session" })
  async login(
    @Body() body: unknown,
    @Res() response: ServerResponse,
  ): Promise<void> {
    const input = parseInput(loginSchema, body);
    const result = await this.authService.login(input);
    setSessionCookie(response, result.token, result.expiresAt);
    response.statusCode = 200;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ user: result.user }));
  }

  @Post("logout")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "Revoke the current session" })
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res() response: ServerResponse,
  ): Promise<void> {
    const token =
      request.headers.authorization?.replace(/^Bearer /, "") ??
      parse(request.headers.cookie ?? "").padosi_session;
    if (token) {
      await this.authService.logout(token);
    }
    clearSessionCookie(response);
    response.statusCode = 204;
    response.end();
  }

  @Get("me")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "Read the current authenticated resident" })
  me(@Req() request: AuthenticatedRequest): { user: AuthenticatedRequest["user"] } {
    return { user: request.user };
  }
}
