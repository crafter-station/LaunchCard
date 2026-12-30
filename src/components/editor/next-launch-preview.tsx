import { type CardStyle, DEFAULT_CARD_STYLE } from "@launch-card/core";
import { useEffect, useState } from "react";
import { CardPreview } from "./card-preview";
import { phaseAt } from "./preview-moment";
import {
  buildPreview,
  type PreviewLaunch,
  type PreviewSettings,
} from "./preview-payload";

export function NextLaunchPreview({
  launches,
  settings,
  style = DEFAULT_CARD_STYLE,
  showBrand = true,
}: {
  launches: PreviewLaunch[];
  settings: PreviewSettings;
  style?: CardStyle | undefined;
  showBrand?: boolean | undefined;
}) {
  const [payload, setPayload] = useState<ReturnType<
    typeof buildPreview
  > | null>(null);
  useEffect(
    () => setPayload(buildPreview({ launches, settings, style, showBrand })),
    [launches, settings, style, showBrand],
  );
  const launch = payload?.launches[0];
  return payload && launch ? (
    <CardPreview
      payload={payload}
      phase={phaseAt(launch, Date.now())}
      locale="es"
    />
  ) : (
    <div className="min-h-96 rounded-lg border bg-neutral-900" />
  );
}
