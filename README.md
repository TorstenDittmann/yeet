# yeet

A fast static site hosting platform with subdomain-based routing.

Live product: [yeet.page](https://yeet.page) · CLI: [`yeet.page`](https://www.npmjs.com/package/yeet.page)

## Project Structure

This project uses a monorepo with the following packages:

- **`packages/server`** — Hosting server: accepts uploads, stores files in S3, serves sites on `*.{ORIGIN}` subdomains
- **`packages/cli`** — Command-line tool that uploads a folder and prints a preview URL

## Prerequisites

- [Bun](https://bun.sh) — required to develop and build packages in this repo
- Node.js 20+ — required to run the published `yeet.page` CLI

## Installation

```bash
(cd packages/server && bun install)
(cd packages/cli && bun install)
```

## Development

### Server

```bash
cd packages/server
bun run dev
```

Requires S3 env vars (`S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_ACCESS_KEY_SECRET`, `S3_BUCKET`) and `ORIGIN` (e.g. `yeet.page` or `localhost`).

### CLI

```bash
cd packages/cli
bun run dev [directory]
```

By default the CLI publishes to `https://yeet.page`. Override with `--server` or `YEET_SERVER_URL`.

## Building

```bash
(cd packages/server && bun run build)
(cd packages/cli && bun run build)
```

The `Deploy` GitHub Actions workflow uses orch's action to build an AMD64 image,
push to GHCR, and deploy it on pushes to `main` when enabled. No local Docker is
required.

## How it works

1. **CLI** — Scans a directory and uploads files as `multipart/form-data` to `POST /publish` (skips `.env*` / `.DS_Store` / `Thumbs.db` only)
2. **Server** — Stores files under a random `{adjective}-{noun}-{hex}/` prefix in S3 and returns `https://{subdomain}.{ORIGIN}`
3. **Serving** — Requests to `{subdomain}.{ORIGIN}` resolve files from S3, with clean `.html` URLs, `index.html` fallback, and optional `200.html` for SPA client routing

Each `yeet` creates a **new** random subdomain. There is no account system or deploy listing yet.

## AI agents

- `yeet ./dist --json` prints machine-readable output
- `https://yeet.page/llms.txt` summarises how to publish
- `npx skills add https://yeet.page` installs the [agent skill](packages/server/skills/yeet-page/SKILL.md), discovered through `/.well-known/agent-skills/index.json`

## Deploy limits

- Max **50MB per file**
- No accounts required
