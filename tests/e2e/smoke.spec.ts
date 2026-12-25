/**
 * The real pixel path — canvas colors, the worker, the WASM, the service worker —
 * which the jsdom unit tests replace with shims.
 */
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "playwright/test";
import { png } from "./png";

type Upload = Parameters<ReturnType<Page["getByLabel"]>["setInputFiles"]>[0];

const image = (buffer: Buffer) => ({ name: "image.png", mimeType: "image/png", buffer });

async function openInTrace(page: Page, file: Upload) {
  await page.getByLabel("Choose file").setInputFiles(file);
  await page.getByRole("button", { name: "Continue to Trace" }).click();
  await expect(page.getByRole("radio", { name: "Auto" })).toBeVisible();
}

/** Goes to Export and returns the downloaded file. */
async function exportSvg(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Continue to Export" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .svg" }).click();
  return readFile(await (await download).path(), "utf8");
}

const fills = (svg: string) => [...svg.matchAll(/fill="#([0-9a-f]{6})"/gi)].map((m) => m[1]);

/** The distinct path colors of the preview now on screen. */
const previewColors = (page: Page) =>
  page
    .locator('svg path[fill^="#"]')
    .evaluateAll((els) => [...new Set(els.map((el) => el.getAttribute("fill")))]);

/** Largest difference between the channels of a hex color: 0 for a pure gray. */
function tint(hex: string): number {
  const channels = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...channels) - Math.min(...channels);
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
});

test("traces a photo and downloads the SVG", async ({ page }) => {
  await openInTrace(page, "tests/fixtures/sample.jpg");
  const svg = await exportSvg(page);
  expect(svg).toMatch(/^<\?xml|^<svg/);
  expect(svg).toContain("<path");
});

test("a gray image stays gray in the swatches and the result", async ({ page }) => {
  // Issue #76: a grayscale photo came out beige.
  const ramp = png(256, 128, (x, y) => {
    const v = Math.min(255, x + ((x * 7 + y * 13) % 9));
    return [v, v, v];
  });
  await openInTrace(page, image(ramp));
  const row = page.getByRole("radio", { name: "4 colors" });
  await row.click();
  await expect(row).toBeChecked();
  const swatches = await row
    .locator("[style]")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  expect(swatches).toHaveLength(4);
  for (const color of swatches) {
    const [r, g, b] = color.match(/\d+/g)!.map(Number);
    expect(Math.max(r, g, b) - Math.min(r, g, b), color).toBeLessThanOrEqual(3);
  }

  // The image traces to one color on Auto, so more means the 4-color result is in.
  await expect.poll(async () => (await previewColors(page)).length).toBeGreaterThan(1);
  const colors = fills(await exportSvg(page));
  expect(colors.length).toBeGreaterThan(1);
  for (const color of colors) expect(tint(color), color).toBeLessThanOrEqual(3);
});

test("a very large image traces and exports at its original size", async ({ page }) => {
  // Past 4096 px the app works on a scaled-down copy.
  await openInTrace(
    page,
    image(png(9000, 300, (x) => (x > 3000 && x < 6000 ? [200, 0, 0] : [255, 255, 255]))),
  );
  const svg = await exportSvg(page);
  expect(svg).toContain('width="9000"');
  expect(svg).toContain('height="300"');
  expect(fills(svg).some((hex) => tint(hex) > 150)).toBe(true);
});

test("a white logo on black traces the logo", async ({ page }) => {
  const logo = png(200, 200, (x, y) =>
    Math.hypot(x - 100, y - 100) < 40 ? [255, 255, 255] : [0, 0, 0],
  );
  await openInTrace(page, image(logo));
  await page.getByRole("radio", { name: "Black & white" }).click();
  await expect(page.getByRole("checkbox", { name: /^Invert/ })).toBeChecked();
  // On Auto there is white too; only black is left once the black & white result is in.
  await expect.poll(() => previewColors(page)).toEqual(["#000000"]);
  const box = await page
    .locator('svg path[fill="#000000"]')
    .first()
    .evaluate((el) => (el as SVGPathElement).getBBox().width);
  expect(box).toBeGreaterThan(70);
  expect(box).toBeLessThan(90); // the disc, not the 200 px background
});

test("works offline after the first visit", async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await openInTrace(page, "tests/fixtures/sample.png");
  expect(await exportSvg(page)).toContain("<path");
});
