#!/bin/sh
# Image size guard (used by CI and runnable locally): tracked images must be <= 200 KB, except
#   docs/**           (not shipped, not checked)
#   public/earth/**   (Earth texture for the Satellite map style: <= 1.5 MB each)
# Usage: scripts/check-image-sizes.sh   (from anywhere inside the repo)
cd "$(git rev-parse --show-toplevel)" || exit 1
LIMIT=204800
EARTH_LIMIT=1572864
bad=0
git ls-files | while IFS= read -r f; do
  case "$f" in
    docs/*) continue ;;
    *.jpg|*.jpeg|*.png|*.webp|*.avif|*.gif) ;;
    *) continue ;;
  esac
  [ -f "$f" ] || continue
  size=$(wc -c < "$f" | tr -d ' ')
  case "$f" in
    public/earth/*) max=$EARTH_LIMIT ;;
    *) max=$LIMIT ;;
  esac
  if [ "$size" -gt "$max" ]; then echo "TOO BIG: $f is $size bytes (max $max)"; echo x >> "${TMPDIR:-/tmp}/img-guard-fail.$$"; fi
done
if [ -f "${TMPDIR:-/tmp}/img-guard-fail.$$" ]; then rm -f "${TMPDIR:-/tmp}/img-guard-fail.$$"; exit 1; fi
echo "image sizes ok"
