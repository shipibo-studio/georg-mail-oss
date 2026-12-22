// Georg mail as an installed app: what a browser needs to install it, opening it without a
// connection, and that nothing of the mail is ever kept on the device.
import { expect, openInbox, row, test } from "./fixtures";

test.use({ serviceWorkers: "allow" });

type Page = import("@playwright/test").Page;

/** Waits until the worker has kept the shell and answers for the page. */
async function workerReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve));
    }
  });
}

const keptUrls = (page: Page) =>
  page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname);
    }
    return urls;
  });

test("has what a browser asks for to install it", async ({ page, request }) => {
  await page.goto("/dashboard/inbox");
  const link = page.locator('link[rel="manifest"]');
  // Behind Cloudflare Access the manifest is asked for with the session's cookie.
  await expect(link).toHaveAttribute("crossorigin", "use-credentials");
  const manifest = await (await request.get((await link.getAttribute("href")) ?? "")).json();
  expect(manifest).toMatchObject({ name: "Georg mail", start_url: "/dashboard/", display: "standalone" });
  for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
    const response = await request.get(icon.src);
    expect(response.headers()["content-type"], icon.src).toBe(icon.type);
    const size = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, icon.src);
    expect(size, icon.src).toBe(icon.sizes);
  }
  // Chromium's own verdict on the manifest: parsed, with no complaint.
  const client = await page.context().newCDPSession(page);
  const { errors } = await client.send("Page.getAppManifest");
  expect(errors).toEqual([]);
});

test("opens without a connection, says so, and goes on when it is back", async ({ page, context }) => {
  await openInbox(page);
  await workerReady(page);
  await context.setOffline(true);
  await page.reload();
  // The hosted product waits to know who this is; the open-source client opens with its notice.
  await expect(page.getByText(/You are offline/)).toBeVisible();
  await expect(page.locator("button.msg")).toHaveCount(0);

  await context.setOffline(false);
  await expect(row(page, "Your verification code")).toBeVisible();
  await expect(page.getByText(/You are offline/)).toHaveCount(0);
});

test("keeps the app's shell and never the mail", async ({ page }) => {
  await openInbox(page);
  await workerReady(page);
  // Read a message with the worker in place: its text goes through the page, not into a cache.
  await page.reload();
  await row(page, "Your verification code").click();
  await expect(page.locator(".detail")).toContainText("Your verification code");

  const kept = await keptUrls(page);
  expect(kept).toContain("/dashboard/");
  expect(kept.some((path) => path.endsWith(".js"))).toBe(true);
  expect(kept.filter((path) => path.includes("/api/") || path.includes("/auth"))).toEqual([]);
  const shell = await page.evaluate(async () => (await caches.match("/dashboard/"))?.text());
  expect(shell).toContain('<div id="root"></div>');
  expect(shell).not.toContain("verification");
});

test("Settings installs it where the browser offers to", async ({ page }) => {
  await openInbox(page);
  await page.getByRole("button", { name: "Settings" }).first().click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings.getByText("Interface sounds")).toBeVisible();
  await expect(settings.getByText("Install as an app")).toHaveCount(0);

  await page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => document.documentElement.setAttribute("data-asked", "yes"),
    });
    window.dispatchEvent(offer);
  });
  await settings.getByRole("button", { name: "Install" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-asked", "yes");
  // An offer works once: nothing left to press until the browser makes another.
  await expect(settings.getByText("Install as an app")).toHaveCount(0);
});

test("on an iPhone, Settings says how, since only the person can", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: false }));
  await openInbox(page);
  await page.getByRole("button", { name: "Settings" }).first().click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings.getByText("In the Share menu, choose Add to Home Screen.")).toBeVisible();
  await expect(settings.getByRole("button", { name: "Install" })).toHaveCount(0);
});
