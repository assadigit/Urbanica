/**
 * MapLibre v6 builds its worker URL at runtime from `import.meta.url`
 * (../dist/maplibre-gl-worker.mjs). Under Vite that breaks twice: the dev
 * server serves node_modules files with a Vite client import injected at
 * the top (which fails inside a worker), and the production build emits
 * no worker asset at all because the URL is assembled dynamically.
 *
 * Production: the worker is imported with `?worker&url`, so the bundler
 * wraps it as a self-contained IIFE asset with a .js name — the 500 KB
 * of worker code stay OUT of the app chunks (the main-content budget on
 * a throttled phone, docs/progress/A.md REQUEST C-2) and every static
 * host serves .js with a JavaScript MIME type and compression (a
 * module worker refuses anything else; the raw .mjs dist file would
 * answer application/octet-stream on some servers, which kills the
 * worker at load).
 *
 * Dev: the blob fallback from session 2 stays — `?url`/`?worker&url` on
 * node_modules files serve nothing useful through the dev middleware,
 * so the worker source is embedded with `?raw` and handed over as a
 * blob URL. The build drops the `?raw` string again (the PROD branch
 * is the only live one there), keeping both modes out of each other's
 * bundle.
 *
 * Must run before the first Map mounts (workers are created at Map
 * construction) — hence the module-scope call in MapCanvas.
 */
import { setWorkerUrl } from "maplibre-gl";
import workerAssetUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import workerSource from "maplibre-gl/dist/maplibre-gl-worker.mjs?raw";

let installed = false;

export function setupMapLibreWorker(): void {
        if (installed) return;
        // Test environments (Vitest/jsdom) cannot mint blob object URLs —
        // Vitest cannot read the bytes of a jsdom Blob and throws. No real
        // Map is ever constructed there (jsdom has no WebGL), so skipping
        // is safe; real browsers never fail this branch.
        if (typeof URL.createObjectURL !== "function") {
                installed = true;
                return;
        }
        try {
                if (import.meta.env.PROD) {
                        // same-origin asset, absolute for parity with the blob it replaces
                        setWorkerUrl(
                                new URL(workerAssetUrl, window.location.href).href,
                        );
                } else {
                        const blob = new Blob([workerSource], {
                                type: "text/javascript",
                        });
                        setWorkerUrl(URL.createObjectURL(blob));
                }
        } catch {
                return;
        }
        installed = true;
}
