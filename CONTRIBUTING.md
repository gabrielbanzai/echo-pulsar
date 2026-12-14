# Contributing to EchoPulsar

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Setup

You need Node.js 22.12+ and pnpm (`npm install -g pnpm`).

```bash
git clone https://github.com/gabrielbanzai/echo-pulsar.git
cd echo-pulsar
pnpm install   # also installs the Git hooks
pnpm build
```

## Development loop

Run these in two terminals:

```bash
pnpm dev       # API and receiver on http://localhost:4040, restarts on change
pnpm dev:web   # dashboard with hot reload on http://localhost:5173
```

Before opening a pull request, `pnpm check` must pass (lint, typecheck, tests, build).

## Project layout

| Path      | Contents                                                   |
| --------- | ---------------------------------------------------------- |
| `cli/`    | Command-line entry point and flag parsing                  |
| `server/` | Capture, HMAC, replay, storage, SSE, API, security, demo   |
| `shared/` | Types and the diff algorithm used by server and dashboard  |
| `web/`    | React + Vite + Tailwind dashboard                          |
| `tests/`  | Vitest suites                                              |

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/); a Git hook and CI enforce it.

```
feat(replay): add request timeout option
fix(hmac): accept upper-case hex signatures
docs: explain tunnel setup
```

`feat` produces a minor release, `fix` a patch release, and `feat!` or a `BREAKING CHANGE:` footer
marks a breaking change (a minor bump while the project is below 1.0).

## Releases

Merging to `main` updates a release pull request maintained by Release Please. Merging that pull
request updates the version and `CHANGELOG.md`, tags the commit and publishes the GitHub Release.

Publishing to npm is a manual step for maintainers, run from the release tag:

```bash
pnpm publish --access public
```

## Guidelines

- Add a test for every behavior change.
- Never log or persist signing secrets.
- Keep animations on `transform`, `opacity` or `stroke-dashoffset`, and respect `prefers-reduced-motion`.
- Keep text contrast at WCAG AA or better.

## Security issues

Please do not open a public issue. Use
[private vulnerability reporting](https://github.com/gabrielbanzai/echo-pulsar/security/advisories/new).
