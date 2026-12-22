// Amazon SES without its SDK: SigV4 signing checked against AWS's own test suite, the message in
// SES's shape, and which failures are worth retrying.
import { describe, expect, test, vi } from "vitest";
import { amzDates, signRequest } from "../../src/worker/sending/aws-signature";
import { MailSendError, type OutboundMessage } from "../../src/worker/sending/mail-sender";
import { createSesSender, toSesBody } from "../../src/worker/sending/ses-sender";

// AWS Signature Version 4 test suite, "post-vanilla": its documented credentials, time and signature.
const SUITE_CREDENTIALS = { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" };
const SUITE_TIME = new Date("2015-08-30T12:36:00Z");

const message: OutboundMessage = {
  from: { email: "no-reply@dasgeorg.cc", name: 'Georg "mail"\r\nBcc: x@evil.test' },
  to: [{ email: "owner@example.test" }],
  cc: [{ email: "team@example.test", name: "Team" }],
  subject: "Approve the deploy?",
  text: "Plain text",
  html: "<p>HTML</p>",
  headers: { "Auto-Submitted": "auto-generated", "In-Reply-To": "<a@b>" },
  attachments: [{ filename: "a.pdf", contentType: "application/pdf", content: "JVBERi0=" }],
  category: "Notify hook!",
};

const sender = (fetchImpl: typeof fetch) =>
  createSesSender({
    accessKeyId: "AKIDTEST",
    secretAccessKey: "secret-key",
    region: "us-east-1",
    fetch: fetchImpl,
    now: () => SUITE_TIME,
  });

describe("SigV4", () => {
  test("matches AWS's post-vanilla test", async () => {
    const headers = await signRequest(
      {
        method: "POST",
        url: "https://example.amazonaws.com/",
        headers: {},
        body: "",
        region: "us-east-1",
        service: "service",
        now: SUITE_TIME,
      },
      SUITE_CREDENTIALS,
    );
    expect(headers).toEqual({
      host: "example.amazonaws.com",
      "x-amz-date": "20150830T123600Z",
      authorization:
        "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5da7c1a2acd57cee7505fc6676e4e544621c30862966e37dddb68e92efbe5d6b",
    });
  });

  test("signs every header it sends, by lowercase name, and the body", async () => {
    const request = {
      method: "POST",
      url: "https://email.us-east-1.amazonaws.com/v2/email/outbound-emails",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      region: "us-east-1",
      service: "ses",
      now: SUITE_TIME,
    };
    const signed = await signRequest(request, SUITE_CREDENTIALS);
    expect(signed.authorization).toContain("SignedHeaders=content-type;host;x-amz-date,");
    const otherBody = await signRequest({ ...request, body: "{ }" }, SUITE_CREDENTIALS);
    expect(otherBody.authorization).not.toBe(signed.authorization);
    expect(amzDates(new Date("2026-11-08T09:05:07.123Z"))).toEqual({
      amzDate: "20261108T090507Z",
      dateStamp: "20261108",
    });
  });
});

describe("the message in SES's shape", () => {
  test("keeps every part, with the sender's name unable to add a header or a recipient", () => {
    expect(toSesBody(message, "georg-mail")).toEqual({
      FromEmailAddress: '"Georg \\"mail\\" Bcc: x@evil.test" <no-reply@dasgeorg.cc>',
      Destination: { ToAddresses: ["owner@example.test"], CcAddresses: ['"Team" <team@example.test>'] },
      Content: {
        Simple: {
          Subject: { Data: "Approve the deploy?", Charset: "UTF-8" },
          Body: { Text: { Data: "Plain text", Charset: "UTF-8" }, Html: { Data: "<p>HTML</p>", Charset: "UTF-8" } },
          Headers: [
            { Name: "Auto-Submitted", Value: "auto-generated" },
            { Name: "In-Reply-To", Value: "<a@b>" },
          ],
          Attachments: [
            {
              FileName: "a.pdf",
              ContentType: "application/pdf",
              RawContent: "JVBERi0=",
              ContentDisposition: "ATTACHMENT",
              ContentTransferEncoding: "BASE64",
            },
          ],
        },
      },
      EmailTags: [{ Name: "category", Value: "Notify_hook_" }],
      ConfigurationSetName: "georg-mail",
    });
  });

  test("leaves out what the message does not have", () => {
    const minimal = { from: { email: "a@dasgeorg.cc" }, to: [{ email: "b@x.test" }], subject: "S", text: "T" };
    expect(toSesBody(minimal)).toEqual({
      FromEmailAddress: "a@dasgeorg.cc",
      Destination: { ToAddresses: ["b@x.test"] },
      Content: {
        Simple: { Subject: { Data: "S", Charset: "UTF-8" }, Body: { Text: { Data: "T", Charset: "UTF-8" } } },
      },
    });
  });
});

describe("sending", () => {
  test("posts the signed request to the region's endpoint and returns SES's message id", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ MessageId: "0100-abc" }));
    expect(await sender(fetchImpl).send(message)).toEqual({ messageIds: ["0100-abc"] });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    const headers = init?.headers as Record<string, string>;
    expect(headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDTEST\/20150830\/us-east-1\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(JSON.stringify(init)).not.toContain("secret-key");
  });

  test("a rejected message is final; throttles, outages and network errors can be retried", async () => {
    const failure = async (response: Response | Error) => {
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        if (response instanceof Error) throw response;
        return response;
      });
      return sender(fetchImpl)
        .send(message)
        .catch((error: unknown) => error as MailSendError);
    };
    const rejected = await failure(
      Response.json(
        { message: "Email address is not verified." },
        { status: 400, headers: { "x-amzn-errortype": "MessageRejected:http://internal.amazon.com/" } },
      ),
    );
    expect(rejected).toBeInstanceOf(MailSendError);
    expect(rejected).toMatchObject({ status: 400, retryable: false });
    expect((rejected as MailSendError).message).toBe("Amazon SES rejected the email: Email address is not verified..");

    const throttled = await failure(
      Response.json(
        { message: "Maximum sending rate exceeded." },
        {
          status: 400,
          headers: { "x-amzn-errortype": "TooManyRequestsException" },
        },
      ),
    );
    expect(throttled).toMatchObject({ retryable: true });
    expect(await failure(new Response("busy", { status: 503 }))).toMatchObject({ status: 503, retryable: true });
    expect(await failure(new Response("slow down", { status: 429 }))).toMatchObject({ retryable: true });
    expect(await failure(new TypeError("network down"))).toMatchObject({ status: null, retryable: true });
    expect(await failure(Response.json({}))).toMatchObject({ status: 200, retryable: false });
  });

  test("needs its keys and a real region", () => {
    expect(() => createSesSender({ accessKeyId: "", secretAccessKey: "s", region: "us-east-1" })).toThrow(
      "AWS_SES_ACCESS_KEY_ID",
    );
    expect(() => createSesSender({ accessKeyId: "a", secretAccessKey: "s", region: "evil.test/x" })).toThrow(
      "is not a region",
    );
  });
});
