#!/usr/bin/env bash
set -euo pipefail

: "${NETLIFY_AUTH_TOKEN:?Set NETLIFY_AUTH_TOKEN in the production environment}"
: "${NETLIFY_SITE_ID:?Set NETLIFY_SITE_ID in the production environment}"
: "${NETLIFY_SITE_URL:?Set NETLIFY_SITE_URL in the production environment}"
[[ "$NETLIFY_SITE_ID" =~ ^[a-fA-F0-9-]+$ && "$NETLIFY_SITE_URL" =~ ^https://[a-zA-Z0-9.-]+$ ]] ||
  { echo 'Invalid Netlify site ID or HTTPS origin'; exit 1; }

latest="$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')"
if [[ "$latest" != "$GITHUB_SHA" ]]; then
  echo 'Deployment skipped because main has advanced.' >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

web() { curl --fail --silent --show-error --max-time 12 "$@"; }
site="$NETLIFY_SITE_URL"
api="https://api.netlify.com/api/v1"
netlify() { curl --fail --silent --show-error --max-time 15 -H "Authorization: Bearer $NETLIFY_AUTH_TOKEN" "$@"; }
verify_site() {
  web -H 'Cache-Control: no-cache' "$site/release.json?sha=$GITHUB_SHA" |
    jq -e --arg sha "$GITHUB_SHA" '.commit == $sha' >/dev/null &&
  web -D "$RUNNER_TEMP/netlify-headers" -o /dev/null "$site/" &&
  grep -qi '^content-security-policy:' "$RUNNER_TEMP/netlify-headers" &&
  web "$site/manifest.webmanifest" | jq -e '.icons | length > 0' >/dev/null &&
  web "$site/api/v1/settings/public" | jq -e '.success == true and (.data | type == "object")' >/dev/null
}

if ! (web "$site/release.json?sha=$GITHUB_SHA" | jq -e --arg sha "$GITHUB_SHA" '.commit == $sha' >/dev/null) 2>/dev/null; then
  archive="$(find "$1" -name mitwaba-client.zip -print | sort -V | tail -n 1)"
  [[ -f "$archive" ]] || { echo 'The validated site archive is missing'; exit 1; }
  unzip -p "$archive" release.json | jq -e --arg sha "$GITHUB_SHA" '.commit == $sha' >/dev/null
  endpoint="$api/sites/$NETLIFY_SITE_ID/deploys"
  title="mitwaba-$GITHUB_SHA"
  deploy_id="$(netlify "$endpoint?per_page=20" | jq -r --arg title "$title" '
    [.[] | select(.title == $title and
      (.state | IN("new", "enqueued", "building", "uploading", "uploaded", "preparing", "prepared", "processing", "processed", "retrying")))]
    | first | .id // empty')"
  if [[ -z "$deploy_id" ]]; then
    deploy_id="$(netlify --max-time 90 -H 'Content-Type: application/zip' --data-binary "@$archive" "$endpoint?title=$title" | jq -er '.id')"
  fi
  echo "Netlify deploy ID: $deploy_id"

  ready=false
  for ((attempt = 1; attempt <= 40; attempt++)); do
    if ! state="$(netlify "$api/deploys/$deploy_id" | jq -er '.state')"; then
      sleep 10
      continue
    fi
    case "$state" in
      ready) ready=true; break ;;
      error|failed|canceled) echo "Netlify deploy ended in state $state"; exit 1 ;;
    esac
    sleep 10
  done
  [[ "$ready" == true ]] || { echo 'Netlify publish timed out'; exit 1; }
fi

for ((attempt = 1; attempt <= 15; attempt++)); do
  if verify_site; then
    echo "Netlify release $GITHUB_SHA verified through the public site and API proxy." >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  sleep 10
done
echo 'Netlify release, security headers, PWA manifest or proxied API verification failed'
exit 1
