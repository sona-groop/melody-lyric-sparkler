#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/MelodySparkler-Linux.tar.gz
# dist/MelodySparkler-Linux-Installer.sh, and the web version, dist/MelodySparkler-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "melody-sparkler" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=MelodySparkler/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/MelodySparkler" -type f -exec chmod a-x {} +
chmod +x "$W/MelodySparkler/melody-sparkler" "$W/MelodySparkler"/scripts/*.sh
tar czf "$OUT/MelodySparkler-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" MelodySparkler
cp scripts/linux-installer.sh "$OUT/MelodySparkler-Linux-Installer.sh"
(cd "$W/MelodySparkler/www" && zip -qr - .) > "$OUT/MelodySparkler-Web.zip"
echo "Made $OUT/MelodySparkler-Web.zip, $OUT/MelodySparkler-Linux.tar.gz and $OUT/MelodySparkler-Linux-Installer.sh from $TAG."
