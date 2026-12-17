#!/bin/zsh
# Attach parallaxskylab.com to Parallax. Run ONLY after scripts/zone-status.sh says the zone is active, and with Arjun's OK.
#
#   scripts/cutover-domain.sh <commit>      <commit> = the commit that is LIVE now (so no unreleased work ships by accident)
#
# What it does, in order (any failure stops it; nothing later runs):
#   1. guards: zone active, repo private (404), gitleaks clean, tree clean
#   2. builds <commit> in a throwaway worktree and checks it is the SAME build that is live now (asset file names match)
#   3. deploys Worker `parallax-site` (assets + audio Range Worker) with the custom domain parallaxskylab.com
#   4. waits for the https certificate, then checks apex: 200, headers, privacy/terms/soundtrack, mp3 Range 206
#   5. ONLY THEN replaces the Worker `parallax` (workers.dev address) with the redirect Worker, adds www.parallaxskylab.com
#   6. checks www and workers.dev answer 301 -> apex (path and query kept)
# Roll back: see docs/DOMAIN.md.
set -e
cd "${0:A:h}/.." || exit 1
COMMIT="$1"; [[ -n "$COMMIT" ]] || { echo "usage: scripts/cutover-domain.sh <live-commit>"; exit 1; }
APEX=https://parallaxskylab.com
OLD=https://parallax.mossjr.workers.dev
WRANGLER="npx --yes wrangler@4.155.0"
# Set PARALLAX_RESOLVE to "--resolve parallaxskylab.com:443:IP --resolve www.parallaxskylab.com:443:IP" to reach Cloudflare directly while public resolvers still cache the old nameservers.
cv() { curl ${=PARALLAX_RESOLVE} "$@"; }

echo "1. guards"
zsh scripts/zone-status.sh || { echo "STOP: zone is not active yet."; exit 1; }
code=$(curl -s -o /dev/null -w '%{http_code}' https://api.github.com/repos/mossjr/parallax)
[[ "$code" == "404" ]] || { echo "STOP: repo answers $code from outside (must be private/404)."; exit 1; }
gitleaks git --no-banner --redact . >/dev/null 2>&1 || { echo "STOP: gitleaks not clean."; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "STOP: uncommitted changes."; git status --short | head; exit 1; }

echo "2. build $COMMIT in a throwaway worktree"
WT=$(mktemp -d)/px
git worktree add --detach "$WT" "$COMMIT" >/dev/null
trap 'git worktree remove --force "$WT" >/dev/null 2>&1 || true' EXIT
( cd "$WT" && npm ci >/dev/null 2>&1 && npm run typecheck >/dev/null && npm test >/dev/null && npm run build >/dev/null )
live_js=$(curl -s $OLD/ | grep -oE 'assets/index-[A-Za-z0-9_-]+\.js' | head -1)
built_js=$(grep -oE 'assets/index-[A-Za-z0-9_-]+\.js' "$WT/dist/index.html" | head -1)
echo "  live bundle: $live_js | built bundle: $built_js"
[[ -n "$live_js" && "$live_js" == "$built_js" ]] || { echo "STOP: $COMMIT is not the build that is live now. Give the right commit."; exit 1; }
[[ -f "$WT/dist/_headers" ]] || { echo "STOP: dist/_headers missing."; exit 1; }

echo "3. deploy parallax-site with custom domain parallaxskylab.com"
eval "$WRANGLER deploy -c wrangler.site.jsonc --assets '$WT/dist'"

echo "4. wait until the apex serves OUR site (security headers present; the imported Squarespace page has none), up to 6 minutes"
ok=0
for i in {1..36}; do
  if curl -sI --max-time 10 $APEX/ | tr -d '\r' | tr 'A-Z' 'a-z' | grep -q '^content-security-policy:'; then ok=1; break; fi
  echo "  attempt $i: not our site yet"; sleep 10
done
[[ $ok == 1 ]] || { echo "STOP: apex not serving. The old address still works (parallax Worker untouched). See docs/DOMAIN.md."; exit 1; }
hdrs=$(curl -sI $APEX/ | tr -d '\r' | tr 'A-Z' 'a-z')
fail=0
for h in content-security-policy x-content-type-options referrer-policy permissions-policy cross-origin-opener-policy; do
  echo "$hdrs" | grep -q "^$h:" && echo "  header $h: present" || { echo "  header $h: MISSING"; fail=1; }
done
for p in /privacy /terms /audio/soundtrack.json; do
  c=$(curl -s -o /dev/null -w '%{http_code}' $APEX$p); echo "  $p -> $c"; [[ "$c" == "200" ]] || fail=1
done
c=$(curl -s -r 0-99 -o /dev/null -w '%{http_code} %{size_download}' $APEX/audio/main-title.mp3); echo "  mp3 Range -> $c (want 206 100)"; [[ "$c" == "206 100" ]] || fail=1
echo "$hdrs" | grep "^x-robots-tag:" || echo "  x-robots-tag: absent"
[[ $fail == 0 ]] || { echo "STOP: apex checks failed. The old address is untouched."; exit 1; }

echo "5. replace the workers.dev Worker with the redirect Worker and add www"
eval "$WRANGLER deploy -c wrangler.redirect.jsonc"

echo "6. redirect checks"
sleep 5
for u in "$OLD/privacy?a=1" "https://www.parallaxskylab.com/privacy?a=1"; do
  for i in {1..24}; do
    r=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 "$u" || true)
    [[ "$r" == "301 $APEX/privacy?a=1" ]] && break; sleep 10
  done
  echo "  $u -> $r"; [[ "$r" == "301 $APEX/privacy?a=1" ]] || fail=1
done
[[ $fail == 0 ]] || { echo "CHECK FAILED: see docs/DOMAIN.md for rollback."; exit 1; }
echo "Done. Now: switch wrangler.jsonc to the site config and the HOST in scripts (docs/DOMAIN.md, 'After cutover')."
