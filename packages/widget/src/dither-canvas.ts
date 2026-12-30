import { ditherColors, ditherGlow, ditherLevel } from "./art";

const CELL = 6;
const SPEED = (108 / 50) * 1.15;

/** Luminance per cell from RGBA pixels; light cards highlight shadows, dark ones highlights. */
export function toLuma(pixels: ArrayLike<number>, light: boolean): number[] {
  const out: number[] = [];
  for (let p = 0; p + 3 < pixels.length; p += 4) {
    const raw =
      (0.2126 * (pixels[p] ?? 0) +
        0.7152 * (pixels[p + 1] ?? 0) +
        0.0722 * (pixels[p + 2] ?? 0)) /
      255;
    const oriented = light ? 1 - raw : raw;
    const contrasted = (oriented - 0.03 - 0.5) * 1.15 + 0.5;
    out.push(Math.max(0, Math.min(1, contrasted)));
  }
  return out;
}

function sampleCover(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  light: boolean,
): number[] | null {
  try {
    const off = document.createElement("canvas");
    off.width = cols;
    off.height = rows;
    const octx = off.getContext("2d");
    if (!octx) return null;
    const nw = img.width;
    const nh = img.height || 1;
    const ratio = cols / rows;
    const sw = nw / nh > ratio ? nh * ratio : nw;
    const sh = nw / nh > ratio ? nh : nw / ratio;
    octx.drawImage(img, (nw - sw) / 2, (nh - sh) / 2, sw, sh, 0, 0, cols, rows);
    const base = toLuma(octx.getImageData(0, 0, cols, rows).data, light);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const cur = base[i] ?? 0;
        const rx = base[r * cols + Math.min(cols - 1, c + 1)] ?? cur;
        const dy = base[Math.min(rows - 1, r + 1) * cols + c] ?? cur;
        base[i] = Math.min(1, cur + Math.hypot(rx - cur, dy - cur) * 0.4);
      }
    }
    return base;
  } catch {
    return null;
  }
}

export interface DitherCanvasOptions {
  root: HTMLElement;
  accent: string;
  light: boolean;
  coverUrl: string | null;
  signal: AbortSignal;
}

export function createDitherCanvas({
  root,
  accent,
  light,
  coverUrl,
  signal,
}: DitherCanvasOptions): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.className = "lc-dither";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const w = 360;
  const h = 240;
  const cols = w / CELL;
  const rows = h / CELL;
  canvas.width = w;
  canvas.height = h;

  const [bg = "#09090b", gray = "#5c5c63", main = accent] = ditherColors(
    accent,
    light,
  );
  let coverField: number[] | null = null;
  let raf = 0;
  let last = 0;
  let phase = 0;

  const draw = (t: number): void => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    let active = "";
    for (let r = 0; r < rows; r += 1) {
      const ny = r / rows;
      const y = r * CELL;
      for (let c = 0; c < cols; c += 1) {
        const nx = c / cols;
        const luma = coverField
          ? (coverField[r * cols + c] ?? 0) +
            Math.sin(
              Math.hypot((nx - 0.52) * 1.1, (ny - 0.34) * 1.25) * 24 - t,
            ) *
              0.1
          : ditherGlow(nx, ny, t);
        const level = ditherLevel(luma, c, r);
        if (!level) continue;
        const color = level === 2 ? main : gray;
        if (color !== active) {
          active = color;
          ctx.fillStyle = color;
        }
        ctx.fillRect(c * CELL, y, CELL, CELL);
      }
    }
  };

  if (coverUrl) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.addEventListener(
      "load",
      () => {
        if (signal.aborted) return;
        const sampled = sampleCover(img, cols, rows, light);
        if (sampled) {
          coverField = sampled;
          draw(phase);
        }
      },
      { once: true, signal },
    );
    img.src = coverUrl;
  }

  const running = (): boolean =>
    !signal.aborted && !document.hidden && root.dataset.anim === "ripple";

  const stop = (): void => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const step = (ts: number): void => {
    raf = 0;
    if (!running()) return;
    if (!last || ts - last >= 50) {
      if (last) phase += ((ts - last) / 1000) * SPEED;
      last = ts;
      draw(phase);
    }
    raf = requestAnimationFrame(step);
  };

  const sync = (): void => {
    if (!running()) {
      stop();
      return;
    }
    if (!raf && typeof requestAnimationFrame === "function") {
      last = 0;
      raf = requestAnimationFrame(step);
    }
  };

  draw(0);
  sync();

  const obs =
    typeof MutationObserver !== "undefined" ? new MutationObserver(sync) : null;
  obs?.observe(root, { attributes: true, attributeFilter: ["data-anim"] });
  document.addEventListener("visibilitychange", sync, {
    passive: true,
    signal,
  });
  signal.addEventListener(
    "abort",
    () => {
      stop();
      obs?.disconnect();
    },
    { once: true },
  );

  return canvas;
}
