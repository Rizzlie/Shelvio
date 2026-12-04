import { Logger, Module } from '@nestjs/common';
import { ActorResolver } from '@shelvio/api/auth';
import { Identity } from '@shelvio/api/identity/domain';
import {
  ConfigurableModuleClass,
  type IdentityModuleOptions,
  MODULE_OPTIONS_TOKEN,
} from './identity-module-options';
import { MeController } from './me.controller';
import { SessionActorResolver } from './session-actor-resolver';
import { SignInController } from './sign-in.controller';
import { SignOutController } from './sign-out.controller';

/**
 * The Identity module for Nest: Google sign-in, sign-out, `GET /me`, and the `ActorResolver` behind
 * `SessionGuard` (`@shelvio/api/auth`), resolving a request's actor from its session cookie. The API
 * app passes in what Identity can't choose for itself: the database, Google, the allowlist, the
 * clock, its account-hooks implementation and the web app's origin.
 */
@Module({
  controllers: [SignInController, SignOutController, MeController],
  providers: [
    {
      provide: Identity,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: IdentityModuleOptions) =>
        new Identity({ ...options, logger: new Logger(Identity.name) }),
    },
    { provide: ActorResolver, useClass: SessionActorResolver },
  ],
  exports: [Identity, ActorResolver],
})
export class IdentityModule extends ConfigurableModuleClass {}
