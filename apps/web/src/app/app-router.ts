import { EnvironmentProviders } from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
  withRouterConfig,
} from '@angular/router';
import { appRoutes } from './app.routes';
import { notFoundOnPageLoad } from './not-found-on-page-load';

/** The app's router, shared by the app config and the route tests. */
export const provideAppRouter = (): EnvironmentProviders =>
  provideRouter(
    appRoutes,
    // Route params, query params and resolved data reach pages as inputs.
    withComponentInputBinding(),
    // A page deep in a route tree (a settings tab) still gets what its ancestors resolved.
    withRouterConfig({ paramsInheritanceStrategy: 'always' }),
    withNavigationErrorHandler(notFoundOnPageLoad),
  );
