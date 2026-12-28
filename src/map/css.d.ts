/**
 * Declarations for Vite's asset imports, used by the map code:
 * CSS side-effect imports and `?raw` text imports (MapLibre's worker is
 * embedded as source text and served from a blob URL).
 */
declare module "*.css";
declare module "*?raw";
