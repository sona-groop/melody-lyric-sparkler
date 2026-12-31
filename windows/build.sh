#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Build the Windows version on Linux:
#   nix-shell -p curl unzip zip nsis librsvg imagemagick --run windows/build.sh
# Makes windows/build/MelodyLyricSparkler-Setup.exe and MelodyLyricSparkler-Windows.zip.
set -euo pipefail
cd "$(dirname "$0")"
EV=45.4.1   # Electron version
URL=https://github.com/electron/electron/releases/download/v$EV
ZIP=electron-v$EV-win32-x64.zip
VERSION=$(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' app/package.json)
# What runs the models of the singer Chiaki (ONNX Runtime Web, MIT licence). She herself is downloaded by the app, when somebody asks for her.
ORT=onnxruntime-web-1.31.1.tgz
ORT_SUM=bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c
mkdir -p cache; rm -rf build; mkdir -p build/MelodyLyricSparkler
[ -f cache/$ZIP ] || { curl -fL --retry 3 -o cache/$ZIP.part $URL/$ZIP; mv cache/$ZIP.part cache/$ZIP; }
curl -fsSL -o cache/SHASUMS256.txt $URL/SHASUMS256.txt
(cd cache && grep -F "*$ZIP" SHASUMS256.txt | sha256sum -c -)
D=build/MelodyLyricSparkler
unzip -q cache/$ZIP -d $D
mv $D/electron.exe $D/MelodyLyricSparkler.exe
mv $D/LICENSE $D/LICENSE.electron.txt
rm -f $D/resources/default_app.asar
cp ../LICENSE $D/LICENSE-MELODY-LYRIC-SPARKLER.txt
cp -r app $D/resources/app
cp -rL ../www $D/resources/app/www
[ -f cache/$ORT ] || { curl -fL --retry 3 -o cache/$ORT.part https://registry.npmjs.org/onnxruntime-web/-/$ORT; mv cache/$ORT.part cache/$ORT; }
echo "$ORT_SUM  cache/$ORT" | sha256sum -c -
mkdir -p $D/resources/app/ort; tar xzf cache/$ORT -C $D/resources/app/ort --strip-components=2 package/dist/ort.wasm.min.mjs package/dist/ort-wasm-simd-threaded.mjs package/dist/ort-wasm-simd-threaded.wasm
cp LICENSE.onnxruntime.txt $D/resources/app/ort/
rsvg-convert -w 256 -h 256 ../data/org.sona.MelodyLyricSparkler.svg -o build/icon.png
magick build/icon.png -define icon:auto-resize=256,64,48,32,16 $D/resources/app/icon.ico
(cd build && zip -qr9 MelodyLyricSparkler-Windows.zip MelodyLyricSparkler)
makensis -V2 -DSRC=build/MelodyLyricSparkler -DOUT=build/MelodyLyricSparkler-Setup.exe -DVERSION=$VERSION -NOCD installer.nsi
ls -l build
