# Christmas Tree Memory deployment

## Public Demo

The public release contains synthetic media only. Run the checks before publishing.

```sh
npm ci
npm run check
npm test
npm run test:browser
npm run test:mobile
npm run test:interaction
npm run build:sample
npm run build:pages
npm run deploy:demo
```

GitHub Actions checks the synthetic inventory and uploads `dist/` to the [Pages mirror](https://yuchen-06.github.io/midnight-memories/) on pushes to `main`. It never deploys Workers or Personal content. Set `PLAYWRIGHT_EXECUTABLE_PATH` to a local Chrome binary or install Playwright Chromium for browser tests.

The [primary experience](https://christmas.ychub.xyz/) uses the existing production Custom Domain on `christmas-tree-memory-demo`. `wrangler.jsonc` selects the frozen `./dist-demo` directory and deliberately leaves domain management outside Git. Check the live mapping every time. Do not use a direct deploy or change DNS, routes or bindings.

`npm run deploy:demo` rebuilds the demo and runs both Wrangler dry runs without publishing. The inventory pins the approved synthetic media digest, rejects links and checks for private references. Review every changed file, including the source manifest and any proposed change to the media digest.

The repository keeps the public Worker publish path disabled until the server-authorized primary flow is configured. `npm run deploy:demo` and `npm run deploy:demo -- --check-built` build or inspect the synthetic Demo and run Wrangler dry-runs. `npm run deploy:demo -- --status` reports the verified mapping and stable version without publishing. The primary candidate uses `wrangler.primary.jsonc`, `deploy/primary/worker.js`, Worker secrets and a rate-limit binding. Until those bindings are present and verified, keep the existing production Worker unchanged. Never publish a client-only PIN.

Verify both origins separately in Chrome, including the invitation and player, a warm reload, a cache bypass and a new session. On a regression confirm the mapping and current version again, then run `node_modules/.bin/wrangler versions deploy -c wrangler.jsonc "$STABLE_VERSION@100%"` using the recorded ID. Verify the restored entry and all its dependencies. Rollback does not restore external resources.

The no-WebGL path is a real reading mode with an inline tree visual and the same DOM album, photo and invitation controls. It does not download the large WebGL scene poster. Hand-control prewarm is intent-driven and uses the same-origin versioned `hand-v1/` files. It never opens a camera session. The camera request remains gated by the explicit enable button.

HTML revalidates on the Worker. Known fingerprinted assets and the six verified `hand-v1/` files receive immutable caching. Pages sets its own headers. A tab can still request an older chunk during propagation or rollback. Keep the bounded reload in `src/main.ts`, avoid split deployments and verify a missing chunk returns 404. A single location cannot prove global propagation.

The interaction suite uses Chrome fake video, FFmpeg and Apple’s CDN. Run `HAND_URL=https://christmas.ychub.xyz/ node --test tests/hand-ui.mjs` and repeat with the full Pages URL. Check for an idle first visit and same-origin downloads after consent. On a configured primary Worker verify `camera=(self)`, blocked microphone access and the hand Worker’s own CSP. Never broaden camera access for embeds. Keep the Personal and sample camera policy disabled.

## Personal Cloudflare release

Cloudflare Workers Static Assets is the primary Personal platform. Keep the Personal Worker name separate from the public Demo Worker. Do not change DNS or bind an unverified hostname during a release.

Build and inspect the exact artifact locally.

```sh
npm run personal:check
npm run preview:personal
npx wrangler versions upload --dry-run -c wrangler.personal.jsonc
```

The Personal build must contain the noindex meta tag, `robots.txt` with `Disallow: /`, no Demo directory and no symlinks. Freeze the verified `dist-personal/` before using another platform.

`personal:check` builds the isolated output and writes `.ctm-personal.sha256` at the repository root. Keep this ignored file outside the artifact. Never edit it or publish it. Release scripts recompute the digest and stop on a missing or mismatched file.

The release script requires a real local `PERSONAL_HOSTNAME` value. It rejects placeholder hostnames, checks the authenticated account and Personal Worker name, verifies the existing custom-domain mapping before version upload, and does not print the hostname or API response.

```sh
export PERSONAL_HOSTNAME='replace-with-real-personal-hostname'
npm run deploy:personal
```

Keep the real value in local shell state or an ignored file. Do not place it in README files, tracked Wrangler configuration or public release notes.

The script uploads one Worker version and deploys that version at 100 percent only after the mapping check succeeds. Verify the version and response headers after release.

```sh
npx wrangler deployments status -c wrangler.personal.jsonc
curl -fsS -D - "https://${PERSONAL_HOSTNAME}/" -o /dev/null
curl -sS -D - "https://${PERSONAL_HOSTNAME}/assets/missing.js" -o /dev/null
```

Expected behavior includes revalidating HTML, immutable caching for fingerprinted assets, noindex headers and an uncached 404 for missing assets. Record the known-good Worker version before any later release.

Rollback uses the recorded Personal Worker version.

```sh
npx wrangler rollback VERSION_ID -c wrangler.personal.jsonc
```

Cloudflare authentication and custom-domain ownership must be verified before real personal media is uploaded. A dry run does not prove that the production hostname is mapped correctly.

## VPS backup

The VPS is an independent static backup. Do not overwrite existing sites, Nginx configurations, Docker services or unrelated directories.

Required local variables must identify a verified SSH alias, the exact remote `hostname` result, a confirmed HTTPS vhost and the confirmed Personal hostname. The two HTTPS hostnames must be distinct. Placeholder values and reserved example, test or invalid names are rejected.

```sh
export VPS_TARGET='verified-ssh-alias'
export VPS_OS_HOSTNAME='verified-remote-hostname'
export PERSONAL_HOSTNAME='replace-with-real-personal-hostname'
export VPS_HOSTNAME='backup.example.com'
```

The values above are placeholders. Keep the real values outside tracked files.

The intended layout is:

```text
/var/www/christmas-tree-memory/
  releases/<utc-timestamp>-<sha256>/
  current -> releases/<active-release>
```

Stage the frozen Personal build without changing `current`.

```sh
bash deploy/scripts/deploy-vps.sh.example stage
```

Review the printed staged path privately. Release paths and Worker version IDs can identify private deployment state, so keep command output out of shared logs. Before first activation, install a dedicated Nginx site from `deploy/nginx/christmas-tree-memory.conf.example`, replace the hostname and certificate paths, back up the existing configuration, then run `nginx -t`.

```sh
export STAGED='/var/www/christmas-tree-memory/releases/<recorded-release>'
bash deploy/scripts/deploy-vps.sh.example activate
```

Activation checks the Nginx configuration, missing asset behavior, HTML, `robots.txt` and the entry JavaScript. The symlink switch is atomic. A failed health check restores the previous release.

Rollback uses the saved previous release.

```sh
export PREVIOUS='/var/www/christmas-tree-memory/releases/<known-good-release>'
bash deploy/scripts/rollback-vps.sh.example
```

The Nginx template keeps HTML and mutable media revalidating, fingerprinted assets immutable for one year, and missing assets uncached. It returns 404 for `/_headers` and unknown API paths.

## Local deployment tests

The deployment tests use synthetic artifacts, stub SSH and an isolated Unix-socket Nginx instance. They do not connect to a production server.

```sh
node --test tests/deploy.test.mjs
NGINX_BINARY=/tmp/ctm-qa/usr/bin/nginx node --test tests/deploy.test.mjs
```

Production activation remains separate from local testing. Confirm the account, hostname, TLS certificate and target path before any remote command.
