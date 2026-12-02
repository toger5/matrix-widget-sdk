import { expect, test } from "@playwright/test";

import { openWidget, sendState } from "./host";

/** A legacy member state event of Element Call (`org.matrix.msc3401.call.member`) for a device of alice; `{}` is the leave. */
const legacy = (device: string, joined: boolean) => ({
  type: "org.matrix.msc3401.call.member",
  stateKey: `_@alice:example.org_${device}`,
  content: joined
    ? {
        application: "m.call",
        call_id: "",
        device_id: device,
        expires: 14400000,
        foci_preferred: [{ livekit_alias: "!room:example.org", livekit_service_url: "https://livekit-jwt.example.org", type: "livekit" }],
        focus_active: { focus_selection: "multi_sfu", type: "livekit" },
        "m.call.intent": "video",
        membershipID: `@alice:example.org:${device}`,
        scope: "m.room",
      }
    : {},
});

test("legacy call member state events become a call", async ({ page }) => {
  const widget = await openWidget(page);
  await expect(widget.locator("#status")).toHaveText("ready");
  const call = widget.locator('.item[data-kind="call"]');
  /** The call's state of the view model (the label is wording). */
  const state = call.locator(".call");

  await sendState(page, legacy("PHONE", true));
  await expect(widget.locator('.item[data-kind="call_started"]')).toBeVisible();
  await expect(state).toHaveAttribute("data-state", "ongoing");

  await sendState(page, legacy("LAPTOP", true));
  await sendState(page, legacy("PHONE", false));
  await expect(call).toContainText("[3]");
  await expect(state).toHaveAttribute("data-state", "ongoing");

  await sendState(page, legacy("LAPTOP", false));
  await expect(call).toContainText("[4]");
  await expect(state).toHaveAttribute("data-state", "finished");
});
