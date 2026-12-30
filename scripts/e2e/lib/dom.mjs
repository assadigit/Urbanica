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
  return canvas !== null && canvas.width > 0 && document.querySelector(".map-loading-overlay") === null;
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

/**
 * Screen anchors of the visible strategic-centre markers (the contract
 * hook .centre-marker[data-centre-id], CONTRACTS §5.2). The app centres
 * each marker on its projected point with
 * `translate(-50%, -50%) translate(Xpx, Ypx)`, so the centre of the
 * marker's box IS the projected [lng, lat] of the feature with that id.
 * The explicit translate is returned too: when it disagrees with the box
 * centre the anchor is no longer the box centre and the caller must stop
 * (a constant offset would otherwise shift every projected sample
 * silently). Overlays other than the markers are never used.
 *
 * @returns {{id: string, x: number, y: number, tx: number|null, ty: number|null}[]}
 */
export function markerAnchors() {
  const shown = (element) => {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const out = [];
  for (const marker of document.querySelectorAll(".centre-marker[data-centre-id]")) {
    if (!shown(marker)) continue;
    const rect = marker.getBoundingClientRect();
    const match = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(marker.style.transform ?? "");
    out.push({
      id: marker.getAttribute("data-centre-id") ?? "",
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      tx: match ? Number(match[1]) : null,
      ty: match ? Number(match[2]) : null,
    });
  }
  return out;
}

/**
 * Shows or hides every DOM overlay inside MapLibre's container except the
 * canvas: the labels, markers and callouts the app renders above the
 * canvas, and MapLibre's own controls. With them hidden a page
 * screenshot shows what MapLibre PAINTED — the object of the scenery
 * gates — instead of a label that happens to sit over a sample point.
 * Purely visual (visibility), restored by the same call with `false`.
 * @param {boolean} on
 * @returns {number} how many overlay roots are hidden
 */
export function setCanvasOnly(on) {
  const id = "e2e-canvas-only";
  let style = document.getElementById(id);
  if (on && !style) {
    style = document.createElement("style");
    style.id = id;
    style.textContent =
      ".maplibregl-map > :not(.maplibregl-canvas-container) { visibility: hidden !important; }";
    document.head.appendChild(style);
  } else if (!on && style) {
    style.remove();
  }
  return on ? document.querySelectorAll(".maplibregl-map > :not(.maplibregl-canvas-container)").length : 0;
}

/**
 * Decodes a PNG screenshot INSIDE the page (an <img> drawn into an
 * offscreen 2D canvas — no PNG decoder dependency) and summarises
 * rectangular pixel patches of it.
 *
 * Patch boxes are given in CSS pixels (the viewport coordinates the
 * projection produces); the screenshot's own scale (device pixels per
 * CSS pixel, 2 on the emulated phone) converts them. Every patch
 * reports its size in device pixels, the per-channel median colour, how
 * many pixels fall into each colour class and the most frequent exact
 * colours.
 *
 * Classes (per device pixel, RGB): `white` (every channel ≥ 252),
 * `dark` (every channel < 120: text, dots, lines), `blue` (b > r + 10
 * and b ≥ g: a water fill), `green` (g > r + 8 and g > b + 8: a park
 * fill), `other` (land, regional, outlines, anti-aliased edges). The
 * blue/green rules hold for both the previous palette (water #dce7f2,
 * park #d5e8cf) and the round-2 amendment (water #cfe2f5, park
 * #cfe6c4) and reject the land (#f4f6f8, #f5f4ec) and regional
 * (#eef0f3) tones.
 *
 * @param {{b64: string, patches: {id: string, x1: number, y1: number, x2: number, y2: number}[]}} input
 * @returns {Promise<{image: [number, number], scale: [number, number], patches: object[]}>}
 */
export async function samplePatches({ b64, patches }) {
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("the screenshot could not be decoded"));
    image.src = `data:image/png;base64,${b64}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const sx = image.width / window.innerWidth;
  const sy = image.height / window.innerHeight;
  const pixelClass = (r, g, b) => {
    if (r >= 252 && g >= 252 && b >= 252) return "white";
    if (Math.max(r, g, b) < 120) return "dark";
    if (b > r + 10 && b >= g) return "blue";
    if (g > r + 8 && g > b + 8) return "green";
    return "other";
  };
  const out = [];
  for (const patch of patches) {
    const x1 = Math.max(0, Math.round(patch.x1 * sx));
    const y1 = Math.max(0, Math.round(patch.y1 * sy));
    const x2 = Math.min(image.width, Math.round(patch.x2 * sx));
    const y2 = Math.min(image.height, Math.round(patch.y2 * sy));
    const width = Math.max(1, x2 - x1);
    const height = Math.max(1, y2 - y1);
    const data = context.getImageData(x1, y1, width, height).data;
    const channels = [[], [], []];
    const classes = { white: 0, dark: 0, blue: 0, green: 0, other: 0 };
    const histogram = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      channels[0].push(r);
      channels[1].push(g);
      channels[2].push(b);
      classes[pixelClass(r, g, b)] += 1;
      const key = `${r},${g},${b}`;
      histogram.set(key, (histogram.get(key) ?? 0) + 1);
    }
    const median = channels.map((values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);
    out.push({
      id: patch.id,
      box: [x1, y1, width, height],
      median,
      classes,
      top: [...histogram.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([colour, count]) => ({ colour, count })),
    });
  }
  return { image: [image.width, image.height], scale: [sx, sy], patches: out };
}

/**
 * The transition durations (ms) that currently apply to the selected
 * elements, animation-duration included: what a reduced-motion visitor
 * would still see.
 * @param {string} selector
 * @returns {number[]} durations in ms, one per visible element
 */
export function transitionDurations(selector) {
  const out = [];
  for (const element of document.querySelectorAll(selector)) {
    const style = getComputedStyle(element);
    if (style.display === "none") continue;
    const toMs = (value) => {
      if (value.endsWith("ms")) return Number.parseFloat(value);
      if (value.endsWith("s")) return Number.parseFloat(value) * 1000;
      return 0;
    };
    out.push(Math.max(toMs(style.transitionDuration.split(",")[0]), toMs(style.animationDuration.split(",")[0])));
  }
  return out;
}

/**
 * Canvas-only patch sampling for the map-detail gates: decodes a PNG
 * screenshot INSIDE the page (the samplePatches pattern) and classifies
 * every device pixel of each patch against the round's contract colours
 * (orchestrator/CONTRACTS-DETAIL.md §7). Callers hide the DOM overlays
 * first (setCanvasOnly) so the sample is what MapLibre painted.
 *
 * Classes (per device pixel, RGB):
 *   land      — near the active land tone #f5f4ec (245,244,236) ±12
 *   roadWhite — ≥ 248 in every channel (road lines #ffffff, arterial #fff)
 *   roadGrey  — 200…247 and fairly neutral: casings (#d9d4c9, #dedad2,
 *               #e3e1dc) and the lane fill (#e8e6e2)
 *   shoppingOwner — owner purple #7a3ea1 (r122 g62 b161 ±40, b > g + 30)
 *   shoppingOther — class lilac #b58ac9 (±45; the anti-aliased dot edge)
 *   shoppingLogo  — the shipped brand-logo sprite's palette (Agent A's
 *               Session-4 rebuild, measured from public/sprites/
 *               shopping.png): the chain pins draw their logo icon (14×14
 *               at icon-size 0.7 from zoom 15) OVER the class dot, so the
 *               pin ink is the LOGO's colours, not the dot's. The windows
 *               are ordered BEFORE the transit tests and each excludes
 *               every §7 colour the gates sample (the margins are in the
 *               tests/e2e gate record); the logo whites/greys (Costco's
 *               white square, Woolworths' wordmark) fall to roadWhite/
 *               roadGrey and stay excluded from the pin-ink check.
 *   trainBlue — the PTV train line family: blue and DARK (#0b5cab
 *               r11 g92 b171; excludes water #cfe2f5 which is light)
 *   vlinePurple — #8d4b9e r141 g75 b158 (dark purple-magenta)
 *   tramGreen — #00754a r0 g117 b74 (dark green; excludes parks #cfe6c4)
 *   busOrange — #e87722 r232 g119 b34 family
 *   parkGreen — light green fill (#cfe6c4 and one step lighter)
 *   waterBlue — light blue fill (#cfe2f5 family)
 *   dark      — every channel < 120: station dots #1d1d1f, native text
 *   taxiYellow— #f2b705 r242 g183 b5 family
 *   other     — anything else (regional tone, outlines, anti-aliasing)
 *
 * @param {{b64: string, patches: {id: string, x1: number, y1: number, x2: number, y2: number}[]}} input
 * @returns {Promise<{image: [number, number], scale: [number, number], patches: object[]}>}
 */
export async function sampleDetailPatches({ b64, patches }) {
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("the screenshot could not be decoded"));
    image.src = `data:image/png;base64,${b64}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const sx = image.width / window.innerWidth;
  const sy = image.height / window.innerHeight;
  const near = (r, g, b, t, rr, gg, bb) => Math.abs(r - rr) <= t && Math.abs(g - gg) <= t && Math.abs(b - bb) <= t;
  const classify = (r, g, b) => {
    if (r >= 248 && g >= 248 && b >= 248) return "roadWhite";
    if (near(r, g, b, 12, 245, 244, 236)) return "land";
    // shopping ink first: the owner purple #7a3ea1 also satisfies the
    // trainBlue test (b 161 > r+30 for r 122) — classify it here before
    // the train test claims it (the Metro blue #0b5cab matches no
    // shopping window: |r−122| = 111)
    if (Math.abs(r - 122) <= 40 && Math.abs(g - 62) <= 40 && Math.abs(b - 161) <= 40 && b > g + 30) return "shoppingOwner";
    if (Math.abs(r - 181) <= 45 && Math.abs(g - 138) <= 45 && Math.abs(b - 201) <= 45) return "shoppingOther";
    // shoppingLogo: the brand-logo palette of public/sprites/shopping.png,
    // measured per icon — before the transit tests so a chain logo never
    // reads as train/bus/taxi/water/park ink in any sampled patch
    // (logo reds: Coles 245,2,8 · Costco 226,29,57 · IGA 229,51,34 ·
    // Savers 218,40,27 · Target 167,28,33 · The Reject Shop 237,28,36;
    // the PTV red line #be1014 also matches — unsampled, recorded)
    if (r >= 160 && g < 90 && b < 90) return "shoppingLogo";
    // Aldi blue 0,0,96 (the sampled train #152c6b g=44: outside by 9)
    if (r < 25 && g < 35 && b >= 80 && b <= 115) return "shoppingLogo";
    // Big W blue 36,59,225 (water #cfe2f5 r=207: outside by 147; PTV
    // bright blues #0072ce/#34ace1: g above the window)
    if (r >= 20 && r <= 60 && g >= 40 && g <= 80 && b >= 200) return "shoppingLogo";
    // Chemist Warehouse blue 0,69,136 (the sampled train #152c6b 21,44,107:
    // g below 50 AND b below 110 — excluded twice)
    if (r < 30 && g >= 50 && g <= 95 && b >= 110 && b <= 155) return "shoppingLogo";
    // Aldi yellow 255,204,1 (taxi #f2b705 242,183,5: r below 250, g below 195)
    if (r > 250 && g >= 195 && g <= 215 && b < 30) return "shoppingLogo";
    // Aldi orange 255,84,0 (bus #e87722 232,119,34: r and g both outside)
    if (r > 250 && g >= 60 && g <= 100 && b < 30) return "shoppingLogo";
    // Daiso pink 245,0,127
    if (r > 230 && g < 40 && b >= 100 && b <= 150) return "shoppingLogo";
    // Kmart pink 228,89,156 (V/Line purple #8d4b9e r=141: outside by 59)
    if (r >= 200 && r <= 245 && g >= 70 && g <= 100 && b >= 130 && b <= 175) return "shoppingLogo";
    // Panda Mart teal 53,212,151 (park #cfe6c4 r=207: g − r fails; tram
    // #00754a g=117: below 190) — the documented placeholder logo
    if (g >= 190 && g > r + 100 && b >= 100 && b <= 180) return "shoppingLogo";
    if (b > r + 30 && b > g + 10 && b < 200) return "trainBlue";
    if (near(r, g, b, 26, 141, 75, 158) && Math.abs(r - b) < 40 && r > 100 && r < 190) return "vlinePurple";
    if (g > r + 30 && g > b + 20 && g < 180) return "tramGreen";
    if (r > 200 && g > 80 && g < 170 && b < 90) return "busOrange";
    if (g > r + 8 && g > b + 8 && g >= 190) return "parkGreen";
    if (b > r + 10 && b >= g && b >= 190) return "waterBlue";
    if (r > 220 && g > 160 && g < 215 && b < 80) return "taxiYellow";
    if (Math.max(r, g, b) < 120) return "dark";
    if (Math.min(r, g, b) >= 200 && Math.max(r, g, b) - Math.min(r, g, b) <= 45) return "roadGrey";
    return "other";
  };
  const out = [];
  for (const patch of patches) {
    const x1 = Math.max(0, Math.round(patch.x1 * sx));
    const y1 = Math.max(0, Math.round(patch.y1 * sy));
    const x2 = Math.min(image.width, Math.round(patch.x2 * sx));
    const y2 = Math.min(image.height, Math.round(patch.y2 * sy));
    const width = Math.max(1, x2 - x1);
    const height = Math.max(1, y2 - y1);
    const data = context.getImageData(x1, y1, width, height).data;
    const classes = {};
    const channels = [[], [], []];
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const cls = classify(r, g, b);
      classes[cls] = (classes[cls] ?? 0) + 1;
      channels[0].push(r);
      channels[1].push(g);
      channels[2].push(b);
    }
    const median = channels.map((values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);
    out.push({ id: patch.id, box: [x1, y1, width, height], median, classes });
  }
  return { image: [image.width, image.height], scale: [sx, sy], patches: out };
}

