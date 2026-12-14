# Christmas Tree Memory deployment

## Demo

Use Node 24. Run `npm ci`, `npm run check` and `npm test` before release.
Inspect all of `public/` and the final output. Only synthetic demo files belong
in either public deployment. Never publish `dist-personal/` here. A public
preview exposes every uploaded file.

### GitHub Pages

Select **GitHub Actions** under **Settings / Pages**. Pull requests run checks
and `npm run build:pages`. Pushes and manual runs on `main` also upload `dist/`
and deploy the resulting artifact to the `github-pages` environment. Verify the
reported page URL, JS, fonts and a photo under `/midnight-memories/`. Pages
controls its own cache headers. Revert a broken release on `main` and let the
workflow deploy the corrected build.

### Cloudflare Workers Static Assets

Use the pinned Wrangler 4 from the repository root. Check `npx wrangler whoami` privately
and verify the intended account and `christmas-tree-memory-demo` ownership
in the Workers dashboard. Stop on any name collision or ambiguous result.
Record the previous version with `npx wrangler deployments list` for updates.
The same public `dist/` works at `/` and `/midnight-memories/`. Public builds
use relative URLs. Serve the directory with a trailing slash. The local
`.env.local` development selector has no effect on production builds.
Personal and sample builds retain root-relative paths for release checks.

```sh
npm run build:demo
npx wrangler deploy --dry-run
npm run preview:worker
```

The named `demo` preview is publicly accessible. Check its files before
release. The production configuration binds `christmas.ychub.xyz` and enables
the default `workers.dev` hostname. Forks must remove `routes` and select
their own Worker name. Verify the active zone, DNS and Worker ownership.
Use `npx wrangler deploy` in an interactive terminal only for the approved
demo. Decline any prompt to override an existing origin or DNS record.
Check `npx wrangler deployments status` and verify the returned URLs.
To roll back an update, select the previous known-good version from
`npx wrangler deployments list`, run `npx wrangler rollback <version-id>` and verify
again. A first deployment has no previous version. Check domain routing
separately after a rollback.

All navigation currently happens at `/`. Workers uses default 404 handling
so stale chunk requests cannot receive the HTML shell. If deep links are
added, route only known navigation paths to HTML. There is no API.
When adding a Worker script, set `assets.run_worker_first` to
`["/api/*"]` and handle missing API routes explicitly. Check missing chunk
requests separately. An HTML fallback cannot replace a missing JS module.

### Response checks

Set `SITE` to the verified root URL without a trailing slash. Use the exact
build just deployed. Repeat these checks after a rollback.

```sh
for file in dist/index.html dist/assets/* dist/demo/01-sm.webp dist/demo/01.webp dist/midnight.webp dist/star.svg; do
  path="${file#dist/}"
  if [ "$path" = index.html ]; then path=; fi
  printf '%s\n' "/$path"
  curl -fsS -o /dev/null -D - "${SITE:?}/$path" | grep -Ei '^(HTTP/|cache-control:|content-type:|etag:)'
done
```

Expect successful responses with matching MIME types and one `Cache-Control`
policy per file on Workers and Nginx. HTML revalidates. Reserve `/assets/`
exclusively for fingerprinted bundles and fonts cached immutably for one year.
Mutable `/demo/` images, the background and the icon expire after one day.
Future root `manifest*.json` files expire after five minutes. The demo manifest
currently ships inside the hashed JS. Check a previously open tab after a
release because old pages can request chunks missing from a newer version.
Request `/assets/missing.js` and check that it returns 404 without immutable
caching. The root build generates exact cache rules for emitted hashes.

## Personal

Workers is primary. Reserve the isolated VPS for backup. Use one reviewed,
validated `dist-personal/` for both. Freeze it through staging, the approved
personal Workers release and VPS activation. Never rebuild between targets,
substitute `dist/` or `dist-sample/`, or upload to a Demo preview. Record the
Workers version and matching VPS release path privately. Keep DNS and routing
changes separate. `noindex` and `robots.txt` cannot protect personal files.
Confirm access controls and publication approval for both origins.

### Cloudflare primary

Keep `wrangler.jsonc` reserved for the public demo. Verify the account and
Worker name before each operation. A fork must choose its own names. Never
assign an existing unrelated hostname or change DNS as part of a release.

1. Run `npm run build:sample`, inspect `dist-sample/` and verify the sample
   uses only the checked-in landscape and test configuration. For a public
   test, `npm run preview:sample` rebuilds and publishes only this synthetic
   fixture using `wrangler.sample.jsonc`. Its public code is in
   `private.example/preview.ts`. A Preview creates no production deployment.
2. First activation is a separate operator step. Confirm the primary hostname,
   ownership, privacy policy, available Worker name and certificate. Provision
   `christmas-tree-memory-personal` with benign content before binding the
   reviewed hostname. Disable workers.dev and version preview URLs and inspect
   all custom domains and routes. Keep the public demo independent. Do not
   upload personal media until the binding and access policy are verified.
