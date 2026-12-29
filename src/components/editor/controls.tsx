import { cn } from "cn";
import type { ReactNode } from "react";

export function EditorSection({
  icon,
  title,
  description,
  children,
}: {
  icon: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-6">
      <div className="mb-6 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-secondary">
          <span aria-hidden="true" className={cn(icon, "size-4")} />
        </span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && (
            <p className="mt-0.5 text-muted-foreground text-sm">
              {description}
            </p>
          )}
        </div>
      </div>
      <div className="grid gap-6">{children}</div>
    </section>
  );
}

export function EditorField({
  label,
  htmlFor,
  hint,
  aside,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid content-start gap-2">
      <div className="flex min-h-5 items-center justify-between gap-3">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="font-medium text-sm">
            {label}
          </label>
        ) : (
          <span className="font-medium text-sm">{label}</span>
        )}
        {aside}
      </div>
      {children}
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  icon?: string;
}

export function Segmented<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-wrap gap-1 rounded-lg border bg-background p-1">
      <legend className="sr-only">{label}</legend>
      {choices.map((choice) => (
        <button
          key={choice.value}
          type="button"
          aria-pressed={choice.value === value}
          onClick={() => onChange(choice.value)}
          className="flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-muted-foreground text-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-accent aria-pressed:text-foreground"
        >
          {choice.icon && (
            <span aria-hidden="true" className={cn(choice.icon, "size-4")} />
          )}
          {choice.label}
        </button>
      ))}
    </fieldset>
  );
}
