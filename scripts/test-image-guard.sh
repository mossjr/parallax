#!/bin/sh
# Test the image guard in a throwaway repo (nothing in the real repo is touched).
set -e
here=$(cd "$(dirname "$0")" && pwd)
d=$(mktemp -d)
cd "$d"
git init -q
mkdir -p public/earth docs public/photos
head -c 300000 /dev/urandom > docs/big.png
head -c 1000 /dev/urandom > public/photos/small.jpg
head -c 1400000 /dev/urandom > public/earth/ok.jpg
cp "$here/check-image-sizes.sh" .
git add -A
echo "--- case 1: only allowed files (expect: image sizes ok, exit 0)"
sh check-image-sizes.sh; echo "exit $?"
head -c 250000 /dev/urandom > public/photos/toobig.jpg
git add -A
echo "--- case 2: a 250 KB photo outside earth (expect: TOO BIG, exit 1)"
sh check-image-sizes.sh && echo "exit 0 (WRONG)" || echo "exit $?"
rm public/photos/toobig.jpg
head -c 1700000 /dev/urandom > public/earth/huge.jpg
git add -A
echo "--- case 3: a 1.7 MB earth image (expect: TOO BIG, exit 1)"
sh check-image-sizes.sh && echo "exit 0 (WRONG)" || echo "exit $?"
rm public/earth/huge.jpg
mkdir -p public/moon
head -c 480000 /dev/urandom > public/moon/ok.jpg
git add -A
echo "--- case 4: a 480 KB moon texture (expect: image sizes ok, exit 0)"
sh check-image-sizes.sh; echo "exit $?"
head -c 520000 /dev/urandom > public/moon/big.jpg
git add -A
echo "--- case 5: a 520 KB moon image (expect: TOO BIG, exit 1)"
sh check-image-sizes.sh && echo "exit 0 (WRONG)" || echo "exit $?"
cd /
rm -rf "$d"
