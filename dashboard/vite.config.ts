import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { DASHBOARD_CONTENT_SECURITY_POLICY } from "../src/worker/dashboard/content-security-policy";
import { mockApi } from "./mock/mock-api";

// `pnpm dashboard:mock` serves an in-memory API instead of proxying to `pnpm dev`.
const useMockApi = process.env.GEORG_MOCK_API === "1";

/** The georg mail favicon and app icons, from georg-ds's brand files (never redrawn here). */
const BRAND_FILES = ["mail-favicon.svg", "mail-favicon-32.png", "mail-apple-touch-icon.png"];

/**
 * Files served from public/ as they are, copied from the georg-ds package whenever Vite starts so
 * they always match the installed version: georg-theme.js, which must run as a blocking classic
 * script before the bundle (theme and accent before the first paint), and the brand icons.
 */
function georgDesignSystemFiles(): Plugin {
  const resolve = (file: string) => createRequire(import.meta.url).resolve(`@shipibo-studio/georg-ds/${file}`);
  const publicDir = path.join(import.meta.dirname, "public");
  return {
    name: "georg-ds-files",
    config: () => {
      copyFileSync(resolve("georg-theme.js"), path.join(publicDir, "georg-theme.js"));
      mkdirSync(path.join(publicDir, "brand"), { recursive: true });
      for (const file of BRAND_FILES) copyFileSync(resolve(`brand/${file}`), path.join(publicDir, "brand", file));
    },
  };
}

const BASE = "/dashboard/";
const SERVICE_WORKER = "sw.js";
/** Files of public/ the shell cannot do without: theme before the first paint, icons, manifest. */
const SHELL_PUBLIC_FILES = ["georg-theme.js", "brand/mail-favicon.svg", "manifest.webmanifest"];
/** Fonts for other scripts are kept when first used, not in advance. */
const EXTRA_FONT = /-(latin-ext|cyrillic|cyrillic-ext|vietnamese|symbols2)-/;

/**
 * Tells the service worker which files make up the shell of this very build, and names its version
 * after their contents: a new build is a new worker, which keeps the new shell and drops the old one.
 */
function precacheManifest(): Plugin {
  return {
    name: "georg-precache",
    apply: "build",
    // After Vite has written index.html into the bundle.
    enforce: "post",
    generateBundle(_, bundle) {
      const worker = bundle[SERVICE_WORKER];
      const shell = bundle["index.html"];
      if (worker?.type !== "chunk" || shell?.type !== "asset") throw new Error("The app shell was not built.");
      // A classic worker cannot import: anything shared with the app would become a chunk of its own.
      if (worker.imports.length > 0) throw new Error("The service worker must not share modules with the app.");
      const built = Object.keys(bundle)
        .filter((name) => name.startsWith("assets/") && !EXTRA_FONT.test(name))
        .sort();
      const version = createHash("sha256").update(worker.code).update(shell.source).update(built.join());
      for (const name of SHELL_PUBLIC_FILES) {
        version.update(readFileSync(path.join(import.meta.dirname, "public", name)));
      }
      const files = [BASE, ...[...built, ...SHELL_PUBLIC_FILES].map((name) => `${BASE}${name}`)];
      worker.code = worker.code.replaceAll(
        "__GEORG_PRECACHE__",
        JSON.stringify({ version: version.digest("hex").slice(0, 16), files }),
      );
    },
  };
}

// The app is served by the Worker under /dashboard (see src/worker/dashboard/dashboard-assets.ts).
export default defineConfig({
  root: import.meta.dirname,
  base: BASE,
  plugins: [georgDesignSystemFiles(), react(), tailwindcss(), precacheManifest(), ...(useMockApi ? [mockApi()] : [])],
  build: {
    outDir: "../dist/dashboard",
    emptyOutDir: true,
    // No inline scripts or styles: the Content-Security-Policy allows scripts from 'self' only.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    sourcemap: false,
    rolldownOptions: {
      input: {
        index: path.join(import.meta.dirname, "index.html"),
        "service-worker": path.join(import.meta.dirname, "src/service-worker.ts"),
      },
      output: {
        // The worker keeps one address across versions, where the browser looks for its updates.
        entryFileNames: ({ name }) => (name === "service-worker" ? SERVICE_WORKER : "assets/[name]-[hash].js"),
      },
    },
  },
  // `pnpm dashboard:preview` checks the production build under the Worker's real policy.
  preview: { headers: { "Content-Security-Policy": DASHBOARD_CONTENT_SECURITY_POLICY } },
  server: {
    // `pnpm dashboard:dev` talks to `pnpm dev` for the API.
    proxy: useMockApi ? undefined : { "/dashboard/api": "http://localhost:8787" },
  },
});
