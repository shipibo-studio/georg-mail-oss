// AWS Signature Version 4 for one JSON request, with Web Crypto and nothing else, so the Amazon SES
// adapter needs no SDK and runs on Workers Free. Only what a POST to SES needs: no query string, no
// session token, a fixed list of signed headers.
// Reference: https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-create-signed-request.html

const encoder = new TextEncoder();
const ALGORITHM = "AWS4-HMAC-SHA256";

export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
}

export interface SignableRequest {
  method: string;
  url: string;
  /** Headers to sign and send; `host` and `x-amz-date` are added. */
  headers: Record<string, string>;
  body: string;
  region: string;
  service: string;
  /** When it is signed; AWS refuses signatures more than 5 minutes off. */
  now: Date;
}

const toHex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

async function sha256Hex(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function hmac(key: ArrayBuffer | Uint8Array, value: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(value));
}

/** "20261108T120000Z" and "20261108", as SigV4 writes the time and the date. */
export function amzDates(now: Date): { amzDate: string; dateStamp: string } {
  const amzDate = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

/** The headers to send, Authorization included, for the request as given. */
export async function signRequest(
  request: SignableRequest,
  credentials: AwsCredentials,
): Promise<Record<string, string>> {
  const url = new URL(request.url);
  const { amzDate, dateStamp } = amzDates(request.now);
  const headers: Record<string, string> = { ...request.headers, host: url.host, "x-amz-date": amzDate };
  const names = Object.keys(headers)
    .map((name) => name.toLowerCase())
    .sort();
  const lowered = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
  const canonicalHeaders = names.map((name) => `${name}:${String(lowered[name]).trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [
    request.method,
    url.pathname || "/",
    "",
    canonicalHeaders,
    signedHeaders,
    await sha256Hex(request.body),
  ].join("\n");

  const scope = `${dateStamp}/${request.region}/${request.service}/aws4_request`;
  const stringToSign = [ALGORITHM, amzDate, scope, await sha256Hex(canonicalRequest)].join("\n");
  let key = await hmac(encoder.encode(`AWS4${credentials.secretAccessKey}`), dateStamp);
  for (const part of [request.region, request.service, "aws4_request"]) key = await hmac(key, part);
  const signature = toHex(await hmac(key, stringToSign));

  return {
    ...headers,
    authorization: `${ALGORITHM} Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}
