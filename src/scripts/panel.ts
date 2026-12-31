import { actions, isInputError } from "astro:actions";

type SubmitAction = (
  form: FormData,
) => Promise<{ data?: { id?: string }; error?: Error }>;

function findAction(path: string) {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[key],
      actions,
    ) as SubmitAction;
}

function describeError(error: Error) {
  if (isInputError(error)) {
    const messages = Object.values(error.fields).flat();
    return messages.join(" ") || "Revisa los datos del formulario.";
  }
  return "code" in error && error.code === "CONFLICT"
    ? error.message
    : "No se guardó. Tus cambios siguen aquí; inténtalo de nuevo.";
}

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.dataset.action) return;
  event.preventDefault();
  if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return;

  const submitter = event.submitter;
  const button = submitter instanceof HTMLButtonElement ? submitter : null;
  const values = new FormData(form, button);
  const feedback =
    form.querySelector<HTMLElement>("[data-feedback]") ??
    document.querySelector<HTMLElement>("[data-feedback]");
  const report = (message: string, failed: boolean) => {
    if (!feedback) return;
    feedback.textContent = message;
    feedback.toggleAttribute("data-error", failed);
  };

  if (button) button.disabled = true;
  report("Guardando…", false);
  try {
    const { data, error } = await findAction(form.dataset.action)(values);
    if (error) {
      report(describeError(error), true);
      return;
    }
    if (form.dataset.next) {
      location.assign(form.dataset.next.replace(":id", data?.id ?? ""));
    } else {
      location.reload();
    }
  } catch {
    report(
      "No se guardó porque no hay conexión. Tus cambios siguen aquí.",
      true,
    );
  } finally {
    if (button) button.disabled = false;
  }
});

document.addEventListener("click", async (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLButtonElement>("[data-copy]");
  if (!button?.dataset.copy) return;
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    button.textContent = "Copiado";
  } catch {
    button.textContent = "Selecciona y copia";
  }
  setTimeout(() => {
    button.textContent = label;
  }, 1500);
});
