#!/usr/bin/env bash
# Downloads every image the old WordPress site uses into public/wp-content/uploads,
# keeping the same paths so existing links keep working.
# Run this BEFORE you point multiasian.church at Cloudflare, while WordPress is still up.
set -u
cd "$(dirname "$0")/.."
ok=0; fail=0
while read -r url; do
  [ -z "$url" ] && continue
  path="public${url#https://multiasian.church}"
  [ -f "$path" ] && { ok=$((ok+1)); continue; }
  if curl -fsSL --create-dirs -o "$path" "$url"; then ok=$((ok+1)); else echo "missing: $url"; fail=$((fail+1)); fi
done < scripts/image-urls.txt
echo "$ok images saved, $fail failed"
