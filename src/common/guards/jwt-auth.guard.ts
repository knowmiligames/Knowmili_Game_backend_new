import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import type { AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { sanitizeNoSqlPayload } from '@/common/security/input-sanitizer';
import type { Role } from '@/common/types/role.enum';
import type { EnvConfig } from '@/config/env.schema';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();

    if (request.body && typeof request.body === 'object') {
      request.body = sanitizeNoSqlPayload(request.body);
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const token = this.extractToken(request);
    if (isPublic) {
      if (token) {
        const verified = this.tryVerifyToken(token);
        if (verified) {
          request.user = verified;
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException('Authentication token is required');
    }

    const payload = this.tryVerifyToken(token);
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    request.user = payload;
    return true;
  }

  private extractToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer) return bearer;
    }
    // Allow SSE EventSource stream token via query parameter only on stream routes
    if (
      request.method === 'GET' &&
      request.path.endsWith('/stream') &&
      typeof request.query?.token === 'string'
    ) {
      return request.query.token.trim();
    }
    return null;
  }

  private tryVerifyToken(token: string): AuthenticatedUser | null {
    try {
      const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
      const decoded = jwt.verify(token, secret) as {
        sub?: string;
        email?: string;
        role?: Role;
        sessionId?: string;
        tokenType?: string;
      };
      if (!decoded?.sub || !decoded?.role || decoded.tokenType === 'refresh') {
        return null;
      }
      return {
        sub: String(decoded.sub),
        email: String(decoded.email ?? ''),
        role: decoded.role,
        ...(decoded.sessionId ? { sessionId: String(decoded.sessionId) } : {}),
      };
    } catch {
      return null;
    }
  }
}
