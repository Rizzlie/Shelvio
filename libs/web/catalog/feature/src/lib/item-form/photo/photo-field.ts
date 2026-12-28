import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { FieldTree } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { type ItemType, PHOTO_LIMITS, type Picture } from '@shelvio/shared/contracts';
import { isPhotoRefused, PhotoUploadStore } from '@shelvio/web/catalog/data-access';
import { errorMessageKeys, type Message } from '@shelvio/web/shared/i18n';
import { ItemPicture } from '@shelvio/web/shared/ui';
import { map } from 'rxjs';
import { formErrorKey } from '../../labels';
import { type PhotoFormModel, shownPhoto } from './photo-form';

/**
 * "Zdjęcie" (UI brief 3.5 section 7): the read-only "Okładka" when the item has a cover
 * or saving it will copy one, and one
 * slot for the person's photo. An empty slot takes a file dropped on it or chosen with "Wybierz
 * plik" ("Zrób zdjęcie / wybierz z galerii" on a phone, where the picker offers the camera); a
 * full one shows the photo with "Zmień" and "Usuń". A chosen file is uploaded at once
 * (`PhotoUploadStore`, which shrinks it first) and only linked when the item is saved. While it is
 * on its way the slot holds `'uploading'`, which the form refuses to save; a refused upload says
 * why and keeps the photo the slot had, as does any other failure, which then reaches the
 * global error handler.
 */
@Component({
  imports: [ItemPicture, MatButton, MatIcon, MatProgressBar, TranslocoDirective, TranslocoPipe],
  providers: [PhotoUploadStore],
  selector: 'app-photo-field',
  templateUrl: './photo-field.html',
  styleUrls: ['../item-form-controls.scss', './photo-field.scss'],
})
export class PhotoField {
  readonly photo = input.required<FieldTree<PhotoFormModel>>();
  readonly cover = input<Picture | null>(null);
  /** Where the cover still is at its source, for an item not saved yet. */
  readonly coverUrl = input<string | null>(null);
  readonly itemType = input.required<ItemType>();
  readonly title = input.required<string>();

  private readonly uploads = inject(PhotoUploadStore);

  protected readonly accept = PHOTO_LIMITS.types.join(',');
  protected readonly value = computed(() => this.photo()().value());
  protected readonly shown = computed(() => shownPhoto(this.value()));
  protected readonly uploading = computed(() => this.value() === 'uploading');

  /** The form's refusal to save (an upload still on its way), once saving was tried. */
  protected readonly invalid = computed(() => {
    const field = this.photo()();
    return field.touched() ? formErrorKey(field.errors()) : undefined;
  });

  /** Why the last file was refused, until another one is chosen. */
  protected readonly error = signal<Message | undefined>(undefined);
  /** Whether a file is dragged over the empty slot. */
  protected readonly dragging = signal(false);

  protected readonly handset = toSignal(
    inject(BreakpointObserver)
      .observe(Breakpoints.Handset)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  protected picked(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // The same file may be chosen again after a refusal.
    input.value = '';
    if (file) void this.upload(file);
  }

  protected dragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected dropped(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file && !this.uploading()) void this.upload(file);
  }

  protected remove(): void {
    this.error.set(undefined);
    this.write(null);
  }

  private async upload(file: File): Promise<void> {
    const before = this.value();
    this.error.set(undefined);
    this.write('uploading');
    const result = await this.uploads.upload(file).catch((error: unknown) => {
      this.write(before);
      throw error;
    });
    if (isPhotoRefused(result)) {
      this.error.set({ key: errorMessageKeys[result.refused], params: result.params });
      this.write(before);
      return;
    }
    const { imageId, ...picture } = result;
    this.write({ imageId, picture });
  }

  /** Sets the slot; no `[formField]` marks it as changed, so this does. */
  private write(value: PhotoFormModel): void {
    const field = this.photo()();
    field.value.set(value);
    field.markAsDirty();
  }
}