/**
 * Hides EVERYTHING except the map canvas: the map's own DOM overlays AND
 * the app shell around it (header, panel, search box, zoom buttons —
 * outside .maplibregl-map, so setCanvasOnly does not reach them; their
 * dark text otherwise reads as "canvas ink" in pixel measurements).
 * Restored by the same call with `false`.
 * @param {boolean} on
 * @returns {number} how many elements were hidden
 */
export function setCanvasOnlyDeep(on) {
  const canvas = document.querySelector(".maplibregl-canvas");
  if (!canvas) return 0;
  const SELECTOR = "[data-e2e-canvas-only-deep='1']";
  if (on) {
    const keep = new Set();
    for (let node = canvas; node; node = node.parentElement) keep.add(node);
    let hidden = 0;
    for (const element of document.querySelectorAll("body *")) {
      if (keep.has(element) || canvas.contains(element) || element.closest(SELECTOR)) continue;
      if (element.style.visibility !== "hidden") {
        element.setAttribute("data-e2e-canvas-only-deep", "1");
        element.style.visibility = "hidden";
        hidden++;
      }
    }
    return hidden;
  }
  let restored = 0;
  for (const element of document.querySelectorAll(SELECTOR)) {
    element.style.visibility = "";
    element.removeAttribute("data-e2e-canvas-only-deep");
    restored++;
  }
  return restored;
}

