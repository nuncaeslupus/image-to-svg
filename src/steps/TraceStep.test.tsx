import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import * as imageEdit from "../lib/imageEdit";
import type { TraceRequest, TraceResponse } from "../lib/traceProtocol";
import { useWizard, type Wizard } from "../lib/wizard";
import { TraceStep } from "./TraceStep";

/** Stands in for the tracer worker, which jsdom cannot run. */
class FakeWorker {
  static requests: TraceRequest[] = [];
  static reply: (request: TraceRequest) => TraceResponse;
  /** How many of the next workers fail to load. */
  static broken = 0;
  onerror: (() => void) | null = null;
  private loads = FakeWorker.broken-- <= 0;
  onmessage: ((event: { data: TraceResponse }) => void) | null = null;
  postMessage(request: TraceRequest) {
    FakeWorker.requests.push(request);
    if (!this.loads) return queueMicrotask(() => this.onerror?.());
    queueMicrotask(() => this.onmessage?.({ data: FakeWorker.reply(request) }));
  }
  terminate() {}
}

let wizard: Wizard;
function Harness() {
  wizard = useWizard("trace");
  return wizard.image && wizard.step === "trace" ? <TraceStep wizard={wizard} /> : null;
}

/** 4 × 4: a white square on black. */
async function renderWithImage() {
  const data = new Uint8ClampedArray(64).fill(0);
  for (let i = 0; i < 16; i++) {
    const inside = [5, 6, 9, 10].includes(i);
    data.set(inside ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4);
  }
  render(<Harness />);
  wizard.replaceImage(await imageEdit.bitmapFromPixels(4, 4, data), "a.png");
}

beforeEach(() => {
  FakeWorker.requests = [];
  FakeWorker.broken = 0;
  FakeWorker.reply = ({ requestId }) => ({
    type: "trace-result",
    requestId,
    svg: '<svg viewBox="0 0 4 4"></svg>',
    pathCount: 0,
    durationMs: 1,
  });
  vi.stubGlobal("Worker", FakeWorker);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("TraceStep", () => {
  it("shows a bake failure with a retry that works", async () => {
    // It used to say "Tracing…" forever when a huge image could not be prepared.
    vi.spyOn(imageEdit, "bakeTransform").mockRejectedValueOnce(new Error("canvas too large"));
    await renderWithImage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t prepare the image");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(wizard.svg).toContain("<svg"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts a new worker after one that failed to load", async () => {
    // Trying again used to post to the dead worker and wait forever.
    FakeWorker.broken = 1;
    await renderWithImage();
    expect(await screen.findByRole("alert")).toHaveTextContent("failed to start");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(wizard.svg).toContain("<svg"));
  });

  it("shows a translated message, not the tracer's own", async () => {
    FakeWorker.reply = ({ requestId }) => ({
      type: "trace-error",
      requestId,
      message: "rust: oops",
    });
    await renderWithImage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("couldn’t be traced");
    expect(alert).not.toHaveTextContent("oops");
  });

  describe("a change that is not traced yet", () => {
    /** Replies with an SVG that names the palette it was traced with. */
    beforeEach(() => {
      FakeWorker.reply = ({ requestId, params }) => ({
        type: "trace-result",
        requestId,
        svg: `<svg data-palette="${params.paletteSize}"></svg>`,
        pathCount: 0,
        durationMs: 1,
      });
    });
    const pick = (name: string) => userEvent.click(screen.getByRole("radio", { name }));

    it("closes Export until its result is in", async () => {
      // Exporting within the 300 ms debounce used to download the previous result.
      await renderWithImage();
      await waitFor(() => expect(wizard.svg).toContain('"auto"'));
      await pick("Black & white");
      expect(wizard.svg).toBeNull();
      await pick("Solid"); // a cheap edit must not publish the old trace either
      expect(wizard.svg).toBeNull();
      await waitFor(() => expect(wizard.svg).toContain('data-palette="1"'));
      expect(wizard.svg).toContain("<rect");
    });

    it("ignores a result for older settings that arrives meanwhile", async () => {
      await renderWithImage();
      await waitFor(() => expect(wizard.svg).toContain('"auto"'));
      const release: (() => void)[] = [];
      vi.spyOn(FakeWorker.prototype, "postMessage").mockImplementation(function (
        this: FakeWorker,
        request,
      ) {
        release.push(() => this.onmessage?.({ data: FakeWorker.reply(request) }));
      });
      await pick("Black & white");
      await waitFor(() => expect(release).toHaveLength(1));
      await pick("2 colors");
      release[0]();
      expect(wizard.svg).toBeNull();
      await waitFor(() => expect(release).toHaveLength(2));
      release[1]();
      await waitFor(() => expect(wizard.svg).toContain('data-palette="2"'));
    });

    it("is traced after leaving the step and coming back", async () => {
      await renderWithImage();
      await waitFor(() => expect(wizard.svg).toContain('"auto"'));
      await pick("Black & white");
      wizard.goTo("edit");
      await waitFor(() => expect(screen.queryByRole("radio")).toBeNull());
      wizard.goTo("trace");
      await waitFor(() => expect(wizard.svg).toContain('data-palette="1"'));
    });

    it("is traced when made while the image is still being prepared", async () => {
      await renderWithImage();
      await waitFor(() => expect(wizard.svg).toContain('"auto"'));
      wizard.goTo("edit");
      await waitFor(() => expect(screen.queryByRole("radio")).toBeNull());
      let finish!: (bitmap: ImageBitmap) => void;
      const bake = new Promise<ImageBitmap>((resolve) => (finish = resolve));
      vi.spyOn(imageEdit, "bakeTransform").mockReturnValueOnce(bake);
      wizard.goTo("trace");
      await screen.findByRole("radio", { name: "Black & white" });
      await pick("Black & white");
      finish(await createImageBitmap(wizard.image!));
      await waitFor(() => expect(wizard.svg).toContain('data-palette="1"'));
    });
  });

  it("inverts a light shape on dark by default, and lets the user undo it", async () => {
    await renderWithImage();
    await userEvent.click(await screen.findByRole("radio", { name: "Black & white" }));
    const invert = screen.getByRole("checkbox", { name: /^Invert/ });
    await waitFor(() => expect(invert).toBeChecked());
    await waitFor(() =>
      expect(FakeWorker.requests.at(-1)?.params).toMatchObject({ paletteSize: 1, invert: true }),
    );

    await userEvent.click(invert);
    await waitFor(() => expect(FakeWorker.requests.at(-1)?.params.invert).toBe(false));
  });
});
