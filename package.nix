# SPDX-License-Identifier: AGPL-3.0-or-later
# Melody Sparkler. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core
, gsettings-desktop-schemas, python3, espeak-ng, procps }:

stdenv.mkDerivation {
  pname = "melody-sparkler";
  version = "2.0.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/melody-sparkler
    mkdir -p $d/www $d/linux $out/bin
    cp www/dict.js www/words.js www/lyrics.js www/theory.js www/synth.js www/voice.js www/neural.js www/yourvoice.js www/genre.js www/tune.js www/ai.js www/track.js www/song.js $d/www/
    cp linux/main.js linux/speak_helper.py linux/app_voices.py linux/ai_helper.py linux/singer_helper.py $d/linux/
    cat > $out/bin/melody-sparkler <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/melody-sparkler
    install -Dm644 data/org.sona.MelodySparkler.desktop $out/share/applications/org.sona.MelodySparkler.desktop
    install -Dm644 data/org.sona.MelodySparkler.svg $out/share/icons/hicolor/scalable/apps/org.sona.MelodySparkler.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]}
      # What runs the models of the singer Chiaki, when you have downloaded her.
      --set-default MELODY_SPARKLER_PYTHON ${python3.withPackages (p: [ p.onnxruntime p.numpy ])}/bin/python3)
  '';
  meta = {
    description = "Melody Sparkler: makes lyrics, or takes yours, and turns them into a whole song with a tune, a singer and a band";
    license = lib.licenses.agpl3Plus;
    mainProgram = "melody-sparkler";
    platforms = lib.platforms.linux;
  };
}
