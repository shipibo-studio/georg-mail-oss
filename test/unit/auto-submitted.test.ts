// Mail written by a program or a list (RFC 3834), which agents never answer.
import { describe, expect, test } from "vitest";
import { isAutoSubmitted } from "../../src/worker/email/auto-submitted";
import { parseEmail } from "../../src/worker/email/parse-email";
import { buildEmail } from "../mail-helpers";

const header = (key: string, value: string) => [{ key, value }];

describe("automatic mail", () => {
  test("is what the Auto-Submitted header says, unless it says no", () => {
    expect(isAutoSubmitted(header("Auto-Submitted", "auto-replied"))).toBe(true);
    expect(isAutoSubmitted(header("auto-submitted", "Auto-Generated; owner-email=x@example.test"))).toBe(true);
    expect(isAutoSubmitted(header("Auto-Submitted", "auto-notified"))).toBe(true);
    expect(isAutoSubmitted(header("Auto-Submitted", "no"))).toBe(false);
    expect(isAutoSubmitted(header("Auto-Submitted", " NO ; comment"))).toBe(false);
    expect(isAutoSubmitted(header("Auto-Submitted", ""))).toBe(false);
  });

  test("includes bulk, junk and list mail, and senders that ask for no automatic reply", () => {
    for (const value of ["bulk", "junk", "list", "auto_reply", "Bulk"]) {
      expect(isAutoSubmitted(header("Precedence", value))).toBe(true);
    }
    expect(isAutoSubmitted(header("Precedence", "first-class"))).toBe(false);
    expect(isAutoSubmitted(header("X-Auto-Response-Suppress", "OOF, AutoReply"))).toBe(true);
    expect(isAutoSubmitted(header("X-Auto-Response-Suppress", "All"))).toBe(true);
    expect(isAutoSubmitted(header("X-Auto-Response-Suppress", "None"))).toBe(false);
    expect(isAutoSubmitted(header("X-Autoreply", "yes"))).toBe(true);
    expect(isAutoSubmitted(header("X-Autorespond", "yes"))).toBe(true);
    expect(isAutoSubmitted(header("List-Id", "Team <team.lists.example.test>"))).toBe(true);
  });

  test("is not mail a person wrote, even with list-like or unrelated headers", () => {
    expect(isAutoSubmitted([])).toBe(false);
    expect(isAutoSubmitted(header("List-Unsubscribe", "<https://example.test/u>"))).toBe(false);
    expect(isAutoSubmitted(header("Subject", "Auto-Submitted: auto-replied"))).toBe(false);
  });

  test("is read from the message's headers when it is parsed", async () => {
    const raw = (headers: string[]) =>
      new TextEncoder().encode(buildEmail({ to: "a@example.test", from: "b@example.test", text: "Hi", headers }))
        .buffer as ArrayBuffer;
    expect((await parseEmail(raw(["Auto-Submitted: auto-replied"]))).autoSubmitted).toBe(true);
    expect((await parseEmail(raw([]))).autoSubmitted).toBe(false);
  });
});
