import { Inject, Injectable } from '@nestjs/common';
import { type Actor, ActorResolver } from '@shelvio/api/auth';
import { Unauthenticated } from '@shelvio/api/errors';
import { Identity } from '@shelvio/api/identity/domain';
import type { Request, Response } from 'express';
import { type IdentityModuleOptions, MODULE_OPTIONS_TOKEN } from './identity-module-options';
import { readSessionToken, SESSION_COOKIE, sessionCookieOptions } from './session-cookie';

/**
 * The actor of a request is the person whose live session its `__Host-session` cookie carries.
 * When resolving slid the session forward, the response re-issues the cookie with the new
 * lifetime.
 */
@Injectable()
export class SessionActorResolver extends ActorResolver {
  constructor(
    private readonly identity: Identity,
    @Inject(MODULE_OPTIONS_TOKEN) private readonly options: IdentityModuleOptions,
  ) {
    super();
  }

  async resolve(request: Request, response: Response): Promise<Actor> {
    const token = readSessionToken(request);
    if (!token) throw new Unauthenticated('auth.unauthenticated');
    const { actor, extendedUntil } = await this.identity.resolveSession(token);
    if (extendedUntil) {
      response.cookie(
        SESSION_COOKIE,
        token,
        sessionCookieOptions(extendedUntil, this.options.clock.now()),
      );
    }
    return actor;
  }
}
