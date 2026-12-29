# Widget Performance Measurements (`packages/widget`)

## Machine and Environment

- **OS:** Microsoft Windows 11 Pro
- **CPU:** 12th Gen Intel(R) Core(TM) i5-12450HX
- **RAM:** 15.7 GB
- **Runtime / Bundler:** Bun 1.5.0
- **Browser:** Microsoft Edge (Playwright `channel: "msedge"`, headless, CDP `Emulation.setCPUThrottlingRate({ rate: 4 })`, viewport `1280x800`)

## Commands

- Bundle & size budget check: `bun run --cwd packages/widget build`
- Unit & security tests: `bun test packages/widget`
- Lint & format check: `bunx biome check packages/widget tests/fixtures/widget-server.ts tests/fixtures/react-app.tsx`
- Real browser integration & 4x CPU perf benchmark (port `4331`): `bun packages/widget/src/verify-browser.ts`

---

## C1: Bundle Size Optimization Log (Budget: 15 KB gzip; C1 Soft Target: ≤ 8 KB gzip)

| Iteration | Hypothesis & Single Change | Before (Raw / Gzip) | After (Raw / Gzip) | Delta | Conclusion |
| --- | --- | --- | --- | --- | --- |
| **Baseline 0** | Initial C1 implementation with CSS in a TS template literal referenced in both `CSSStyleSheet.replaceSync` and `<style>` fallback. | — | 33,890 B / 8,502 B (8.30 KB) | — | Exceeded 8 KB C1 soft target. Bundle inspection showed Bun constant-folded the entire ~6 KB unminified CSS string twice. |
| **Iter 1** | Extract CSS to `packages/widget/src/styles.css`, add build-time CSS minification plugin in `build.ts`, and pass via single non-inlined getter to eliminate duplicate CSS copy. | 33,890 B / 8,502 B | 26,222 B / 8,309 B (8.11 KB) | -7,668 B raw (-22.6%) / -193 B gzip | Verified `.lc-badge` count dropped from 2 → 1. Raw parse bytes dropped sharply; kept. |
| **Iter 2** | Replace 146 unmangled `this.<privateField>` / `this.<privateMethod>` accesses on `CrafterLaunchElement` with a WeakMap-backed closure controller (`createController`) so minifier mangles internal identifiers. | 26,222 B / 8,309 B | 24,057 B / 8,125 B (7.93 KB) | -2,165 B raw (-8.3%) / -184 B gzip | Crossed below the 8 KB C1 soft target while keeping source readable and strictly encapsulated; kept. |
| **Iter 3** | Introduce a 5-line `el(tag, className, text?)` DOM factory in `render.ts` to remove 21 verbose `document.createElement` + assignment sequences. | 24,057 B / 8,125 B | 23,156 B / 8,033 B (7.84 KB) | -901 B raw (-3.7%) / -92 B gzip | Simpler `render.ts` and smaller output; kept. |
| **Iter 4 + Core Q1 update** | Quipu simplified `selectCards` (`changesAt` refactor) + Chaski replaced `Intl.DateTimeFormat` with local calendar lookup tables + aligned `PLACEMENT_KEY_PATTERN` and strict security validation (`security.ts`). | 23,156 B / 8,033 B | **21,432 B / 7,656 B (7.48 KB)** | -1,724 B raw / -377 B gzip | **49.8% of 15 KB budget**, leaving ~7.5 KB gzip headroom for C2–C4. |

---

## C1: Main-Thread Execution & CLS (Edge + CDP 4x CPU Throttling)

### Iteration A: Floating Format CLS (`0.0033` → `0`)

- **Before:** Late-loaded `<script type="module" async src="/v1.js">` on `cls-floating.html` produced **CLS = `0.003305`**.
- **Hypothesis:** `:host { display: block; contain: layout style; }` applied as soon as `<crafter-launch>` upgraded, creating a block box between two sibling `.block` elements (`margin: 16px 0`) and breaking CSS margin collapsing (shifting sibling blocks by 16 px).
- **Change:** Default `:host { display: contents; }` (transparent to document flow while loading and in `floating` format) and apply `display: block; contain: layout style;` only for inline formats (`:host([data-format="vertical"|"horizontal"|"bar"])`).
- **After:** Late-loaded floating **CLS = `0`** (median of 3 runs, budget: `0`).
- **Conclusion:** Confirmed and kept. Floating card causes zero layout shift even when the script arrives after first paint.

### Iteration B: 4x CPU Long Task Elimination (`122–194 ms` → `0 ms`)

