#!/usr/bin/env sh
# Regenerates PWA icons from assets/*.svg (requires rsvg-convert from librsvg).
set -e
cd "$(dirname "$0")/.."
cp assets/logo.svg public/favicon.svg
rsvg-convert -w 192 -h 192 assets/logo.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 assets/logo.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 assets/logo-maskable.svg -o public/icons/icon-maskable-512.png
# iOS ignores transparency and applies its own mask: use the full-bleed variant.
rsvg-convert -w 180 -h 180 assets/logo-maskable.svg -o public/apple-touch-icon.png
echo "Icons generated."
