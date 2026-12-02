import { describe, expect, it, vi } from "vitest";

import type { MediaEncryption } from "./media";
import { type MediaApi, MediaDownloads, toBase64 } from "./mediaDownloads";

const bytes = (text: string) => new TextEncoder().encode(text);

/** An api whose downloads wait until `finish()`; `calls` lists the URIs asked for. */
function fakeApi(files: Record<string, Uint8Array>) {
  const calls: string[] = [];
  const pending: (() => void)[] = [];
  const api: MediaApi = {
    downloadFile: (uri) => {
      calls.push(uri);
      return new Promise((resolve, reject) =>
        pending.push(() => (files[uri] ? resolve({ mimetype: "image/png", data: files[uri] }) : reject(new Error("M_NOT_FOUND")))),
      );
    },
  };
  /** Settles the downloads started so far. */
  const finish = async () => {
    for (const settle of pending.splice(0)) settle();
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { api, calls, finish };
}

/** Blob URLs as `blob:<type>:<text>`, to look into them. */
const createObjectURL = (blob: Blob) => `blob:${blob.type}:${blob.size}`;

describe("MediaDownloads", () => {
  it("downloads a URI once, answers from the cache and notifies when it loaded", async () => {
    const { api, calls, finish } = fakeApi({ "mxc://a/1": bytes("png!") });
    const media = new MediaDownloads(api, { createObjectURL });
    const listener = vi.fn();
    media.subscribe(listener);
    expect(media.url("mxc://a/1")).toBeUndefined();
    expect(media.url("mxc://a/1")).toBeUndefined();
    expect(calls).toEqual(["mxc://a/1"]);
    await finish();
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
    expect(media.snapshot()).toBe(1);
    expect(media.url("mxc://a/1")).toBe("blob:image/png:4");
  });

  it("prefers the event's mimetype and remembers failures without retrying", async () => {
    const { api, calls, finish } = fakeApi({ "mxc://a/1": bytes("gif") });
    const media = new MediaDownloads(api, { createObjectURL });
    media.url("mxc://a/1", { mimetype: "image/gif" });
    media.url("mxc://a/missing");
    await finish();
    await vi.waitFor(() => expect(media.snapshot()).toBe(2));
    expect(media.url("mxc://a/1")).toBe("blob:image/gif:3");
    expect(media.url("mxc://a/missing")).toBeUndefined();
    expect(media.error("mxc://a/missing")).toBe("M_NOT_FOUND");
    expect(calls).toEqual(["mxc://a/1", "mxc://a/missing"]);
  });

  it("runs at most `concurrency` downloads at a time", async () => {
    const files = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`mxc://a/${i}`, bytes(String(i))]));
    const { api, calls, finish } = fakeApi(files);
    const media = new MediaDownloads(api, { concurrency: 2, createObjectURL });
    for (const uri of Object.keys(files)) media.url(uri);
    expect(calls).toHaveLength(2);
    await finish();
    await vi.waitFor(() => expect(calls).toHaveLength(4));
    await finish();
    await vi.waitFor(() => expect(calls).toHaveLength(5));
  });

  describe("encrypted files", () => {
    /** Encrypts like a client sending an attachment: AES-CTR 256, a random iv, the ciphertext's SHA-256. */
    async function encrypt(plaintext: Uint8Array): Promise<{ ciphertext: Uint8Array; encryption: MediaEncryption }> {
      const key = await crypto.subtle.generateKey({ name: "AES-CTR", length: 256 }, true, ["encrypt", "decrypt"]);
      const iv = new Uint8Array(16);
      crypto.getRandomValues(iv.subarray(0, 8));
      const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter: iv, length: 64 }, key, plaintext as Uint8Array<ArrayBuffer>));
      const sha256 = toBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", ciphertext)));
      return { ciphertext, encryption: { key: await crypto.subtle.exportKey("jwk", key), iv: toBase64(iv), sha256 } };
    }

    it("are decrypted with the event's key", async () => {
      const { ciphertext, encryption } = await encrypt(bytes("secret picture"));
      let blob: Blob | undefined;
      const { api, finish } = fakeApi({ "mxc://a/enc": ciphertext });
      const media = new MediaDownloads(api, { createObjectURL: (b) => ((blob = b), "blob:x") });
      media.url("mxc://a/enc", { encryption, mimetype: "image/jpeg" });
      await finish();
      await vi.waitFor(() => expect(media.url("mxc://a/enc")).toBe("blob:x"));
      expect(blob!.type).toBe("image/jpeg");
      expect(await blob!.text()).toBe("secret picture");
    });

    it("fail when the ciphertext does not match its hash", async () => {
      const { ciphertext, encryption } = await encrypt(bytes("secret picture"));
      ciphertext[0] ^= 1;
      const { api, finish } = fakeApi({ "mxc://a/enc": ciphertext });
      const media = new MediaDownloads(api, { createObjectURL });
      media.url("mxc://a/enc", { encryption });
      await finish();
      await vi.waitFor(() => expect(media.error("mxc://a/enc")).toBe("the file does not match its hash"));
    });
  });
});
