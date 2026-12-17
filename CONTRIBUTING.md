# Contributing

Thanks for looking. Parallax is a small project; issues and pull requests are welcome.

## Before you open a pull request
```
npm install
npm run typecheck
npm test
npm run build
```
CI runs the same checks plus a secret scan, and fails if an `.env` or `.dev.vars` file is tracked, if an image is larger than the limits in `scripts/check-image-sizes.sh`, or if build output is committed.

## The rules that matter
- **Neutral tone.** Parallax shows what we observe next to what each model of the Earth predicts, computed from each model's stated geometry. Don't hard-code a conclusion, don't judge a model, and don't call anything "impossible". A test (`tests/neutral-tone.test.ts`) greps the app's text for banned wording.
- **Honest numbers.** A new prediction has to come from the model's stated assumptions, with the assumption shown in the panel. Cite sources for data and add a test against a published reference where there is one.
- **Credit everything.** Photos, textures and data need an open licence, the author, the licence and a source URL, listed in `THIRD_PARTY.md` and in the in-app Credits. Photos are resized to 200 KB or less with camera metadata removed.
- **No tracking.** No analytics, no cookies, no third-party scripts or fonts. The CSP in `public/_headers` allows only the page itself and the Open-Meteo geocoder; widening it needs a reason.
- **No secrets** in code, commits or issues.

## Adding a demo
See "Adding a demo" in the README: copy `src/demos/_template`, add one line to `src/demos/registry.ts`.

## Licence
Your contribution is under the MIT licence of the code. The music is separate (CC BY 4.0, see `public/audio/LICENSE.md`).
