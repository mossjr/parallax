# Parallax: security and privacy review checklist (S1)

Owner: Kabir. Status: checklist only. The review runs once Rohan says the app is usable and Rahul has a preview deployed.
Verdict categories: PASS, FIX (with severity), or OPEN (cannot be checked yet). Findings go in `docs/SECURITY-REVIEW.md`.
No keys, tokens or personal data in that file.

## 0. Scope and risk summary
A static three.js site, no backend, no accounts, no cookies, no analytics. Risk is low. The real risks are:
supply chain (npm), third-party requests (Open-Meteo, photos), image licences, a preview that is accidentally public,
and secrets in git. Place searches are the only user data that leaves the browser (the text typed goes to Open-Meteo).

## 1. Repo and secrets
- [ ] Before every push: `curl https://api.github.com/repos/mossjr/parallax` returns 404 (private), and gitleaks passes on the full history (`gitleaks git`) and the tree (`gitleaks dir`).
- [ ] Push only via `git@github-mossjr:mossjr/parallax.git`. No other remote.
- [ ] `.gitignore` covers `.dev.vars*`, `.env*`, `node_modules`, `dist`, `.wrangler`. Nothing from `a local credentials file` is copied into this repo. CI secrets live in GitHub Actions secrets only.
- [ ] The Cloudflare token reused from the PT Lead Triage folder is account-wide on mossjr. Ask Rahul to create a narrower, expiring token for Parallax CI, and to never echo it in logs.
- [ ] No secrets in the client bundle (grep `dist/` for `key`, `token`, `secret`). The site needs none (Open-Meteo is keyless).
- [ ] GitHub Actions pinned to commit SHAs, workflow `permissions: contents: read`, gitleaks in CI on full history.

## 2. Hosting and access (Rahul R1)
- [ ] The Worker is deployed only behind Cloudflare Access with the two approved emails ([approved reviewer] and [approved reviewer]) and nothing else.
- [ ] `workers_dev` and `preview_urls` are off unless the Access app protects that exact hostname.
- [ ] Anonymous curl of `/`, `/index.html`, an asset path and `/robots.txt` all return 302 to the Access login. Forged `Cf-Access-Jwt-Assertion` header and forged `CF_Authorization` cookie also 302.
- [ ] Nothing is public until Kyle approves. Record the approval in DECISIONS.md before any public switch-over.
- [ ] Once Kyle approves public: HTTPS only, HSTS, and an `Access`-free hostname is a separate decision, with its own re-review.

