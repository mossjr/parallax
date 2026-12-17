#!/bin/zsh
# Read-only checks on the live (PUBLIC) Parallax site. Prints status codes and header names only.
H="${PARALLAX_HOST:-https://parallaxskylab.com}"
W="${PARALLAX_WORKER:-parallax-site}"
# While public resolvers still cache the old nameservers, reach Cloudflare directly:
#   PARALLAX_RESOLVE="--resolve parallaxskylab.com:443:104.21.57.226" zsh scripts/check-live.sh
cv() { curl ${=PARALLAX_RESOLVE} "$@"; }
code() { cv -s -o /dev/null -w '%{http_code}' "$@"; }
echo "GET / ................. $(code $H/)   (want 200)"
echo "GET /nope ............. $(code $H/nope-$RANDOM)   (want 404)"
echo "GET /robots.txt ....... $(code $H/robots.txt)"
echo "GET /privacy.html ..... $(code $H/privacy.html)"
echo "GET /terms.html ....... $(code $H/terms.html)"
echo "GET /audio/soundtrack.json $(code $H/audio/soundtrack.json)"
echo "mp3 Range 0-99 ........ $(cv -s -r 0-99 -o /dev/null -w '%{http_code} %{size_download}B' $H/audio/main-title.mp3)   (want 206 100B)"
echo "POST / ................ $(code -X POST -d x=1 $H/)   (static site: not 2xx)"
hdrs=$(cv -sI $H/ | tr -d '\r' | tr 'A-Z' 'a-z')
for h in content-security-policy x-content-type-options referrer-policy permissions-policy cross-origin-opener-policy; do
  if echo "$hdrs" | grep -q "^$h:"; then echo "header $h: present"; else echo "header $h: MISSING"; fi
done
echo "$hdrs" | grep "^x-robots-tag:" || echo "x-robots-tag: absent (indexing allowed)"
echo "robots.txt body:"; cv -s $H/robots.txt | head -5 | sed 's/^/  /'
echo "workers.dev address ... $(cv -s -o /dev/null -w "%{http_code} %{redirect_url}" https://parallax.mossjr.workers.dev/)   (want 301 to the apex)"
echo "www ................... $(cv -s -o /dev/null -w "%{http_code} %{redirect_url}" https://www.parallaxskylab.com/)   (want 301 to the apex)"
echo "http (no TLS) ......... $(cv -s -o /dev/null -w "%{http_code} %{redirect_url}" http://parallaxskylab.com/)   (want 301 to https; needs Always Use HTTPS)"
cd "${0:A:h}/.." || exit 1
TOK=$(npx --yes wrangler@4.155.0 auth token 2>/dev/null | tail -1)
A=42d068878242643658ed97d3c6d47fc3
cv -s -H "Authorization: Bearer $TOK" https://api.cloudflare.com/client/v4/accounts/$A/workers/scripts/$W/subdomain | python3 -c "import sys,json; print('subdomain:', json.load(sys.stdin)['result'])"
cv -s -H "Authorization: Bearer $TOK" https://api.cloudflare.com/client/v4/accounts/$A/workers/scripts/$W/settings | python3 -c "import sys,json; r=json.load(sys.stdin)['result']; print('bindings:', [(b['name'],b['type']) for b in r.get('bindings',[])])"
unset TOK
