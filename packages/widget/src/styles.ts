import rawWidgetCss from "./styles.css" with { type: "text" };

const sheetCache = new WeakMap<Document, CSSStyleSheet>();

function getWidgetCss(): string {
  return rawWidgetCss;
}

function canUseAdoptedStyleSheets(shadow: ShadowRoot): boolean {
  const win = shadow.ownerDocument.defaultView;
  return (
    win !== null &&
    typeof win.CSSStyleSheet !== "undefined" &&
    typeof win.CSSStyleSheet.prototype.replaceSync === "function" &&
    Array.isArray(shadow.adoptedStyleSheets)
  );
}

export function attachStyles(shadow: ShadowRoot): void {
  const css = getWidgetCss();
  if (canUseAdoptedStyleSheets(shadow)) {
    const doc = shadow.ownerDocument;
    const win = doc.defaultView;
    if (win) {
      let sheet = sheetCache.get(doc);
      if (!sheet) {
        sheet = new win.CSSStyleSheet();
        sheet.replaceSync(css);
        sheetCache.set(doc, sheet);
      }
      if (!shadow.adoptedStyleSheets.includes(sheet)) {
        shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, sheet];
      }
      return;
    }
  }

  if (!shadow.querySelector("style[data-lc]")) {
    const style = shadow.ownerDocument.createElement("style");
    style.setAttribute("data-lc", "");
    style.textContent = css;
    shadow.appendChild(style);
  }
}
