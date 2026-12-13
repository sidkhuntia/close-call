#!/usr/bin/env bash
# Downloads Kenney's CC0 sound packs and converts the picks below into assets/sfx/<cue>.<n>.mp3.
# Usage: bash scripts/fetch-sounds.sh   (needs curl, jq, unzip, ffmpeg)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/assets/sfx"
TMP="$(mktemp -d)"
trap 'chmod -R u+w "$TMP"; rm -rf "$TMP"' EXIT
UA="Mozilla/5.0"

download_pack() {
  local pack="$1" jar="$TMP/cookies" id url
  id=$(curl -sL -c "$jar" -b "$jar" -A "$UA" "https://kenney.nl/assets/$pack" | grep -oE "download-id='[0-9a-f]+'" | head -1 | cut -d"'" -f2)
  url=$(curl -sL -c "$jar" -b "$jar" -A "$UA" -H "Referer: https://kenney.nl/assets/$pack" "https://kenney.nl/download-link/$id" | jq -r .url)
  curl -sL -c "$jar" -b "$jar" -A "$UA" "$url" -o "$TMP/$pack.zip"
  unzip -qo "$TMP/$pack.zip" -d "$TMP/$pack"
}

# cue  source-file  max-seconds
PICKS=(
  "railFire sci-fi-sounds/Audio/laserLarge_000 0.8"
  "railFire sci-fi-sounds/Audio/laserLarge_002 0.8"
  "blast sci-fi-sounds/Audio/explosionCrunch_000 0.9"
  "blast sci-fi-sounds/Audio/explosionCrunch_001 0.9"
  "droneDown sci-fi-sounds/Audio/explosionCrunch_002 1.1"
  "droneDown sci-fi-sounds/Audio/explosionCrunch_003 1.1"
  "ignite sci-fi-sounds/Audio/thrusterFire_000 0.8"
  "wallWarn sci-fi-sounds/Audio/forceField_000 1.0"
  "knife sci-fi-sounds/Audio/laserSmall_000 0.3"
  "knife sci-fi-sounds/Audio/laserSmall_002 0.35"
  "knivesCharge interface-sounds/Audio/glass_001 0.3"
  "graze interface-sounds/Audio/pluck_001 0.3"
  "orb interface-sounds/Audio/confirmation_001 0.4"
  "hurt impact-sounds/Audio/impactPunch_heavy_000 0.7"
  "hurt impact-sounds/Audio/impactPunch_heavy_001 0.7"
  "round interface-sounds/Audio/confirmation_002 0.6"
  "start interface-sounds/Audio/maximize_006 0.4"
  "click interface-sounds/Audio/click_001 0.15"
  "pick interface-sounds/Audio/select_002 0.1"
  "defeat sci-fi-sounds/Audio/lowFrequency_explosion_001 1.0"
)

for pack in sci-fi-sounds impact-sounds interface-sounds; do download_pack "$pack"; done
mkdir -p "$OUT"
rm -f "$OUT"/*.mp3
for pick in "${PICKS[@]}"; do
  read -r cue src secs <<<"$pick"
  n=$(find "$OUT" -name "$cue.*.mp3" | wc -l | tr -d ' ')
  fade=$(awk -v s="$secs" 'BEGIN { d = s * 0.35; if (d > 0.12) d = 0.12; printf "%.3f:d=%.3f", s - d, d }')
  ffmpeg -loglevel error -y -i "$TMP/$src.ogg" -t "$secs" -af "afade=t=out:st=$fade" -ac 1 -b:a 64k "$OUT/$cue.$n.mp3"
done
cp "$TMP/sci-fi-sounds/License.txt" "$OUT/LICENSE-kenney.txt"
echo "saved $(ls "$OUT"/*.mp3 | wc -l | tr -d ' ') sounds to assets/sfx"
