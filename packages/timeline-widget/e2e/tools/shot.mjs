// A screenshot of a story, to look at a design.
//   node e2e/tools/shot.mjs <story id, e.g. timeline-items-call--finished> <out.png> [width] [height] [dark] [click=<css selector>]
// Needs Storybook (`npm run storybook -w @matrix-widget-tools/timeline-widget`, port 6007). Default 420x600, light;
// `dark` emulates the dark colour scheme. `click=<selector>` clicks an element after rendering and waits 600 ms (to see
// the state after an interaction or an animation). Prints page and console errors; exit code 1 when the story throws.
import { chromium } from "@playwright/test";

const STORYBOOK = "http://localhost:6007";

const [id, out, ...rest] = process.argv.slice(2);
if (!id || !out) throw new Error("usage: shot.mjs <story id> <out.png> [width] [height] [dark] [click=<selector>]");
const dark = rest.includes("dark");
const click = rest.find((a) => a.startsWith("click="))?.slice("click=".length);
const [width = 420, height = 600] = rest.filter((a) => /^\d+$/.test(a)).map(Number);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height }, colorScheme: dark ? "dark" : "light" });
let failed = false;
page.on("pageerror", (e) => {
  failed = true;
  console.error("page error:", e.message);
});
page.on("console", (m) => m.type() === "error" && console.error("console error:", m.text()));
await page.goto(`${STORYBOOK}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
await page.locator("#storybook-root > *").first().waitFor({ timeout: 10_000 }).catch(() => {
  failed = true;
  console.error(`story ${id} did not render`);
});
await page.waitForTimeout(400);
if (click) {
  const target = page.locator(click).first();
  // hover first: some controls only take pointer events while their row is hovered (the debug badge)
  await target.hover({ force: true }).catch(() => {});
  await target.click();
  await page.waitForTimeout(600);
}
await page.screenshot({ path: out });
await browser.close();
console.log(out);
process.exit(failed ? 1 : 0);
