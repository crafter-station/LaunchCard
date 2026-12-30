import { ditherColors, ditherGlow, ditherLevel } from "./art";

const SIDE = 96;
const FRAME_MS = 50;

/** Light of each cell of the cover, cropped to a square. Light cards draw the shadows instead. */
export function toLuma(pixels: ArrayLike<number>, light: boolean) {
  return Float32Array.from({ length: pixels.length / 4 }, (_, cell) => {
    const at = cell * 4;
    const luma =
      (0.2126 * (pixels[at] ?? 0) +
        0.7152 * (pixels[at + 1] ?? 0) +
        0.0722 * (pixels[at + 2] ?? 0)) /
      255;
    return ((light ? 1 - luma : luma) - 0.5) * 1.3 + 0.45;
  });
}

/** Canvas pixels are stored as alpha, blue, green, red. */
function toPixel(hex: string) {
  const rgb = Number.parseInt(hex.slice(1), 16);
  return (
    (0xff000000 | ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0
  );
}

function readCover(image: HTMLImageElement, light: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = SIDE;
  canvas.height = SIDE;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const { naturalWidth: width, naturalHeight: height } = image;
  const crop = Math.min(width, height);
  context.drawImage(
    image,
    (width - crop) / 2,
    (height - crop) / 2,
    crop,
    crop,
    0,
    0,
    SIDE,
    SIDE,
  );
  return toLuma(context.getImageData(0, 0, SIDE, SIDE).data, light);
}

/** Moving version of the dither art. It turns the cover, if any, into the same cells. */
export function createDitherCanvas(options: {
  root: HTMLElement;
  accent: string;
  light: boolean;
  coverUrl: string | null;
  signal: AbortSignal;
}): HTMLCanvasElement | null {
  const { root, accent, light, coverUrl, signal } = options;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext?.("2d");
  if (!context) return null;
  canvas.className = "lc-dither";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = SIDE;
  canvas.height = SIDE;
  const colors = ditherColors(accent, light).map(toPixel);
  let cover: Float32Array | null = null;
  let phase = 0;

  const frame = context.createImageData(SIDE, SIDE);
  const pixels = new Uint32Array(frame.data.buffer);

  function draw() {
    for (let cell = 0; cell < pixels.length; cell += 1) {
      const column = cell % SIDE;
      const row = (cell - column) / SIDE;
      const luma = cover
        ? (cover[cell] ?? 0) + Math.sin((column + row) / 7 - phase) * 0.06
        : ditherGlow(column / SIDE, row / SIDE, phase);
      pixels[cell] = colors[ditherLevel(luma, column, row)] ?? 0;
    }
    context?.putImageData(frame, 0, 0);
  }

  draw();
  const timer = setInterval(() => {
    if (root.dataset.anim !== "ripple" || document.hidden) return;
    phase += 0.12;
    draw();
  }, FRAME_MS);
  signal.addEventListener("abort", () => clearInterval(timer), { once: true });

  if (coverUrl) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.addEventListener(
      "load",
      () => {
        cover = readCover(image, light);
        draw();
      },
      { once: true, signal },
    );
    image.src = coverUrl;
  }
  return canvas;
}
