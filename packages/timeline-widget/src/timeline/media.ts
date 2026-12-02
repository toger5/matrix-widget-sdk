/**
 * Media in events: the media msgtypes of `m.room.message` (`m.image`, `m.video`, `m.audio`,
 * `m.file`), the items of a gallery (MSC4274: msgtype `m.gallery`, unstable `dm.filament.gallery`,
 * whose `itemtypes` have the content of those msgtypes with `itemtype` instead of `msgtype`) and
 * stickers (`m.sticker` events).
 *
 * Captions (spec v1.10, "Media captions"): when `filename` is set and differs from `body`, `body`
 * is a caption; otherwise `body` is the file name.
 */

export const MEDIA_MSGTYPES = ["m.image", "m.video", "m.audio", "m.file"];
export const GALLERY_MSGTYPES = ["m.gallery", "dm.filament.gallery"];

export interface MediaFields {
  /** `m.image`, `m.video`, `m.audio`, `m.file` (a gallery item: its `itemtype`; a sticker: `m.image`). */
  mediatype: string;
  /** The `mxc://` URI: `url`, or `file.url` of an encrypted file. */
  url: string | undefined;
  encrypted: boolean;
  /** `filename`, otherwise `body`. */
  filename: string;
  /** `body` when it is a caption (see above). */
  caption: string | undefined;
  mimetype: string | undefined;
  /** Bytes. */
  size: number | undefined;
  width: number | undefined;
  height: number | undefined;
  /** Of audio and video, in milliseconds. */
  duration_ms: number | undefined;
  /** `info.thumbnail_url`, or `info.thumbnail_file.url` when encrypted. */
  thumbnail_url: string | undefined;
  /** The key of an encrypted file (`file`), to decrypt what `url` downloads. */
  encryption: MediaEncryption | undefined;
  /** The key of an encrypted thumbnail (`info.thumbnail_file`). */
  thumbnail_encryption: MediaEncryption | undefined;
}

/**
 * What decrypts an encrypted attachment (spec "Sending encrypted attachments", `EncryptedFile`):
 * the AES-CTR key as a JWK (`key`), the counter block (`iv`, unpadded base64) and the SHA-256 of the
 * ciphertext (`hashes.sha256`, unpadded base64).
 */
export interface MediaEncryption {
  key: JsonWebKey;
  iv: string;
  sha256: string | undefined;
}

/** The `MediaEncryption` of an `EncryptedFile`, or `undefined` when it has no usable key and iv. */
function encryptionOf(file: unknown): MediaEncryption | undefined {
  const f = object(file);
  const key = object(f.key);
  const iv = string(f.iv);
  if (string(key.k) === undefined || iv === undefined) return undefined;
  return { key: key as JsonWebKey, iv, sha256: string(object(f.hashes).sha256) };
}

/** The media of a media message's content (or a gallery item's), or `undefined` when it has no `body`. */
export function mediaOf(content: unknown, mediatype: string): MediaFields | undefined {
  const c = object(content);
  const body = string(c.body);
  if (body === undefined) return undefined;
  const filename = string(c.filename);
  const info = object(c.info);
  const file = object(c.file);
  return {
    mediatype,
    url: string(c.url) ?? string(file.url),
    encrypted: c.file !== undefined,
    filename: filename ?? body,
    caption: filename !== undefined && filename !== body && body !== "" ? body : undefined,
    mimetype: string(info.mimetype),
    size: number(info.size),
    width: number(info.w),
    height: number(info.h),
    duration_ms: number(info.duration),
    thumbnail_url: string(info.thumbnail_url) ?? string(object(info.thumbnail_file).url),
    encryption: c.file === undefined ? undefined : encryptionOf(c.file),
    thumbnail_encryption: info.thumbnail_file === undefined ? undefined : encryptionOf(info.thumbnail_file),
  };
}

/** The items of a gallery's content (MSC4274 `itemtypes`), in order; items without `itemtype` or `body` are left out. */
export function galleryItemsOf(content: Record<string, unknown>): MediaFields[] | undefined {
  if (!Array.isArray(content.itemtypes)) return undefined;
  return content.itemtypes.flatMap((item) => {
    const itemtype = string(object(item).itemtype);
    const media = itemtype === undefined ? undefined : mediaOf(item, itemtype);
    return media ? [media] : [];
  });
}

const object = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const string = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const number = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
