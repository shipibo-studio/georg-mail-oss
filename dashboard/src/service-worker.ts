// The dashboard's service worker, built to /dashboard/sw.js: it keeps the app's shell so the
// installed app opens without a connection. What it may keep is decided in lib/shell-cache.ts; no
// answer of the API ever is. Pages come from the network first, so a new version shows at once.
import { APP_PATH, cacheName, isKeepable, shellHandling, staleCaches } from "./lib/shell-cache";

/** Written by the build (precacheManifest in vite.config.ts): the shell's files and their version. */
declare const __GEORG_PRECACHE__: { version: string; files: string[] };

// The dashboard compiles against the DOM's types, which leave out a service worker's own.
interface ExtendableEvent extends Event {
  waitUntil(work: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface ServiceWorkerScope {
  readonly location: Location;
  readonly clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
}

const worker = globalThis as unknown as ServiceWorkerScope;
const { version, files } = __GEORG_PRECACHE__;
const precached: ReadonlySet<string> = new Set(files);
const CACHE = cacheName(version);
/**
 * One file, one answer: a server's `Vary` (on Origin, say) must not hide a kept file from the page,
 * which asks for it with other headers than the worker did.
 */
const SAME_FILE: CacheQueryOptions = { ignoreVary: true };

async function keepShell(): Promise<void> {
  const cache = await caches.open(CACHE);
  // Past the browser's HTTP cache, so the shell and its files are always of the same version.
  await Promise.all(
    files.map(async (file) => {
      const response = await fetch(file, { cache: "reload" });
      if (!isKeepable(response)) throw new Error(`Shell file not available: ${file}`);
      await cache.put(file, response);
    }),
  );
  await worker.skipWaiting();
}

async function dropOldShells(): Promise<void> {
  await Promise.all(staleCaches(await caches.keys(), version).map((name) => caches.delete(name)));
  await worker.clients.claim();
}

async function page(request: Request): Promise<Response> {
  try {
    return await fetch(request);
  } catch (error) {
    // No connection: every page of the app is the same shell, which reads its place from the URL.
    const shell = await (await caches.open(CACHE)).match(APP_PATH, SAME_FILE);
    if (shell) return shell;
    throw error;
  }
}

async function file(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request, SAME_FILE);
  if (kept) return kept;
  const response = await fetch(request);
  if (isKeepable(response)) await cache.put(request, response.clone());
  return response;
}

worker.addEventListener("install", (event) => event.waitUntil(keepShell()));
worker.addEventListener("activate", (event) => event.waitUntil(dropOldShells()));
worker.addEventListener("fetch", (event) => {
  const handling = shellHandling(event.request, worker.location.origin, precached);
  if (handling === "page") event.respondWith(page(event.request));
  if (handling === "file") event.respondWith(file(event.request));
});
