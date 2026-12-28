/**
 * In-page observers shared by tests/e2e/*.e2e.ts and scripts/e2e/visual.mjs.
 *
 * Every function here runs INSIDE the page (passed to page.evaluate, so
 * Playwright serialises its source): each one must be self-contained —
 * no imports, no calls to other functions in this module. The helpers
 * are therefore repeated inline on purpose. They observe only the public
 * DOM hooks of orchestrator/CONTRACTS.md §5.2 and visible text, never
 * application internals.
 */

/**
 * Counts the elements of a selector that are really shown: not
 * display:none / visibility:hidden / opacity 0, with a non-empty box.
 * Labels hide through inline `display: none` (the Labels.tsx overlays under src/layers);
 * the computed-style read also catches class-based hiding.
 *
 * @param {string} selector
 * @returns {number}
 */
export function visibleCount(selector) {
  let count = 0;
  for (const element of document.querySelectorAll(selector)) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") continue;
    if (Number(style.opacity) === 0) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) count++;
  }
  return count;
}

/**
 * The visible elements of a selector as plain data: text, the data-*
 * attributes the contract names, the viewport box and the computed
 * styles the accessibility and band checks read.
 *
 * @param {{selector: string, attrs?: string[]}} input
 * @returns {object[]} visible elements: text, attrs, box {x, y, w, h},
 *   color, background, opacity, fontWeight, fontSize
 */
export function visibleElements({ selector, attrs = [] }) {
  const out = [];
  for (const element of document.querySelectorAll(selector)) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") continue;
    if (Number(style.opacity) === 0) continue;
    const rect = element.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) continue;
    const data = {};
    for (const name of attrs) data[name] = element.getAttribute(name);
    out.push({
      text: (element.textContent ?? "").trim(),
      attrs: data,
      box: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
      color: style.color,
      background: style.backgroundColor,
      opacity: Number(style.opacity),
      fontWeight: style.fontWeight,
      fontSize: style.fontSize,
    });
  }
  return out;
}

/**
 * The current zoom band from the contract hook on the map shell, or
 * null when the hook is absent (Agent B's layers not merged yet).
 * @returns {string|null}
 */
export function zoomBand() {
  const shell = document.querySelector('[data-testid="map"]');
  return shell ? shell.getAttribute("data-zoom-band") : null;
}

/**
 * The canvas is painted and the map shell is past its "Loading the
 * map…" state.
 * @returns {boolean}
 */
export function mapReady() {
  const canvas = document.querySelector(".maplibregl-canvas");
  return canvas !== null && canvas.width > 0 && document.querySelector(".map-loading") === null;
}

/**
 * Snapshot of every contract overlay at the current view, for the
 * overview gates (CONTRACTS §7) and the visual manifest.
 * @returns {object} band, lgaLabels, dimLgaLabels, suburbLabels, callout
 *   {text, status} or null, centresExisting, centresFuture, centreLabels,
 *   precinctLabels
 */
export function overlaySnapshot() {
  const shown = (element) => {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const count = (selector) => [...document.querySelectorAll(selector)].filter(shown).length;
  const callout = document.querySelector(".cbd-callout");
  const shell = document.querySelector('[data-testid="map"]');
  return {
    band: shell ? shell.getAttribute("data-zoom-band") : null,
    lgaLabels: count('.lga-label[data-lga-id]'),
    dimLgaLabels: count(".lga-label.is-dim"),
    suburbLabels: count(".suburb-label"),
    callout: callout && shown(callout) ? { text: (callout.textContent ?? "").trim(), status: callout.getAttribute("data-geometry-status") } : null,
    centresExisting: count('.centre-marker[data-centre-id][data-status="existing"]'),
    centresFuture: count('.centre-marker[data-centre-id][data-status="future"]'),
    centreLabels: count(".centre-label[data-centre-id]"),
    precinctLabels: count(".precinct-label[data-precinct-id]"),
  };
}

/**
 * WCAG 2.x contrast ratio between two #rrggbb colours.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function contrastRatio(a, b) {
  const luminance = (colour) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => Number.parseInt(colour.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Contrast of a selector's visible text against a fixed surface colour
 * (map labels sit on the canvas; callers pass the land / regional tones).
 * @param {{selector: string, surface: string}} input
 * @returns {number|null} the minimum ratio, null when nothing is visible
 */
export function minContrastAgainst({ selector, surface: surfaceHex }) {
  const parse = (color) => {
    const m = /rgba?\(([^)]+)\)/.exec(color);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let worst = null;
  for (const element of document.querySelectorAll(selector)) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
    const rect = element.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) continue;
    const fg = parse(style.color);
    if (!fg) continue;
    const bg = [1, 3, 5].map((i) => Number.parseInt(surfaceHex.slice(i, i + 2), 16));
    const flat = `#${[fg.r, fg.g, fg.b].map((c, i) => Math.round(c * fg.a + bg[i] * (1 - fg.a)).toString(16).padStart(2, "0")).join("")}`;
    const l1 = luminance(flat);
    const l2 = luminance(surfaceHex);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    if (worst === null || ratio < worst) worst = ratio;
  }
  return worst;
}

