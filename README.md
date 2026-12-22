<picture>
  <source media="(prefers-color-scheme: dark)" srcset="vendor/georg-ds/src/brand/mail-symbol-dark.svg">
  <img src="vendor/georg-ds/src/brand/mail-symbol-light.svg" alt="Georg mail" height="56">
</picture>

# Georg mail

[![CI](https://github.com/shipibo-studio/georg-mail-oss/actions/workflows/ci.yml/badge.svg)](https://github.com/shipibo-studio/georg-mail-oss/actions/workflows/ci.yml)

A mail client for your own domain that you host on your Cloudflare account, and that runs on the **free Workers plan**. Mail arrives through Cloudflare Email Routing, is kept in D1 and R2, and you read and send it from a fast web app behind Cloudflare Access.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/shipibo-studio/georg-mail-oss)

![Georg mail in dark mode: the inbox, and a phishing email open with a High risk warning, an unverified sender and its link marked](docs/images/screenshots/01-inbox-dark.png)

## What it does

- **Inbox, Sent, Drafts, Archive, Spam and Trash**, with keyboard shortcuts (J/K to move, E to archive, ! to report spam, C to compose, ⌘K for everything else).
- **Sending** through [Resend](https://resend.com) (free plan available) or Mailtrap, with replies that thread, recipients as chips and attachments up to 5 MB per message.
- **Drafts** saved on the server as you type, so they follow you to every device.
- **Spam filtering** without a third-party service: forged senders (DMARC), risky content from strangers, and your own Spam / Not spam choices per sender.
- **Search** across subject, sender and the visible text, ignoring case and accents, with `"exact phrases"`, `-word` to leave words out, and `from:`, `has:attachment`, `after:` and `before:` filters. Search terms never leave your browser in a URL.
- **Import** your old mail: a Zoho Mail export, `.mbox` or `.eml` files, with dates kept and duplicates skipped.
- **A forwarded copy** of every new email to the address you sign in with, if you want one.
- **Email HTML is safe to open**: it runs no code and loads no tracker until you ask for images.
- **Installs as an app** on a phone or a computer, with its own icon and window. Without a connection it still opens and says so; your mail is never kept in the browser for offline use.
- **Updates in one click**: it tells you when a new version is out and, once you confirm, commits it to your copy for Cloudflare to deploy, never touching your settings or your own changes.
- Light and dark themes, accent colors, and display preferences that follow you to every device, in English, Spanish (Latin America) and Portuguese (Brazil).

It keeps one mailbox for its owner. It is not a multi-user mail server.

## Limits

What it does not do, and what happens when a limit is reached. Every number is in [Self-hosting](docs/self-hosting.md#limits).

- **One mailbox, one owner.** Up to 10 extra addresses deliver into it; there are no separate mailboxes for other people yet.
- **The web app only.** No IMAP or SMTP: phone and desktop mail apps cannot connect to it. On a phone, [install the web app](docs/self-hosting.md#install-it-as-an-app). It needs a connection to show mail, and does not send push notifications yet.
- **Large messages are kept, not read.** A message over 512 KB is stored whole with its headers shown, and you download the original: reading it would pass Workers Free's 10 ms of CPU per request.
- **A full mailbox refuses new mail for a while.** Past 300 MB of text in D1 or 2 GB of originals in R2, new mail gets a temporary error (452), so senders retry for a few days while you delete mail or empty Trash and Spam. The forwarded copy, if on, still goes out.
- **Sending is small.** 40 recipients a day and 5 MB of attachments per message, within your provider's own free quota.
- **Search reads text, not files.** Subject, sender and the visible text; never what is inside attachments.
- **Older mail is not there until you import it.** Mail arrives from the moment your domain's MX points to Email Routing.
- **No outside security review yet.** The code is tested (85% coverage minimum) and email HTML runs nothing, but no independent audit has signed off. Report problems privately: [SECURITY.md](SECURITY.md).

## What it keeps, and who sees it

Everything stays in **your** Cloudflare account; there is no Georg service in the middle.

- **Where your mail lives.** Text, HTML, headers and the search index are rows in your D1 database, and the original messages and attachments are objects in your R2 bucket. **The app does not encrypt them:** Cloudflare encrypts both at rest, and whoever can open your Cloudflare account, or your database and bucket, can read your mail. The search index holds the words of every subject and message, readable.
- **How long.** Mail stays until you delete it. Trash and Spam empty themselves after 30 days. Nothing else expires.
- **Who else sees something.** Your sending provider (Resend or Mailtrap) sees the recipients and text of what you send, not what you receive. If you turn on the forwarded copy, Cloudflare Email Routing hands each new email to that address too. Opening an update asks GitHub or GitLab for the newest release and nothing about you.
- **No telemetry.** This client has no analytics or tracking code, so it reports nothing about how you use it. Email HTML runs no code and loads no image or tracker until you ask for images.

## Screenshots

All with example data.

![Settings, Appearance: theme, accent color, language, sender avatars, time format and interface sounds](docs/images/screenshots/02-settings-dark.png)

![Light mode with a green accent: a verification email with its detected code, and a new message being written](docs/images/screenshots/03-compose-light.png)

## What you need

- A Cloudflare account. The free plan is enough: Workers, D1, R2, Email Routing and Access (up to 50 users) all have free tiers. You can create it during the deploy.
- Your domain on that account, using Cloudflare's nameservers. Do this first: moving nameservers can take from minutes to a day.
- A GitHub or GitLab account, for the Deploy button (it copies this repository to your account). Not needed if you deploy from the command line.
- A sending provider: a free [Resend](https://resend.com) account with your domain verified.

Switching your domain's mail to Email Routing replaces its current MX records: mail stops going to your old provider. Read [Self-hosting](docs/self-hosting.md) before you start.

## Install

1. Press **Deploy to Cloudflare** above. It copies this repository to your GitHub account, creates the database and the storage bucket, and deploys the Worker. Or deploy from your computer with the CLI: see [Self-hosting](docs/self-hosting.md#deploy-from-the-command-line).
2. Give the Worker its own subdomain (for example `mail.example.com`) and put it behind Cloudflare Access.
3. Set its secrets: the Access team and audience, and your Resend API key.
4. Send your domain's mail to the Worker with Email Routing.
5. Open `https://mail.example.com/dashboard`. The first person Access lets in creates the mailbox and becomes its owner.

Every step, and where to find each setting in Cloudflare and Resend, is in **[docs/self-hosting.md](docs/self-hosting.md)**.

**Installing with a coding agent?** Point Claude Code, Codex or OpenCode at [`skills/install-georg-mail/SKILL.md`](skills/install-georg-mail/SKILL.md) (or [`llms.txt`](llms.txt)): it runs the commands, and leaves to you the steps that are yours, such as the secrets, who may sign in and moving your domain's mail.

```text
Install Georg mail from https://github.com/shipibo-studio/georg-mail-oss on my Cloudflare account,
following skills/install-georg-mail/SKILL.md step by step. Stop and ask me at each step that is mine.
I type every secret into `wrangler secret put` myself: never ask me for one in the chat, never print one.
```

## Development

Node.js 24 and pnpm:

```sh
pnpm install
pnpm dashboard:mock    # the app with an in-memory mailbox, no Cloudflare needed
pnpm dev               # the Worker with local D1 and R2
pnpm test              # unit and end-to-end tests inside the Workers runtime
pnpm test:dashboard    # the app in a browser, on a desktop and a phone (Playwright)
```

`pnpm lint`, `pnpm typecheck` and `pnpm test:coverage` (85% minimum) run in CI on every pull request.

## How this repository is made

This mail client is the open-source part of **Georg mail**, a hosted product by Shipibo Studio that also gives AI agents disposable inboxes. It is built in that product's repository and published here with every release, so pull requests are welcome but are applied there and come back with the next release. Bugs and ideas: open an issue.

## License

[MIT](LICENSE). The design system in `vendor/georg-ds` is also MIT ([its license](vendor/georg-ds/LICENSE)).

The license covers the code, not the name: "Georg" and the Georg logo identify Shipibo Studio's products. If you publish a modified version, give it another name.
