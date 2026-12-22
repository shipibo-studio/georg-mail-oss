// Mail that can hand over an account: a password reset, or a security notice (a new sign-in, a
// changed password, email or second factor). A code or link from it in an agent's hands is enough to
// take the account, so agents do not get them unless their key is allowed to (docs/plan.md,
// "Sensitive mail"). Rules only, no model, in English, Spanish and Portuguese, on text folded to
// lowercase without accents. They lean towards withholding: a false match only means the agent is
// told to ask the owner, while a miss hands over the account.
import { SENSITIVE_KINDS, type SensitiveKind } from "../db/schema";
import { foldForSearch } from "../messages/text-folding";

export { SENSITIVE_KINDS, type SensitiveKind };

/** How much of the visible text is read: what an email is about comes first. */
const MAX_SCANNED_CHARS = 5_000;

/**
 * Sentences that only warn ("if this wasn't you, reset your password") say nothing about what the
 * email is: sign-in codes and sign-up emails carry them, and they are skipped.
 */
const CONDITIONAL_WARNING = new RegExp(
  [
    String.raw`\bif\s+(?:you|this|it)\s+(?:did\s*n.?t|did\s+not|have\s*n.?t|have\s+not|was\s*n.?t|was\s+not)\b`,
    String.raw`\bsi\s+no\s+(?:fuiste|solicitaste|reconoces|has\s+solicitado|realizaste|eras)\b`,
    String.raw`\bse\s+(?:nao\s+foi|voce\s+nao)\b`,
  ].join("|"),
);

const PASSWORD_RESET: RegExp[] = [
  // English
  /\b(?:reset|recover)\s+(?:your\s+|the\s+|a\s+)?(?:account\s+)?password\b/,
  /\bpassword\s+(?:reset|recovery|change\s+request)\b/,
  /\bforgot\s+(?:your\s+)?password\b/,
  /\baccount\s+recovery\b/,
  // Spanish (folded: contrasena)
  /\b(?:restablec|reestablec|recuper|restaur)\w*\s+(?:tu\s+|su\s+|la\s+)?contrasena\b/,
  /\b(?:restablecimiento|recuperacion|solicitud\s+de\s+cambio)\s+de\s+(?:tu\s+|su\s+|la\s+)?contrasena\b/,
  /\bolvidaste\s+(?:tu\s+|la\s+)?contrasena\b/,
  /\brecuper\w*\s+(?:tu\s+|su\s+)?cuenta\b/,
  // Portuguese (folded: redefinicao)
  /\b(?:redefin|recuper)\w*\s+(?:a\s+|sua\s+)?senha\b/,
  /\b(?:redefinicao|recuperacao|solicitacao\s+de\s+alteracao)\s+(?:de\s+|da\s+)(?:sua\s+)?senha\b/,
  /\besqueceu\s+(?:a\s+|sua\s+)?senha\b/,
  /\brecuper\w*\s+(?:a\s+|sua\s+)?conta\b/,
];

const ACCOUNT_SECURITY: RegExp[] = [
  // English
  /\bsecurity\s+(?:alert|notice|notification)\b/,
  /\bnew\s+(?:sign[\s-]?in|login|log[\s-]in)\s+(?:to|from|on|detected|attempt)\b/,
  /\bnew\s+device\s+(?:signed|logged|sign[\s-]?in|login|detected)\b/,
  /\b(?:signed|logged)\s+in\s+(?:from|on)\s+a\s+new\s+device\b/,
  /\b(?:unusual|suspicious)\s+(?:sign[\s-]?in|login|activity)\b/,
  /\bpassword\s+(?:was|has\s+been)\s+(?:changed|reset|updated)\b/,
  /\b(?:two[\s-]factor|2fa|mfa|two[\s-]step)\b[^.]{0,40}\b(?:disabled|turned\s+off|removed)\b/,
  /\b(?:email\s+address|recovery\s+email|phone\s+number)\s+(?:was\s+|has\s+been\s+)?(?:changed|updated|removed)\b/,
  /\bconfirm\s+(?:your\s+)?(?:new\s+)?email\s+(?:address\s+)?change\b/,
  // Spanish
  /\balerta\s+de\s+seguridad\b/,
  /\bnuevo\s+inicio\s+de\s+sesion\s+(?:en|desde|detectado)\b/,
  /\bactividad\s+(?:inusual|sospechosa)\b/,
  /\bcontrasena\s+(?:ha\s+sido|fue)\s+(?:cambiada|modificada|restablecida)\b/,
  /\bcambio\s+de\s+(?:tu\s+|su\s+)?(?:correo|direccion\s+de\s+correo)\b/,
  // Portuguese
  /\balerta\s+de\s+seguranca\b/,
  /\bnovo\s+(?:login|acesso)\s+(?:a|na|em|no|detectado|de)\b/,
  /\batividade\s+(?:incomum|suspeita)\b/,
  /\bsenha\s+(?:foi\s+)?(?:alterada|redefinida)\b/,
  /\balteracao\s+(?:de|do)\s+e-?mail\b/,
];

/** Paths of reset links: only the email's main link counts, not one in a footer. */
const RESET_LINK_PATH =
  /(?:reset|forgot|recover|lost)[-_/]?password|password[-_/]?(?:reset|recovery|forgot)|\/recover(?:y)?(?:[/?#]|$)/;

function linkPath(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`.toLowerCase();
  } catch {
    return "";
  }
}

/** The subject and the opening of the text, folded, without the sentences that only warn. */
function statements(subject: string | null, text: string | null): string {
  // A subject is one statement, even when a header folded it over lines.
  const heading = (subject ?? "").replace(/\s+/g, " ");
  return foldForSearch(`${heading}\n${(text ?? "").slice(0, MAX_SCANNED_CHARS)}`)
    .split(/[.!?\n]+/)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter((sentence) => sentence && !CONDITIONAL_WARNING.test(sentence))
    .join(". ");
}

export interface SensitiveInput {
  subject: string | null;
  /** The visible text a person reads. */
  text: string | null;
  links: { url: string; isVerification: boolean }[];
}

/** Which kind of account-handing mail this is, or null for everything else. */
export function classifySensitive(input: SensitiveInput): SensitiveKind | null {
  const words = statements(input.subject, input.text);
  const resetLink = input.links.some((link) => link.isVerification && RESET_LINK_PATH.test(linkPath(link.url)));
  if (resetLink || PASSWORD_RESET.some((pattern) => pattern.test(words))) return "password_reset";
  return ACCOUNT_SECURITY.some((pattern) => pattern.test(words)) ? "account_security" : null;
}
