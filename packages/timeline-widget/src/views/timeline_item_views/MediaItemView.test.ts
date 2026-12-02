import { describe, expect, it } from "vitest";

import type { MediaFields } from "../../timeline/viewModel";
import { frameSize } from "./MediaFrame";
import { fileNameTail, mediaLabel } from "./MediaSummary";

const media = (fields: Partial<MediaFields>): MediaFields => ({
  mediatype: "m.image",
  url: undefined,
  encrypted: false,
  filename: "a.png",
  caption: undefined,
  mimetype: undefined,
  size: undefined,
  width: undefined,
  height: undefined,
  duration_ms: undefined,
  thumbnail_url: undefined,
  encryption: undefined,
  thumbnail_encryption: undefined,
  ...fields,
});

describe("fileNameTail", () => {
  it("keeps the extension, with a short last word", () => {
    expect(fileNameTail("2026-11-27 Quarterly planning meeting notes – final v3 (approved).docx")).toBe(".docx");
    expect(fileNameTail("Quarterly planning meeting notes final v3.docx")).toBe("v3.docx");
    expect(fileNameTail("Screenshot from the meeting (1).png")).toBe("(1).png");
    expect(fileNameTail("a-very-long-name-without-an-extension")).toBe("ension");
  });
});

describe("frameSize", () => {
  it("gives a placeholder at least 160 px, a loaded image its own width", () => {
    const icon = media({ width: 48, height: 48 });
    expect(frameSize(icon).width).toBe(160);
    expect(frameSize(icon, undefined, true).width).toBe(48);
  });
});

describe("mediaLabel", () => {
  it("names the duration", () => {
    expect(mediaLabel(media({ mediatype: "m.video", filename: "clip.mp4", duration_ms: 65_000, size: 4_404_019 }), "not loaded")).toBe("Video clip.mp4, 1:05, 4.2 MB, not loaded");
  });
});
