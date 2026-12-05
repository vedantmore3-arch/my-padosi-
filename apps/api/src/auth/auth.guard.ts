import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { parse } from "cookie";
import { AuthService } from "./auth.service.js";
import type { AuthenticatedRequest } from "./auth.types.js";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const cookieToken = parse(request.headers.cookie ?? "").padosi_session;
    const bearerToken = authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : undefined;
    const token = bearerToken ?? cookieToken;
    if (!token) {
      throw new UnauthorizedException("Sign in is required.");
    }

    const identity = await this.authService.authenticate(token);
    if (!identity) {
      throw new UnauthorizedException("Session is invalid or expired.");
    }
    request.user = identity;
    request.sessionToken = token;
    return true;
  }
}

@Injectable()
export class VerifiedResidentGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user?.membershipStatus !== "VERIFIED") {
      throw new UnauthorizedException(
        "A verified society membership is required.",
      );
    }
    return true;
  }
}
