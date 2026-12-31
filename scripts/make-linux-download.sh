#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/SongSparks-Linux.tar.gz
# dist/SongSparks-Linux-Installer.sh, and the web version, dist/SongSparks-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "song-sparks" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=SongSparks/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/SongSparks" -type f -exec chmod a-x {} +
chmod +x "$W/SongSparks/song-sparks" "$W/SongSparks"/scripts/*.sh
tar czf "$OUT/SongSparks-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" SongSparks
cp scripts/linux-installer.sh "$OUT/SongSparks-Linux-Installer.sh"
(cd "$W/SongSparks/www" && zip -qr - .) > "$OUT/SongSparks-Web.zip"
echo "Made $OUT/SongSparks-Web.zip, $OUT/SongSparks-Linux.tar.gz and $OUT/SongSparks-Linux-Installer.sh from $TAG."
