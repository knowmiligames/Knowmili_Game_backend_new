import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Role } from '@/common/types/role.enum';

export interface AuthenticatedUser {
  sub: string;
  email: string;
  role: Role;
  sessionId?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    return request.user;
  },
);
