import { expect, test } from "bun:test";
import { minifyCss } from "./minify-css";
import rawCss from "./styles.css" with { type: "text" };

test("keeps the space that separates a pseudo-class from its ancestor", () => {
  expect(minifyCss(".a :is(.b, .c) {\n  color: red;\n}")).toBe(
    ".a :is(.b,.c){color:red}",
  );
  expect(minifyCss(".a:hover > .b { top: 0; }")).toBe(".a:hover>.b{top:0}");
});

test("no descendant pseudo-class of the widget is lost", () => {
  const count = (css: string) => css.match(/[\w\])] :[a-z]/g)?.length ?? 0;
  const source = rawCss.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  expect(count(source)).toBeGreaterThan(0);
  expect(count(minifyCss(rawCss))).toBe(count(source));
});
