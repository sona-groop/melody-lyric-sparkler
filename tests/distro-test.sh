#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Melody Lyric Sparkler. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Tests the Linux download in a private container (rootless Podman): unpack MelodyLyricSparkler-Linux.tar.gz as a
# normal user and start it. The starter installs what is missing with the system's package manager (sudo),
# then the app runs its self-test on a hidden screen inside the container, with a silent sound output.
#   nix-shell -p podman --run 'bash tests/distro-test.sh debian:stable'
set -euo pipefail
cd "$(dirname "$0")/.."
IMG=$1
case $IMG in
  debian*|ubuntu*) PREP="export DEBIAN_FRONTEND=noninteractive; apt-get update -qq && apt-get install -y -qq sudo curl ca-certificates xvfb dbus procps >/dev/null" ;;
  fedora*) PREP="dnf install -y -q sudo curl xorg-x11-server-Xvfb dbus-daemon procps-ng findutils >/dev/null" ;;
  archlinux*) PREP="pacman -Syu --noconfirm --needed sudo curl xorg-server-xvfb dbus procps-ng >/dev/null" ;;
  *) echo "unknown image"; exit 1 ;;
esac
# With CHIAKI=/path/to/Chiaki.zip it also installs the singer Chiaki from that file, and lets her sing.
podman run --rm ${CHIAKI:+-v "$CHIAKI:/Chiaki.zip:ro"} -v "$PWD/dist:/dist:ro" "docker.io/library/$IMG" bash -c "
set -e
$PREP
useradd -m t; echo 't ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/t
su - t -c '
  cd /tmp && tar xzf /dist/MelodyLyricSparkler-Linux.tar.gz
  Xvfb :5 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & sleep 2
  export DISPLAY=:5 NO_AT_BRIDGE=1 BP_SILENT=1 BP_SELFTEST=1
  dbus-run-session -- ./MelodyLyricSparkler/melody-lyric-sparkler 2>&1 | grep -E \"SELFTEST|Error|error:|Installing|Installed|missing\" | grep -v Gtk-WARNING | tee /tmp/said
  echo \"menu entry: \$(ls ~/.local/share/applications)\"
  echo sk-ant-wrong-0123456789 > /tmp/key; echo \"{\\\"to\\\":\\\"claude\\\",\\\"method\\\":\\\"GET\\\",\\\"path\\\":\\\"/v1/models\\\",\\\"secs\\\":30}\" | python3 MelodyLyricSparkler/linux/ai_helper.py /tmp/key | grep -q \"401\" && echo \"Claude can be reached from here\" || echo \"NOT OK: Claude cannot be reached\"
  if [ -f /Chiaki.zip ]; then export BP_CHIAKI_URL=file:///Chiaki.zip; python3 MelodyLyricSparkler/linux/singer_helper.py get /tmp/ck | tail -1; echo \"{\\\"m\\\":\\\"linguistic-dur\\\",\\\"f\\\":{\\\"tokens\\\":[\\\"i\\\",[1,3],[2,92,2]],\\\"languages\\\":[\\\"i\\\",[1,3],[0,3,0]],\\\"word_div\\\":[\\\"i\\\",[1,3],[1,1,1]],\\\"word_dur\\\":[\\\"i\\\",[1,3],[10,40,10]]},\\\"k\\\":{}}\" | python3 MelodyLyricSparkler/linux/singer_helper.py run /tmp/ck | grep -q encoder_out && echo \"Chiaki runs here\" || echo \"NOT OK: Chiaki does not run\"; fi
  grep -q \"SELFTEST OK\" /tmp/said || { echo \"NOT OK: the app did not pass its self-test\"; exit 1; }
'
"
