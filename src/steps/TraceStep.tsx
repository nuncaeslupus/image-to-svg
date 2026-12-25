import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Wizard } from "../lib/wizard";
import { TweakPanel, PALETTE_OPTIONS } from "../components/TweakPanel/TweakPanel";
import { Preview } from "../components/Preview/Preview";
import {
  createTweakPipeline,
  applyBackground,
  retraceParamsChanged,
  toTraceParams,
  DEFAULT_TWEAK_VALUES,
  type TweakPipeline,
  type TweakValues,
} from "../lib/tweakPipeline";
import {
  createTraceDispatcher,
  createTraceRequest,
  isTraceResponse,
  type TraceParams,
} from "../lib/traceProtocol";
import { useBakedImage } from "../lib/useBakedImage";
import { createTraceSource, type SourceInfo, type TraceSource } from "../lib/traceSource";
import { countSvgColors } from "../lib/svgExport";
import appStyles from "../App.module.css";
import { useI18n } from "../lib/i18n";
import styles from "./TraceStep.module.css";

const DEFAULT_VALUES: TweakValues = DEFAULT_TWEAK_VALUES;

// The color counts that get a swatch preview — derived from PALETTE_OPTIONS so
// the two can never drift (B&W and Auto render their own label, not swatches).
const PREVIEW_COUNTS = PALETTE_OPTIONS.filter((p): p is number => typeof p === "number" && p >= 2);

/**
 * Wizard step 3 — the live tweak panel driving the two-tier retrace/
 * cheap-edit pipeline (T6). Owns the Tracer Worker instance and wires it to
 * `tweakPipeline.ts`'s routing/debounce logic: retrace-affecting changes
 * (palette/smoothness/detail/contrast/invert) call the worker (debounced,
 * last-value-wins via `createTraceDispatcher`); background changes never do
 * (see status/specification.md §5, status/plan.md "Data flow" steps 3-6).
 *
 * Tweak values and the traced SVG are lifted onto `wizard` (tweakValues/svg)
 * rather than living only in this component's local state: `App.tsx` mounts
 * exactly one step at a time, so navigating Trace -> Export -> Back
 * previously remounted this component from scratch, resetting tweaks to
 * defaults and re-tracing over the user's actual result. On mount, an
 * already-published `wizard.svg` is reused as-is (no re-trace); a fresh trace
 * only runs when there's nothing to reuse (first visit, after an edit
 * invalidated it — see EditStep — or when a setting changed since).
 */
