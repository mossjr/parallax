# Parallax: hosting, CI and deploy (Rahul)

Status: private. Nothing here is public. Hosted on Kyle's personal Cloudflare account (mossjr), free plan.

## Where it lives
- Code: GitHub `mossjr/parallax` (PRIVATE). Push only with `git@github-mossjr:mossjr/parallax.git`. Before every push:
  `curl -s -o /dev/null -w '%{http_code}' https://api.github.com/repos/mossjr/parallax` must print `404`, and `gitleaks git --redact --no-banner .` must be clean.
- Site: Cloudflare Worker `parallax` with static assets (the `dist/` folder), URL `https://parallax.mossjr.workers.dev`.
- Access: one Access application, "Parallax (private preview)", allow-only for `[approved reviewer]` and `[approved reviewer]`,
  One-time PIN, 7-day session. Anonymous requests get a 302 to the login. Preview URLs are off (`preview_urls: false`).
- The Worker has no secrets, no D1, no R2, no KV. It is only static files, so there is nothing to leak from the server.

## What CI checks (`.github/workflows/ci.yml`, every push and PR)
1. gitleaks on the full history.
2. No `.env*` or `.dev.vars*` tracked (the `.example` names are allowed).
3. No image over 200 KB outside `docs/` (photos must be resized before committing).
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
    scripts/deploy.sh              # guards, install, typecheck, test, build, deploy, then proves anonymous requests are redirected
    scripts/deploy.sh --skip-build # deploy the existing dist/
    scripts/check-live.sh          # read-only: anonymous, forged-JWT, forged-cookie and preview-host checks, plus the Worker's subdomain settings
The script stops if the repo is not private, gitleaks is not clean, the tree is dirty, or any anonymous request is not a 302.
Rollback: `npx wrangler rollback` (previous version), or check out the earlier commit and run the script again.

## Free plan limits (static assets, no Worker code)
Static asset requests are free and unlimited on Workers. The things that could bite: the 20,000 files and 25 MiB per file asset limits (far away), and the repo/disk size
(photos at 200 KB each, music files Kyle adds later: keep each under about 5 MB or stream). The Worker runs no code, so there is no CPU limit to hit.

## Going public later (needs Kyle's OK, not done)
1. Kyle decides the address (workers.dev or a custom domain) and the legal name for privacy and terms.
2. Remove the Access app (or add a "Bypass: everyone" policy), switch `X-Robots-Tag` and `robots.txt` to allow indexing, add the sitemap and analytics ID.
3. Check the launch checklist in `docs/design-inputs/frontend_design_agent_standards.md` section 4.

## Teardown
1. Delete the Access app "Parallax (private preview)" (id 5e3c41f7-beea-42fa-acd8-72ac90177f6f; Zero Trust > Access > Applications).
2. `npx wrangler delete --name parallax`.
3. Archive or delete the GitHub repo `mossjr/parallax`.
There is no data to purge: the site stores nothing and sets no cookies.
