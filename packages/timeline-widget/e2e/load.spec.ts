import { expect, test } from "@playwright/test";

import { loadState, openWidget } from "./host";

test("the widget loads in the widget host", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  // the host saw notify_ready too
  await expect.poll(() => loadState(page)).toBe("ready");
});
