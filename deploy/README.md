# Christmas Tree Memory deployment

## Public demo and protected site

Pages CI installs the locked dependencies, tests the code, checks the sample, builds Pages once and exercises the frozen subpath before uploading `dist/`. Pages stays synthetic. Only the Primary Worker may serve an approved album. Its static reader and every media file require a session. Never upload a Personal build to either target.

### Public tree

Install Fontconfig (including `fc-query`) to check the bundled font against protected album notes. Use Node 24, `npm ci`, then `npm run build:demo`. The tree and Pages both use relative asset URLs. Preview Pages under its repository prefix with `npm run build:pages` and `node --test tests/pages-built.mjs`. The two MP4s overlay procedural snow on the existing synthetic illustrations. The film uses generated tones. Neither clip uses a personal recording. The public score remains synthetic.

The public Worker has its own explicit config and one existing Custom Domain. No default Wrangler config is provided. The legacy `deploy:demo` command is read-only. The public publisher never creates or changes triggers.

1. Run `npm run deploy:tree -- check` and `npm run deploy:tree -- status`. Check the domain, single active version and absence of bindings other than public ASSETS. Record the current public ID for rollback.
2. Run `npm run deploy:tree -- dry-run` to freeze the reviewed inventory. Run `npm run deploy:tree -- deploy STABLE` with the actual public ID. This stages a version first and checks the production mapping again before changing traffic. After an interruption, inspect status and pending versions before retrying.
3. Verify the exact public entry, synthetic clips, missing-file responses and the unchanged protected gate. To recover the public site, verify that the recorded public ID belongs to this same service and has only public ASSETS or no bindings. Use `node_modules/.bin/wrangler versions deploy PUBLIC_PREVIOUS@100% -c wrangler.tree.jsonc`, then recheck status and HTTPS. This changes code only. Domain recovery is separate and must never redirect to a protected service.

### Primary runbook

Primary can add one or two authorized MP3s and one explicitly approved content package to a temporary copy of the inspected assets. Keep every input and package outside the checkout. With FFmpeg installed, set local shell variables `SOURCE`, `TITLE` and `MM_PRIMARY_AUDIO` (a new absolute directory), export them, and prepare once.

```sh
node --input-type=module -e "import { prepareTrack } from './deploy/primary-track.mjs'; const e = process.env; prepareTrack(e.SOURCE, e.TITLE, e.MM_PRIMARY_AUDIO)"
unset SOURCE TITLE
```

Keep the same exported `MM_PRIMARY_AUDIO` for release tests, dry-run, upload and verification. Only the local Primary test and release tools read it. Upload requires that package or an explicit `MM_PRIMARY_SYNTHETIC=1` with no package. Neither belongs in Vite variables or Pages CI. Never publish a staged asset directory independently of the Worker.

For a second authorized track, repeat preparation with its own source and title, targeting the new `next` subdirectory of the first package. Keep the parent directory as `MM_PRIMARY_AUDIO` throughout release. Both tracks are frozen independently and played in order.

For reviewed personal content, set `MM_PRIMARY_CONTENT` to a separate directory containing only `content.json` and `media/`. The content validator rejects symlinks, original paths, unsupported fields, external media URLs, unreferenced files, unresolved `{{...}}` author placeholders and media over 25 MiB. The release freeze records a content digest and the staging step compares it again. `dist-personal/`, `private/`, the workbook and the source photo directory are invalid inputs. Pages and Demo inventory checks reject `primary-content` entirely.

The client requests `content.json` only after `/api/session` succeeds. When the release has no configured package the site uses synthetic content. A configured package that is missing or malformed blocks the release. Runtime failures never substitute demo memories. The staged reader comes from the same approved manifest. Its session script clears the view on expiry or sign-out in another tab. The Worker serves single ranges for audio and video, streaming the requested portion if Assets returns 200.

Keep the approved digest outside the package. Export that reviewed value as `MM_APPROVED_DIGEST` for both upload and deployment. Recheck changed media, crop, audio and text before replacing it. Install ffprobe to validate movie tracks. The frozen record covers content, audio, the reader generator, session code and Worker sources. Retain the matching assets with the version for recovery. The Worker continues to protect every asset with the existing six-digit session and no-store policy.

1. Install Fontconfig (including `fc-query`) to check the bundled font against protected album notes. Use Node 24, `npm ci`, and Playwright Chromium (or an explicit valid `PLAYWRIGHT_EXECUTABLE_PATH`). Run `npm run test:release` on a clean release commit. Preserve the output inventories. Set `NGINX_BINARY` for the optional isolated Unix socket test.
2. Run `npm run deploy:primary` to read the mapping, live 100% version, pending IDs, endpoint switches and binding types. Compare the account and recent versions. Inspect account rate-limit namespaces before first use. Abort on ambiguity. The existing workers.dev and preview switches can remain enabled on migration. The script deliberately does not sync triggers. Non-production origins are rejected before asset access, including preview URLs.
3. Run `npm run deploy:primary -- dry-run` and match the primary inventory to the release report. This freezes the commit, lockfile, sources, configs and assets in .wrangler. No production values are needed. Demo commands only perform static checks. Never deploy the default config.
4. On first migration only, run `npm run deploy:primary -- stage-maintenance` to save an inactive, asset-free 503 recovery version. Confirm the returned ID and unchanged production traffic. Then run `npm run deploy:primary -- upload`. The first upload asks twice for six ASCII digits in a local terminal and generates the session secret. A temporary private JSON file is removed on exit. Later protected uploads retain existing secrets. Check bindings and the candidate ID. Do not repeat an upload after ambiguous network failure. Recheck the saved versions first.
5. Use `npm run deploy:primary -- deploy CANDIDATE MAINTENANCE` with both exact IDs. Verify 100% traffic and `npm run deploy:primary -- verify CANDIDATE`. Separately check a fresh browser, refresh, asset denial, authorized audio 206, logout and the independent Pages subpath. Avoid logging credentials, traces or cookies.
6. If protection fails, run `npm run deploy:primary -- rollback MAINTENANCE` and verify the 503 response. Never return traffic to the old static version. Keep a tested maintenance version within the latest 100 versions. Rollback does not restore triggers or external resources.

The session lasts 30 minutes. All responses use private, no-store. The limiter charges one common unit per admitted attempt in each Cloudflare location, with a ceiling of eight per minute. A separate HMAC-derived network key costs one unit on entry and a second on failure. Shared networks can share a budget. Counts are approximate and not global. No address is logged.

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
