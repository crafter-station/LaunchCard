import { isInputError } from "astro:actions";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export function toFormData(values: Record<string, unknown>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) {
    if (Array.isArray(value)) {
      for (const item of value) form.append(name, String(item));
    } else if (typeof value === "boolean") {
      if (value) form.set(name, "true");
    } else if (value instanceof File) {
      form.set(name, value);
    } else if (value != null) {
      form.set(name, String(value));
    }
  }
  return form;
}

const NOT_SAVED = "No se guardó. Tus cambios siguen aquí; inténtalo de nuevo.";

export function describeError(error: Error, fallback = NOT_SAVED) {
  if (isInputError(error)) {
    return Object.values(error.fields).flat().join(" ");
  }
  return "code" in error && error.code === "CONFLICT"
    ? error.message
    : fallback;
}

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}

export function useBusy() {
  const [busy, setBusy] = useState(false);
  async function run(task: () => Promise<void>, failure = NOT_SAVED) {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      toast.error(
        error instanceof Error ? describeError(error, failure) : failure,
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}
