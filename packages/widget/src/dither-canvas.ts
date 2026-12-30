import { ditherColors, ditherGlow, ditherLevel } from "./art";

const CELL = 6;
const COLUMNS = 60;
const ROWS = 40;
const FRAME_MS = 50;
const PHASE_STEP = 0.1242;

/** Light of each cell of the cover. Light cards draw the shadows instead. */
export function toLuma(pixels: ArrayLike<number>, light: boolean) {
  return Array.from({ length: pixels.length / 4 }, (_, cell) => {
    const at = cell * 4;
    const luma =
      (0.2126 * (pixels[at] ?? 0) +
        0.7152 * (pixels[at + 1] ?? 0) +
        0.0722 * (pixels[at + 2] ?? 0)) /
      255;
    const contrasted = ((light ? 1 - luma : luma) - 0.53) * 1.15 + 0.5;
    return Math.max(0, Math.min(1, contrasted));
  });
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext?.("2d")] as const;
}

/** The cover cropped to the grid, with its edges lifted so shapes stay readable. */
function readCover(image: HTMLImageElement, light: boolean) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const [, context] = createCanvas(COLUMNS, ROWS);
  if (!context) return null;
  const cropWidth = Math.min(width, (height * COLUMNS) / ROWS);
  const cropHeight = (cropWidth * ROWS) / COLUMNS;
  context.drawImage(
    image,
    (width - cropWidth) / 2,
    (height - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    COLUMNS,
    ROWS,
  );
  const luma = toLuma(context.getImageData(0, 0, COLUMNS, ROWS).data, light);
  return luma.map((value, cell) => {
    const right = (cell + 1) % COLUMNS ? luma[cell + 1] : value;
    const below = luma[cell + COLUMNS];
    return Math.min(
      1,
      value +
        Math.hypot((right ?? value) - value, (below ?? value) - value) * 0.4,
    );
  });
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
  const [canvas, context] = createCanvas(COLUMNS * CELL, ROWS * CELL);
  if (!context) return null;
  canvas.className = "lc-dither";
  canvas.setAttribute("aria-hidden", "true");
  const colors = ditherColors(accent, light);
  let cover: number[] | null = null;
  let phase = 0;

  function draw() {
    for (let cell = 0; cell < COLUMNS * ROWS; cell += 1) {
      const column = cell % COLUMNS;
      const row = (cell - column) / COLUMNS;
      const x = column / COLUMNS;
      const y = row / ROWS;
      const luma = cover
        ? (cover[cell] ?? 0) +
          Math.sin(
            Math.hypot((x - 0.52) * 1.1, (y - 0.34) * 1.25) * 24 - phase,
          ) *
            0.1
        : ditherGlow(x, y, phase);
      if (context) {
        context.fillStyle = colors[ditherLevel(luma, column, row)] ?? "";
        context.fillRect(column * CELL, row * CELL, CELL, CELL);
      }
    }
  }

  draw();
  const timer = setInterval(() => {
    if (root.dataset.anim !== "ripple" || document.hidden) return;
    phase += PHASE_STEP;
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
