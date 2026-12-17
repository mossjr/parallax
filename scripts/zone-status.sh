#!/bin/zsh
# Read-only: is parallaxskylab.com an ACTIVE zone on Kyle's (mossjr) Cloudflare account yet? Prints status only, never a token.
# Exit 0 only when the zone is active.
cd "${0:A:h}/.." || exit 1
TOK=$(npx --yes wrangler@4.155.0 auth token 2>/dev/null | tail -1)
out=$(curl -s -H "Authorization: Bearer $TOK" "https://api.cloudflare.com/client/v4/zones?name=parallaxskylab.com&account.id=42d068878242643658ed97d3c6d47fc3")
unset TOK
echo "$out" | python3 -c '
import sys, json
j = json.load(sys.stdin)
if not j.get("success"):
    print("API error:", [e.get("message") for e in j.get("errors", [])]); sys.exit(2)
z = j["result"]
if not z:
    print("zone: NOT ADDED yet to the mossjr account"); sys.exit(1)
z = z[0]
print("zone:", z["name"], "| status:", z["status"], "| paused:", z.get("paused"))
print("cloudflare nameservers to set at the registrar:", ", ".join(z.get("name_servers", [])))
print("current nameservers seen:", ", ".join(z.get("original_name_servers") or []))
sys.exit(0 if z["status"] == "active" else 1)
'
rc=$?
echo "public NS lookup: $(dig +short NS parallaxskylab.com | tr '\n' ' ')"
exit $rc
