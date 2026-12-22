// What the service worker may keep, as pure rules (tested in dashboard/test/shell-cache.test.ts).
// Only the app's own shell: its HTML, which holds no data, and its built files. Everything the API
// answers, mail above all, always comes from the network and is never stored on the device.

export const APP_PATH = "/dashboard/";
/** Content-hashed by Vite: a file here never changes once published. */
const BUILT_FILES = `${APP_PATH}assets/`;
const API_PATH = `${APP_PATH}api/`;
const CACHE_PREFIX = "georg-shell-";

/**
 * - `page`: a page of the app, from the network, or the kept shell without a connection.
 * - `file`: a file of the shell, from the cache first.
 * - `none`: not the worker's business; the browser does what it always does.
 */
export type ShellHandling = "page" | "file" | "none";

export interface ShellRequest {
  method: string;
  /** Request.mode: "navigate" for a page. */
  mode: string;
  url: string;
}

export function shellHandling(request: ShellRequest, origin: string, precached: ReadonlySet<string>): ShellHandling {
  if (request.method !== "GET") return "none";
  const { origin: requested, pathname } = new URL(request.url);
  if (requested !== origin || !pathname.startsWith(APP_PATH) || pathname.startsWith(API_PATH)) return "none";
  if (request.mode === "navigate") return "page";
  return pathname.startsWith(BUILT_FILES) || precached.has(pathname) ? "file" : "none";
}

/** Whether an answer may be kept: a complete one of this site, never a redirect to a sign-in page. */
export function isKeepable(response: Pick<Response, "status" | "type" | "redirected">): boolean {
  return response.status === 200 && response.type === "basic" && !response.redirected;
}

export const cacheName = (version: string): string => `${CACHE_PREFIX}${version}`;

/** The shells of earlier versions; caches of anything else on this site are left alone. */
export function staleCaches(names: readonly string[], version: string): string[] {
  return names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== cacheName(version));
}
