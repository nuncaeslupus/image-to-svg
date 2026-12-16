// Prepares the real outputs the promo video shows: drives the actual app (vite
// preview of the production build) with Playwright, converts the invented
// pictures in demo/promo/ at different settings, and saves screenshots and the
// downloaded SVGs into demo/build/.   Usage: node demo/prep.mjs [port]
/* global process */
import { spawn } from "node:child_process";
import { mkdirSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const build = join(root, "demo/build");
const pics = join(root, "demo/promo");
const port = Number(process.argv[2] || 5199);
const url = `http://127.0.0.1:${port}/image-to-svg/`;
mkdirSync(build, { recursive: true });

const server = spawn(
  process.execPath,
  [
    join(root, "node_modules/vite/bin/vite.js"),
    "preview",
    "--base",
    "/image-to-svg/",
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  { cwd: root, stdio: "ignore" },
);
for (let i = 0; ; i++) {
  try {
    if ((await fetch(url)).ok) break;
  } catch {
    /* not up yet */
  }
  if (i > 100) throw new Error("preview server did not start");
  await new Promise((r) => setTimeout(r, 300));
}

const browser = await chromium.launch();
const card = { x: 100, y: 90, width: 1080, height: 650 };
const wait = (p, ms) => p.waitForTimeout(ms);

async function open() {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 830 },
    colorScheme: "light",
    locale: "en-US",
  });
  await page.goto(url);
  await wait(page, 1200);
  return page;
}
async function toTrace(page, pic) {
  await page.locator('input[type="file"]').first().setInputFiles(join(pics, pic));
  await wait(page, 1500);
  await page.locator("footer button").last().click();
  await wait(page, 3500);
}
async function exportSvg(page, file) {
  await page.locator("footer button").last().click();
  await wait(page, 2500);
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Download/ }).click(),
  ]);
  await dl.saveAs(join(build, file));
}
async function set(page, { colors, detail, smoothness }) {
  if (colors) await page.getByRole("radio", { name: colors }).click();
  if (detail !== undefined) await page.locator('input[aria-label="Detail"]').fill(String(detail));
  if (smoothness !== undefined)
    await page.locator('input[aria-label="Smoothness"]').fill(String(smoothness));
  await wait(page, 3000);
}

try {
  // The real screens of the wizard, for the first scenes.
  {
    const page = await open();
    await page.screenshot({ path: join(build, "app-upload.png"), clip: card });
    await toTrace(page, "lighthouse.png");
    await page.screenshot({ path: join(build, "app-trace.png"), clip: card });
    await exportSvg(page, "lighthouse.svg");
    await page.screenshot({ path: join(build, "app-export.png"), clip: card });
    await page.close();
  }
  // Colours: the same picture at different palette sizes.
  const variants = [
    ["lighthouse-bw.svg", { colors: "Black & white" }],
    ["lighthouse-3.svg", { colors: "3 colors" }],
    ["lighthouse-6.svg", { colors: "6 colors" }],
    ["lighthouse-d0.svg", { detail: 25, smoothness: 70 }],
    ["lighthouse-d100.svg", { detail: 100, smoothness: 10 }],
  ];
  for (const [file, opts] of variants) {
    const page = await open();
    await toTrace(page, "lighthouse.png");
    await set(page, opts);
    if (file === "lighthouse-3.svg")
      await page.screenshot({ path: join(build, "app-colors.png"), clip: card });
    await exportSvg(page, file);
    await page.close();
  }
  // Other pictures, default settings.
  for (const name of ["cup", "leaf"]) {
    const page = await open();
    await toTrace(page, `${name}.png`);
    await exportSvg(page, `${name}.svg`);
    await page.close();
  }
  for (const name of ["lighthouse", "cup", "leaf"])
    copyFileSync(join(pics, `${name}.png`), join(build, `${name}.png`));
  console.log("prepared demo/build/");
} finally {
  await browser.close();
  server.kill();
}
