#!/usr/bin/env bash
# Sets the receipt reader up, or updates it. Safe to run again.
#   SUPABASE_URL=https://<project>.supabase.co SUPABASE_ANON_KEY=<publishable key> ./install.sh
set -euo pipefail
cd "$(dirname "$0")"
umask 077

if [ ! -f .env ]; then
  : "${SUPABASE_URL:?set SUPABASE_URL}" "${SUPABASE_ANON_KEY:?set SUPABASE_ANON_KEY}"
  printf 'SUPABASE_URL=%s\nSUPABASE_ANON_KEY=%s\nREADER_KEY=%s\n' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" "$(openssl rand -hex 32)" > .env
fi

# Pinned: this version of the files, and these exact bytes.
nuqta=https://huggingface.co/SalahALHaismawi/Nuqta-Arabic-OCR-0.8B-GGUF/resolve/65f1372ac46f891145b453606af0659fd87e5913
paddle=https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/14aaedcd75825982689ecf5cd64ab33ee083215a
mkdir -p models && chmod 755 models
while read -r sum file url; do
  if ! echo "$sum  models/$file" | sha256sum -c --status 2>/dev/null; then
    curl -fL --retry 3 -C - -o "models/$file.part" "$url"
    echo "$sum  models/$file.part" | sha256sum -c --quiet || { rm "models/$file.part"; exit 1; }
    mv "models/$file.part" "models/$file"
  fi
  chmod 644 "models/$file"
done <<FILES
9e668a31aaaa0262134737262298d53f8240f390004f5ff72270334acc90532c nuqta-ocr-0.8b-Q8_0.gguf $nuqta/nuqta-ocr-0.8b-Q8_0.gguf
ca24aaf3a572147676411ba661f754eeadb66aa1daf8d133dc001e556370ed41 nuqta-ocr-0.8b-mmproj-f16.gguf $nuqta/nuqta-ocr-0.8b-mmproj-f16.gguf
799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110 arabic_PP-OCRv5_mobile_rec.onnx $paddle/inference.onnx
FILES

# The two models take about 2 GB, and must not push out what already runs here.
if [ -z "$(docker compose ps -q model)" ]; then
  free=$(awk '/MemAvailable/ { print int($2 / 1024) }' /proc/meminfo)
  echo "Free memory: $free MB"
  [ "$free" -ge 3000 ] || { echo "Not enough: the reader wants 3000 MB free. Nothing was started."; exit 1; }
fi
docker compose up -d --build --wait

echo
echo "A made-up receipt, read here:"
docker compose exec -T reader python /app/reader.py --try < test-receipt.jpg

echo
echo "This reader's fingerprint (not a secret). The database has to know it:"
sed -n 's/^READER_KEY=//p' .env | tr -d '\n' | sha256sum | cut -d' ' -f1
