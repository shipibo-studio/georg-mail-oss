import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  type InstallPrompt,
  install,
  installState,
  registerServiceWorker,
  syncFrameColor,
  watchInstallOffer,
} from "../src/lib/pwa";

let standalone = false;
beforeEach(() => {
  standalone = false;
  vi.stubGlobal("matchMedia", () => ({ matches: standalone }));
  watchInstallOffer();
});
afterEach(() => {
  window.dispatchEvent(new Event("appinstalled"));
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "standalone");
  Reflect.deleteProperty(navigator, "serviceWorker");
  document.head.innerHTML = "";
});

function offer() {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as InstallPrompt;
  event.prompt = vi.fn(async () => undefined);
  window.dispatchEvent(event);
  return event;
}
const appleStandalone = (value: boolean) =>
  Object.defineProperty(navigator, "standalone", { value, configurable: true });

describe("installing", () => {
  test("nothing is offered until the browser offers it, and then without its own banner", () => {
    expect(installState()).toBe("none");
    expect(offer().defaultPrevented).toBe(true);
    expect(installState()).toBe("offer");
  });

  test("an offer opens the browser's dialog once", async () => {
    const event = offer();
    await install();
    await install();
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(installState()).toBe("none");
  });

  test("on an iPhone only the person can: the Share menu, until it runs as an app", () => {
    appleStandalone(false);
    expect(installState()).toBe("share-menu");
    appleStandalone(true);
    expect(installState()).toBe("none");
  });

  test("an installed app offers nothing, and installing withdraws the offer", () => {
    offer();
    standalone = true;
    expect(installState()).toBe("none");
    standalone = false;
    window.dispatchEvent(new Event("appinstalled"));
    expect(installState()).toBe("none");
  });
});

test("the frame takes the page's background, and follows the theme", async () => {
  document.head.innerHTML =
    '<style>:root{--bg:#fafaf9}[data-theme="dark"]{--bg:#0b0b0c}</style><meta name="theme-color" content="x">';
  const color = () => document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
  syncFrameColor();
  expect(color()).toBe("#fafaf9");
  document.documentElement.setAttribute("data-theme", "dark");
  await vi.waitFor(() => expect(color()).toBe("#0b0b0c"));
  document.documentElement.removeAttribute("data-theme");
});

describe("the service worker", () => {
  test("is registered for the app only, and a refusal breaks nothing", () => {
    const register = vi.fn(() => Promise.reject(new Error("refused")));
    Object.defineProperty(navigator, "serviceWorker", { value: { register }, configurable: true });
    registerServiceWorker();
    window.dispatchEvent(new Event("load"));
    expect(register).toHaveBeenCalledTimes(1);
    const [url, options] = register.mock.calls[0] as unknown as [string, { scope: string }];
    expect(url).toBe(`${options.scope}sw.js`);
  });

  test("a browser without them runs the app as before", () => {
    expect(() => registerServiceWorker()).not.toThrow();
  });
});
