/**
 * Media through the widget API: `download_file` (MSC4039, `widget:org.matrix.msc4039.download_file`)
 * downloads an `mxc://` URI from the host, an encrypted file is decrypted here (the host hands out
 * the ciphertext), and the result becomes a `blob:` URL the views can load (`MediaUrlContext`).
 *
 * `url(mxc)` answers synchronously from the cache: the URL once loaded, `undefined` before (and
 * after a failure). The first ask starts the download (at most `concurrency` at a time); every
 * finished download bumps `snapshot()` and tells the subscribers, so the views ask again. A failed
 * download is not retried. The blob URLs live as long as the widget.
 */
import type { MediaEncryption } from "./media";

/** The part of `WidgetApi` this needs. */
export interface MediaApi {
  downloadFile(contentUri: string): Promise<{ mimetype?: string; data: Uint8Array }>;
}

/** What the event says about a file, besides its URI. */
export interface MediaHints {
  /** The key of an encrypted file: the download is decrypted with it. */
  encryption?: MediaEncryption;
  /** The blob's type; otherwise the host's (not for encrypted files: the host only knows the ciphertext). */
  mimetype?: string;
}

type Entry = { state: "loading" } | { state: "loaded"; url: string } | { state: "failed"; error: string };

export class MediaDownloads {
  private readonly entries = new Map<string, Entry>();
  private readonly listeners = new Set<() => void>();
  private readonly waiting: (() => Promise<void>)[] = [];
  private running = 0;
  private version = 0;

  constructor(
    private readonly api: MediaApi,
    private readonly options: { concurrency?: number; createObjectURL?: (blob: Blob) => string } = {},
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Changes with every finished download (for `useSyncExternalStore`). */
  snapshot = () => this.version;

  /** The `blob:` URL of `mxc` once downloaded; starts the download on the first ask. */
  url = (mxc: string, hints: MediaHints = {}): string | undefined => {
    const entry = this.entries.get(mxc);
    if (entry) return entry.state === "loaded" ? entry.url : undefined;
    this.entries.set(mxc, { state: "loading" });
    this.waiting.push(() => this.load(mxc, hints));
    this.next();
    return undefined;
  };

  /** Why `mxc` could not be loaded, if it failed. */
  error = (mxc: string): string | undefined => {
    const entry = this.entries.get(mxc);
    return entry?.state === "failed" ? entry.error : undefined;
  };

  private next() {
    while (this.running < (this.options.concurrency ?? 4) && this.waiting.length > 0) {
      const task = this.waiting.shift()!;
      this.running++;
      void task().finally(() => {
        this.running--;
        this.next();
      });
    }
  }

  private async load(mxc: string, hints: MediaHints) {
    try {
      const file = await this.api.downloadFile(mxc);
      const data = hints.encryption ? await decryptAttachment(file.data, hints.encryption) : file.data;
      const type = hints.mimetype ?? (hints.encryption ? undefined : file.mimetype) ?? "";
      const blob = new Blob([data as Uint8Array<ArrayBuffer>], { type });
      this.entries.set(mxc, { state: "loaded", url: (this.options.createObjectURL ?? URL.createObjectURL)(blob) });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.warn(`could not load ${mxc}: ${error}`);
      this.entries.set(mxc, { state: "failed", error });
    }
    this.version++;
    for (const listener of this.listeners) listener();
  }
}

/**
 * Decrypts an attachment (spec "Sending encrypted attachments"): checks the SHA-256 of the
 * ciphertext when the event names one, then AES-CTR with the JWK key and `iv` as the counter block
 * (64 counter bits). Throws when the hash does not match or the key is unusable.
 */
export async function decryptAttachment(ciphertext: Uint8Array, encryption: MediaEncryption): Promise<Uint8Array> {
  const data = ciphertext as Uint8Array<ArrayBuffer>;
  if (encryption.sha256 !== undefined) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    if (toBase64(digest) !== encryption.sha256.replace(/=+$/, "")) throw new Error("the file does not match its hash");
  }
  const key = await crypto.subtle.importKey("jwk", { kty: "oct", alg: "A256CTR", k: encryption.key.k, ext: true }, { name: "AES-CTR" }, false, ["decrypt"]);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CTR", counter: fromBase64(encryption.iv), length: 64 }, key, data));
}

/** Unpadded base64. */
export const toBase64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/=+$/, "");

/** Bytes of (padded or unpadded) base64. */
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
