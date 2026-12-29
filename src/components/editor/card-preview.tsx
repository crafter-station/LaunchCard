import {
  type LaunchPhase,
  type Locale,
  type PlacementPayload,
  selectCards,
} from "@launch-card/core";
import { updateCountdown } from "@launch-card/widget/countdown";
import { loadThemeFonts } from "@launch-card/widget/fonts";
import { renderAgenda, renderCard } from "@launch-card/widget/render";
import { attachStyles } from "@launch-card/widget/styles";
import { resolveActiveAnimation } from "@launch-card/widget/themes";
import { cn } from "cn";
import { useEffect, useRef } from "react";

const HOUR_MS = 3_600_000;

function momentFor(phase: LaunchPhase, payload: PlacementPayload) {
  const launch = payload.launches[0];
  if (!launch) return Date.now();
  if (phase === "live") return launch.launchAt + HOUR_MS;
  if (phase === "recap") return launch.liveUntil + HOUR_MS;
  return launch.launchAt - 27 * HOUR_MS;
}

export function CardPreview({
  payload,
  phase,
  locale,
}: {
  payload: PlacementPayload;
  phase: LaunchPhase;
  locale: Locale;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const launch = payload.launches[0];
    if (!host || !launch) return;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    attachStyles(shadow);

    const controller = new AbortController();
    const { signal } = controller;
    const start = momentFor(phase, payload);
    const { format, theme, borderEffect, cursorEffect } = payload.style;
    loadThemeFonts(document, theme, location.origin);
    const shared = {
      payload,
      locale,
      now: start,
      allowLocalhostHttp: true,
      activeAnim: resolveActiveAnimation({
        theme,
        borderEffect,
        cursorEffect,
        phase,
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        visible: true,
      }),
      signal,
    };
    const rendered =
      format === "agenda"
        ? renderAgenda({ ...shared, selection: selectCards(payload, start) })
        : renderCard({
            ...shared,
            resolved: { launch, phase },
            next: payload.launches[1] ?? null,
            onDismiss: () => {},
          });
    if (!rendered) return;

    host.dataset.format = format;
    if (format === "floating") {
      // On a real site it is fixed to a corner, which would crop it in this box.
      Object.assign(rendered.root.style, {
        position: "static",
        margin: "0 auto",
      });
    }
    shadow.append(rendered.root);
    shadow.addEventListener("click", (event) => event.preventDefault(), {
      signal,
    });

    const openedAt = Date.now();
    const { countdownEl } = rendered;
    const timer = countdownEl
      ? setInterval(() => {
          updateCountdown(
            countdownEl,
            launch.launchAt,
            start + Date.now() - openedAt,
          );
        }, 1000)
      : undefined;
    return () => {
      controller.abort();
      clearInterval(timer);
      rendered.root.remove();
    };
  }, [payload, phase, locale]);

  const isWide = ["horizontal", "bar"].includes(payload.style.format);
  const isLight = payload.style.colorScheme === "light";
  return (
    <div
      className={cn(
        "relative isolate grid min-h-96 grid-cols-[minmax(0,1fr)] translate-z-0 place-items-center overflow-hidden rounded-lg border p-6",
        isLight ? "bg-neutral-200" : "bg-neutral-900",
      )}
    >
      <div
        ref={hostRef}
        className={isWide ? "w-130 justify-self-start" : "w-full max-w-90"}
        style={isWide ? { zoom: 0.6 } : undefined}
      />
    </div>
  );
}
