import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import type { Me } from '@shelvio/shared/contracts';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { AccountPanel } from './account-panel';

const anna: Me = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f',
  email: 'anna.kowalska@example.com',
  name: 'Anna Kowalska',
  avatarUrl: null,
};

@Component({
  imports: [AccountPanel],
  template: `<app-account-panel [me]="me()" (signOut)="signOuts = signOuts + 1" />`,
})
class PanelHost {
  readonly me = signal<Me>(anna);
  signOuts = 0;
}

/** Renders the panel for `me`, once its "Wyloguj" label has loaded. */
async function renderPanel(me: Me) {
  TestBed.configureTestingModule({ providers: [provideI18n()] });
  const fixture = TestBed.createComponent(PanelHost);
  fixture.componentInstance.me.set(me);
  const loader = TestbedHarnessEnvironment.loader(fixture);
  // The shared scope loads asynchronously; the button is labelled once it has.
  const signOutButton = await vi.waitFor(() =>
    loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Wyloguj"]' })),
  );
  return { fixture, element: fixture.nativeElement as HTMLElement, signOutButton };
}

const text = (element: HTMLElement) => element.textContent?.replace(/\s+/g, ' ').trim();

describe('AccountPanel', () => {
  it("shows the person's name and email", async () => {
    const { element } = await renderPanel(anna);

    expect(text(element)).toContain('Anna Kowalska');
    expect(text(element)).toContain('anna.kowalska@example.com');
  });

  it('shows initials when the person has no avatar', async () => {
    const { element } = await renderPanel(anna);

    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('.avatar')?.textContent?.trim()).toBe('AK');
  });

  it('shows the avatar picture when the person has one', async () => {
    const { element } = await renderPanel({
      ...anna,
      avatarUrl: 'https://lh3.googleusercontent.com/a/anna',
    });

    const avatar = element.querySelector('img');
    expect(avatar?.getAttribute('src')).toBe('https://lh3.googleusercontent.com/a/anna');
    // Decorative: the name next to it already says who this is.
    expect(avatar?.getAttribute('alt')).toBe('');
  });

  it('shows only the email, and its first letter as initials, when Google gave no name', async () => {
    const { element } = await renderPanel({ ...anna, name: null });

    expect(element.querySelector('.name')).toBeNull();
    expect(text(element)).toContain('anna.kowalska@example.com');
    expect(element.querySelector('.avatar')?.textContent?.trim()).toBe('A');
  });

  it('reports a click on the sign-out icon', async () => {
    const { fixture, signOutButton } = await renderPanel(anna);

    await signOutButton.click();

    expect(fixture.componentInstance.signOuts).toBe(1);
  });
});
