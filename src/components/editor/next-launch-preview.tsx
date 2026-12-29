import { DEFAULT_CARD_STYLE } from "@launch-card/core";
import { useEffect, useState } from "react";
import { CardPreview } from "./card-preview";
import {
  buildPreview,
  type PreviewLaunch,
  type PreviewSettings,
} from "./preview-payload";

export function NextLaunchPreview({
  launches,
  settings,
}: {
  launches: PreviewLaunch[];
  settings: PreviewSettings;
}) {
  const [payload, setPayload] = useState<ReturnType<
    typeof buildPreview
  > | null>(null);
  useEffect(
    () =>
      setPayload(
        buildPreview({ launches, settings, style: DEFAULT_CARD_STYLE }),
      ),
    [launches, settings],
  );
  return payload ? (
    <CardPreview payload={payload} phase="teaser" locale="es" />
  ) : (
    <div className="min-h-96 rounded-lg border bg-neutral-900" />
  );
}