export function TraceStep({ wizard }: { wizard: Wizard }) {
  const { m } = useI18n();
  // The trace-worker effect below only re-runs when `image` changes, so its
  // error handlers would capture a stale `m` if the user switched language
  // mid-trace. Keep the latest translations in a ref the handlers read live.
  const mRef = useRef(m);
  useEffect(() => {
    mRef.current = m;
  }, [m]);
  const [values, setValues] = useState<TweakValues>(() => wizard.tweakValues ?? DEFAULT_VALUES);
  const [tracedSvg, setTracedSvg] = useState<string | null>(() => wizard.svg);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valuesRef = useRef(values);
  const rawSvgRef = useRef<string | null>(wizard.svg);
  const pipelineRef = useRef<TweakPipeline | null>(null);
  const dispatcherRef = useRef(createTraceDispatcher());
  const retryRef = useRef<() => void>(() => {});

  // The image to trace is the source with Edit's crop/rotate baked in — a
  // fresh upright bitmap, re-baked when the source or transform changes.
  const { baked, retry: rebake } = useBakedImage(
    wizard.image,
    wizard.transform,
    wizard.isFlatSource,
  );
  const image = baked.image;

  // Swatches, color count and the B&W invert default for the tweak panel. A
  // failure only leaves them out: the trace itself reports it.
  const source = useMemo<TraceSource | null>(
    () => image && createTraceSource(image, PREVIEW_COUNTS),
    [image],
  );
  const [info, setInfo] = useState<SourceInfo | undefined>(undefined);
  useEffect(() => {
    setInfo(undefined);
    if (!source) return;
    let cancelled = false;
    source.info().then(
      (result) => {
        if (!cancelled) setInfo(result);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [source]);

  // Counts changes that need a retrace, and which count the result on screen has.
  // Until they match, `wizard.svg` is null: Export stays closed rather than
  // handing out the previous result, and coming back to this step traces again.
  const wantedRef = useRef(0);
  const tracedRef = useRef(0);

  function show(svg: string) {
    setTracedSvg(svg);
    if (tracedRef.current === wantedRef.current) wizard.setSvg(svg);
  }

  useEffect(() => {
    if (!source) return;
    const traceSource = source;
    let latestRun = 0;
    let sentFor = 0;

    let worker: Worker | null = null;
    function startWorker(): Worker {
      const started = new Worker(new URL("../worker/tracer.worker.ts", import.meta.url), {
        type: "module",
      });

      started.onmessage = (event: MessageEvent<unknown>) => {
        if (!isTraceResponse(event.data)) return;
        const response = dispatcherRef.current.acceptResponse(event.data);
        if (!response) return; // stale — superseded by a later request, discard (last-tweak-wins)

        setBusy(false);
        if (response.type === "trace-result") {
          rawSvgRef.current = response.svg;
          setError(null);
          tracedRef.current = sentFor;
          show(applyBackground(response.svg, valuesRef.current.background));
        } else {
          console.error("Trace failed:", response.message);
          setError(mRef.current.traceFailed);
        }
      };

      // The worker module can fail to load entirely (offline first visit, a
      // bad deploy path) — with only `onmessage` wired, no message ever
      // arrives and the UI is stuck on m.tracing forever with controls
      // disabled. `onerror`/`onmessageerror` make sure `busy` always clears and
      // the user gets an actionable error instead.
      started.onerror = () => {
        // It may never have loaded; drop it, so "Try again" starts a new one.
        started.terminate();
        worker = null;
        setBusy(false);
        setError(mRef.current.tracerFailedStart);
      };
      started.onmessageerror = () => {
        setBusy(false);
        setError(mRef.current.tracerBadResponse);
      };
      return started;
    }

    async function runRetrace(params: TraceParams) {
      const run = ++latestRun;
      const wanted = wantedRef.current;
      setBusy(true);
      try {
        const invert = params.invert ?? (await traceSource.info()).invert;
        // A new bitmap per retrace: the worker takes ownership of it.
        const bitmap = await traceSource.bitmapFor(params.paletteSize);
        // A newer change (or unmount) overtook this one while it was preparing.
        if (run !== latestRun) {
          bitmap.close();
          return;
        }
        const request = createTraceRequest(
          { bitmap, width: bitmap.width, height: bitmap.height },
          { ...params, invert },
        );
        dispatcherRef.current.registerSent(request.requestId);
        sentFor = wanted;
        worker ??= startWorker();
        worker.postMessage(request, [bitmap]);
      } catch (error) {
        if (run !== latestRun) return;
        // Reading the pixels back can fail (resource pressure); without this
        // `busy` would stick at true with the controls disabled forever.
        console.error("Could not prepare the image", error);
        setBusy(false);
        setError(mRef.current.tracePrepareError);
      }
    }

    retryRef.current = () => void runRetrace(toTraceParams(valuesRef.current));

    pipelineRef.current = createTweakPipeline(valuesRef.current, {
      runRetrace: (params) => void runRetrace(params),
      applyCheapEdit: (nextValues) => {
        if (rawSvgRef.current) {
          show(applyBackground(rawSvgRef.current, nextValues.background));
        }
      },
    });

    // Initial trace on mount — but only when there's nothing to reuse.
    // `wizard.svg` already holds a valid result for the current image unless
    // this is the first-ever visit, or an edit or a setting change set it to
    // `null`. The refs catch a change made after the render this effect belongs
    // to, which still sees the old `wizard.svg`. Re-tracing unconditionally here would overwrite the
    // user's tweaked result with a fresh default-params trace on every
    // Trace <-> Export round trip.
    if (!wizard.svg || tracedRef.current !== wantedRef.current) {
      void runRetrace(toTraceParams(valuesRef.current));
    }

    return () => {
      latestRun = -1;
      pipelineRef.current?.dispose();
      pipelineRef.current = null;
      worker?.terminate();
    };
    // Re-runs only if the working image itself is replaced; intentionally
    // ignores `values`/callbacks, which are read via refs above.
  }, [source]);

  function handleChange(next: TweakValues) {
    // No pipeline yet means the image is still being prepared: nothing would
    // apply the change, so let the first trace pick it up.
    if (!pipelineRef.current || retraceParamsChanged(valuesRef.current, next)) {
      wantedRef.current += 1;
      wizard.setSvg(null);
    }
    valuesRef.current = next;
    setValues(next);
    wizard.setTweakValues(next);
    pipelineRef.current?.update(next);
  }

  const bakeFailed = baked.status === "failed";
  const shownError = bakeFailed ? m.tracePrepareError : error;

  function handleRetry() {
    setError(null);
    if (bakeFailed) rebake();
    else retryRef.current();
  }

  if (!wizard.image) {
    return (
      <section>
        <p role="alert">{m.noImageToTrace}</p>
      </section>
    );
  }

  return (
    <section className={styles.root}>
      <div className={styles.layout}>
        <div className={styles.previewCol}>
          {tracedSvg ? (
            <Preview title={m.traceTweak} tracedSvg={tracedSvg} originalImage={image} busy={busy} />
          ) : (
            <div className={styles.loading} role={shownError ? "alert" : "status"}>
              {shownError ? (
                <div className={styles.initialError}>
                  <span className={styles.error}>{shownError}</span>
                  <button type="button" className={appStyles.btnPrimary} onClick={handleRetry}>
                    {m.tryAgain}
                  </button>
                </div>
              ) : (
                m.tracing
              )}
            </div>
          )}
        </div>

        <div className={styles.controls}>
          <TweakPanel
            values={values}
            onChange={handleChange}
            palettePreviews={info?.previews}
            maxColors={info?.maxColors}
            suggestedInvert={info?.invert}
            autoColorCount={
              values.paletteSize === "auto" && tracedSvg ? countSvgColors(tracedSvg) : undefined
            }
          />
        </div>
      </div>
      {tracedSvg && shownError && (
        <p className={styles.error} role="alert">
          {shownError}{" "}
          <button type="button" className={appStyles.btnPrimary} onClick={handleRetry}>
            {m.tryAgain}
          </button>
        </p>
      )}
    </section>
  );
}
