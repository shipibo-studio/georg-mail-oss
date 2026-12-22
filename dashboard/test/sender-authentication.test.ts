import { describe, expect, test } from "vitest";
import type { AuthenticationResult, SenderAuthentication } from "../src/api/types";
import { authenticationChecks, authTone } from "../src/lib/sender-authentication";

const tones = (authentication: SenderAuthentication | null | undefined) =>
  authenticationChecks(authentication)?.map((check) => `${check.method}:${check.tone}`);

describe("sender checks", () => {
  test("a message that passed everything shows three passes, in SPF, DKIM, DMARC order", () => {
    const authentication: SenderAuthentication = {
      dkim: [{ result: "pass", domain: "dasgeorg.cc" }],
      spf: { result: "pass", domain: "mt74.dasgeorg.cc" },
      dmarc: { result: "pass", headerFrom: "dasgeorg.cc" },
    };
    expect(tones(authentication)).toEqual(["spf:pass", "dkim:pass", "dmarc:pass"]);
  });

  test("one passing DKIM signature is enough, whatever its position", () => {
    const authentication: SenderAuthentication = {
      dkim: [
        { result: "fail", domain: "relay.test" },
        { result: "pass", domain: "acme.test" },
      ],
      spf: null,
      dmarc: null,
    };
    expect(authenticationChecks(authentication)?.[1]).toEqual({ method: "dkim", result: "pass", tone: "pass" });
  });

  test("a message without signatures or results shows each check as not run", () => {
    expect(tones({ dkim: [], spf: null, dmarc: null })).toEqual(["spf:none", "dkim:none", "dmarc:none"]);
  });

  test("the first DKIM result stands when none passed", () => {
    expect(
      authenticationChecks({ dkim: [{ result: "permerror", domain: null }], spf: null, dmarc: null })?.[1],
    ).toEqual({
      method: "dkim",
      result: "permerror",
      tone: "fail",
    });
  });

  test("no results at all (imported or sent mail) shows nothing", () => {
    expect(authenticationChecks(null)).toBeNull();
    expect(authenticationChecks(undefined)).toBeNull();
  });

  test("fail, softfail and permerror are failures; the rest did not decide", () => {
    const results: AuthenticationResult[] = ["pass", "fail", "softfail", "permerror", "neutral", "none", "temperror"];
    expect(results.map(authTone)).toEqual(["pass", "fail", "fail", "fail", "none", "none", "none"]);
  });

  test("an unknown result from a newer server is treated as undecided, never as a pass", () => {
    expect(authTone("bestguesspass" as AuthenticationResult)).toBe("none");
  });

  test("a payload without its dkim list still renders", () => {
    const partial = { spf: { result: "pass", domain: null }, dmarc: null } as unknown as SenderAuthentication;
    expect(tones(partial)).toEqual(["spf:pass", "dkim:none", "dmarc:none"]);
  });
});
