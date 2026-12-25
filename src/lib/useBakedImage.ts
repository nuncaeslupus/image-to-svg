import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { bakeTransform, type EditTransform } from "./imageEdit";

export type BakedImage =
  { status: "pending" | "failed"; image: null } | { status: "ready"; image: ImageBitmap };

const PENDING: BakedImage = { status: "pending", image: null };
const FAILED: BakedImage = { status: "failed", image: null };

/**
 * Bakes the non-destructive Edit `transform` into `image`, producing a fresh
 * upright bitmap for the tracer. Re-bakes whenever `image` or `transform`
 * changes and closes the previous result, so a rotation is always applied once
 * from the source (never cumulative) and the baked bitmap never leaks.
 *
 * Baking can fail for real (a canvas over the browser's limits, memory
 * pressure): the state is then `failed`, and `retry` bakes again.
 *
 * See docs/superpowers/specs/2026-07-19-nondestructive-edit-design.md.
 */
export function useBakedImage(
  image: ImageBitmap | null,
  transform: EditTransform,
  crispRotation = false,
): { baked: BakedImage; retry: () => void } {
  const [baked, setBaked] = useState<BakedImage>(PENDING);
  const [attempt, setAttempt] = useState(0);
  const ownedRef = useRef<ImageBitmap | null>(null);
  // Only an off-axis rotation resamples; elsewhere the flag must not cause a re-bake.
  const crisp = crispRotation && transform.rotation % 90 !== 0;

  useEffect(() => {
    // Closes the outgoing bitmap here, not in a state updater: updaters must stay pure.
    function publish(next: BakedImage) {
      const previous = ownedRef.current;
      ownedRef.current = next.image;
      setBaked(next);
      previous?.close();
    }

    if (!image) {
      publish(PENDING);
      return;
    }
    let cancelled = false;
    bakeTransform(image, transform, crisp).then(
      (result) => {
        // Superseded (image/transform changed) or unmounted before we resolved.
        if (cancelled) result.close();
        else publish({ status: "ready", image: result });
      },
      (error: unknown) => {
        if (cancelled) return;
        console.error("Could not prepare the image", error);
        publish(FAILED);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [image, transform, crisp, attempt]);

  // Close the last baked bitmap on unmount (the in-flight one, if any, is
  // released by its own `cancelled` guard above).
  useEffect(() => () => ownedRef.current?.close(), []);

  const retry = useCallback(() => {
    setBaked(PENDING);
    setAttempt((n) => n + 1);
  }, []);

  return { baked, retry };
}
