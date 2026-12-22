import "@fontsource-variable/stack-sans-notch";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ApiError, SessionExpiredError } from "./api/client";
import { App } from "./components/App";
import { ToastProvider } from "./components/Toasts";
import { TooltipProvider } from "./components/Tooltip";
import { EditionGate } from "./editions/gate";
import { I18nProvider } from "./i18n/I18nProvider";
import { registerServiceWorker, syncFrameColor, watchInstallOffer } from "./lib/pwa";
import { installClickSounds } from "./lib/sounds";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      // A refused or missing resource stays so: only network errors and server failures are retried.
      retry: (failures, error) =>
        !(error instanceof SessionExpiredError) && !(error instanceof ApiError && error.status < 500) && failures < 2,
    },
  },
});

// The query client assumes a connection until an event says otherwise; the installed app can open
// without one, and its first questions must wait for it instead of failing.
onlineManager.setOnline(navigator.onLine);

installClickSounds();
watchInstallOffer();
syncFrameColor();
// Built only: `vite dev` serves modules a worker must not keep.
if (import.meta.env.PROD) registerServiceWorker();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    {/* Motion follows the operating system's reduced-motion setting, like georg.css does. */}
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <ToastProvider>
            <TooltipProvider>
              <EditionGate>
                <App />
              </EditionGate>
            </TooltipProvider>
          </ToastProvider>
        </I18nProvider>
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
);
