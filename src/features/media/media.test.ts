import { expect, test } from "bun:test";
import { frameLogo } from "./media";

/** A 10x10 image with one filled block. */
const block = (from: number, to: number, value: number, step = 1) =>
  new Uint8Array(
    Array.from({ length: 100 }, (_, index) => {
      const x = index % 10;
      const y = Math.floor(index / 10);
      const inside = x >= from && x < to && y >= from && y < to;
      return inside && x % step === 0
        ? [value, value, value, 255]
        : [0, 0, 0, 0];
    }).flat(),
  );

test("app icons lose their empty margin and get no tile", () => {
  expect(frameLogo(block(0, 10, 20))).toEqual({ zoom: 1, x: 0.5, y: 0.5 });
  expect(frameLogo(block(1, 9, 20))).toEqual({ zoom: 1.25, x: 0.5, y: 0.5 });
});

test("loose shapes get a tile that contrasts with them", () => {
  expect(frameLogo(block(0, 10, 10, 3))?.tile).toBe("#fafafa");
  expect(frameLogo(block(0, 10, 250, 3))?.tile).toBe("#111113");
});
