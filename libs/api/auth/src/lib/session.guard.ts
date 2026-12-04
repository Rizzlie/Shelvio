import { CanActivate, createParamDecorator, ExecutionContext, Injectable } from '@nestjs/common';
import { Unauthenticated } from '@shelvio/api/errors';
import type { Request, Response } from 'express';
import type { Actor } from './actor';
import { ActorResolver } from './actor-resolver';

type RequestWithActor = Request & { actor?: Actor };

/**
 * Lets a request through only with a live session, and resolves its actor for
 * {@link CurrentActor}. Authentication only: permissions are checked inside operations. Needs an
 * {@link ActorResolver} in the module, which the Identity module exports.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly actors: ActorResolver) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithActor>();
    request.actor = await this.actors.resolve(request, http.getResponse<Response>());
    return true;
  }
}

/** The acting user, on a route behind {@link SessionGuard}. */
export const CurrentActor = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { actor } = context.switchToHttp().getRequest<RequestWithActor>();
  if (!actor) throw new Unauthenticated('auth.unauthenticated');
  return actor;
});
