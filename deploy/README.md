# Christmas Tree Memory deployment

Use Node 24. Run `npm ci`, `npm run check` and `npm test` before release.
Inspect all of `public/` and the final output. Only synthetic demo files belong
in either public deployment. Never publish `dist-personal/` here. A public
preview exposes every uploaded file.

## GitHub Pages

Select **GitHub Actions** under **Settings / Pages**. Pull requests run checks
and `npm run build:pages`. Pushes and manual runs on `main` also upload `dist/`
and deploy the resulting artifact to the `github-pages` environment. Verify the
reported page URL, JS, fonts and a photo under `/midnight-memories/`. Pages
controls its own cache headers. Revert a broken release on `main` and let the
workflow deploy the corrected build.

## Cloudflare Workers Static Assets

Use the pinned Wrangler 4 from the repository root. Check `npx wrangler whoami` privately
and verify the intended account and `christmas-tree-memory-demo` ownership
in the Workers dashboard. Stop on any name collision or ambiguous result.
Record the previous version with `npx wrangler deployments list` for updates.
Rebuild immediately before deploying because Pages uses a different base.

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

## Response checks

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

## Isolated VPS

1. Confirm the SSH alias, server identity, domain, TLS termination, proxy
   configuration and unused destination. Review existing sites and certificates
   privately. Stop if any site already owns the hostname or directory.
2. Have the operator provision `/var/www/christmas-tree-memory/releases/` as a
   real directory writable by the deploy user and readable by Nginx. Require
   Bash, GNU coreutils, rsync, verified SSH host keys and permission for
   `sudo -n nginx -t`. Keep the site's Nginx configuration outside the web root.
3. Review `nginx/christmas-tree-memory.conf.example`. It is an HTTP origin
   example. Replace the reserved hostname and use the verified TLS setup before
   going public. Back up any existing target config and enabled-site link with
   timestamped `cp -a` copies outside Nginx include paths **before** changing
   either. Preserve all other vhosts, default listeners and certificates.
4. For the first release, stage files before enabling the new site. Set
   `VPS_TARGET` to the verified SSH alias and run
   `bash deploy/scripts/deploy-vps.sh.example` from the checkout. Run only one
   deployment at a time. The script builds the root demo, uploads into a fresh
   release directory, checks Nginx and atomically replaces `current`. Save the
   printed previous release. Failed uploads leave the existing link untouched.
5. Enable the reviewed site according to the host's conventions. Run
   `sudo nginx -t` before `sudo nginx -s reload` for configuration changes.
   Static updates alone need no reload. Verify the site, other vhosts and
   response headers. Retain previous releases.

For rollback on the verified host, set `PREVIOUS` to the recorded absolute
release directory. Run the following in Bash with no other deployment active.

```bash
set -eu
cd /var/www/christmas-tree-memory
previous="$(realpath -e "${PREVIOUS:?}")"
[[ $previous == "$PWD/releases/"* && -s $previous/index.html && -L current ]]
sudo nginx -t
ln -s "$previous" "rollback-$$"
mv -Tf "rollback-$$" current
```

If configuration changed, restore its backup and enabled-site link or disable
only the newly added site. Test again before reloading. Verify the restored
site and other vhosts. No production host, certificate or domain is selected
by these examples.