/**
 * Whether the contract's test hook is on the page (CONTRACTS-DETAIL §6.1:
 * `window.__urbanicaMap`, published by MapCanvas's TestHook once the map
 * has loaded).
 * @returns {boolean}
 */
export function hasMapHook() {
  return typeof window.__urbanicaMap === "object" && window.__urbanicaMap !== null;
}

/**
 * What the hook's map has painted, narrowed to a source, a source layer
 * and a kind, optionally inside a screen box. `queryRenderedFeatures`
 * returns a feature only when its rendered geometry — line, dot, pin or
 * label glyphs — meets the query, so a hit is something on screen at the
 * current zoom; a layer below its minzoom yields nothing.
 * Restored from main for the measure round's gates (the release merge
 * 10a868cc kept main's measure.e2e.ts while the round's rework had
 * dropped the hook-query family from these files).
 * @param {{source?: string, sourceLayer?: string, kind?: string, layers?: string[], box?: number[]}} input
 *   `box` is a screen rectangle in CSS px [x1, y1, x2, y2]
 * @returns {{layer: string, layerType: string, source: string, sourceLayer: string|null, properties: object}[]|null}
 */
export function renderedFeatures(input) {
  const map = window.__urbanicaMap;
  if (!map) return null;
  const options = {};
  if (input.layers) options.layers = input.layers;
  const styleLayers = new Map(map.getStyle().layers.map((layer) => [layer.id, layer]));
  const geometry = input.box
    ? [
        [input.box[0], input.box[1]],
        [input.box[2], input.box[3]],
      ]
    : undefined;
  const out = [];
  for (const feature of map.queryRenderedFeatures(geometry, options)) {
    const layer = styleLayers.get(feature.layer?.id);
    if (!layer) continue;
    if (input.source && feature.source !== input.source) continue;
    if (input.sourceLayer && feature.sourceLayer !== input.sourceLayer) continue;
    if (input.kind && feature.properties?.kind !== input.kind) continue;
    out.push({
      layer: layer.id,
      layerType: layer.type,
      source: feature.source,
      sourceLayer: feature.sourceLayer ?? null,
      properties: { ...feature.properties },
    });
  }
  return out;
}

