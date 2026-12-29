import { cn } from "cn";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const SWATCHES = [
  ["#ff6154", "Coral"],
  ["#f97316", "Naranja"],
  ["#ffc107", "Ámbar"],
  ["#22c55e", "Verde"],
  ["#06b6d4", "Turquesa"],
  ["#3b82f6", "Azul"],
  ["#8b5cf6", "Violeta"],
  ["#ec4899", "Rosa"],
] as const;

const ring =
  "cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2";

export function ColorPicker({
  value,
  emptyLabel,
  onChange,
}: {
  value: string;
  emptyLabel: string;
  onChange: (value: string) => void;
}) {
  const isCustom =
    value !== "" && !SWATCHES.some(([swatch]) => swatch === value);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {SWATCHES.map(([swatch, name]) => (
        <button
          key={swatch}
          type="button"
          aria-label={name}
          aria-pressed={swatch === value}
          onClick={() => onChange(swatch)}
          style={{ backgroundColor: swatch }}
          className={cn(
            ring,
            "size-8 rounded-full ring-foreground ring-offset-2 ring-offset-card aria-pressed:ring-2",
          )}
        />
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm">
            <span
              aria-hidden="true"
              className={cn(
                "size-4 rounded-full border",
                !isCustom && "icon-[lucide--pipette] rounded-none border-0",
              )}
              style={isCustom ? { backgroundColor: value } : undefined}
            />
            {isCustom ? value : "Otro color"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto space-y-3" align="start">
          <HexColorPicker color={value || "#ffc107"} onChange={onChange} />
          <HexColorInput
            prefixed
            aria-label="Código del color"
            color={value}
            onChange={onChange}
            className="h-9 w-full rounded-md border bg-transparent px-3 font-mono text-sm outline-none focus-visible:border-ring"
          />
        </PopoverContent>
      </Popover>
      {value !== "" && (
        <Button variant="ghost" size="sm" onClick={() => onChange("")}>
          {emptyLabel}
        </Button>
      )}
    </div>
  );
}
