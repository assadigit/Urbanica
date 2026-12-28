/**
 * MapLibre v6 builds its worker URL at runtime from `import.meta.url`
 * (../dist/maplibre-gl-worker.mjs). Under Vite that breaks twice: the dev
 * server serves node_modules files with a Vite client import injected at
 * the top (which fails inside a worker), and the production build emits
 * no worker asset at all because the URL is assembled dynamically. The
 * worker file is a self-contained bundle, so embedding it with `?raw` and
 * handing MapLibre a blob URL works identically in dev, build and
 * preview. Must run before the first Map mounts (workers are created at
 * Map construction).
 */
import { setWorkerUrl } from "maplibre-gl";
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
                const blob = new Blob([workerSource], { type: "text/javascript" });
                setWorkerUrl(URL.createObjectURL(blob));
        } catch {
                return;
        }
        installed = true;
}