3. Run `npm run build:personal`, review `npm run preview:personal` locally
   and freeze `dist-personal/`. Check `npx wrangler versions upload --dry-run
   -c wrangler.personal.jsonc` and record the active version from
   `npx wrangler deployments list -c wrangler.personal.jsonc`.
4. Export `PERSONAL_HOSTNAME` with the confirmed existing binding. Run
   `npm run deploy:personal` in an interactive terminal. The script checks
   configuration, asset markers and the account's domain mapping, uploads
   one version and proposes that exact version at 100%. Check the ID before
   confirming. A failed post-deploy check requires inspecting the active
   version. It does not automatically move production traffic again.
5. Verify `npx wrangler deployments status -c wrangler.personal.jsonc`.
   Compare the entry and media paths in `dist-personal/` with HTTP responses.
   Check the gate, noindex, single cache policies and `/assets/missing.js`
   and `/versioned/missing.webp` returning 404 with `no-store`. The tiny
   Worker in `deploy/missing.js` handles only unmatched paths. Confirm the
   HTML and optional chunks in a new tab and a tab open before release.
6. To roll back, use `npx wrangler rollback <version-id> -c wrangler.personal.jsonc`
   with the recorded good personal version. Repeat the checks. Roll back
   the backup independently when needed.

### VPS staging

1. Privately verify ownership of the SSH alias, pinned host key, OS identity,
   HTTPS hostname, certificate, listeners and destination. Stop on any conflict
   with another site. Export `VPS_TARGET` as the verified SSH config alias,
   `VPS_OS_HOSTNAME` as the exact output of `hostname` on the intended machine,
   and `VPS_HOSTNAME` as the confirmed lowercase HTTPS DNS name without a scheme
   or port. The certificate must be trusted locally on the VPS.
2. Have the operator provision `/var/www/christmas-tree-memory/releases/`
   with real parent directories. The deploy user needs write access to the
   site directory and `releases/`. Nginx needs read and traversal access.
   Use Bash, GNU coreutils, findutils, grep and tar on both ends, OpenSSH on
   the client, and `flock`, `cmp`, curl and `sudo -n nginx -t` on the VPS.
3. Run the following from the project root. Staging rejects symlinks, special
   files, Demo content and missing personal markers. It streams the existing
   directory over SSH to a fresh `releases/<id>` and verifies its file names
   and SHA-256 checksums. It leaves `current` untouched. Save the printed
   absolute path as `STAGED`. Keep release directories unchanged.

```bash
bash deploy/scripts/deploy-vps.sh.example stage
```

### VPS activation

For initial setup, review `deploy/nginx/christmas-tree-memory.conf.example`.
Replace the reserved hostname and certificate paths with the approved values.
Confirm the server uses the host's MIME types and responds on loopback HTTPS
with the chosen SNI name. Keep the config outside the web root. Back up any
existing target config and enabled-site link with timestamped `cp -a` copies
outside include paths. Enable only this dedicated site, preserving all other
vhosts, default listeners and certificates. Run `sudo nginx -t` before
`sudo nginx -s reload` for configuration changes. Static releases need no reload.

After checking the Workers primary, export `STAGED` and run the following.

```bash
bash deploy/scripts/deploy-vps.sh.example activate
```

Activation rechecks the local and staged artifact, locks the switch, runs
`sudo -n nginx -t` and checks a missing chunk through loopback HTTPS. It
atomically replaces `/var/www/christmas-tree-memory/current`, compares `/`,
`robots.txt` and the entry JS to the release and checks the 404 again. Record
the previous and active paths. A failed health check restores the old link
or removes the new link on first activation. After an interruption, inspect
`current` and repeat health checks before retrying.

Verify the approved HTTPS endpoint, other vhosts and the app in a browser.
Check `X-Robots-Tag: noindex`, `Disallow: /`, correct MIME types and one cache
policy per successful response. HTML revalidates. Hashed JS, CSS and fonts in
`/assets/` and `/versioned/<hash>.<ext>` media cache immutably for one year.
`/media/`, the background and icon cache for one day. Root `manifest*.json`
files cache for 300 seconds. Both `/assets/missing.js` and a missing hashed
chunk must return 404 without immutable caching. `/_headers` must return 404.

### Personal rollback

Export `PREVIOUS` as the saved absolute path of a known-good personal release
on the same VPS. Keep the three verified VPS variables set.

```bash
bash deploy/scripts/rollback-vps.sh.example
```

Rollback checks the stored digest, tests Nginx and uses the same atomic switch
and HTTPS checks. Retain old releases. If the first release has no predecessor,
disable only the new site. For configuration rollback restore the saved config
and enabled-site link, test before reloading and verify neighboring sites.
Restore the matching Workers version separately using the personal Worker
configuration and recorded version ID. Verify both endpoints and routing.

For local verification, point `NGINX_BINARY` at a trusted isolated Nginx
executable with TLS support and run `node --test tests/deploy.test.mjs`.
The tests use synthetic artifacts, stub SSH and a local Unix socket. The TLS
test also needs OpenSSL and skips when `NGINX_BINARY` is unset.
