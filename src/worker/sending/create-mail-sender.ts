import { createCloudflareSender } from "./cloudflare-sender";
import type { MailSender } from "./mail-sender";
import { createMailtrapSender } from "./mailtrap-sender";
import { createResendSender } from "./resend-sender";
import { createSesSender } from "./ses-sender";

export const MAIL_PROVIDERS = ["cloudflare", "resend", "mailtrap", "ses"] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];

export interface MailSenderEnv {
  /** Which provider sends: `cloudflare` (the EMAIL binding), `resend`, `mailtrap` or `ses`. */
  MAIL_PROVIDER?: string;
  EMAIL?: SendEmail;
  RESEND_API_KEY?: string;
  MAILTRAP_API_KEY?: string;
  /** Amazon SES: an IAM user's keys that may only send from the verified domain, and its region. */
  AWS_SES_ACCESS_KEY_ID?: string;
  AWS_SES_SECRET_ACCESS_KEY?: string;
  AWS_SES_REGION?: string;
  /** Optional: an SES configuration set, for bounce and complaint events. */
  AWS_SES_CONFIGURATION_SET?: string;
}

/** Where SES sends from when AWS_SES_REGION is not set: the region dasgeorg.cc is verified in. */
export const DEFAULT_SES_REGION = "us-east-1";

function isMailProvider(value: string): value is MailProvider {
  return (MAIL_PROVIDERS as readonly string[]).includes(value);
}

/**
 * The configured outbound provider. Keys are Worker secrets in production (`wrangler secret put
 * RESEND_API_KEY`) and come from `.env` in local development; Cloudflare needs no key, only the binding.
 */
export function createMailSender(env: MailSenderEnv, fetchImpl?: typeof fetch): MailSender {
  const provider = env.MAIL_PROVIDER || "mailtrap";
  if (!isMailProvider(provider)) {
    throw new Error(`Unknown MAIL_PROVIDER "${provider}". Use one of: ${MAIL_PROVIDERS.join(", ")}.`);
  }
  switch (provider) {
    case "cloudflare":
      return createCloudflareSender(env.EMAIL);
    case "resend":
      return createResendSender({ apiKey: env.RESEND_API_KEY ?? "", fetch: fetchImpl });
    case "mailtrap":
      return createMailtrapSender({ apiToken: env.MAILTRAP_API_KEY ?? "", fetch: fetchImpl });
    case "ses":
      return createSesSender({
        accessKeyId: env.AWS_SES_ACCESS_KEY_ID ?? "",
        secretAccessKey: env.AWS_SES_SECRET_ACCESS_KEY ?? "",
        region: env.AWS_SES_REGION || DEFAULT_SES_REGION,
        ...(env.AWS_SES_CONFIGURATION_SET ? { configurationSet: env.AWS_SES_CONFIGURATION_SET } : {}),
        fetch: fetchImpl,
      });
  }
}
