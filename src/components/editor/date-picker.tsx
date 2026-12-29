import { cn } from "cn";
import { format, parse } from "date-fns";
import { es } from "date-fns/locale";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const DAY = "yyyy-MM-dd";
const toDate = (day: string) => parse(day, DAY, new Date());

export function DatePicker({
  id,
  value,
  placeholder,
  markedDays = [],
  onChange,
}: {
  id: string;
  value: string;
  placeholder: string;
  markedDays?: string[];
  onChange: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? toDate(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          className={cn(
            "w-full justify-start font-normal",
            !value && "text-muted-foreground",
          )}
        >
          <span aria-hidden="true" className="icon-[lucide--calendar] size-4" />
          {selected
            ? format(selected, "EEEE d 'de' MMMM 'de' yyyy", { locale: es })
            : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={es}
          selected={selected}
          defaultMonth={selected ?? new Date()}
          modifiers={{ marked: markedDays.map(toDate) }}
          modifiersClassNames={{
            marked:
              "after:absolute after:bottom-1 after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-amber-400",
          }}
          onSelect={(date) => {
            if (!date) return;
            onChange(format(date, DAY));
            setOpen(false);
          }}
        />
        {markedDays.length > 0 && (
          <p className="flex items-center gap-2 border-t px-4 py-3 text-muted-foreground text-xs">
            <span className="size-1.5 rounded-full bg-amber-400" />
            Ya hay otro lanzamiento ese día
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
