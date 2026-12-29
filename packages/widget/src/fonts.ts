import type { CardTheme } from "@launch-card/core";

const CRAFTER_FACES = [
  { family: "Crafter Sans", weight: "500", file: "crafter-sans-500" },
  { family: "Crafter Sans Text", weight: "400", file: "crafter-sans-text-400" },
  { family: "Crafter Sans Text", weight: "600", file: "crafter-sans-text-600" },
];

const loaded = new WeakSet<Document>();

/** Shadow roots ignore @font-face, so faces are registered on the document. */
export function loadThemeFonts(
  doc: Document,
  theme: CardTheme,
  origin: string,
): void {
  if (theme !== "crafter" || loaded.has(doc)) return;
  if (typeof FontFace === "undefined" || !doc.fonts) return;
  loaded.add(doc);
  for (const { family, weight, file } of CRAFTER_FACES) {
    new FontFace(family, `url("${origin}/fonts/${file}.woff2")`, { weight })
      .load()
      .then(
        (face) => doc.fonts.add(face),
        () => {},
      );
  }
}
