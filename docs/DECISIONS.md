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
