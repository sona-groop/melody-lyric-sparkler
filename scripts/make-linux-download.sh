#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/SparklingSongStudio-Linux.tar.gz
# dist/SparklingSongStudio-Linux-Installer.sh, and the web version, dist/SparklingSongStudio-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "sparkling-song-studio" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=SparklingSongStudio/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/SparklingSongStudio" -type f -exec chmod a-x {} +
chmod +x "$W/SparklingSongStudio/sparkling-song-studio" "$W/SparklingSongStudio"/scripts/*.sh
tar czf "$OUT/SparklingSongStudio-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" SparklingSongStudio
cp scripts/linux-installer.sh "$OUT/SparklingSongStudio-Linux-Installer.sh"
(cd "$W/SparklingSongStudio/www" && zip -qr - .) > "$OUT/SparklingSongStudio-Web.zip"
echo "Made $OUT/SparklingSongStudio-Web.zip, $OUT/SparklingSongStudio-Linux.tar.gz and $OUT/SparklingSongStudio-Linux-Installer.sh from $TAG."
