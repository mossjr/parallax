#!/bin/zsh
# Read-only checks on the live Parallax preview. Prints status codes only.
H=https://parallax.mossjr.workers.dev
F="eyJhbGciOiJSUzI1NiJ9.e30.AAAA"
echo "anon / ................ $(curl -s -o /dev/null -w '%{http_code}' $H/)"
echo "anon /404.html ........ $(curl -s -o /dev/null -w '%{http_code}' $H/404.html)"
echo "ranged request ........ $(curl -s -r 0-1 -o /dev/null -w '%{http_code}' $H/index.html)"
echo "forged JWT header ..... $(curl -s -o /dev/null -w '%{http_code}' -H "Cf-Access-Jwt-Assertion: $F" $H/)"
echo "forged cookie ......... $(curl -s -o /dev/null -w '%{http_code}' -H "Cookie: CF_Authorization=$F" $H/)"
echo "POST .................. $(curl -s -o /dev/null -w '%{http_code}' -X POST -d x=1 $H/)"
echo "login redirect target . $(curl -s -o /dev/null -w '%{redirect_url}' $H/ | cut -c1-70)"
echo "versioned preview host  $(curl -s -o /dev/null -w '%{http_code}' https://c700bb52-parallax.mossjr.workers.dev/)"
cd "${0:A:h}/.." || exit 1
TOK=$(npx --yes wrangler@4.155.0 auth token 2>/dev/null | tail -1)
A=42d068878242643658ed97d3c6d47fc3
curl -s -H "Authorization: Bearer $TOK" https://api.cloudflare.com/client/v4/accounts/$A/workers/scripts/parallax/subdomain | python3 -c "import sys,json; print('subdomain:', json.load(sys.stdin)['result'])"
curl -s -H "Authorization: Bearer $TOK" https://api.cloudflare.com/client/v4/accounts/$A/workers/scripts/parallax/settings | python3 -c "import sys,json; r=json.load(sys.stdin)['result']; print('bindings:', [(b['name'],b['type']) for b in r.get('bindings',[])]); print('observability:', r.get('observability',{}).get('enabled'))"
unset TOK
