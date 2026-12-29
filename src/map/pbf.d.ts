/**
 * Minimal typing for the untyped `pbf` package, used only by
 * src/map/protocol.test.ts: it decodes the handler's answer with the same
 * decoder MapLibre's worker uses (@mapbox/vector-tile), proving that what
 * the handler lets through is a tile the worker can parse. The app itself
 * never imports pbf.
 */
declare module "pbf" {
	export default class Pbf {
		constructor(data: Uint8Array | ArrayBuffer);
	}
}
