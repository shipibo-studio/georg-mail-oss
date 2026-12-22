// Georg mail as an installed app: the service worker, the browser's offer to install, and the color
// of the window's frame. All of it is an extra: a browser without any of this runs the app as before.
import { useSyncExternalStore } from "react";

// From the build, not from shell-cache.ts: the service worker must share no module with the app.
const APP_PATH = import.meta.env.BASE_URL;
const SERVICE_WORKER_URL = `${APP_PATH}sw.js`;

/** Chromium's offer to install, kept until the person asks for it in Settings. */
export interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

/**
 * - `offer`: the browser can install it now, with a button.
 * - `share-menu`: iPhone and iPad, where only the person can, from the browser's Share menu.
 * - `none`: installed already, or a browser that does not install apps.
 */
export type InstallState = "offer" | "share-menu" | "none";

let pending: InstallPrompt | null = null;
const listeners = new Set<() => void>();

function setPending(next: InstallPrompt | null): void {
  pending = next;
  for (const listener of listeners) listener();
}

/** Safari on iPhone and iPad says whether the page runs as an app; no other browser has the property. */
const appleStandalone = (): boolean | undefined => (navigator as Navigator & { standalone?: boolean }).standalone;

export function isInstalled(): boolean {
  return matchMedia("(display-mode: standalone)").matches || appleStandalone() === true;
}

export function installState(): InstallState {
  if (isInstalled()) return "none";
  if (pending) return "offer";
  return appleStandalone() === false ? "share-menu" : "none";
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useInstallState = (): InstallState => useSyncExternalStore(subscribe, installState);

/** Opens the browser's own install dialog. An offer works once, whatever the person answers. */
export async function install(): Promise<void> {
  const offer = pending;
  if (!offer) return;
  setPending(null);
  await offer.prompt();
}

/** Listens for the browser's offer: it may come before the app is drawn, so this runs at the start. */
export function watchInstallOffer(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Kept for Settings, instead of a banner over the mail.
    event.preventDefault();
    setPending(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => setPending(null));
}

/** The frame of the installed app takes the theme chosen in Settings, not only the system's. */
export function syncFrameColor(): void {
  const root = document.documentElement;
  const update = () => {
    const background = getComputedStyle(root).getPropertyValue("--bg").trim();
    if (!background) return;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", background);
  };
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  update();
}

/** After the page has loaded, so keeping the shell never competes with the mail. */
export function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  const register = () => {
    // A failure (private browsing, an expired Access session) leaves the app as it was.
    navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: APP_PATH }).catch(() => undefined);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
