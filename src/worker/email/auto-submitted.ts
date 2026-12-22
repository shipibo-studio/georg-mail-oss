// Mail written by software rather than a person (RFC 3834): auto-replies, notifications, bulk and
// list mail. Agents never reply to it, and what Georg mail sends on its own says so too, so two
// automatic senders cannot answer each other without end.

interface Header {
  key: string;
  value: string;
}

/** Precedence values that RFC 3834 asks automatic responders to leave unanswered. */
const AUTOMATED_PRECEDENCE = new Set(["bulk", "junk", "list", "auto_reply"]);
/** Microsoft's request not to send automatic replies; "None" asks for nothing. */
const SUPPRESSING_AUTO_RESPONSE = /\b(all|autoreply|oof)\b/i;

/** Headers for mail Georg mail writes on its own: notices, verification emails, reports. */
export const AUTO_GENERATED_HEADERS = { "Auto-Submitted": "auto-generated" } as const;
/** Headers for an agent's reply to a message, which a person did not approve one by one. */
export const AUTO_REPLIED_HEADERS = { "Auto-Submitted": "auto-replied" } as const;

/** The value up to its first parameter, lowercased: "auto-replied; owner=…" is "auto-replied". */
function token(value: string): string {
  return (value.split(";")[0] ?? "").trim().toLowerCase();
}

/** True when the headers say a program sent the message, or that its sender wants no automatic reply. */
export function isAutoSubmitted(headers: Header[]): boolean {
  return headers.some(({ key, value }) => {
    switch (key.toLowerCase()) {
      case "auto-submitted":
        return !["", "no"].includes(token(value));
      case "precedence":
        return AUTOMATED_PRECEDENCE.has(token(value));
      case "x-auto-response-suppress":
        return SUPPRESSING_AUTO_RESPONSE.test(value);
      case "x-autoreply":
      case "x-autorespond":
      case "list-id":
        return true;
      default:
        return false;
    }
  });
}
