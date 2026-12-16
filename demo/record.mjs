// Records the README demo: loads a sample image in the web app, traces it, and
/* global process */
// shows the SVG result and export controls. Offline, deterministic.
// Usage: node demo/record.mjs   (CHROME_PATH=/usr/bin/google-chrome to use a system Chrome)
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const port = 5199;
const url = `http://127.0.0.1:${port}/`;
const sample = join(root, "docs/example/before.png");
const out = join(root, "demo/demo.gif");
const tmp = mkdtempSync(join(tmpdir(), "demo-"));

const server = spawn(
  process.execPath,
  [join(root, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
  { cwd: root, stdio: "ignore" },
);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("dev server did not start");
}

const pause = (page, ms) => page.waitForTimeout(ms);

try {
  await waitForServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: tmp, size: { width: 1280, height: 800 } },
    locale: "en-US",
    colorScheme: "light",
  });
  const page = await ctx.newPage();
  await page.goto(url);
  await pause(page, 2000);

  // Step 1: load the sample image.
  await page.locator('input[type="file"]').first().setInputFiles(sample);
  await pause(page, 2500); // Edit step

  // Step 2 -> 3: continue to Trace and let the VTracer result render.
  await page.locator("footer button").last().click();
  await pause(page, 5000);

  // Hold "compare" to flip between the original raster and the traced SVG.
  const compare = page.getByText("Hold to see original");
  const box = await compare.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await pause(page, 600);
  await page.mouse.down();
  await pause(page, 1800);
  await page.mouse.up();
  await pause(page, 1500);

  // Step 4: export panel (size, path count, download).
  await page.locator("footer button").last().click();
  await pause(page, 5000);

  const webm = join(tmp, "demo.webm");
  await ctx.close();
  await page.video().saveAs(webm);
  await browser.close();

  execFileSync(
    "ffmpeg",
    [
      "-y", "-v", "error", "-i", webm,
      "-vf", "fps=8,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer",
      out,
    ],
    { stdio: "inherit" },
  );
  console.log(`wrote ${out}`);
} finally {
  server.kill();
  rmSync(tmp, { recursive: true, force: true });
}
