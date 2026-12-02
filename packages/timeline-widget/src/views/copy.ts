/**
 * Copies `text` to the clipboard. The Clipboard API needs the `clipboard-write` permission, which
 * an iframe only has when its host allows it (`allow="clipboard-write"`); without it, the old
 * `execCommand("copy")` on a hidden text area still works during a click. Resolves with whether
 * the text was copied.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    try {
      return document.execCommand("copy");
    } finally {
      area.remove();
    }
  }
}
