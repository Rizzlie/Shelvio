import { randomBytes } from 'node:crypto';
import type { Clock } from '@shelvio/api/clock';
import { type Database, images } from '@shelvio/api/db';
import { TooLarge, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import {
  type ImageKind,
  PHOTO_LIMITS,
  type Picture,
  type UploadedPhoto,
} from '@shelvio/shared/contracts';
import { and, eq, inArray } from 'drizzle-orm';
import { downloadCover, type IsCoverUrl } from './cover-download';
import type { FileStorage } from './file-storage';
import type { ImageReferences } from './image-references';
import { type OrphanImageSweepResult, sweepOrphanImages } from './orphan-image-sweep';
import { makeVariants } from './photo-processing';

export interface MediaDependencies {
  db: Database;
  /** Where the variants' files go. */
  storage: FileStorage;
  /** Decides when an unlinked image is old enough for the orphan sweep. */
  clock: Clock;
  /** Which images Catalog's items point at, for the orphan sweep; the app wires Catalog's. */
  imageReferences: ImageReferences;
  /** Which URLs covers may be fetched from, redirects included; the app wires Lookup's. */
  isCoverUrl: IsCoverUrl;
  /** `IMAGE_BASE_URL`: the public origin (and path) the bucket serves its objects under. */
  imageBaseUrl: string;
}

type ImageRow = typeof images.$inferSelect;

/**
 * A fresh object key: 128 random bits, URL-safe (ADR-0005). Never a UUIDv7, whose time part
 * would make keys guessable, and never reused, so each object is immutable.
 */
const freshKey = () => `${randomBytes(16).toString('base64url')}.webp`;

/**
 * The Media module's domain operations (ADR-0001): covers and photos stored as WebP variants
 * behind unguessable public URLs (ADR-0005). Media owns the `images` table and the files; Catalog
 * links images to items and asks Media for their URLs.
 */
export class Media {
  private readonly baseUrl: string;

  constructor(private readonly deps: MediaDependencies) {
    this.baseUrl = deps.imageBaseUrl.replace(/\/+$/, '');
  }

  /**
   * Stores a photo the actor uploaded, not linked to any item yet: `image.tooLarge` over
   * `PHOTO_LIMITS.maxBytes`, otherwise see `store`.
   */
  async uploadPhoto(actor: Actor, bytes: Uint8Array): Promise<UploadedPhoto> {
    if (bytes.byteLength > PHOTO_LIMITS.maxBytes) {
      throw new TooLarge('image.tooLarge', { maxBytes: PHOTO_LIMITS.maxBytes });
    }
    const image = await this.store(bytes, { kind: 'photo', createdByUserId: actor.userId });
    return { imageId: image.id, ...this.toPicture(image) };
  }

  /**
   * Copies a source's cover (ADR-0004) from where Metadata Lookup found it, once: the id of the
   * new `cover` image, not linked to any item yet and nobody's upload. See `downloadCover` for how
   * it is fetched and `store` for what else is refused; any failure throws, and the caller goes on
   * without a cover.
   */
  async storeCoverFromUrl(url: string): Promise<string> {
    const bytes = await downloadCover(url, this.deps.isCoverUrl);
    return (await this.store(bytes, { kind: 'cover', createdByUserId: null })).id;
  }

  /**
   * Stores an image as its variants and its row. See `makeVariants` for what is refused and how
   * the variants are made. The original file is not kept.
   */
  private async store(
    bytes: Uint8Array,
    origin: { kind: ImageKind; createdByUserId: string | null },
  ): Promise<ImageRow> {
    const { thumb, large } = await makeVariants(bytes);
    const keys = { thumb: freshKey(), large: freshKey() };
    await Promise.all([
      this.deps.storage.put(keys.thumb, thumb.bytes, 'image/webp'),
      this.deps.storage.put(keys.large, large.bytes, 'image/webp'),
    ]);
    // A row that fails to insert leaves its files behind; the orphan sweep removes them.
    const [image] = await this.deps.db
      .insert(images)
      .values({
        ...origin,
        thumbKey: keys.thumb,
        thumbWidth: thumb.width,
        thumbHeight: thumb.height,
        largeKey: keys.large,
        largeWidth: large.width,
        largeHeight: large.height,
      })
      .returning();
    return image;
  }

  /**
   * Throws `image.notLinkable` unless `imageId` is a photo the actor uploaded. Whether another
   * item has it already is the linking side's to check: Catalog owns the links.
   */
  async assertOwnPhoto(actor: Actor, imageId: string): Promise<void> {
    const [image] = await this.deps.db
      .select({ id: images.id })
      .from(images)
      .where(
        and(
          eq(images.id, imageId),
          eq(images.kind, 'photo'),
          eq(images.createdByUserId, actor.userId),
        ),
      );
    if (!image) throw new ValidationFailed('image.notLinkable', { imageId });
  }

  /** The pictures of the given images, by id; `null`s and unknown ids are left out. */
  async pictures(ids: readonly (string | null)[]): Promise<Map<string, Picture>> {
    const wanted = [...new Set(ids.filter((id): id is string => id !== null))];
    if (!wanted.length) return new Map();
    const rows = await this.deps.db.select().from(images).where(inArray(images.id, wanted));
    return new Map(rows.map((row) => [row.id, this.toPicture(row)]));
  }

  /**
   * Deletes the images no item points at and the stored objects no image holds, once they are a
   * day old (see `sweepOrphanImages`); returns how many of each. Idempotent, registered as a daily
   * job.
   */
  async sweepOrphanImages(): Promise<OrphanImageSweepResult> {
    return sweepOrphanImages(this.deps);
  }

  private toPicture(row: ImageRow): Picture {
    return {
      thumbUrl: `${this.baseUrl}/${row.thumbKey}`,
      largeUrl: `${this.baseUrl}/${row.largeKey}`,
      width: row.largeWidth,
      height: row.largeHeight,
    };
  }
}
