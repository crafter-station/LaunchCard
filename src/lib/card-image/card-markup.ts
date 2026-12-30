import type {
  Locale,
  PlacementPayload,
  ResolvedLaunch,
} from "@launch-card/core";
import { selectCards } from "@launch-card/core";
import { renderAgenda, renderCard } from "@launch-card/widget/render";
import { widgetCss } from "@launch-card/widget/styles";
import { resolveActiveAnimation } from "@launch-card/widget/themes";
import { parseHTML } from "linkedom/worker";

/** An image cannot be closed, and its shadow would be cut at the edges. */
const IMAGE_CSS = `
.lc-close { display: none !important; }
.lc-shell { box-shadow: none !important; }
.lc-countdown { grid-template-columns: repeat(3, 1fr) !important; }
.lc-root[data-format="bar"] .lc-countdown { grid-template-columns: repeat(3, 42px) !important; }
`;

export const cardImageCss =
  widgetCss
    .replaceAll("ui-monospace", '"Geist Mono"')
    .replaceAll("ui-sans-serif", '"Geist"') + IMAGE_CSS;

/** The widget draws on the global document, which only exists here during this synchronous call. */
function withDocument<T>(draw: () => T): T {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: parseHTML("<!doctype html><html><body></body></html>").document,
  });
  try {
    return draw();
  } finally {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  }
}

/** Same markup as the embedded card, so the image always matches it. */
export function cardMarkup(options: {
  payload: PlacementPayload;
  resolved: ResolvedLaunch;
  locale: Locale;
  now: number;
  allowLocalhostHttp: boolean;
}): string | null {
  const { payload, resolved, locale, now, allowLocalhostHttp } = options;
  const { style } = payload;
  const controller = new AbortController();
  const selection = selectCards(payload, now);
  const shared = {
    // A floating card is a vertical one fixed to a corner of the page.
    payload: {
      ...payload,
      style: {
        ...style,
        format: style.format === "floating" ? "vertical" : style.format,
      },
    } satisfies PlacementPayload,
    locale,
    now,
    allowLocalhostHttp,
    activeAnim: resolveActiveAnimation({
      theme: style.theme,
      borderEffect: style.borderEffect,
      cursorEffect: style.cursorEffect,
      phase: resolved.phase,
      reducedMotion: true,
      visible: true,
    }),
    signal: controller.signal,
  };

  try {
    return withDocument(() => {
      const rendered =
        style.format === "agenda"
          ? renderAgenda({ ...shared, selection })
          : renderCard({
              ...shared,
              resolved,
              next:
                selection.next?.id === resolved.launch.id
                  ? null
                  : selection.next,
              onDismiss: () => {},
            });
      // Seconds would always be wrong in an image that is cached for a minute.
      rendered?.countdownEl?.lastElementChild?.remove();
      return rendered?.root.outerHTML ?? null;
    });
  } finally {
    controller.abort();
  }
}