- **Before:** On a settled page under CDP 4x CPU throttling, importing `v1.js` and rendering the card triggered **1 long task per run (`194 ms`, `122 ms`, `170 ms`)** — failing the `< 50 ms` budget.
- **Hypothesis & micro-profile:** Direct micro-benchmarking in Edge at 4x CPU measured:
  - `new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short" })`: **`77.0 ms`** (cold ICU initialization on main thread)
  - `formatter.format(...)`: `0.3 ms`
  - `new CSSStyleSheet(); replaceSync(...)`: `0.6 ms`
  Even lazy-instantiating `Intl.DateTimeFormat` still fired during first render whenever `next` or `teaser` was > 1 calendar day away.
- **Change:** Replaced `Intl.DateTimeFormat` with compact local-timezone weekday/month lookup tables for our two supported locales (`es` and `en`) using `Date#getDay()`, `Date#getDate()`, and `Date#getMonth()`.
- **After (median of 3 runs @ 4x CPU):**
  - `cls-floating.html`: **0 long tasks (`maxLongTaskMs = 0 ms`)**, **CLS = `0`**
  - `cls-inline-reserved.html`: **0 long tasks (`maxLongTaskMs = 0 ms`)**, **CLS = `0.0071`**
  - `cls-inline-unreserved.html`: **0 long tasks (`maxLongTaskMs = 0 ms`)**, **CLS = `0.0916`**
- **Conclusion:** Removing cold ICU initialization eliminated main-thread long tasks completely under 4x CPU slowdown while preserving local-timezone calendar day formatting (`"El sáb 6 feb en Product Hunt"`, `"Sáb 7 feb: openhero"`, `"Sat, Feb 6 on Product Hunt"`).

---

## C1 Final Budget Summary

| Metric | Budget | Measured (Edge @ 4x CPU, median of 3 runs) | Status |
| --- | --- | --- | --- |
| Bundle size (`public/v1.js`) | ≤ 15 KB gzip (C1 soft ≤ 8 KB) | **7.48 KB gzip** (7,656 B; 21,432 B raw) | Pass (49.8% of budget) |
| Network requests (`floating`, `showCover: false`, `dark`) | 1 script + 1 JSON + visible images | **4 requests**: `/v1.js`, 1 JSON, `logo.svg`, `icon-dark.svg` (0 hidden images) | Pass |
| Longest main-thread task (4x CPU) | < 50 ms | **0 ms** (0 long tasks) | Pass |
| CLS — `floating` | 0 | **0** | Pass |
| CLS — inline with reserved `min-height: 365px` | < 0.1 | **0.0071** | Pass |
| CLS — inline without height reservation (honest baseline) | Report real value | **0.0916** (increases if content below is larger; host `min-height` reservation will be documented in `docs/embedding.md`) | Documented |

---

## C1 Fixes + C2 (Carousel) Measurements

### Changes Measured

- Added C1 fixes: separated `hideCard()` from `clearTransitionTimer()` so future `teaserAt` and post-dismiss launch transitions fire reliably; added 30-minute jittered background refresh paused when `document.hidden === true` and preserving current card on transient refresh error.
- Added C2 carousel (`packages/widget/src/carousel.ts`, dots UI, keyboard `ArrowRight`/`ArrowLeft`/`Home`/`End`, hover & focus pause on host, `prefers-reduced-motion: reduce` support) reusing the single shared 1-second clock (zero additional timers).

### Results (Before C2 → After C1 Fixes + C2)

| Metric | Budget | Before (C1) | After (C1 Fixes + C2) | Delta | Status |
| --- | --- | --- | --- | --- | --- |
| Bundle size (`public/v1.js`) | ≤ 15 KB gzip | 21,432 B raw / 7,656 B gzip (7.48 KB) | **25,599 B raw / 8,937 B gzip (8.73 KB)** | +4,167 B raw / +1,281 B gzip | Pass (58.2% of budget; 6.27 KB headroom left) |
| Longest main-thread task (Edge @ 4x CPU, median 3 runs) | < 50 ms | 0 ms | **0 ms** (0 long tasks) | 0 ms | Pass |
| CLS — `floating` (4x CPU) | 0 | 0 | **0** | 0 | Pass |
| CLS — inline reserved `min-height: 365px` (4x CPU) | < 0.1 | 0.0071 | **0.0071** | 0 | Pass |
| CLS — inline unreserved (4x CPU) | Report real value | 0.0916 | **0.0916** | 0 | Documented |
| Extra timers added for carousel | 0 (shared clock) | 0 | **0** (reuses `clock.ts`, paused offscreen/hidden/hover/focus/reduced-motion) | 0 | Pass |

---

## C3 (7 Themes, Ornaments, Agenda & Cross-Origin) Measurements

### Changes Measured

