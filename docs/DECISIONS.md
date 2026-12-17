# Decisions

Kyle is away and authorised the team to build without him. Rows marked **(Kyle to review)** were made by Arjun on his behalf.

| Date | Decision | Why | Who |
|---|---|---|---|
| 2026-12-14 | Build approved; team works without Kyle's input for now | Kyle's message | Kyle |
| 2026-12-14 | Working title "Parallax" (a change of viewpoint changes what you see) | Needed a name for the repo and title screen; easy to change | Arjun (Kyle to review) |
| 2026-12-14 | Stack: Vite + TypeScript + three.js, static site, no backend for v1 | Smallest thing that works; easy to host | Arjun |
| 2026-12-14 | Hosting: Cloudflare Workers static assets on the **mossjr** account (personal project); GitHub **mossjr/parallax, private** | Personal project | Arjun |
| 2026-12-14 | Preview behind Cloudflare Access (Kyle's two emails) until Kyle OKs going public | Team rule: nothing public without Kyle's OK | Arjun (Kyle to review) |
| 2026-12-14 | Place search: Open-Meteo geocoding API (free, no key, CORS), debounced, cached | No key to manage; checked it returns Hervey Bay | Arjun |
| 2026-12-14 | Stars: Yale Bright Star Catalogue (public domain) subset; Polaris + Sigma Octantis labelled | Real positions, no licence issue | Arjun |
| 2026-12-14 | Flat model parameters shown as stated assumptions (sun height ~5,000 km, sun path between the tropics), adjustable in an "Model parameters" section | Neutral: the app shows the model's own numbers rather than picking a strawman | Arjun (Kyle to review) |
| 2026-12-14 | Photos: openly licensed only, credited in-app | Copyright | Arjun |
| 2026-12-14 | Music: Kyle supplies files later; ship with a manifest and silence/placeholder ambience generated in-browser | No unlicensed music | Arjun |
| 2026-12-14 | Standards doc tools (Hallmark, Astryx, 21st.dev, Hairline, Unslop) aren't connected to this team; we follow their written rules (anti-slop list, 8pt grid, contrast, motion) and say so honestly | Don't claim tools we didn't use | Arjun |
| 2026-12-14 | Launch checklist items needing Kyle (analytics ID, legal name for privacy/terms, public go-live, custom domain) are PENDING; v1 sets no cookies and loads no analytics | Needs his input | Arjun |
| 2026-12-14 | Star catalogue is described as "Yale Bright Star Catalogue (Hoffleit & Warren 1991), freely distributed, credited", not "public domain" | Vikram couldn't verify a public-domain statement | Arjun |
| 2026-12-14 | Open-Meteo: free tier is non-commercial and needs a CC BY 4.0 credit, so credit it in-app. If the site ever carries ads or subscriptions, switch provider or pay | Vikram's finding | Arjun (Kyle to review) |
| 2026-12-14 | Flat-model defaults: sun height 5,000 km, sun diameter 52 km, star dome 5,000 km, light radius 14,153 km (gives a 12 h equator day at the equinox). All adjustable and shown in the UI; the south celestial pole is drawn as a ring at the rim, as the geometry gives | Vikram D3; neutral, stated assumptions | Arjun (Kyle to review) |
| 2026-12-14 | Vikram's D1–D11 accepted: vanilla TS with a schema-driven panel, localStorage-only settings, no cookies | Keeps it small | Arjun |
| 2026-12-14 | No cookie banner and no analytics in v1, and noindex while private. The privacy page covers localStorage settings and Open-Meteo search. Legal name is a placeholder until Kyle supplies it | No cookies set | Arjun (Kyle to review) |
| 2026-12-14 | Worker `parallax` on workers.dev behind Access (302 verified), 404-page handling; Rohan ships 404, privacy and terms pages; inline styles allowed in the CSP for now | Rahul R1 | Arjun |
| 2026-12-14 | Keep the existing mossjr Access token for now; a narrower expiring Parallax token is LATER (Kyle has to create it) | Kabir's advice; Kyle away | Arjun (Kyle to review) |
| 2026-12-14 | Phone layout: v1 only has to not break at 375px | Desktop first | Arjun |
| 2026-12-17 | Name confirmed: **Parallax** | Kyle | Kyle |
| 2026-12-17 | Domain: the built-in workers.dev address for now (parallax.mossjr.workers.dev); Kyle will reserve a domain later. It stays behind Access until Kyle explicitly says to go public | Kyle; "public" not yet stated | Kyle / Arjun |
| 2026-12-17 | **Public.** Kyle approved going public; Access app 5e3c41f7… deleted; anonymous `/` returns 200. Search indexing stays off (noindex) until the real app replaces the placeholder and passes QA, then robots/sitemap allow indexing | Kyle: "happy to make it public now" | Kyle |
| 2026-12-17 | Operator / maker: **Serious Goose Media**. Privacy and terms name it as operator; the app is branded "A Serious Goose Media app" (title screen credit line, panel footer, Credits, footer of 404/privacy/terms). Governing law: **Queensland, Australia** (confirmed by Kyle 2026-12-17); contact: **info@seriousgoosemedia.com** (Kyle, 2026-12-17) | Kyle | Kyle |
| 2026-12-17 | Round 2 (Kyle): fix the inverted Arctic ring (bug); sun label toggle; model parameters per demo (no sun params in star trails); flat-model sun drawn at true angular size with a readout vs observed ≈0.53° (optional labelled magnify); Line art ⇄ Satellite map (NASA Blue Marble, public domain, lazy-loaded; 1.5 MB guard exception for public/earth) | Kyle's feedback | Kyle |
| 2026-12-17 | Demo 3 "The Moon's face" (Kyle): Moon orientation by location; "Keep your eye on the Moon" drift between two cities with the camera locked on the Moon; zoomed-out globe with sightline + observer's-view inset; Earth fades when it would hide the Moon; N vs S hemisphere photos. Starts after round 2 ships. Flat-model orientation is COMPUTED from stated geometry (default: Moon face points down at the disc), not hard-coded, to keep the app neutral | Kyle's idea; neutrality rule | Kyle / Arjun (Kyle to review the flat assumption) |
| 2026-12-17 | Round 2 additions (Kyle): Antarctic ring fix; free 360° orbit in Outside view + Reset view (R); Outside/Observer always go to default framings; pole sightlines to Polaris/Sigma Octantis; no static background stars in star trails; shared quick-pick places (true N Pole + Alert, S Pole, Quito, Calgary, Hervey Bay, London, Paranal, Mauna Kea, Siding Spring, La Palma); always-visible global mute (bottom-left, M, remembered); global FOV slider with real-world lens marks, default "human eye (50 mm) ≈ 40°", fisheye projection above ~110° | Kyle's feedback | Kyle |
| 2026-12-17 | Quick-pick uses the geographic North Pole (not magnetic), plus Alert, Nunavut | Magnetic pole wanders and doesn't affect the stars | Arjun |
| 2026-12-17 | Domain: **parallaxskylab.com** (bought by Kyle at Squarespace). DNS moves to Cloudflare (mossjr account, free plan) by switching nameservers; Worker custom domain on the apex, www → apex 301, workers.dev → apex 301. Indexing stays off until round 2 passes QA | Kyle | Kyle |
| 2026-12-17 | Soundtrack: Kyle's 12 tracks in public/audio (128 kbps MP3, metadata stripped, gainDb levels to -16 LUFS). "Main Title" loops on the title screen; the other 11 play shuffled in demos with 1.5 s cross-fades | Kyle | Kyle |
