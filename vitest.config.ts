import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    test: {
      projects: [
        {
          // The Worker, inside workerd with local D1 and R2.
          plugins: [
            cloudflareTest({
              wrangler: { configPath: "./wrangler.jsonc" },
              // Tests never reach remote resources: Workers AI is replaced by a fake where it is used.
              remoteBindings: false,
              miniflare: {
                // A fake token overrides the real one wrangler reads from .env, so tests can never send email.
                // The dashboard tests sign their own Access tokens for this team and audience.
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  // Whatever the install sends with, tests send through a faked Mailtrap.
                  MAIL_PROVIDER: "mailtrap",
                  MAILTRAP_API_KEY: "test-mailtrap-token",
                  ACCESS_TEAM_DOMAIN: "https://georg-test.cloudflareaccess.com",
                  ACCESS_AUD: "test-access-audience",
                  WEBHOOK_SIGNING_KEY: "test-webhook-signing-key",
                  // Delivery reports from Amazon SES, through SNS: the secret in the path and the one topic.
                  SES_EVENTS_TOKEN: "test-ses-events-token",
                  SES_EVENTS_TOPIC_ARN: "arn:aws:sns:us-east-1:123456789012:georg-mail-ses-events",
                  // Billing goes to a faked Creem test API; tests never reach Creem.
                  CREEM_API_KEY: "creem_test_fake-key-for-tests",
                  CREEM_WEBHOOK_SECRET: "test-creem-webhook-secret",
                  CREEM_PRODUCT_ID: "prod_georgmailpaid",
                  CREEM_YEARLY_PRODUCT_ID: "prod_georgmailpaidyearly",
                  // The production URL, whatever .env sets for local development, so tests run the same in CI.
                  PUBLIC_BASE_URL: "https://mail.dasgeorg.cc",
                  // Sign-in goes to a faked Google (test/google-sign-in.ts); tests opt into other modes.
                  GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
                  GOOGLE_CLIENT_SECRET: "test-google-client-secret",
                  SIGNUP_MODE: "open",
                },
              },
            }),
          ],
          test: {
            name: "worker",
            include: ["test/**/*.test.ts"],
            setupFiles: ["./test/apply-migrations.ts"],
          },
        },
        {
          // The dashboard's logic (sanitizing email HTML, recipients, routes, i18n) in a simulated DOM.
          test: {
            name: "dashboard",
            include: ["dashboard/test/**/*.test.ts"],
            environment: "jsdom",
          },
        },
      ],
      coverage: {
        // istanbul instruments the code, so it works inside workerd (the V8 provider does not).
        provider: "istanbul" as const,
        include: ["src/worker/**/*.ts", "dashboard/src/lib/**/*.ts", "dashboard/src/i18n/**/*.ts", "sdk/src/**/*.ts"],
        exclude: ["src/worker/worker-configuration.d.ts"],
        reporter: ["text-summary", "text", "html"],
        // Minimum required by AGENTS.md; CI fails below it.
        thresholds: { lines: 85, statements: 85, functions: 85, branches: 85 },
      },
    },
  };
});
