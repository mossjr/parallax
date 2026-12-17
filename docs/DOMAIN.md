# parallaxskylab.com: domain (Rahul)

Status: **LIVE** (cut over 2026-12-17). `https://parallaxskylab.com` serves the site; `www.parallaxskylab.com` and `parallax.mossjr.workers.dev` answer a 301 to the apex. Indexing still OFF (noindex, robots Disallow) until the owner says go.

How it is wired (differs from the first plan, on purpose): the Squarespace A/CNAME records that Cloudflare imported into the zone were **left in place** (they are proxied, so Cloudflare answers for them), and the Workers are attached with **Worker routes** (`parallaxskylab.com/*`, `www.parallaxskylab.com/*`) instead of Custom Domains. Reason: a Custom Domain refuses to attach while records exist for the name, and no available token can edit zone DNS (it needs Zone > DNS > Edit). The routes need no DNS edit and serve the same result. The stale records are harmless; the owner can delete them in the Cloudflare DNS tab any time (the routes keep working because the hostname just has to be proxied, so then add a proxied placeholder record such as an AAAA `100::` for `@` and `www` first).
HTTPS: done in code, no dashboard setting needed. The content Worker (`worker/index.ts`) also runs first for the page entry points only (`/`, `/index.html`, `/privacy`, `/terms` and their `.html` forms; see `run_worker_first` in `wrangler.jsonc`) and answers any plain-http request with a 301 to https (localhost is exempt for local dev). Every https response carries `Strict-Transport-Security: max-age=15552000` (180 days, no includeSubDomains, no preload; from `public/_headers`, and set in the Worker for audio). A deep link typed as http to some other path (a photo, a data file) is not redirected, which is harmless. Cost: one Worker invocation per page view (plus audio), still far below the 100,000 a day free limit; static assets stay free. Turning on **Always Use HTTPS** in the zone later is optional and would make it complete for every path.
Public resolvers and local caches can serve the old Squarespace address for up to 48 h after the nameserver change; test with `PARALLAX_RESOLVE="--resolve parallaxskylab.com:443:104.21.57.226 --resolve www.parallaxskylab.com:443:104.21.57.226" zsh scripts/check-live.sh`.

Everything below this line is the original plan; the cutover script and configs follow it except where the paragraph above says otherwise.

## End state
- `https://parallaxskylab.com` serves the site. Worker `parallax-site` (assets plus the audio Range Worker), attached as a Cloudflare Custom Domain (DNS record and certificate are created by Cloudflare).
- `https://www.parallaxskylab.com` and `https://parallax.mossjr.workers.dev` answer a 301 to the apex, keeping path and query. Worker `parallax` becomes a tiny redirect Worker (`worker-redirect/`) that holds no content.
- Why two Workers: a redirect on the workers.dev address has to be Worker code, and a Worker that runs on every request would count every page and asset hit against the free plan's 100,000 invocations a day. Keeping the site Worker separate means only audio requests count there, and only old-link traffic reaches the redirect Worker.
- Indexing stays OFF (`noindex`, `robots.txt` Disallow) until round 2 passes QA and Kyle says go (see DEPLOY.md, "Allow indexing"). Rohan sets canonical and og:url to `https://parallaxskylab.com`.

## Steps for Kyle (Arjun relays; nothing here needs a password in chat)
1. At Squarespace: Domains > parallaxskylab.com > DNS settings. Turn **DNSSEC off** first and wait a few minutes (otherwise the site can fail to resolve after the nameserver change).
2. In the mossjr Cloudflare dashboard: Add a domain > `parallaxskylab.com` > Free plan. Cloudflare scans the existing records and shows two nameservers.
3. In the Cloudflare DNS tab, **keep** any MX and TXT records (email, verification). **Delete** the records that point the apex (`@`) and `www` at the Squarespace website (A/AAAA records on `@`, and the `www` CNAME). They must go, because Cloudflare has to own those two names for the custom domain. If Kyle prefers, Rahul can delete just those if his token has DNS edit; tell Arjun.
4. Back at Squarespace: set custom nameservers to the two Cloudflare ones. Cloudflare emails when the zone is active (minutes to a few hours).

## Rahul's side
- `scripts/zone-status.sh`: read-only; says whether the zone exists and is `active`, and prints the nameservers Cloudflare wants. (Today: zone not added; public NS still Squarespace.)
- `scripts/cutover-domain.sh <live-commit>`: guards (zone active, repo private, gitleaks, clean tree), builds that commit in a throwaway worktree and **refuses unless its bundle name matches the live site** (so unreleased work cannot slip out), deploys `parallax-site` on the apex, waits for the certificate, runs the apex checks (200, five security headers, /privacy, /terms, soundtrack, mp3 Range 206), and only then replaces the workers.dev Worker with the redirect Worker and adds `www`. Then checks both 301s.
- Config files: `wrangler.site.jsonc` (apex custom domain), `wrangler.redirect.jsonc` (www custom domain plus workers.dev). Both pass `wrangler deploy --dry-run`. `tests/redirect.test.ts` covers the redirect rules (6 tests).
- The live site is untouched until the script runs. The old address keeps working throughout steps 1 to 4 of the script; only step 5 changes it.

## After cutover (repo changes, one commit)
1. Replace the contents of `wrangler.jsonc` with `wrangler.site.jsonc` (so `scripts/deploy.sh` deploys `parallax-site` on the apex from then on), and delete `wrangler.site.jsonc`.
2. Default `PARALLAX_HOST` to `https://parallaxskylab.com` and `PARALLAX_WORKER` to `parallax-site` in `scripts/deploy.sh` and `scripts/check-live.sh`; `deploy.sh` also checks the www and workers.dev redirects.
3. Update DEPLOY.md (site URL, Worker names, teardown: delete `parallax-site`, `parallax`, the zone's DNS records, and the domain at Squarespace if abandoned).

## Rollback
- Apex misbehaves after step 3 of the script: the old address is still the live site. Remove the custom domain: `npx wrangler delete --name parallax-site` (this also detaches the domain), and point Kyle back to the old nameservers only if he wants the Squarespace site back.
- Redirects misbehave after step 5: redeploy the content Worker as `parallax`: `npx wrangler deploy` from `wrangler.jsonc` (the old config, still named `parallax`, assets plus audio Worker). The old address serves the site again within seconds. Do this before changing `wrangler.jsonc`.
- Never attach the redirect Worker to the apex: it answers 502 there on purpose, so a mistake is loud rather than a redirect loop.

## Notes and limits
- Free plan: a custom domain, Universal SSL and the redirect Worker cost nothing. Worker invocations: audio plus old-link redirects only.
- `asoftfocus.com` is another zone on this account; nothing here touches it.
- DNSSEC can be turned back on at Squarespace only after Cloudflare is the nameserver and Cloudflare's DS record is added there (optional, can be left off).
- HSTS is not enabled yet; enable it in Cloudflare (SSL/TLS > Edge Certificates) only after the site has worked on https for a while.
