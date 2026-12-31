import type { PreviewLaunch } from "@/components/editor/preview-payload";
import { productHuntDay } from "@/features/launches/launch-date";

/** Only the fields a preview needs, so nothing else reaches the browser. */
export function toPreviewLaunch({
  name,
  launchAt,
  accentColor,
  logoUrl,
  coverUrl,
  customCoverUrl,
  taglineEs,
  taglineEn,
}: Omit<PreviewLaunch, "day"> & {
  launchAt: Date;
  customCoverUrl: string | null;
}): PreviewLaunch {
  return {
    name,
    day: productHuntDay(launchAt),
    accentColor,
    logoUrl,
    coverUrl: customCoverUrl ?? coverUrl,
    taglineEs,
    taglineEn,
  };
}
