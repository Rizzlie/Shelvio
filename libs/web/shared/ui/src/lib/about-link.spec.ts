import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { AboutLink } from './about-link';

@Component({ template: '' })
class Page {}

describe('AboutLink', () => {
  it('links to the "O aplikacji" page', async () => {
    TestBed.configureTestingModule({
      providers: [provideI18n(), provideRouter([{ path: 'o-aplikacji', component: Page }])],
    });
    const fixture = TestBed.createComponent(AboutLink);
    const link = (fixture.nativeElement as HTMLElement).querySelector('a');

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(link?.textContent).toBe('O aplikacji');
    });
    expect(link?.getAttribute('href')).toBe('/o-aplikacji');
  });
});
