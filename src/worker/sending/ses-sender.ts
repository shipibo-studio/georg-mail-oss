// Sends through Amazon SES (API v2, SendEmail with simple content), signed with SigV4 over fetch: no
// AWS SDK, so it runs on Workers Free. The IAM user behind the keys should only be allowed to send
// from the verified domain (docs/plan.md, "Amazon SES").
import { MAIL_SEND_TIMEOUT_MS, MAX_PROVIDER_ERROR_CHARS } from "../config";
import { type AwsCredentials, signRequest } from "./aws-signature";
import { MailSendError, type MailSender, type OutboundMessage, type SendResult } from "./mail-sender";
import { formatAddress } from "./resend-sender";

const SERVICE = "ses";
const SEND_PATH = "/v2/email/outbound-emails";
const CHARSET = "UTF-8";
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;
// SES names a throttle in the error type even when the status is 400.
const THROTTLING_ERRORS = new Set(["TooManyRequestsException", "ThrottlingException", "LimitExceededException"]);
const REGION_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d$/;

export interface SesSenderOptions extends AwsCredentials {
  region: string;
  /** A configuration set for SES events (bounces, complaints), when one is set up. */
  configurationSet?: string;
  /** Injectable for tests; defaults to the runtime's fetch. */
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Injectable for tests; the signing time. */
  now?: () => Date;
}

const content = (data: string) => ({ Data: data, Charset: CHARSET });

/** The neutral message in SES's shape. Recipients and the sender are formatted like Resend's. */
export function toSesBody(message: OutboundMessage, configurationSet?: string) {
  return {
    FromEmailAddress: formatAddress(message.from),
    Destination: {
      ToAddresses: message.to.map(formatAddress),
      ...(message.cc?.length ? { CcAddresses: message.cc.map(formatAddress) } : {}),
    },
    Content: {
      Simple: {
        Subject: content(message.subject),
        Body: {
          ...(message.text !== undefined ? { Text: content(message.text) } : {}),
          ...(message.html !== undefined ? { Html: content(message.html) } : {}),
        },
        ...(message.headers
          ? { Headers: Object.entries(message.headers).map(([Name, Value]) => ({ Name, Value })) }
          : {}),
        ...(message.attachments?.length
          ? {
              Attachments: message.attachments.map((file) => ({
                FileName: file.filename,
                ContentType: file.contentType,
                RawContent: file.content,
                ContentDisposition: "ATTACHMENT",
                ContentTransferEncoding: "BASE64",
              })),
            }
          : {}),
      },
    },
    ...(message.category ? { EmailTags: [{ Name: "category", Value: message.category.replace(/[^\w-]/g, "_") }] } : {}),
    ...(configurationSet ? { ConfigurationSetName: configurationSet } : {}),
  };
}

interface SesErrorBody {
  message?: unknown;
  Message?: unknown;
  MessageId?: unknown;
}

async function readJson(response: Response): Promise<SesErrorBody> {
  try {
    return (await response.json()) as SesErrorBody;
  } catch {
    return {};
  }
}

/** Whether trying again later can succeed: throttles and outages, never a rejected message. */
function isRetryable(response: Response): boolean {
  const errorType = (response.headers.get("x-amzn-errortype") ?? "").split(":")[0] ?? "";
  return (
    response.status === HTTP_TOO_MANY_REQUESTS ||
    response.status >= HTTP_SERVER_ERROR_MIN ||
    THROTTLING_ERRORS.has(errorType)
  );
}

/** Sends through Amazon SES. The keys only ever sign the request; they are never sent or logged. */
export function createSesSender(options: SesSenderOptions): MailSender {
  if (!options.accessKeyId || !options.secretAccessKey) {
    throw new Error("AWS_SES_ACCESS_KEY_ID and AWS_SES_SECRET_ACCESS_KEY are not configured.");
  }
  if (!REGION_PATTERN.test(options.region)) throw new Error(`AWS_SES_REGION "${options.region}" is not a region.`);
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? MAIL_SEND_TIMEOUT_MS;
  const now = options.now ?? (() => new Date());
  const url = `https://email.${options.region}.amazonaws.com${SEND_PATH}`;

  return {
    async send(message: OutboundMessage): Promise<SendResult> {
      const body = JSON.stringify(toSesBody(message, options.configurationSet));
      const headers = await signRequest(
        {
          method: "POST",
          url,
          headers: { "content-type": "application/json" },
          body,
          region: options.region,
          service: SERVICE,
          now: now(),
        },
        options,
      );
      let response: Response;
      try {
        response = await fetchImpl(url, { method: "POST", headers, body, signal: AbortSignal.timeout(timeoutMs) });
      } catch (error) {
        throw new MailSendError("Amazon SES could not be reached.", { status: null, retryable: true, cause: error });
      }

      const answer = await readJson(response);
      if (!response.ok || typeof answer.MessageId !== "string") {
        const reason = answer.message ?? answer.Message;
        const detail = typeof reason === "string" ? reason.slice(0, MAX_PROVIDER_ERROR_CHARS) : "no details";
        throw new MailSendError(`Amazon SES rejected the email: ${detail}.`, {
          status: response.status,
          retryable: isRetryable(response),
        });
      }
      return { messageIds: [answer.MessageId] };
    },
  };
}
