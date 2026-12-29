import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Prevent stale dev Service Workers (e.g. old dev-dist/sw.js) from causing HMR
// SendBeforeConnectError, and ensure published PWA updates reload returning
// visitors onto the latest version immediately instead of serving cached old UI.
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  if (import.meta.env.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if ("caches" in window) {
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.includes("workbox") || k.includes("vite-plugin-pwa"))
              .map((k) => caches.delete(k)),
          ),
        )
        .catch(() => {});
    }
  } else {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadedForUpdate = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloadedForUpdate) return;
      reloadedForUpdate = true;
      window.location.reload();
    });

    const checkForSwUpdate = () => {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.update())))
        .catch(() => {});
    };

    window.addEventListener("load", checkForSwUpdate);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkForSwUpdate();
    });
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