## 3. Content Security Policy and headers
Target policy (adjust to what the build really needs, then test in a real browser with the console open):
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' https://geocoding-api.open-meteo.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
- [ ] Delivered as a header (`_headers` or the Worker), not only a meta tag, together with `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (disable camera, microphone, geolocation, payment), and HSTS.
- [ ] No inline scripts. Check the built `index.html`. three.js shaders are strings, not scripts, so they are fine. If `unsafe-eval` or `wasm-unsafe-eval` turns out to be needed, flag it and say which dependency needs it.
- [ ] No inline styles that force `style-src 'unsafe-inline'`. If the glass panel needs inline styles, prefer CSS classes and CSS variables set through the CSSOM (allowed under CSP) over a style attribute.
- [ ] `connect-src` lists Open-Meteo geocoding and nothing else.
- [ ] Fonts and icons are self-hosted (no Google Fonts or CDN), so the page makes no third-party request on load.

## 4. Third-party requests and privacy
- [ ] Observe the Network tab on a cold load: only same-origin requests until the user types a place. Then only `geocoding-api.open-meteo.com`. No analytics, trackers, CDNs, or font hosts.
- [ ] Search is debounced (suggest 300 ms), minimum 2 characters, capped results, and cached in memory. The query is sent as a URL query string, so say in the privacy page that the text typed in the search box is sent to Open-Meteo (a third party, IP address visible). Do not send the user's coordinates anywhere.
- [ ] Do not use the browser Geolocation API without a clear user action. Prefer none in v1.
- [ ] Geocoding responses are untrusted: render names with `textContent` or React-style escaping, never `innerHTML`. Validate lat in [-90, 90] and lon in [-180, 180], reject NaN and Infinity before they reach the camera or maths, and cap the string lengths shown.
- [ ] Handle Open-Meteo failures, rate limits (HTTP 429) and offline gracefully, with fixed error text and no raw upstream body shown.
- [ ] No cookies. `localStorage` use limited to settings (volumes, motion, quality), with versioned keys, parsed defensively with fallbacks (a poisoned value must not crash or inject). Nothing personal stored.
- [ ] The standards doc's checklist asks for analytics and a cookie banner. DECISIONS.md says v1 sets no cookies and loads no analytics. Keep it that way. A cookie banner is not needed when there are no cookies. If analytics is added later, it needs Kyle's decision, a consent design and a privacy update.
- [ ] Privacy and terms pages: draft text must be honest (what leaves the browser: only the search text, to Open-Meteo, plus the host's standard server logs). The legal entity name is pending Kyle, so mark it as a placeholder, not made up.
- [ ] The standards doc asks for `robots.txt` to allow indexing and a sitemap. While the site is behind Access or private, use `noindex` (meta and `X-Robots-Tag`) and a disallow-all robots. Change to indexable only after Kyle's go-live decision.

## 5. Images and audio licences
- [ ] Every photo has an entry in the manifest with: file name, title, author, licence (exact name and version), source URL (the file page, not only the image URL), date retrieved, and any changes made (resized, cropped). Karan verifies on the file page. I spot-check every entry against the live page.
- [ ] Accept only: public domain, CC0, CC BY, CC BY-SA, NASA media (check the specific item for third-party copyright notices), ESO images under CC BY 4.0. Reject NC and ND licences and anything with "all rights reserved" or unclear terms. Watch for images that are public domain only in some countries.
- [ ] CC BY and CC BY-SA need visible attribution in the app, next to the photo, with a link to the licence and source. BY-SA also means the adapted (resized) image must stay under the same licence, and is stated.
- [ ] No images of identifiable people, and no brand marks, without checking the licence for those too.
- [ ] Images are committed at 200 KB or less, EXIF stripped of location or personal data (check with `exiftool`, and keep the credit in the manifest instead), and the alt text is set.
- [ ] Star catalogue: the Yale Bright Star Catalogue is public domain. Record the source, with a note on the version and any subsetting, in a data credits file.
- [ ] Audio: only generated-in-browser placeholder ambience and UI sounds, or files Kyle supplies with proof of licence. No music downloaded from the web.
- [ ] A Credits screen reachable from the title menu lists all of the above.

## 6. Dependencies and build
- [ ] `npm audit` and `npm audit --omit=dev` are clean, and `npm audit signatures` passes. Keep the dependency list short (three, vite, typescript, vitest are expected). Ask before adding anything that handles network, markdown, or HTML.
- [ ] Lockfile committed, CI uses `npm ci`. List packages with install scripts (esbuild is expected) and check that no lockfile entry resolves to a non-registry URL or a git URL.
- [ ] Check licences of dependencies and bundled data and shaders (MIT, BSD and ISC are fine). Flag GPL or AGPL.
- [ ] Source maps: decide whether `dist/` ships them. They are harmless for a static site but make sure they contain no absolute local paths or usernames.
- [ ] Bundle size and load: note the budget from ARCHITECTURE.md. Watch for large assets that fill the 11 GB free disk. No large downloads in the repo.

## 7. Client-side code hygiene
- [ ] No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function` or `dangerouslySetInnerHTML`. Grep for each.
- [ ] URL and query parameter handling (for example `?demo=` or `?lat=`) is validated against an allowlist and numeric ranges.
- [ ] Place names and photo credits are always inserted as text. Links open with `rel="noopener noreferrer"` and only to `https://` URLs from the manifest.
- [ ] `postMessage`, WebSocket, `fetch` and `XMLHttpRequest` are used only in the geocoding wrapper (grep).
- [ ] Audio: no autoplay before a user gesture, and `AudioContext` is created or resumed on the first click. Volume values are clamped to 0 to 1.
- [ ] A hostile search string and a failed request cannot freeze the render loop. Pathological inputs (very long text, emoji, RTL text, `<script>` text) are tested.
- [ ] WebGL context loss is handled, so a lost context doesn't leave a blank page without a message.

## 8. Accessibility and safety items I check in passing
- [ ] `prefers-reduced-motion` is respected, including the morph, the fly-to and the title-screen orbit. No flashing content above 3 flashes per second (the star-trail animation at high speed is the one to check).
- [ ] The panel works with keyboard and screen reader basics. The Observer and Outside views have text alternatives.
- [ ] The neutral tone is kept: no "debunk" or mocking copy anywhere in strings. I will grep the strings and note anything that isn't neutral for Arjun, since it is a product decision.

## 9. Deployed checks (after Rahul's preview is live)
- [ ] The anonymous checks in section 2.
- [ ] Response headers on the live page match section 3 (curl the Access-protected hostname from Kyle's session, DevTools, Network, response headers; do not create an Access service token just to read headers).
- [ ] Console shows no CSP violations on the title screen, the menu, and both demos, including the geocoding request.
- [ ] Bindings and secrets list (names only) from Rahul. There should be none.
- [ ] Workers logs hold no personal data. Since there is no backend code, check observability is off or request logs are minimal.

## 10. Output
`docs/SECURITY-REVIEW.md` with verdict first, a gates table (owner, status), findings with severity, FIXED markers after each re-test, and "what I ran / not run". Fixes go to the owner (Karan, Rohan, Rahul) directly. The verdict goes to Arjun.
