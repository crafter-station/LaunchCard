import { cn } from "cn";
import { signalsLaunchUrl } from "@/features/launch-sync/signals-links";
import type { PreviewLaunch } from "./preview-payload";

export type LaunchChoice = PreviewLaunch & { id: string; isPublished: boolean };

const formatDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("es-PE", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export function LaunchChoices({
  launches,
  chosenIds,
  onToggle,
}: {
  launches: LaunchChoice[];
  chosenIds: string[];
  onToggle: (id: string) => void;
}) {
  if (launches.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground text-sm">
        Todavía no hay productos próximos.{" "}
        <a
          href={signalsLaunchUrl()}
          target="_blank"
          rel="noopener"
          className="text-foreground underline underline-offset-4"
        >
          Crear en Signals
        </a>
      </p>
    );
  }
  return (
    <ul className="divide-y overflow-hidden rounded-lg border">
      {launches.map(({ id, name, day, logoUrl, isPublished }) => {
        const chosen = chosenIds.includes(id);
        return (
          <li key={id}>
            <button
              type="button"
              aria-pressed={chosen}
              onClick={() => onToggle(id)}
              className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded border",
                  chosen && "border-foreground bg-foreground text-background",
                )}
              >
                {chosen && <span className="icon-[lucide--check] size-3.5" />}
              </span>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt=""
                  width={32}
                  height={32}
                  className="size-8 shrink-0 rounded-md object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-md border font-semibold text-xs"
                >
                  {name.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate font-medium">
                {name}
              </span>
              {!isPublished && (
                <span className="rounded-full border px-2 py-0.5 text-muted-foreground text-xs">
                  Sin publicar
                </span>
              )}
              <span className="text-muted-foreground text-xs">
                {formatDay(day)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
