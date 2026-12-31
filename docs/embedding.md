# Embedding Launch Card

Launch Card lets you add a single snippet to your website, README, or desktop app to automatically showcase active and upcoming Crafter Station Product Hunt launches. Once installed, you never need to edit your site again—products and schedules come from Crafter Signals, and the Core team manages formats and themes in the Launch Card panel.

---

## 1. Web Component (Recommended for Websites)

Paste the script and custom element once anywhere in your HTML. Replace `YOUR_PLACEMENT_KEY` with the 16-character alphanumeric placement key provided by the Core team.

```html
<script type="module" async src="https://launchcard.crafter.run/v1.js"></script>
<crafter-launch placement="YOUR_PLACEMENT_KEY"></crafter-launch>
```

### Attributes

| Attribute | Required | Values | Description |
| --- | --- | --- | --- |
| `placement` | Yes | 16 alphanumeric chars (`[A-Za-z0-9]{16}`) | Public key identifying your placement configuration. |
| `lang` | No | `es` \| `en` | Forces the card language. When omitted, locale resolves in order: `lang` attribute → placement default → `<html lang>` → `navigator.language` → `en`. |

### Avoiding Layout Shift (CLS)

- **`floating` format:** Automatically renders with `position: fixed` and `:host { display: contents }`, producing **0 CLS** even when the script arrives after first paint.
- **Inline formats (`vertical`, `horizontal`, `bar`, `agenda`):** The card hides itself outside the announcement dates, so do not reserve a fixed height: it would leave a gap. Place it where its arrival does not push the main content, and add spacing only while it is visible:

```html
<div class="launch-slot">
  <crafter-launch placement="YOUR_PLACEMENT_KEY"></crafter-launch>
</div>
<style>
  .launch-slot { width: 100%; max-width: 360px; }
  .launch-slot:has(crafter-launch[data-format]) { margin-top: 32px; }
</style>
```

Sizes to plan for:

| Format | Ideal width | Height |
| --- | --- | --- |
| `vertical` | 320–380 px | up to 540 px |
| `horizontal` | 560–760 px | up to 345 px (stacks on phones, up to 440 px) |
| `bar` | full width | 60–135 px (up to 275 px on phones) |
| `agenda` | 320–480 px | about 355 px with three launches |

### Let a coding agent do it

The **AI** button in the panel copies a short prompt that points to these instructions, always up to date with the format of the card:

- Website: `https://launchcard.crafter.run/agents/YOUR_PLACEMENT_KEY/web.md`
- README: `https://launchcard.crafter.run/agents/YOUR_PLACEMENT_KEY/readme.md`

---

## 2. Framework Examples

### React / Next.js

Load the module script once in your root layout (`<head>`), then render `<crafter-launch>` in any component.

```tsx
// app/layout.tsx (or index.html)
<script type="module" async src="https://launchcard.crafter.run/v1.js" />
```

```tsx
// components/LaunchBanner.tsx
export function LaunchBanner() {
  return (
    <div style={{ width: "100%", maxWidth: 360 }}>
      <crafter-launch placement="YOUR_PLACEMENT_KEY" suppressHydrationWarning />
    </div>
  );
}
```

For TypeScript projects, declare the custom element once in a `.d.ts` file:

```ts
// src/types/launch-card.d.ts
import type { DetailedHTMLProps, HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "crafter-launch": DetailedHTMLProps<
        HTMLAttributes<HTMLElement> & {
          placement: string;
          lang?: "es" | "en";
        },
        HTMLElement
      >;
    }
  }
}
```

### Astro

```astro
---
// src/layouts/Layout.astro
---
<head>
  <script type="module" async src="https://launchcard.crafter.run/v1.js"></script>
</head>

<div style="width: 100%; max-width: 360px;">
  <crafter-launch placement="YOUR_PLACEMENT_KEY" lang="es"></crafter-launch>
</div>
```

### Vue 3

```html
<!-- index.html -->
<script type="module" async src="https://launchcard.crafter.run/v1.js"></script>
```

```vue
<template>
  <div style="width: 100%; max-width: 360px">
    <crafter-launch placement="YOUR_PLACEMENT_KEY" lang="en" />
  </div>
</template>
```

Configure Vue's compiler so it treats `crafter-launch` as a native custom element (`isCustomElement: (tag) => tag === "crafter-launch"`).

---

## 3. GitHub README, Email, and No-JS Pages (PNG)