- Added all 7 themes (`mono`, `aurora`, `glass`, `blueprint`, `pixel`, `andes`, `holo`) in dark & light modes from a single `THEME_PALETTES` source of truth verified mathematically at ≥ 4.5:1 AA contrast (`themes.test.ts`).
- Added all 3 ornament axes (`backdrop`: `none`/`grid`/`dots`/`noise`, `borderEffect`: `hairline`/`beam`/`gradient`, `cursorEffect`: `none`/`spotlight`/`tilt`) with strict single-active-animation guard (`resolveActiveAnimation`: `cursor` > `beam` > `live` > `none`), animating only `transform` and `opacity`, paused offscreen, when `document.hidden`, and under `prefers-reduced-motion: reduce`.
- Pointer effects (`tilt`/`spotlight`/`holo`) cache `getBoundingClientRect()` on `pointerenter` (zero layout reads inside `pointermove`) and coalesce updates into a single `requestAnimationFrame`.
- Added `agenda` format showing chronological upcoming/active launches with big date blocks, logos/monograms, phase pills, and highlighted active launch.
- Upgraded fixture harness to two distinct origins/ports (`http://localhost:4331` host page loading `<script type="module">` and JSON cross-origin from `http://localhost:<ephemeral>`).

### Results (Before C3 → After C3)

| Metric | Budget | Before (C2) | After (C3) | Delta | Status |
| --- | --- | --- | --- | --- | --- |
| Bundle size (`public/v1.js`) | ≤ 15 KB gzip | 25,599 B raw / 8,937 B gzip (8.73 KB) | **38,965 B raw / 12,297 B gzip (12.01 KB)** | +13,366 B raw / +3,360 B gzip | Pass (80.1% of budget; ~3.0 KB headroom left for C4) |
| Longest main-thread task (Edge cross-origin @ 4x CPU, median 3 runs) | < 50 ms | 0 ms | **0 ms** (0 long tasks) | 0 ms | Pass |
| CLS — `floating` (4x CPU, cross-origin) | 0 | 0 | **0** | 0 | Pass |
| CLS — inline reserved `min-height: 365px` (4x CPU, cross-origin) | < 0.1 | 0.0071 | **0.0060** | -0.0011 | Pass |
| CLS — inline unreserved (4x CPU, cross-origin) | Report real value | 0.0916 | **0.0900** | -0.0016 | Documented |

---

## C4 (Sampled Impressions, Agenda Monogram Tint & Embedding Guide) Measurements

### Changes Measured

- Added `packages/widget/src/tracking.ts`: samples 10% of visitors up front (so 90% pay zero extra `IntersectionObserver` or timer cost), observes `.lc-card` at `threshold: [0, 0.5]`, requires continuous ≥ 50% visibility with `!document.hidden` for `1000 ms`, fires at most once per page load per placement, and disconnects immediately after firing or on `disconnectedCallback`.
- **Cross-origin CORS finding (Edge):** `navigator.sendBeacon(url, new Blob([json], { type: "application/json" }))` hardcodes `credentials: "include"` per the W3C Beacon spec, which Chromium/Edge rejects cross-origin against `Access-Control-Allow-Origin: *` on preflighted `application/json`. Switched primary delivery to `fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true, credentials: "omit" })` (with `sendBeacon` fallback only when `fetch` is absent), verified in Edge cross-origin with HTTP `204` and zero console/CORS errors.
- Matched `.lc-ag-mono` accent tinting to `.lc-mono` (per-launch `--lc-row-accent` mixed 28% with `--lc-bg`) and verified ≥ 4.5:1 AA contrast across all 7 themes × dark/light × extreme accents (`#ffffff`, `#000000`, `#ffc107`).
- Added English integration & CSP guide in `docs/embedding.md`.

### Final Results (Before C4 → Final Widget C1–C4)

| Metric | Budget | Before (C3) | Final (C1–C4) | Delta | Status |
| --- | --- | --- | --- | --- | --- |
| Bundle size (`public/v1.js`) | ≤ 15 KB gzip | 38,965 B raw / 12,297 B gzip (12.01 KB) | **41,368 B raw / 12,997 B gzip (12.69 KB)** | +2,403 B raw / +700 B gzip | Pass (**84.6%** of 15 KB budget) |
| Network requests on initial load (`floating`, `showCover: false`, `dark`) | 1 script + 1 JSON + visible images | 4 requests | **4 requests** (90% never POST `/api/v1/events`; 10% POST once after 1s ≥ 50% visible) | 0 initial | Pass |
| Longest main-thread task (Edge cross-origin @ 4x CPU, median 3 runs) | < 50 ms | 0 ms | **0 ms** (0 long tasks) | 0 ms | Pass |
| CLS — `floating` (4x CPU, cross-origin) | 0 | 0 | **0** | 0 | Pass |
| CLS — inline reserved `min-height: 365px` (4x CPU, cross-origin) | < 0.1 | 0.0060 | **0.0060** | 0 | Pass |
| CLS — inline unreserved (4x CPU, cross-origin) | Report real value | 0.0900 | **0.0900** | 0 | Documented |



