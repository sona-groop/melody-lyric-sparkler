#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/MelodyLyricSparkler-Linux.tar.gz
# dist/MelodyLyricSparkler-Linux-Installer.sh, and the web version, dist/MelodyLyricSparkler-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "melody-lyric-sparkler" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=MelodyLyricSparkler/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/MelodyLyricSparkler" -type f -exec chmod a-x {} +
chmod +x "$W/MelodyLyricSparkler/melody-lyric-sparkler" "$W/MelodyLyricSparkler"/scripts/*.sh
tar czf "$OUT/MelodyLyricSparkler-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" MelodyLyricSparkler
cp scripts/linux-installer.sh "$OUT/MelodyLyricSparkler-Linux-Installer.sh"
(cd "$W/MelodyLyricSparkler/www" && zip -qr - .) > "$OUT/MelodyLyricSparkler-Web.zip"
echo "Made $OUT/MelodyLyricSparkler-Web.zip, $OUT/MelodyLyricSparkler-Linux.tar.gz and $OUT/MelodyLyricSparkler-Linux-Installer.sh from $TAG."
