import { createContext, useContext } from "react";

import type { MediaFields } from "../../timeline/media";
import type { MediaHints } from "../../timeline/mediaDownloads";

/**
 * Turns an `mxc://` URI into a URL the page can load (`http(s):`, `blob:` or `data:`), or
 * `undefined` while it cannot (not downloaded yet, or the download failed). The widget provides
 * `MediaDownloads.url` (App.tsx): downloads through the widget API (`download_file`), encrypted
 * files decrypted with `hints.encryption`. The default resolves nothing (every media view shows
 * its placeholder); the stories provide local `data:` URLs (`MediaUrls` in fixtures.tsx).
 */
export type ResolveMediaUrl = (mxc: string, hints?: MediaHints) => string | undefined;

export const MediaUrlContext = createContext<ResolveMediaUrl>(() => undefined);

/**
 * The loadable URL of a file (`which: "file"`, its `url`) or of its thumbnail (`"thumbnail"`), or
 * `undefined` (no URI, or not resolved). Takes the whole `MediaFields` so an encrypted file always
 * comes with its key.
 */
export const useMediaUrl = (media: MediaFields, which: "file" | "thumbnail" = "file"): string | undefined => {
  const resolve = useContext(MediaUrlContext);
  const [mxc, hints] = which === "file" ? [media.url, { encryption: media.encryption, mimetype: media.mimetype }] : [media.thumbnail_url, { encryption: media.thumbnail_encryption }];
  return mxc === undefined ? undefined : resolve(mxc, hints);
};

/** The title of a control that needs a file that is not loaded. */
export const NOT_LOADABLE = "Not available: the file is not loaded";
