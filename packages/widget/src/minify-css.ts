export function minifyCss(css: string): string {
  return (
    css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s+/g, " ")
      .replace(/\s*([{};,>~])\s*/g, "$1")
      // The space before a colon is a descendant combinator: `.a :is(.b)` is not `.a:is(.b)`.
      .replace(/: /g, ":")
      .replace(/;}/g, "}")
      .trim()
  );
}
