---
name: yeet-page
description: Publish a static site, HTML page or build folder to yeet.page and get a live public HTTPS link, with no account or API key. Use when the user wants to put a page online, share a preview, or get a link to something built locally.
---

# Publish to yeet.page

## Before publishing

- Everything you publish is public to anyone with the link, and there is no way to delete it yourself. If the content looks private or the user did not ask for a public link, ask first.
- Publish the build output (`./dist`, `./build`, `./out`), never the project root. The CLI skips only `.env`, `.env.*`, `.DS_Store` and `Thumbs.db`, so a root would include `.git` and `node_modules`.
- Only static files are served. Run the project's build first if it has one.
- The folder needs an `index.html` at its top level.

## With the CLI (Node.js 20+)

```bash
npx -y yeet.page ./dist --json
```

On success it exits 0 and prints one line of JSON:

```json
{"url":"https://fast-dog-16c8.yeet.page","domain":"fast-dog-16c8.yeet.page","total_files":47,"total_size":1258291}
```

On failure it exits 1 and prints `{"error":"..."}`.

CLI versions up to 1.0.4 ignore `--json`. If the output is not JSON, read the link from the `Site URL` line. Do not publish again.

## With curl

One page:

```bash
curl -sS https://yeet.page/publish -F "files=@page.html;filename=index.html"
```

A folder, keeping its paths (bash):

```bash
cd dist
args=()
while IFS= read -r f; do
  args+=(-F "files=@\"$f\";filename=\"${f#./}\"")
done < <(find . -type f ! -name '.env' ! -name '.env.*' ! -name '.DS_Store')
curl -sS https://yeet.page/publish "${args[@]}"
```

Repeat the `files` field once per file. `filename` is the path on the site. Success is HTTP 201 with `url`, `domain` and `total_files`. Errors are HTTP 400 or 500 with `error`.

## After publishing

- Give the user the `url`.
- Every publish creates a new URL. An existing site cannot be updated, so after a change, publish again and share the new link.

## How files are served

- `/about` serves `about.html` or `about/index.html`.
- For a single-page app with client-side routes, copy `index.html` to `200.html` before publishing. Unknown paths then load the app instead of a 404.
- Each file can be at most 50 MB.
