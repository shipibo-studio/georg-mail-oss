// The sender checks Cloudflare recorded for a received email (SPF, DKIM, DMARC), reduced to what
// the message header shows: one mark per check. The results come from the receiving server, not
// the sender, but the domains in them are the sender's choice, so only the results are shown.
import type { AuthenticationResult, SenderAuthentication } from "../api/types";

export type AuthMethod = "spf" | "dkim" | "dmarc";
/** pass: the check passed; fail: it failed; none: it did not run or could not decide. */
export type AuthTone = "pass" | "fail" | "none";

export interface AuthCheck {
  method: AuthMethod;
  result: AuthenticationResult;
  tone: AuthTone;
}

export const AUTH_LABELS: Record<AuthMethod, string> = { spf: "SPF", dkim: "DKIM", dmarc: "DMARC" };
export const AUTH_MARKS: Record<AuthTone, string> = { pass: "✓", fail: "✗", none: "–" };

const FAILING_RESULTS: ReadonlySet<string> = new Set(["fail", "softfail", "permerror"]);

export function authTone(result: AuthenticationResult): AuthTone {
  if (result === "pass") return "pass";
  return FAILING_RESULTS.has(result) ? "fail" : "none";
}

/** A message can carry several DKIM signatures; one that passes is enough. */
function dkimResult(signatures: SenderAuthentication["dkim"]): AuthenticationResult {
  return signatures.find((signature) => signature.result === "pass")?.result ?? signatures[0]?.result ?? "none";
}

function check(method: AuthMethod, result: AuthenticationResult): AuthCheck {
  return { method, result, tone: authTone(result) };
}

/** SPF, DKIM and DMARC in that order, or null when the message has no results to show (imported or sent mail). */
export function authenticationChecks(authentication: SenderAuthentication | null | undefined): AuthCheck[] | null {
  if (!authentication) return null;
  return [
    check("spf", authentication.spf?.result ?? "none"),
    check("dkim", dkimResult(authentication.dkim ?? [])),
    check("dmarc", authentication.dmarc?.result ?? "none"),
  ];
}
