import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { MediaFields, MessageFields } from "../../timeline/viewModel";
import { Message } from "./Message";
import { previewText } from "./MessageMedia";

const fields = (more: Partial<MessageFields> = {}): MessageFields => ({
  event_id: "$e",
  sender: "@alice:example.org",
  timestamp: 0,
  msgtype: "m.image",
  message_body: "",
  edited: false,
  media: undefined,
  gallery: undefined,
  ...more,
});
const html = (message: MessageFields, attachment?: string) =>
  renderToStaticMarkup(createElement(Message, { message, attachment: attachment === undefined ? undefined : createElement("img", { alt: attachment }) }));
/** The class names of `.message`'s children, in DOM order. */
const parts = (markup: string) => [...markup.matchAll(/<(?:div|p|span) class="(header|attachment|body|avatar[^"]*)"/g)].map((m) => m[1].split(" ")[0]);

describe("Message's attachment", () => {
  it("comes between the header and the body (the caption), in DOM order", () => {
    const markup = html(fields({ message_body: "Sunset at the lake" }), "photo.jpg");
    expect(parts(markup)).toEqual(["avatar", "header", "attachment", "body"]);
    expect(markup).not.toContain('class="msgtype"');
  });

  it("leaves out an empty body and puts (edited) on the header line", () => {
    const markup = html(fields({ edited: true }), "photo.jpg");
    expect(parts(markup)).toEqual(["avatar", "header", "attachment"]);
    expect(markup).toMatch(/<div class="header">.*<span class="edited">\(edited\)<\/span><\/div>/);
  });

  it("keeps the chip and the empty-body text of a message without one", () => {
    expect(html(fields({ message_body: "photo.jpg" }))).toContain('<span class="msgtype">image</span>photo.jpg');
    expect(html(fields({ msgtype: "m.text" }))).toContain("empty message");
  });
});

describe("previewText", () => {
  const image = (more: Partial<MediaFields> = {}): MediaFields => ({
    mediatype: "m.image",
    url: "mxc://e/a",
    encrypted: false,
    filename: "a.jpg",
    caption: undefined,
    mimetype: undefined,
    size: undefined,
    width: undefined,
    height: undefined,
    duration_ms: undefined,
    thumbnail_url: undefined,
    encryption: undefined,
    thumbnail_encryption: undefined,
    ...more,
  });

  it("is the caption of media, else what was sent, else the file name", () => {
    expect(previewText(fields({ media: image({ caption: "Sunset" }), message_body: "Sunset" }))).toEqual({ text: "Sunset", phrase: false });
    expect(previewText(fields({ media: image(), message_body: "a.jpg" }))).toEqual({ text: "sent an image", phrase: true });
    expect(previewText(fields({ msgtype: "m.file", media: image({ mediatype: "m.file", filename: "notes.pdf" }), message_body: "notes.pdf" }))).toEqual({ text: "notes.pdf", phrase: false });
  });

  it("counts a gallery's items without a caption", () => {
    expect(previewText(fields({ msgtype: "m.gallery", gallery: [image(), image()] }))).toEqual({ text: "sent 2 images", phrase: true });
    expect(previewText(fields({ msgtype: "m.gallery", gallery: [image(), image({ mediatype: "m.file" })] }))).toEqual({ text: "sent 2 files", phrase: true });
    expect(previewText(fields({ msgtype: "m.gallery", gallery: [image()], message_body: "trip" }))).toEqual({ text: "trip", phrase: false });
  });

  it("is a sticker's description, and a text message's body", () => {
    expect(previewText(fields({ msgtype: "m.sticker", media: image(), message_body: "Party parrot" }))).toEqual({ text: "Party parrot", phrase: false });
    expect(previewText(fields({ msgtype: "m.sticker", media: image(), message_body: "" }))).toEqual({ text: "sent a sticker", phrase: true });
    expect(previewText(fields({ msgtype: "m.text", message_body: "hello" }))).toEqual({ text: "hello", phrase: false });
  });
});
