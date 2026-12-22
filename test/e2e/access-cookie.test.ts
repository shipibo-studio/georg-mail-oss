// Cloudflare Access where it guards only part of the host: the Worker reads Access's own cookie when
// the edge adds no header, with the same checks, and the mailbox has a way in that Access guards,
// which sends the owner back to the dashboard page they were on.
import { exports } from "cloudflare:workers";
import { generateKeyPair } from "jose";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { ACCESS_COOKIE, DASHBOARD_REQUEST_HEADER } from "../../src/worker/dashboard/dashboard-session";
import { ACCESS_CERTS_URL, accessJwk, accessToken, DASHBOARD_ORIGIN, dashboardFetch } from "../access-session";
import { BASE_URL, json } from "../mail-helpers";
import { randomName, setupOwner } from "../mailbox-owner";

beforeAll(() => {
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    if (request.url === ACCESS_CERTS_URL) return Response.json({ keys: [accessJwk] });
    return realFetch(input, init);
  });
});

/** A browser request carrying only Access's cookie, as on a path the edge does not guard. */
function withAccessCookie(
  path: string,
  token: string,
  init: { method?: string; write?: boolean; body?: unknown } = {},
) {
  const headers = new Headers({ Cookie: `${ACCESS_COOKIE}=${token}` });
  if (init.write) {
    headers.set("Origin", DASHBOARD_ORIGIN);
    headers.set(DASHBOARD_REQUEST_HEADER, "1");
  }
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  return exports.default.fetch(
    new Request(`${BASE_URL}/dashboard/api${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    }),
  );
}

describe("Access's cookie", () => {
  test("signs the owner in where the edge adds no header", async () => {
    const owner = await setupOwner();
    const token = await accessToken(owner.member);
    expect(await json(await withAccessCookie("/preferences", token))).toEqual({ preferences: null });
    const saved = await withAccessCookie("/preferences", token, { method: "PUT", write: true, body: { clock: "12h" } });
    expect(saved.status).toBe(200);
  });

  test("is checked like the header: signature, audience, expiry, membership and the origin of writes", async () => {
    const owner = await setupOwner();
    const { privateKey: otherKey } = await generateKeyPair("RS256");
    for (const token of [
      await accessToken(owner.member, { key: otherKey }),
      await accessToken(owner.member, { audience: "another-application" }),
      await accessToken(owner.member, { expiresAt: Math.floor(Date.now() / 1000) - 60 }),
      "not-a-token",
    ]) {
      expect((await withAccessCookie("/preferences", token)).status).toBe(401);
    }
    const stranger = await accessToken(`${randomName()}@example.test`);
    expect((await withAccessCookie("/preferences", stranger)).status).toBe(403);
    // A cookie travels with any request, so a write still has to come from the dashboard.
    const token = await accessToken(owner.member);
    const forged = await withAccessCookie("/preferences", token, { method: "PUT", body: { clock: "12h" } });
    expect(forged.status).toBe(403);
  });

  test("the edge's header wins over the cookie", async () => {
    const owner = await setupOwner();
    const { privateKey: otherKey } = await generateKeyPair("RS256");
    const forgedCookie = await accessToken(owner.member, { key: otherKey });
    const response = await dashboardFetch(owner.member, "/preferences", {
      headers: { Cookie: `${ACCESS_COOKIE}=${forgedCookie}` },
    });
    expect(response.status).toBe(200);
  });
});

describe("the mailbox's way in", () => {
  test("sends the owner Access signed in back to the dashboard page they came from", async () => {
    const owner = await setupOwner();
    const opened = await dashboardFetch(owner.member, "/mailbox/open?returnTo=%2Fdashboard%2Finbox%2Fmsg_abc", {
      redirect: "manual",
    });
    expect(opened.status).toBe(302);
    expect(opened.headers.get("Location")).toBe("/dashboard/inbox/msg_abc");
    expect(opened.headers.get("Cache-Control")).toBe("no-store");
  });

  test.each([
    ["no return path", ""],
    ["another site", "?returnTo=https%3A%2F%2Fevil.test%2F"],
    ["a protocol-relative URL", "?returnTo=%2F%2Fevil.test%2Fdashboard"],
    ["a doubled slash inside", "?returnTo=%2Fdashboard%2F%2Fevil.test"],
    ["a path outside the dashboard", "?returnTo=%2Fv1%2Fkeys"],
    ["a query", "?returnTo=%2Fdashboard%2F%3Fnext%3D1"],
    ["a look-alike prefix", "?returnTo=%2Fdashboardx"],
  ])("with %s, goes to the dashboard's front page", async (_case, query) => {
    const owner = await setupOwner();
    const opened = await dashboardFetch(owner.member, `/mailbox/open${query}`, { redirect: "manual" });
    expect(opened.headers.get("Location")).toBe("/dashboard/");
  });

  test("needs Access, like the rest of the mailbox", async () => {
    const owner = await setupOwner();
    expect((await dashboardFetch(owner.member, "/mailbox/open", { token: null })).status).toBe(401);
    expect((await dashboardFetch(`${randomName()}@example.test`, "/mailbox/open")).status).toBe(403);
  });
});