/**
 * Resolves the effective colour of a selector's visible text and of the
 * opaque surface behind it (nearest ancestor with an opaque background,
 * the way axe computes it). Alpha in the text colour is flattened onto
 * that surface. Elements with no opaque ancestor (text over the canvas)
 * are skipped — map labels are handled by minContrastAgainst.
 *
 * @param {string} selector
 * @returns {Array<{text: string, ratio: number, colour: string, surface: string}>}
 */
export function uiContrast(selector) {
  const parse = (color) => {
    const m = /rgba?\(([^)]+)\)/.exec(color);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const luminance = (c) => {
    const [r, g, b] = [c.r, c.g, c.b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const out = [];
  for (const element of document.querySelectorAll(selector)) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
    const rect = element.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) continue;
    const text = (element.textContent ?? "").trim();
    if (text === "") continue;
    const fg = parse(style.color);
    if (!fg) continue;
    let node = element;
    let surface = null;
    while (node && node !== document.documentElement) {
      const bg = parse(getComputedStyle(node).backgroundColor);
      if (bg && bg.a >= 0.99) {
        surface = bg;
        break;
      }
      node = node.parentElement;
    }
    if (!surface) continue;
    const flat = { r: fg.r * fg.a + surface.r * (1 - fg.a), g: fg.g * fg.a + surface.g * (1 - fg.a), b: fg.b * fg.a + surface.b * (1 - fg.a) };
    const l1 = luminance(flat);
    const l2 = luminance(surface);
    out.push({
      text: text.slice(0, 60),
      ratio: Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100,
      colour: style.color,
      surface: getComputedStyle(node).backgroundColor,
    });
  }
  return out;
}

/**
 * Whether the focused element shows a visible focus indicator: an
 * outline of positive width or a box shadow, on document.activeElement.
 * @returns {boolean}
 */
export function focusIsVisible() {
  const element = document.activeElement;
  if (!element || element === document.body) return false;
  const style = getComputedStyle(element);
  if (style.outlineStyle !== "none" && style.outlineStyle !== "hidden" && Number.parseFloat(style.outlineWidth) > 0) return true;
  if (style.boxShadow && style.boxShadow !== "none") return true;
  return false;
}

/**
 * Web Animations running on the map shell right now — must be empty
 * under prefers-reduced-motion once the view has settled. MapLibre's own
 * 0.01 ms font-size transitions (a reflow device it fires at construction)
 * are not fades and are ignored.
 * @returns {number}
 */
export function runningOverlayAnimations() {
  return document
    .getAnimations()
    .filter((animation) => {
      const target = animation.effect?.target;
      if (!(target instanceof Element) || target.closest(".map-shell") === null) return false;
      if (animation.playState !== "running") return false;
      const duration = animation.effect?.getTiming?.().duration;
      return typeof duration !== "number" || duration > 50;
    }).length;
}

/**
 * Resolves a CSS custom property on the map shell, for the map surface
 * tones the labels sit on.
 * @param {string} name
 * @returns {string|null}
 */
export function shellColor(name) {
  const shell = document.querySelector('[data-testid="map"]');
  if (!shell) return null;
  const value = getComputedStyle(shell).getPropertyValue(name).trim();
  return value === "" ? null : value;
}
