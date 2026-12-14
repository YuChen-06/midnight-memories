#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PERSONAL_HOSTNAME:?Confirm the existing personal Worker hostname first}"
[[ $PERSONAL_HOSTNAME =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$ ]]
test ! -L dist-personal
test -s dist-personal/index.html
grep -q 'name="robots" content="noindex' dist-personal/index.html
grep -qx 'Disallow: /' dist-personal/robots.txt
test ! -e dist-personal/demo
test -z "$(find dist-personal -type l -print -quit)"
worker=christmas-tree-memory-personal
node --input-type=module - "$worker" <<'NODE'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const config = JSON.parse(readFileSync('wrangler.personal.jsonc', 'utf8'))
assert.equal(config.name, process.argv[2])
assert.equal(config.assets.directory, './dist-personal')
assert.equal(config.main, './deploy/missing.js')
assert.ok(!config.routes && !config.route && !config.workers_dev && !config.preview_urls)
const auth = (...args) => JSON.parse(execFileSync('node_modules/.bin/wrangler', [...args, '--json']))
const { accounts } = auth('whoami')
assert.equal(accounts.length, 1)
const host = process.env.PERSONAL_HOSTNAME
const query = new URLSearchParams({ hostname: host })
const result = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accounts[0].id}/workers/domains?${query}`, {
  headers: { Authorization: `Bearer ${auth('auth', 'token').token}` },
})
assert.ok(result.ok && (await result.json()).result.some(domain =>
  domain.hostname === host && domain.service === config.name), 'Confirm the existing Worker mapping before releasing')
NODE
wrangler=node_modules/.bin/wrangler
config=wrangler.personal.jsonc
"$wrangler" deploy -c "$config" --dry-run
upload="$(NO_COLOR=1 "$wrangler" versions upload -c "$config" --strict --message "Personal build $(git rev-parse --short HEAD)")"
version="$(awk '/Worker Version ID:/ {print $NF}' <<< "$upload")"
[[ $version =~ ^[0-9a-f-]{36}$ ]]
echo "Uploaded Worker version $version"
"$wrangler" versions deploy -c "$config" "$version@100%"
for attempt in {1..5}; do
  if curl -fsS --max-time 20 "https://$PERSONAL_HOSTNAME/" | cmp -s - dist-personal/index.html; then
    echo "Verified HTML for $version"
    exit 0
  fi
  sleep 3
done
echo 'HTML verification failed. Check deployment status before retrying or rolling back.' >&2
exit 1