Use the static PNG endpoint wrapped in the `/go/` redirect link. PNG is used instead of SVG because email clients and strict sanitizers block SVG.

```html
<a href="https://launchcard.crafter.run/go/YOUR_PLACEMENT_KEY">
  <img
    src="https://launchcard.crafter.run/card/YOUR_PLACEMENT_KEY.png?lang=en"
    width="360"
    alt="Upcoming launch by Crafter Station"
  />
</a>
```

The image shows the current launch, or the next one when none is active. Without launches, it shows a neutral card and the link opens crafter.run.

| Query | Applies to | Effect |
| --- | --- | --- |
| `lang=es` or `lang=en` | Image | Forces the language. |
| `phase=teaser` | Image and link | Puts the product being announced ahead of any that is live or launched. Without one, the latest launch stays until its recap ends. Add it to both addresses so the link opens the product in the image. |

Note: GitHub proxies README images through Camo with its own cache TTL, so schedule updates may take a few minutes to refresh on GitHub.

---

## 4. Desktop and Native Apps (JSON API)

For Tauri, Electron, or native desktop apps (such as Muelle), **do not load remote scripts into privileged windows**. Fetch the public JSON endpoint directly and render the card with your native UI, opening `launch.href` in the user's system browser:

```http
GET https://launchcard.crafter.run/api/v1/placements/YOUR_PLACEMENT_KEY
```

- Open CORS (`Access-Control-Allow-Origin: *`), no cookies or credentials.
- Cached for 60 s at the CDN (`stale-while-revalidate`).
- All timestamps (`teaserAt`, `launchAt`, `liveUntil`, `recapUntil`) are UTC epoch milliseconds. Re-fetch periodically (for example every 30 minutes) if the app stays open for days.

---

## 5. Content Security Policy (CSP)

If your website enforces a strict `Content-Security-Policy` header, add the following directives so the script, placement JSON, impression beacon, and images can load:

| Directive | Value to Allow | Purpose |
| --- | --- | --- |
| `script-src` | `https://launchcard.crafter.run` | Loads `/v1.js` as a cross-origin ES module (`Access-Control-Allow-Origin: *`). |
| `connect-src` | `https://launchcard.crafter.run` | Fetches `/api/v1/placements/:key` and sends sampled impressions to `/api/v1/events`. |
| `img-src` | `https://launchcard.crafter.run` `https://images.lumacdn.com` `https://*.public.blob.vercel-storage.com` | Loads brand icons, product logos and covers. Covers usually come from Luma, and images uploaded to Signals from Vercel Blob. |
| `font-src` | `https://launchcard.crafter.run` | Only for the Crafter theme. If blocked, the card uses system fonts. |

### Example CSP Header

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' https://launchcard.crafter.run;
  connect-src 'self' https://launchcard.crafter.run;
  img-src 'self' https://launchcard.crafter.run https://images.lumacdn.com https://*.public.blob.vercel-storage.com;
  font-src 'self' https://launchcard.crafter.run;
  style-src 'self';
```

- **No `unsafe-eval` or `unsafe-inline` scripts** are ever required.
- **Styles:** The widget injects its Shadow DOM stylesheet via constructable `CSSStyleSheet` (`adoptedStyleSheets`) in modern browsers (no inline `<style>` tag needed), falling back to a `<style>` node only in older runtimes.

---

## 6. Reliability, Privacy, and Performance

- **Fail-closed:** If Launch Card is unreachable, returns a non-200 response, or serves an invalid payload, `<crafter-launch>` stays hidden with zero uncaught errors and never impacts the host page.
- **Idempotent:** Loading `/v1.js` more than once does not throw. Removing `<crafter-launch>` cleans up all timers, observers, and event listeners.
- **Shadow DOM isolation:** Host CSS cannot leak into the card, and card CSS cannot leak into the host page.
- **Privacy:** Zero cookies, zero IP storage, zero visitor identifiers, `credentials: "omit"` on all requests, and `referrerpolicy="no-referrer"` on images. Impressions are sampled at 10% and only counted after at least 50% of the card has been continuously visible for 1 second (at most once per page load).
- **Accessibility:** Full keyboard navigation for carousels (`ArrowLeft`, `ArrowRight`, `Home`, `End`), ≥ 4.5:1 AA contrast across every theme in light and dark modes, and full respect for `prefers-reduced-motion`.
