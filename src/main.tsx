import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import posthog from "./lib/posthog";
import "./index.css";
import App from "./App.tsx";

// Reference the eagerly-initialised PostHog singleton so the import (and its
// init side effect) is not tree-shaken away.
void posthog;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
