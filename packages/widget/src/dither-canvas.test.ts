import { expect, test } from "bun:test";
import { ditherGlow, ditherLevel } from "./art";
import { toLuma } from "./dither-canvas";

test("cells fill up as the light grows", () => {
  const levels = [0, 0.1, 0.5, 1.2].map((luma) => {
    let total = 0;
    for (let cell = 0; cell < 16; cell += 1) {
      total += ditherLevel(luma, cell % 4, Math.floor(cell / 4));
    }
    return total;
  });
  expect(levels[0]).toBe(0);
  expect(levels[3]).toBe(32);
  expect(levels).toEqual([...levels].sort((a, b) => a - b));
});

test("the rings move with the phase", () => {
  expect(ditherGlow(0.9, 0.9, 0)).not.toBe(ditherGlow(0.9, 0.9, 1));
});

test("light cards draw the shadows of the cover and dark ones its lights", () => {
  const pixels = [255, 255, 255, 255, 0, 0, 0, 255];
  const [white = 0, black = 0] = toLuma(pixels, false);
  expect(white).toBeGreaterThan(black);
  const [whiteOnLight = 0, blackOnLight = 0] = toLuma(pixels, true);
  expect(blackOnLight).toBeGreaterThan(whiteOnLight);
});
