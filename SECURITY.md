# Security

Parallax is a static website: no accounts, no database, no server code beyond serving files and a small audio byte-range handler, no cookies, and no API keys. The only outside call is the place search (Open-Meteo geocoding), which receives the text a visitor types.

If you find a security or privacy problem, please email **info@seriousgoosemedia.com** with the details and, if you can, steps to reproduce. Please don't open a public issue for something that could be abused. There is no bug bounty, but fixes are credited if you want to be named.

Never commit secrets. The repository is scanned with gitleaks on every push (full history), and CI fails if an `.env` or `.dev.vars` file is tracked.
