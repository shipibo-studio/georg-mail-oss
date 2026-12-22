import { describe, expect, test } from "vitest";
import { cacheName, isKeepable, shellHandling, staleCaches } from "../src/lib/shell-cache";

const ORIGIN = "https://mail.example.test";
const PRECACHED = new Set(["/dashboard/", "/dashboard/georg-theme.js"]);
const handling = (path: string, overrides: { method?: string; mode?: string } = {}) =>
  shellHandling({ method: "GET", mode: "cors", url: new URL(path, ORIGIN).href, ...overrides }, ORIGIN, PRECACHED);

describe("what the service worker answers", () => {
  test("pages of the app, wherever in it", () => {
    for (const path of ["/dashboard/", "/dashboard/inbox", "/dashboard/mailbox/msg_abc?x=1"]) {
      expect(handling(path, { mode: "navigate" }), path).toBe("page");
    }
  });

  test("the shell's own files", () => {
    expect(handling("/dashboard/assets/index-abc123.js")).toBe("file");
    expect(handling("/dashboard/georg-theme.js")).toBe("file");
    expect(handling("/dashboard/avatar-georg.svg")).toBe("none");
  });

  test("never the API: no mail, attachment or session is ever kept", () => {
    for (const path of [
      "/dashboard/api/mailbox",
      "/dashboard/api/mailbox/messages/msg_1/attachments/att_1",
      "/dashboard/api/v1/account",
      "/auth/session",
      "/v1/inboxes",
    ]) {
      expect(handling(path), path).toBe("none");
      expect(handling(path, { mode: "navigate" }), path).toBe("none");
    }
  });

  test("a path that climbs out of the shell is judged where it ends", () => {
    expect(handling("/dashboard/assets/../api/mailbox")).toBe("none");
    expect(handling("/dashboard/../v1/inboxes")).toBe("none");
  });

  test("neither writes nor other sites, such as an image in an email", () => {
    expect(handling("/dashboard/", { method: "POST", mode: "navigate" })).toBe("none");
    expect(handling("https://tracker.example.test/dashboard/assets/pixel.png")).toBe("none");
    expect(handling("https://mail.example.test.evil.test/dashboard/assets/a.js")).toBe("none");
  });
});

describe("what may be kept", () => {
  const answer = { status: 200, type: "basic", redirected: false } as const;
  test("only a complete answer of this site, never a sign-in page reached by a redirect", () => {
    expect(isKeepable(answer)).toBe(true);
    expect(isKeepable({ ...answer, redirected: true })).toBe(false);
    expect(isKeepable({ ...answer, status: 404 })).toBe(false);
    expect(isKeepable({ ...answer, status: 206 })).toBe(false);
    expect(isKeepable({ ...answer, type: "opaque" })).toBe(false);
  });

  test("a new version drops the earlier shells and nothing else", () => {
    expect(staleCaches([cacheName("one"), cacheName("two"), "someone-elses"], "two")).toEqual([cacheName("one")]);
  });
});
