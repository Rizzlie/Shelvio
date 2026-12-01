import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Unauthenticated } from '@shelvio/api/errors';
import { type Actor, Identity } from '@shelvio/api/identity/domain';
import type { Request, Response } from 'express';
import { type IdentityModuleOptions, MODULE_OPTIONS_TOKEN } from './identity-module-options';
import { readSessionToken, SESSION_COOKIE, sessionCookieOptions } from './session-cookie';

type RequestWithActor = Request & { actor?: Actor };

/**
 * Lets a request through only with a live session, and resolves its actor for
 * {@link CurrentActor}. When the request slid the session forward, the response re-issues the
 * cookie with the new lifetime. Authentication only: permissions are checked inside operations.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly identity: Identity,
    @Inject(MODULE_OPTIONS_TOKEN) private readonly options: IdentityModuleOptions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithActor>();
    const token = readSessionToken(request);
    if (!token) throw new Unauthenticated('auth.unauthenticated');
    const { actor, extendedUntil } = await this.identity.resolveSession(token);
    if (extendedUntil) {
      http
        .getResponse<Response>()
        .cookie(
          SESSION_COOKIE,
          token,
          sessionCookieOptions(extendedUntil, this.options.clock.now()),
        );
    }
    request.actor = actor;
    return true;
  }
}

/** The acting user, on a route behind {@link SessionGuard}. */
export const CurrentActor = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { actor } = context.switchToHttp().getRequest<RequestWithActor>();
  if (!actor) throw new Unauthenticated('auth.unauthenticated');
  return actor;
});
