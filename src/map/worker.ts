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
	installed = true;
	const blob = new Blob([workerSource], { type: "text/javascript" });
	setWorkerUrl(URL.createObjectURL(blob));
}
