import { createElement, StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

function App() {
  const [mounted, setMounted] = useState(true);
  const [lang, setLang] = useState<"es" | "en">("es");

  return createElement(
    "main",
    null,
    createElement("h1", null, "React 19 Fixture"),
    createElement(
      "div",
      null,
      createElement(
        "button",
        {
          id: "toggle-mount",
          type: "button",
          onClick: () => setMounted((v) => !v),
        },
        mounted ? "Unmount" : "Mount",
      ),
      createElement(
        "button",
        {
          id: "toggle-lang",
          type: "button",
          onClick: () => setLang((v) => (v === "es" ? "en" : "es")),
        },
        lang,
      ),
    ),
    mounted
      ? createElement("crafter-launch", {
          id: "react-card",
          placement: "PetdexVertical01",
          lang,
        })
      : null,
  );
}

const rootEl = document.getElementById("react-root");
if (rootEl) {
  createRoot(rootEl).render(
    createElement(StrictMode, null, createElement(App)),
  );
}
