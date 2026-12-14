# Christmas Tree Memory deployment

## Public Demo

The public release contains synthetic media only. Run the checks before publishing.

```sh
npm ci
npm run check
npm test
npm run build:pages
```

GitHub Actions uploads `dist/` to GitHub Pages on pushes to `main`. The workflow does not build or publish the Personal directory.

The tracked `wrangler.jsonc` is a public Demo configuration. It has no custom domain route. Use a separately verified Worker and local configuration for Personal deployment.

## Personal Cloudflare release

Cloudflare Workers Static Assets is the primary Personal platform. Keep the Personal Worker name separate from the public Demo Worker. Do not change DNS or bind an unverified hostname during a release.

Build and inspect the exact artifact locally.

```sh
npm run build:personal
npm run personal:check
npm run preview:personal
npx wrangler versions upload --dry-run -c wrangler.personal.jsonc
```

The Personal build must contain the noindex meta tag, `robots.txt` with `Disallow: /`, no Demo directory and no symlinks. Freeze the verified `dist-personal/` before using another platform.

After a successful `personal:check`, create `.ctm-personal.sha256` at the repository root with the exact lowercase 64-character digest produced by the existing Personal digest check. Keep it outside `dist-personal`, do not publish it, and do not edit it after the build changes. The release scripts recompute the digest and stop on a missing or mismatched file, which prevents a sample artifact from being substituted.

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
curl -fsS -D - "https://${PERSONAL_HOSTNAME}/assets/missing.js" -o /dev/null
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
