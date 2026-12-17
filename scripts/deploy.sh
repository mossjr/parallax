#!/bin/zsh
# Deploy Parallax to Cloudflare (mossjr account) as a Worker with static assets. Manual only.
# Guards first (any failure stops the deploy), then build, then deploy, then prove Access is still in front.
# Usage: scripts/deploy.sh          (full: guards, install, typecheck, test, build, deploy, anonymous check)
#        scripts/deploy.sh --skip-build   (deploy the existing dist/, for a placeholder or a pre-built tree)
set -e
cd "${0:A:h}/.." || exit 1
HOST="${PARALLAX_HOST:-https://parallaxskylab.com}"
# While public resolvers still cache the old nameservers, reach Cloudflare directly:
#   PARALLAX_RESOLVE="--resolve parallaxskylab.com:443:104.21.57.226" zsh scripts/deploy.sh
cv() { curl ${=PARALLAX_RESOLVE} "$@"; }
WRANGLER="npx --yes wrangler@4.155.0"

echo "1. This repository is PUBLIC: no secrets, no private paths or personal details in the tracked files"
sh scripts/check-public-safe.sh || { echo "STOP: remove the details above before deploying."; exit 1; }
gitleaks dir --no-banner --redact . >/dev/null 2>&1 || { echo "STOP: gitleaks found something in the working tree. Run: gitleaks dir --redact -v ."; exit 1; }

echo "2. gitleaks on full history"
gitleaks git --no-banner --redact . >/dev/null 2>&1 || { echo "STOP: gitleaks found something. Run: gitleaks git --redact -v ."; exit 1; }

echo "3. Working tree must be clean (so the deployed build matches a commit)"
[[ -z "$(git status --porcelain)" ]] || { echo "STOP: uncommitted changes. Commit or stash first."; git status --short | head; exit 1; }

if [[ "$1" != "--skip-build" ]]; then
  echo "4. Install, typecheck, test, build"
  npm ci
  npm run typecheck
  npm test
  npm run build
fi

echo "5. dist/ must exist and hold no private or oversized-by-mistake files"
[[ -f dist/index.html ]] || { echo "STOP: dist/index.html missing."; exit 1; }
bad=$(find dist -type f \( -name '.env*' -o -name '.dev.vars*' -o -name '*.map' -o -name '*.epub' -o -name '*.pdf' \) | head -5)
[[ -z "$bad" ]] || { echo "STOP: unexpected files in dist:"; echo "$bad"; exit 1; }
big=$(find dist -type f -size +24M | head -5)
[[ -z "$big" ]] || { echo "STOP: a file in dist is over the 25 MiB per-file limit of Workers static assets:"; echo "$big"; exit 1; }
[[ -f dist/_headers ]] || echo "WARNING: dist/_headers missing: the site would ship without the CSP. (It comes from public/_headers.)"

echo "6. Deploy commit $(git rev-parse --short HEAD)"
eval "$WRANGLER deploy"

echo "7. The site is PUBLIC (Kyle's OK, logged in DECISIONS.md). Anonymous / must be 200 with the security headers, /nope must be 404"
fail=0
c=$(cv -s -o /dev/null -w '%{http_code}' "$HOST/"); echo "  / -> $c"; [[ "$c" == "200" ]] || fail=1
c=$(cv -s -o /dev/null -w '%{http_code}' "$HOST/nope-$RANDOM"); echo "  /nope -> $c (want 404)"; [[ "$c" == "404" ]] || fail=1
hdrs=$(cv -sI "$HOST/" | tr -d '\r' | tr 'A-Z' 'a-z')
for h in content-security-policy x-content-type-options referrer-policy permissions-policy cross-origin-opener-policy; do
  if echo "$hdrs" | grep -q "^$h:"; then echo "  header $h: present"; else echo "  header $h: MISSING"; fail=1; fi
done
echo "$hdrs" | grep "^x-robots-tag:" || echo "  x-robots-tag: absent (indexing allowed)"
for p in /privacy /terms /audio/soundtrack.json; do
  c=$(cv -s -o /dev/null -w '%{http_code}' "$HOST$p"); echo "  $p -> $c"; [[ "$c" == "200" ]] || fail=1
done
c=$(cv -s -r 0-99 -o /dev/null -w '%{http_code} %{size_download}' "$HOST/audio/main-title.mp3"); echo "  mp3 Range 0-99 -> $c (want 206 100)"; [[ "$c" == "206 100" ]] || fail=1
[[ $fail == 0 ]] || { echo "STOP: live check failed. Roll back: npx wrangler rollback"; exit 1; }
echo "Deployed and verified. The site is public."
