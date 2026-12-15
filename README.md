<p align="center">
  <img src="assets/logo.svg" alt="EchoPulsar logo" width="128" height="128" />
</p>

<h1 align="center">EchoPulsar</h1>

<p align="center">
  Capture, inspect, verify and replay webhooks on your own machine.
</p>

<p align="center">
  <a href="https://github.com/gabrielbanzai/echo-pulsar/actions/workflows/ci.yml"><img src="https://github.com/gabrielbanzai/echo-pulsar/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="https://github.com/gabrielbanzai/echo-pulsar/releases"><img src="https://img.shields.io/github/v/release/gabrielbanzai/echo-pulsar?color=00E5FF" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/gabrielbanzai/echo-pulsar?color=7C5CFF" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.12-10B981" alt="Node.js 22.12 or newer" />
</p>

<!-- DEMO GIF: record a capture -> edit -> replay loop, save it as docs/demo.gif and point the image below at it. -->
<p align="center">
  <img src="docs/screenshot.png" alt="EchoPulsar dashboard showing a verified webhook and the diff between two replay responses" width="900" />
</p>

---

## Contents

- [What it does](#what-it-does)
- [Quickstart in 30 seconds](#quickstart-in-30-seconds)
- [Installation](#installation)
- [Guided tour with the example app](#guided-tour-with-the-example-app)
- [Receiving real webhooks](#receiving-real-webhooks)
- [Using the dashboard](#using-the-dashboard)
- [Signature verification](#signature-verification)
- [Command-line options](#command-line-options)
- [Demo mode (public hosting)](#demo-mode-public-hosting)
- [Security](#security)
- [Privacy and terms](#privacy-and-terms)
- [HTTP API](#http-api)
- [Troubleshooting](#troubleshooting)
- [Architecture](#architecture)
- [Why EchoPulsar?](#why-echopulsar)
- [Roadmap](#roadmap)

## What it does

Debugging a webhook usually means repeating a payment, pushing another commit or waiting for a provider
to retry. EchoPulsar records the request once, so you can replay it as many times as you need.

```
Provider  ──▶  EchoPulsar (:4040/hook/…)  ──  you inspect, edit, replay  ──▶  Your app (:3000/webhook)
```

- **Receives** any method and content type on `/hook/*`, keeping the exact raw bytes.
- **Shows** events live, with filters and payload search.
- **Verifies** HMAC signatures (generic HMAC-SHA256, GitHub, Stripe-style).
- **Replays** to your local app and **diffs** each response against the previous one.

## Quickstart in 30 seconds

You need [Node.js](https://nodejs.org/) **22.12 or newer**.

### From source

```bash
git clone https://github.com/gabrielbanzai/echo-pulsar.git
cd echo-pulsar
npx pnpm@12 install
npx pnpm@12 build
node dist/cli.js
```

Open **http://localhost:4040** and follow the **Guide** button: it shows your webhook address and how
to send the first one.

### With npx

Once the package is published to npm, a single command starts everything:

```bash
npx echo-pulsar --port 4040 --target http://localhost:3000/webhook
```

## Installation

The commands are the same on every system; only environment variables differ.

| System  | Get Node.js                                                                 | Set the signing secret                        |
| ------- | --------------------------------------------------------------------------- | --------------------------------------------- |
| Windows | `winget install OpenJS.NodeJS.LTS`                                          | PowerShell: `$env:ECHO_PULSAR_SECRET = "…"`   |
| macOS   | `brew install node`                                                         | `export ECHO_PULSAR_SECRET="…"`               |
| Linux   | [nodejs.org/en/download](https://nodejs.org/en/download) or your version manager | `export ECHO_PULSAR_SECRET="…"`           |

Check your version with `node --version`.

To get an `echo-pulsar` command available everywhere from your clone:

```bash
npm install -g .     # run inside the echo-pulsar folder, after the build
echo-pulsar --help
```

To update later:

```bash
git pull
npx pnpm@12 install
npx pnpm@12 build
```

## Guided tour with the example app

The repository ships with a tiny consumer app and a script that plays the role of the provider, so you
can try the whole loop with no external account. Build first (see above), then open **three terminals**
inside the `echo-pulsar` folder.

**Terminal 1: the example app** (your "application")

```bash
node examples/receiver.mjs
```

It listens on `http://localhost:3000/webhook`, accepts GitHub-style signatures with the secret
`dev-secret`, and expects a numeric `amount`.

**Terminal 2: EchoPulsar**

```bash
node dist/cli.js --secret dev-secret
```

**Terminal 3: send a signed webhook**

```bash
node examples/send-webhook.mjs
```

**Now open http://localhost:4040** and:

1. Click the `POST /hook/orders` event. The shield shows **Signature valid**.
2. Open the **Replay** tab and press **Replay now**. The example app answers `200` with the processed order.
3. In the body editor, change `"amount":4200` to `"amount":"oops"`.
4. Tick **Sign again with the configured secret** and press **Replay now** again.
5. Read the diff: `200 → 422`, with the response lines that changed.

Untick the re-sign box after editing and replay once more to see the app reject the stale signature
with a `401`.

| What             | Address                           |
| ---------------- | --------------------------------- |
| Dashboard        | http://localhost:4040             |
| Webhook receiver | http://localhost:4040/hook/…      |
| Example app      | http://localhost:3000/webhook     |

The example app is an API with no web page: you reach it through **Replay** in the dashboard.

## Receiving real webhooks

Providers on the internet cannot reach `localhost`. Open a tunnel to EchoPulsar:

```bash
ngrok http 4040
# or
cloudflared tunnel --url http://localhost:4040
```

Then register `https://<your-tunnel-host>/hook/github` (any name after `/hook/` works) at the provider.

Only `/hook/*` is reachable through the tunnel: the dashboard and API reject requests whose `Host` is
not local. Do **not** enable options that rewrite the Host header, such as ngrok's
`--host-header=rewrite`, or the dashboard becomes public.

| Provider   | Where to add the URL                               | Secret to give EchoPulsar          |
| ---------- | -------------------------------------------------- | ---------------------------------- |
| GitHub     | Repository → Settings → Webhooks                   | The secret you typed there         |
| Stripe     | Developers → Webhooks                              | The endpoint's `whsec_…` value     |
| Any other  | Its webhook settings                               | Its signing secret                 |

## Using the dashboard

| Area               | What you can do                                                                        |
| ------------------ | -------------------------------------------------------------------------------------- |
| **Feed**           | Watch events arrive; filter by method, last replay status or signature; search payloads |
| **Signature tab**     | See why a signature passed or failed, or test another secret for one event              |
| **Replay tab**       | Change method, URL, headers and body; re-sign; send; **Restore original** undoes edits    |
| **Diff**           | Compare status, latency and body with the previous replay of the same event             |
| **Configure receiving** | Authentication, signature, accepted methods and the answer the sender gets           |
| **Delete / Clear all** | Remove one event, or the whole history                                              |
| **Guide**          | Step-by-step walkthrough inside the app, in English or Portuguese                       |

Untouched fields are replayed exactly as received. Connection headers such as `Host` and
`Content-Length` are recalculated, and redirects are reported instead of followed.

## Simulate how you receive

**Configure receiving** turns your address into a simulator of the system that will get the webhooks:

| What               | Options                                                                              |
| ------------------ | ------------------------------------------------------------------------------------ |
| Authentication     | None, Basic (user and password), Bearer token, API key in a header or in the URL     |
| Signature          | Preset, header and secret; optionally refuse requests that do not pass               |
| Accepted methods   | Any combination; the others get `405`                                                |
| Answer             | Status code, body (JSON, text or XML) and a delay, to see how the sender retries     |

Refused requests are still listed, with the reason. Passwords and secrets are kept in memory only, so
this configuration is lost when the server restarts. Answers are always sent with
`Content-Security-Policy: default-src 'none'; sandbox`, so they can never run as a page.

## Signature verification

Verification always runs over the raw bytes, never over re-serialized JSON.

**Any webhook can be received**, signed or not. These are the signatures EchoPulsar can also check:

| Preset            | Header                                   | Expected value                                               |
| ----------------- | ---------------------------------------- | ------------------------------------------------------------ |
| Generic HMAC      | `X-Signature` (configurable) and others  | SHA-1, SHA-256 or SHA-512 of the body, hex or base64         |
| GitHub, Meta      | `X-Hub-Signature-256`                    | `sha256=<hex>`                                               |
| Stripe            | `Stripe-Signature`                       | `t=<unix>,v1=<hex>` over `<t>.<body>`                        |
| Slack             | `X-Slack-Signature`                      | `v0=<hex>` over `v0:<t>:<body>`                              |
| Shopify           | `X-Shopify-Hmac-Sha256`                  | base64 HMAC-SHA256 of the body                               |
| Standard Webhooks | `webhook-signature` / `svix-signature`   | `v1,<base64>` over `<id>.<t>.<body>`                         |
| Token             | `X-Gitlab-Token`, `asaas-access-token`…  | The secret itself                                            |

Signed timestamps have a 5 minute tolerance. EchoPulsar also answers the registration checks of
Meta (`hub.challenge`) and Slack (`url_verification`), so its address can be registered with them.

With `--provider auto` (default) the preset is picked from the request headers.

The secret comes from `ECHO_PULSAR_SECRET`, `--secret` or the dashboard. It stays in memory and is
never written to disk or returned by the API. Prefer the environment variable: flags show up in shell
history and process lists.

## Command-line options

| Option                      | Default                         | Description                                  |
| --------------------------- | ------------------------------- | -------------------------------------------- |
| `-p, --port <n>`            | `4040` (or `PORT`)              | Port to listen on                            |
| `--host <address>`          | `127.0.0.1`                     | Interface to bind                            |
| `-t, --target <url>`        | `http://localhost:3000/webhook` | Default replay destination                   |
| `-s, --secret <value>`      | `ECHO_PULSAR_SECRET`            | Signing secret                               |
| `--provider <name>`         | `auto`                          | `auto`, `generic`, `github`, `stripe`, `slack`, `shopify`, `standard`, `token`      |
| `--signature-header <name>` | `x-signature`                   | Header of the generic preset                 |
| `--data-dir <path>`         | `.echo-pulsar`                  | Where the history is stored                  |
| `--no-persist`              |                                 | Keep the history in memory only              |
| `--max-events <n>`          | `500`                           | History size                                 |
| `--max-body <mb>`           | `5`                             | Largest accepted body                        |
| `--allowed-host <name>`     |                                 | Extra Host name allowed to open the dashboard |
| `--demo`                    |                                 | Public demo mode                             |
| `-h, --help`                |                                 | Help                                         |
| `-v, --version`             |                                 | Version                                      |

## Demo mode (public hosting)

To show EchoPulsar on a public URL:

```bash
node dist/cli.js --demo --host 0.0.0.0 --port 8080
```

On a hosting service, use `npx pnpm@12 install && npx pnpm@12 build` as the build command and
`node dist/cli.js --demo --host 0.0.0.0` as the start command (the `PORT` variable is respected).

Try it locally at **http://localhost:8080**: the dashboard shows your personal webhook address.

### Docker and Dokploy

The repository includes a `Dockerfile` that runs the demo mode on port `3156`:

```bash
docker build -t echo-pulsar .
docker run --rm -p 3156:3156 echo-pulsar
```

On [Dokploy](https://dokploy.com/), create an **Application**, point it to this repository (branch
`main`), choose the **Dockerfile** build type, deploy, and add a domain with container port `3156`
and HTTPS enabled.

In demo mode:

- Replay goes only to the built-in `/demo-target`, so the instance cannot be used to reach other hosts.
  This also avoids the browser's mixed content and private network restrictions on `localhost`.
- The demo target answers `401` to a bad signature, `422` to invalid JSON, and any status you ask for
  with `{"simulate": {"status": 503}}` (tick re-sign after editing).
- Each visitor configures only their own address. Delays are limited to 10 seconds.
- **Every visitor is isolated.** The browser gets a secret `HttpOnly` cookie and a personal webhook
  address (`/hook/s/<id>/…`) derived from it by a one-way hash: the address can send, never read.
- Each visitor keeps their last 50 events (1000 across the instance) in memory, bodies are limited to
  64 KB, and each client address is limited to 120 requests per minute.
- Serve it over HTTPS. Whoever runs the server can still read its memory.
- `Authorization`, `Cookie` and client address headers are discarded.
- The secret is the public value `echo-pulsar-demo-secret` unless you set another.

**A demo is for trying things out. Never send real data to it.**

## Privacy and terms

EchoPulsar has no accounts, no telemetry and no analytics, and it sends nothing to its authors. Locally it keeps the
webhooks you capture (and your replays) on your own machine, in memory and in `.echo-pulsar/` unless you use `--no-persist`.
The full list of what is stored, where, for how long, your rights under Brazil's LGPD, and the terms of use
(including what is prohibited and the limits of liability) are on the product pages:

- [Privacy and data protection (LGPD)](https://mludev.com.br/tools/echo-pulsar/privacy)
- [Terms of use](https://mludev.com.br/tools/echo-pulsar/terms)

## Security

EchoPulsar is a development tool and has **no user accounts**.

- It listens on `127.0.0.1` by default.
- The dashboard and API accept only local `Host` names and same-origin writes, which protects against
  DNS rebinding and cross-site requests.
- `/hook/*` accepts anything from anyone who can reach the port: that is its job.
- Captured headers often contain tokens. The history folder ignores itself in Git; delete it when done.
- `--allowed-host` opens the dashboard to other machines, including replay. Use it only on networks
  you trust.

## HTTP API

| Method   | Path                      | Description                                |
| -------- | ------------------------- | ------------------------------------------ |
| any      | `/hook/*`                 | Capture a webhook                          |
| `GET`    | `/api/events?q=`          | List events, optionally searching          |
| `GET`    | `/api/events/:id`         | Full event with replays                    |
| `DELETE` | `/api/events`             | Clear history                              |
| `POST`   | `/api/events/:id/verify`  | Verify with a given preset or secret       |
| `POST`   | `/api/events/:id/replay`  | Replay, optionally edited and re-signed    |
| `GET`    | `/api/stream`             | Server-Sent Events                         |
| `GET`    | `/api/settings`           | Current configuration (never the secrets)  |
| `PUT`    | `/api/receiver`           | Change how the address receives            |
| `DELETE` | `/api/receiver`           | Back to the defaults                       |

## Troubleshooting

| Symptom                              | Fix                                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `that port is already in use`        | `node dist/cli.js --port 4041`                                                           |
| Replay shows `ECONNREFUSED`          | Your app is not running, or `--target` points at the wrong port                          |
| `403 The dashboard is local only`    | You opened it through another name: use `localhost`, or add `--allowed-host <name>`      |
| HMAC invalid with the right secret   | A proxy changed the body, or the preset is wrong. Stripe needs the endpoint's own secret |
| `Cannot find module …/dist/cli.js`   | Run the install and build steps first                                                    |
| `pnpm: command not found`            | Use `npx pnpm@12 …`, or `npm install -g pnpm`                                            |

## Architecture

```mermaid
flowchart LR
  P[Webhook provider] -->|any method| H["/hook/*<br/>raw byte capture"]
  H --> S[(Event store<br/>.echo-pulsar/events.jsonl)]
  H --> E{{SSE broadcaster}}
  E -->|live events| W[React dashboard]
  W -->|verify / replay| A[Fastify API]
  A --> S
  A --> V[HMAC verifier]
  A -->|exact bytes| T[Your local app]
  A -. demo mode .-> D["/demo-target"]
```

TypeScript throughout: Node.js and Fastify on the server, React, Vite and Tailwind CSS in the dashboard,
which is built into static files served by the same process. See [CONTRIBUTING.md](CONTRIBUTING.md)
for the layout and development commands.

## Why EchoPulsar?

**Echo.** In Greek mythology, Echo was a nymph condemned to repeat the last sounds she heard. That is
this tool's core: a faithful capture of each payload and an exact **replay** to `localhost`.

**Pulsar.** A pulsar is a highly magnetized, spinning neutron star that sweeps beams of radiation across
space like a cosmic lighthouse. It stands for the **asynchronous, rhythmic signals** of events arriving
in real time over HTTP and SSE.

## Roadmap

| Version  | Focus                                                                          |
| -------- | ------------------------------------------------------------------------------ |
| **v0.1** | Capture, live feed, HMAC presets, edit and replay with diff, demo mode ✅      |
| v0.2     | Automatic forwarding, npm publishing, Docker image                             |
| v0.3     | More signature presets (Slack, Shopify, Meta), export and import of events     |
| v0.4     | Multiple named targets, replay sequences, header diff                          |
| v1.0     | Stable API and storage format, plugin hooks for custom verifiers               |

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
