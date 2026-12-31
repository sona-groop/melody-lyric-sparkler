#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/SongShaker-Linux.tar.gz
# dist/SongShaker-Linux-Installer.sh, and the web version, dist/SongShaker-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "song-shaker" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=SongShaker/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/SongShaker" -type f -exec chmod a-x {} +
chmod +x "$W/SongShaker/song-shaker" "$W/SongShaker"/scripts/*.sh
tar czf "$OUT/SongShaker-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" SongShaker
cp scripts/linux-installer.sh "$OUT/SongShaker-Linux-Installer.sh"
(cd "$W/SongShaker/www" && zip -qr - .) > "$OUT/SongShaker-Web.zip"
echo "Made $OUT/SongShaker-Web.zip, $OUT/SongShaker-Linux.tar.gz and $OUT/SongShaker-Linux-Installer.sh from $TAG."
