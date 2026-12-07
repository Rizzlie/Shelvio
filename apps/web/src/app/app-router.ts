import { EnvironmentProviders } from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';
import { appRoutes } from './app.routes';

/** The app's router, shared by the app config and the route tests. */
export const provideAppRouter = (): EnvironmentProviders =>
  provideRouter(
    appRoutes,
    // Route params and query params reach pages as inputs.
    withComponentInputBinding(),
    // A page deep in a route tree (a settings tab) still gets its ancestors' params.
    withRouterConfig({ paramsInheritanceStrategy: 'always' }),
  );
