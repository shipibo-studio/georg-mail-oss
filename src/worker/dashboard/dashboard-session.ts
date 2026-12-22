// The dashboard is protected by Cloudflare Access (Google sign-in). Access puts a signed JWT in
// the Cf-Access-Jwt-Assertion header on the paths it guards, and the same JWT in its CF_Authorization
// cookie on every path of the host; the Worker verifies it itself instead of trusting that the edge
// rule is configured, then maps the verified email to an account through dashboard_members.
import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import { accounts, dashboardMembers, plans } from "../db/schema";
import { ApiError } from "../errors";
import type { MailEnv } from "../http/mail-env";

export const ACCESS_JWT_HEADER = "Cf-Access-Jwt-Assertion";
/**
 * Where Access keeps the same token in the browser. Read where the edge adds no header: the hosted
 * product guards only the personal mailbox with Access, and the owner's workspace calls still carry it.
 */
export const ACCESS_COOKIE = "CF_Authorization";
// Access signs with RS256; pinning it refuses tokens that try another algorithm with the same keys.
const ACCESS_ALGORITHMS = ["RS256"];
/** State-changing dashboard requests must carry it: a cross-site form or link cannot add headers. */
export const DASHBOARD_REQUEST_HEADER = "X-Georg-Dashboard";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// One key set per Access team, reused across requests in the same isolate (it caches the keys).
const keySets = new Map<string, JWTVerifyGetKey>();

function keySetFor(teamDomain: string): JWTVerifyGetKey {
  let keySet = keySets.get(teamDomain);
  if (!keySet) {
    keySet = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", teamDomain));
    keySets.set(teamDomain, keySet);
  }
  return keySet;
}

/**
 * The Access issuer, exactly as it appears in the token's `iss` claim ("https://team.cloudflareaccess.com"),
 * whether the setting was written with or without the scheme or a trailing slash.
 */
export function accessIssuer(teamDomain: string): string {
  const value = teamDomain.trim();
  return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).origin;
}

async function verifiedEmail(token: string, teamDomain: string, audience: string): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, keySetFor(teamDomain), {
      issuer: teamDomain,
      audience,
      algorithms: ACCESS_ALGORITHMS,
    });
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!email) throw new Error("no email claim");
    return email;
  } catch {
    throw new ApiError("unauthorized", "The dashboard session is invalid or expired.", {
      hint: "Sign in again through Cloudflare Access.",
    });
  }
}

/** Cross-site request forgery: the session is a cookie, so writes must prove they come from the app. */
export function assertSameOriginWrite(
  method: string,
  origin: string | undefined,
  marker: string | undefined,
  publicBaseUrl: string,
) {
  if (SAFE_METHODS.has(method)) return;
  if (marker !== "1" || origin !== new URL(publicBaseUrl).origin) {
    throw new ApiError("forbidden", "This request did not come from the dashboard.", {
      hint: `Send it from the dashboard with the ${DASHBOARD_REQUEST_HEADER}: 1 header.`,
    });
  }
}

/** The Access token of this request: the edge's header, else the browser's Access cookie. */
export function accessToken(context: Context): string | undefined {
  return context.req.header(ACCESS_JWT_HEADER) ?? getCookie(context, ACCESS_COOKIE);
}

/**
 * The email Cloudflare Access verified for this request, after checking that Access is configured
 * and that a write comes from the dashboard. It says who is signed in, not that they are a member.
 */
export async function accessIdentity<E extends MailEnv>(context: Context<E>): Promise<string> {
  const { ACCESS_TEAM_DOMAIN: configuredTeamDomain, ACCESS_AUD: configuredAudience } = context.env;
  const audience = configuredAudience?.trim();
  if (!configuredTeamDomain?.trim() || !audience) {
    throw new ApiError("unavailable", "The dashboard is not configured.", {
      hint: "Set ACCESS_TEAM_DOMAIN and ACCESS_AUD for the Cloudflare Access application.",
    });
  }
  assertSameOriginWrite(
    context.req.method,
    context.req.header("Origin"),
    context.req.header(DASHBOARD_REQUEST_HEADER),
    context.env.PUBLIC_BASE_URL,
  );
  const token = accessToken(context);
  if (!token) {
    throw new ApiError("unauthorized", "Sign in to open the dashboard.", {
      hint: "The dashboard is served behind Cloudflare Access.",
    });
  }
  return verifiedEmail(token, accessIssuer(configuredTeamDomain), audience);
}

/** Says who is signed in, by the email it verified, or throws `unauthorized`. */
export type DashboardIdentity = (context: Context<MailEnv>) => Promise<string>;

/**
 * The dashboard API's session: a verified email that belongs to a member of an account. Editions
 * choose how the email is verified; the open-source mail client only knows Cloudflare Access.
 */
export const createDashboardSession = (identify: DashboardIdentity) =>
  createMiddleware<MailEnv>(async (context, next) => {
    const email = await identify(context);

    const [member] = await context
      .get("db")
      .select({ account: accounts, plan: plans })
      .from(dashboardMembers)
      .innerJoin(accounts, eq(accounts.id, dashboardMembers.accountId))
      .innerJoin(plans, eq(plans.id, accounts.planId))
      .where(eq(dashboardMembers.email, email))
      .limit(1);
    if (!member) {
      throw new ApiError("forbidden", "This account has no access to the dashboard.", {
        hint: "Ask the owner to add your email to the dashboard members.",
      });
    }
    context.set("dashboard", { email, account: member.account, plan: member.plan });
    await next();
  });

export const requireDashboardSession = createDashboardSession(accessIdentity);
