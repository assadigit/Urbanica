import { theme } from "../map/theme";

/**
 * The shell's brand teal (visual-fidelity round, palette §2 `accentTeal`).
 *
 * The value belongs to the map theme (Agent B, src/map/theme.ts) so that
 * the logo, the pill and the metropolitan perimeter can never drift apart.
 * That token is added on Agent B's branch, which this shell does not build
 * against yet, so it is read by key rather than by property: while the key
 * is absent the shell falls back to the `--u-map-teal` literal in
 * tokens.css (same value), and once the token lands it is published as
 * `--u-map-teal` on the root element (Home) — no follow-up change needed.
 */
const TEAL_TOKEN = "accentTeal";

const mapTheme: Readonly<Record<string, unknown>> = theme;

/** `theme.accentTeal` when the map theme defines it, else undefined (the CSS literal applies). */
export const brandTeal: string | undefined =
	typeof mapTheme[TEAL_TOKEN] === "string" ? (mapTheme[TEAL_TOKEN] as string) : undefined;

/** Copies the theme's teal onto `--u-map-teal`; a no-op while the token is absent. */
export function syncBrandTeal(root: HTMLElement): void {
	if (brandTeal !== undefined) root.style.setProperty("--u-map-teal", brandTeal);
}
