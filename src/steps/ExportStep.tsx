import type { Wizard } from "../lib/wizard";
import { Export } from "../components/Export/Export";
import { svgDownloadName } from "../lib/svgExport";
import { Preview } from "../components/Preview/Preview";
import { transformedSize } from "../lib/imageEdit";
import { useI18n } from "../lib/i18n";
import styles from "./ExportStep.module.css";

/**
 * Wizard step 4 — download / copy / output-size / size estimate (T9).
 *
 * The exported file IS the SVG the user tweaked on the Trace step (`wizard.svg`)
 * — the trace and the export share one resolution, so there is no separate
 * full-resolution re-trace and therefore no preview↔export mismatch. The SVG is
 * resolution-independent (viewBox), so the Output-size controls just set the
 * `width`/`height` the file advertises; they default to the original (post-edit)
 * image dimensions.
 */
export function ExportStep({ wizard }: { wizard: Wizard }) {
  const { m } = useI18n();
  const previewSvg = wizard.svg;
  // Seeds the default output size, so the export matches the image the user
  // uploaded and edited rather than the internal trace resolution.
  const size = wizard.sourceSize && transformedSize(wizard.sourceSize, wizard.transform);

  if (!previewSvg) {
    return (
      <section>
        <p role="alert">{m.noTracedImage}</p>
      </section>
    );
  }

  return (
    <section className={styles.layout}>
      <div className={styles.previewCol}>
        <Preview title={m.svgReady} tracedSvg={previewSvg} />
      </div>
      <div className={styles.controls}>
        <Export
          svg={previewSvg}
          defaultFileName={svgDownloadName(wizard.fileName)}
          defaultWidth={size?.width}
          defaultHeight={size?.height}
        />
      </div>
    </section>
  );
}
