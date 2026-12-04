import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { signInOnUnauthenticated } from '@shelvio/web/identity/data-access';
import { provideDateFormat } from '@shelvio/web/shared/formatting';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { provideTheme } from '@shelvio/web/shared/theme';
import { provideAppRouter } from './app-router';
import { provideErrorMessages } from './error-messages';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideErrorMessages(),
    provideAppRouter(),
    provideHttpClient(withInterceptors([signInOnUnauthenticated])),
    provideI18n(),
    provideDateFormat(),
    provideTheme(),
  ],
};
