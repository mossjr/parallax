# Parallax: hosting, CI and deploy (Rahul)

Status: PUBLIC at https://parallax.mossjr.workers.dev (Kyle's OK; Arjun deleted the Access app, logged in DECISIONS.md). Not indexed yet: `X-Robots-Tag: noindex`
and `robots.txt` Disallow stay until QA passes on the real app, then both flip (see "Allow indexing"). Hosted on Kyle's personal Cloudflare account (mossjr), free plan.
Only deploy finished work: anyone can see it. Bar per deploy: no console errors, no broken screens, credits complete.

## Where it lives
- Code: GitHub `mossjr/parallax`, **public** (MIT; see LICENSE, public/audio/LICENSE.md, THIRD_PARTY.md). Push only with `git@github-mossjr:mossjr/parallax.git`. Because the repo is public, every push and every deploy is checked for secrets and personal details:
  `gitleaks git --redact --no-banner .` and `sh scripts/check-public-safe.sh` (no home-directory paths; the owner's private names come from `.public-safe-extra` or the `PUBLIC_SAFE_EXTRA` secret) must both be clean. CI runs them too. Never commit `.env*`, `.dev.vars*` or `.public-safe-extra`.
- Site: Cloudflare Worker `parallax-site` with static assets (the `dist/` folder), URL `https://parallaxskylab.com` (the workers.dev address and `www` redirect to it; Worker `parallax-site` serves it, Worker `parallax` is the redirect Worker; see DOMAIN.md).
- Access: NONE now. The Access app "Parallax (private preview)" (id 5e3c41f7-beea-42fa-acd8-72ac90177f6f) was deleted when Kyle approved going public.
  Before that it allowed the two approved reviewer emails. To make the site private again: set `workers_dev: false` and
  redeploy (instant, no login needed), or recreate an Access app on the hostname. Preview URLs stay off (`preview_urls: false`).
- The Worker has no secrets, no D1, no R2, no KV. It serves the static files, plus one small job: `worker/index.ts` handles `/audio/*` only (`run_worker_first`) and answers byte
  Range requests (206/416). Workers static assets ignore Range and send the whole file, and the soundtrack streams through an `<audio>` element, which Safari/iOS will not play
  without 206. Tests: `tests/audio-range.test.ts`. Everything else is served by the assets binding directly, with `public/_headers`. Free plan: Worker invocations are capped at
  100,000 a day, and only audio requests count (static asset requests are free and unlimited). A few Range requests per track per listener, so that is thousands of listeners a day.
  If it is ever hit, only music stops (the app keeps working); a Paid plan (US$5/mo) would need Kyle's OK.

## What CI checks (`.github/workflows/ci.yml`, every push and PR)
1. gitleaks on the full history.
2. No `.env*` or `.dev.vars*` tracked (the `.example` names are allowed).
3. No image over 200 KB outside `docs/` (photos must be resized before committing), with one exception: `public/earth/*` may be up to 1.5 MB each (Satellite map texture, lazy-loaded) and `public/moon/*` up to 500 KB each (Moon texture). `scripts/check-image-sizes.sh` is the rule; `scripts/test-image-guard.sh` proves it in a throwaway repo.
4. No `node_modules/`, `dist/` or `.wrangler/` tracked.
5. Once a `package.json` exists: `npm ci`, `npm run typecheck`, `npm run lint` (if the script exists), `npm test`, `npm run build` (if it exists), and no `.map` or `.env*` files in `dist/`.

So the app needs these npm scripts: `typecheck`, `test` (required), `lint`, `build` (run if present; `build` must write to `dist/`).
`npm ci` needs a committed `package-lock.json` in the same folder as `package.json` (the repo root).

## Headers and the site's outside calls
`public/_headers` is copied into `dist/` by Vite (anything in `public/` is). It sets the CSP, nosniff, no-referrer, a locked-down Permissions-Policy, noindex and
long caching for `/assets/*`. The CSP allows only `'self'` plus `https://geocoding-api.open-meteo.com` (place search). If a feature needs another host (a font CDN,
analytics), the CSP has to change on purpose, and Kabir reviews it. `style-src` allows `'unsafe-inline'` because three.js and component styles set inline styles; tighten it if the
app does not need that. Photos and audio are served from the same origin.

`not_found_handling` is `404-page`: a missing path serves `404.html` (the branded 404 the launch checklist asks for). If Rohan routes client-side (for `/privacy`, `/terms`),
either ship real `privacy.html` and `terms.html` files, or tell Rahul to switch to `single-page-application`.

## Deploy (manual; needs the owner's OK for anything public)
    scripts/deploy.sh              # guards, install, typecheck, test, build, deploy, then checks the live site
    scripts/deploy.sh --skip-build # deploy the existing dist/
    scripts/check-live.sh          # read-only: status codes, security headers, robots, preview host, Worker subdomain settings and bindings
The script stops BEFORE deploying if the repo is not private, gitleaks is not clean, or the tree is dirty. After deploying it requires `/` = 200, an unknown path = 404 and the
CSP, nosniff, referrer, permissions and COOP headers present; if not, it tells you to roll back. It does not check for 302 any more (no Access).
Deploy order: Rohan says usable, Siddharth smoke test passes, Arjun says go. Never deploy from a branch other than merged main.
Rollback: `npx wrangler rollback` (previous version), or check out the earlier commit and run the script again.

## Free plan limits (static assets, no Worker code)
Static asset requests are free and unlimited on Workers. The things that could bite: the 20,000 files and 25 MiB per file asset limits (far away), and the repo/disk size
(photos at 200 KB each, music files Kyle adds later: keep each under about 5 MB or stream). The Worker runs no code, so there is no CPU limit to hit.

## Allow indexing (after QA passes on the real app; Arjun says when)
1. In `public/_headers` delete the `X-Robots-Tag: noindex, nofollow` line.
2. Replace `public/robots.txt` with `User-agent: *` / `Allow: /` / `Sitemap: https://parallax.mossjr.workers.dev/sitemap.xml`, and add `public/sitemap.xml` (home plus each demo URL, privacy, terms).
3. Add per-page title, description and Open Graph tags (Rohan), then deploy and re-run `scripts/check-live.sh` (`x-robots-tag: absent`).
4. A custom domain later: Kyle reserves it, then it is added to the Worker as a custom domain (needs the zone on his Cloudflare account); update the sitemap and OG URLs.
Launch checklist: `docs/design-inputs/frontend_design_agent_standards.md` section 4.

## Teardown
1. `npx wrangler delete --name parallax` (the site goes offline at once).
2. Archive or delete the GitHub repo `mossjr/parallax`.
(The Access app is already gone.)
There is no data to purge: the site stores nothing and sets no cookies.
