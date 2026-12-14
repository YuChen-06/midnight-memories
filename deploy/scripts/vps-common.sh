: "${VPS_TARGET:?Set VPS_TARGET to the verified SSH alias}"
: "${VPS_HOSTNAME:?Set VPS_HOSTNAME to the confirmed HTTPS vhost}"
: "${VPS_OS_HOSTNAME:?Set VPS_OS_HOSTNAME to the verified output of hostname}"
[[ $VPS_TARGET =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ && ! $VPS_TARGET =~ ^[0-9.]+$ ]]
[[ $VPS_OS_HOSTNAME =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ ]]
[[ $VPS_HOSTNAME =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$ ]]
[[ $VPS_HOSTNAME != christmas-tree-memory.example.com ]]
if [[ -n ${PERSONAL_HOSTNAME:-} ]]; then
  [[ $VPS_HOSTNAME != "$PERSONAL_HOSTNAME" ]]
fi
root=/var/www/christmas-tree-memory

vps_ssh() {
  ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes "$VPS_TARGET" "$@"
}

entry_path() {
  grep -Eo 'src="/assets/[-a-zA-Z0-9_.]+-[a-zA-Z0-9_-]{8}\.js"' "$1/index.html" | cut -d '"' -f2
}

personal_digest() (
  set -euo pipefail
  [[ -d $1 && ! -L $1 ]]
  cd "$1"
  unsafe="$(find . ! -type d ! -type f -print -quit)"
  [[ -z $unsafe && ! -e demo && -d assets && -s index.html ]]
  entry="$(entry_path .)"
  [[ -s .$entry ]]
  grep -Fxq 'Disallow: /' robots.txt
  grep -Eq '<meta name="robots" content="noindex[, "]' index.html
  find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d ' ' -f1
)

check_release() {
  [[ $2 =~ ^$root/releases/[0-9]{14}-[0-9a-f]{64}$ ]]
  {
    declare -f entry_path personal_digest
    cat <<'REMOTE'
set -euo pipefail
action=$1
release=$2
root=$3
host=$4
[[ $(hostname) == "$5" ]]
[[ $(realpath -e "$release") == "$release" ]]
cd "$root"
exec 9<releases
flock -n 9
digest="$(personal_digest "$release")"
[[ $release == *-"$digest" ]]
if [[ $action == stage ]]; then
  printf 'Staged release: %s\n' "$release"
  exit 0
fi

previous=
if [[ -L current ]]; then
  previous="$(realpath -e current)"
  [[ $previous =~ ^$root/releases/[0-9]{14}-[0-9a-f]{64}$ && $previous != "$release" ]]
  printf 'Previous release: %s\n' "$previous"
else
  [[ ! -e current && $action == activate ]]
fi

request() {
  curl -q -sS --noproxy '*' --max-time 10 --resolve "$host:443:127.0.0.1" "https://$host/$1" "${@:2}"
}

check_file() {
  request "$1" -f -w '%{http_code}' | cmp -s - <(cat "$release/$2" && printf 200)
}

check_missing() {
  local response
  response="$(request assets/missing.js -D - -o /dev/null -w '%{http_code}')" || return 1
  [[ $response == *$'\n'404 && ${response,,} == *'x-robots-tag: noindex'* && ${response,,} != *immutable* ]]
}

switch_to() {
  ln -sT "$1" "current.next-$$"
  mv -Tf "current.next-$$" current
}

sudo -n nginx -t
check_missing
entry="$(entry_path "$release")"
switch_to "$release"
if ! check_file '' index.html || ! check_file robots.txt robots.txt ||
   ! check_file "${entry#/}" "${entry#/}" || ! check_missing; then
  echo 'HTTPS health check failed, restoring previous state' >&2
  if [[ -n $previous ]]; then
    switch_to "$previous"
  else
    unlink current
  fi
  exit 1
fi
printf 'Active release: %s\n' "$release"
REMOTE
  } | vps_ssh bash -se -- "$1" "$2" "$root" "$VPS_HOSTNAME" "$VPS_OS_HOSTNAME"
}
