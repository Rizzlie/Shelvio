import type { Request, Response } from 'express';
import type { Actor } from './actor';

/**
 * How a request proves who it acts for. The Identity module provides the implementation (the
 * session cookie) and exports it under this class as its injection token; {@link SessionGuard}
 * only asks it. Living here, in a `util` library, lets every module's controllers use the guard
 * without depending on Identity's feature library.
 */
export abstract class ActorResolver {
  /**
   * The request's actor, or `Unauthenticated('auth.unauthenticated')`. May write to the response,
   * such as re-issuing a session cookie it slid forward.
   */
  abstract resolve(request: Request, response: Response): Promise<Actor>;
}
