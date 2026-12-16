#!/bin/zsh
# Deploy Parallax to Cloudflare (mossjr account) as a Worker with static assets. Manual only.
# Guards first (any failure stops the deploy), then build, then deploy, then prove Access is still in front.
# Usage: scripts/deploy.sh          (full: guards, install, typecheck, test, build, deploy, anonymous check)
#        scripts/deploy.sh --skip-build   (deploy the existing dist/, for a placeholder or a pre-built tree)
set -e
cd "${0:A:h}/.." || exit 1
HOST="https://parallax.mossjr.workers.dev"
WRANGLER="npx --yes wrangler@4.155.0"

echo "1. GitHub repo must be private (public API must answer 404)"
code=$(curl -s -o /dev/null -w '%{http_code}' https://api.github.com/repos/mossjr/parallax)
[[ "$code" == "404" ]] || { echo "STOP: the repo answers $code from outside, expected 404 (private)."; exit 1; }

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
[[ -f dist/_headers ]] || echo "WARNING: dist/_headers missing: the site would ship without the CSP. (It comes from public/_headers.)"

echo "6. Deploy commit $(git rev-parse --short HEAD)"
eval "$WRANGLER deploy"

echo "7. Anonymous requests must be redirected to the Access login (302)"
fail=0
for p in / /index.html /robots.txt /assets/ /nope; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$HOST$p")
  echo "  $p -> $c"
  [[ "$c" == "302" ]] || fail=1
done
[[ $fail == 0 ]] || { echo "STOP: something is reachable without a login. Turn workers_dev off in wrangler.jsonc and redeploy NOW."; exit 1; }
echo "Deployed behind Access. Not public."
