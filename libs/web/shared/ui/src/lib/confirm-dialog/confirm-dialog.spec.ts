import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { injectConfirm } from './confirm-dialog';

/** Hosts the dialog: `injectConfirm` needs an injection context. */
@Component({ template: '' })
class Asker {
  readonly confirm = injectConfirm();
}

describe('ConfirmDialog', () => {
  async function ask() {
    const fixture = TestBed.createComponent(Asker);
    const answer = fixture.componentInstance.confirm({
      title: 'Usunąć „Solaris”?',
      message: 'Tej operacji nie można cofnąć.',
      cancel: 'Anuluj',
      confirm: 'Usuń',
      destructive: true,
    });
    const overlay = TestbedHarnessEnvironment.documentRootLoader(fixture);
    const dialog = await overlay.getHarness(MatDialogHarness);
    return { answer, dialog, overlay };
  }

  it('shows the question and answers true when the person goes ahead', async () => {
    const { answer, dialog, overlay } = await ask();

    expect(await dialog.getTitleText()).toBe('Usunąć „Solaris”?');
    expect(await dialog.getContentText()).toBe('Tej operacji nie można cofnąć.');
    await (await overlay.getHarness(MatButtonHarness.with({ text: 'Usuń' }))).click();

    expect(await answer).toBe(true);
  });

  it('answers false for the cancel button and for Escape', async () => {
    const cancelled = await ask();
    await (await cancelled.overlay.getHarness(MatButtonHarness.with({ text: 'Anuluj' }))).click();
    expect(await cancelled.answer).toBe(false);

    const escaped = await ask();
    await escaped.dialog.close();
    expect(await escaped.answer).toBe(false);
  });
});
