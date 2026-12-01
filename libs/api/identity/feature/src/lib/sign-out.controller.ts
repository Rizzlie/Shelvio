import { Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Identity } from '@shelvio/api/identity/domain';
import type { Request, Response } from 'express';
import { clearedSessionCookieOptions, readSessionToken, SESSION_COOKIE } from './session-cookie';

/**
 * Signing out of this device. The app-wide Origin check guards it like every POST, so another
 * site can't sign the person out.
 */
@Controller('auth')
export class SignOutController {
  constructor(private readonly identity: Identity) {}

  /**
   * Ends the request's session, and only that one, then clears the cookie. Answers 204 even
   * without a live session: the person is signed out either way.
   */
  @Post('sign-out')
  @HttpCode(204)
  async signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readSessionToken(request);
    if (token) await this.identity.signOut(token);
    response.clearCookie(SESSION_COOKIE, clearedSessionCookieOptions);
  }
}
