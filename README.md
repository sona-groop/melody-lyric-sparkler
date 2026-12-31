# Song Shaker

Song Shaker was called Song Spark before version 1.2.0. It is the same app, and your songs are still there.

Make a whole song in one app. First the lyrics, then the music: Song Shaker writes a tune for your words, and a
singer and a band perform it. Everything works with the keyboard, and everything on the screen is also spoken. Made
for blind and sighted songwriters alike. For Windows, Linux and Android, and it also runs in a web browser.

## Step 1: the lyrics

- **Make lyrics for me**: choose from 13 themes, such as love, faith, family, home, the open road, Christmas or a
  birthday. You can put in a name, a thing or a place of your own, and the line that comes back in the chorus.
- **Write or paste my own lyrics**: verses, choruses and bridges are found by themselves, or you name them.
- **Change them line by line**: every line can be changed, moved or taken away. Song Shaker gives you words that rhyme,
  whole lines that rhyme, and two other lines when you do not like these. You can hear one line sung. When you change a
  chorus, the other choruses change too.

### An AI helper, if you want one

An AI can write the lyrics from what you say in your own words, change lyrics you have, or give you lines. It is off
until you choose it. There are three ways:

- **Any AI you already use**: Song Shaker copies a request. Paste it into the AI, and paste the answer back. This needs no
  setup and works on every device.
- **Claude, straight from the app**: with your own key from platform.claude.com. This uses the internet and costs money,
  usually a few cents for a song. A Claude subscription is not the same as a key. You choose the model; Claude Opus 5.6
  is the one it starts with. If a safety check of Claude stops a song that is fine, another Claude model may answer.
- **Ollama, on Windows and Linux**: a free AI on your own computer, from ollama.com. Nothing leaves your computer. It is
  slower and simpler.

Read what an AI wrote before you share it. It can make mistakes, or write a line that is like a song that exists.

## Step 2: the music

- **13 styles**: pop, ballad, country, folk, rock, gospel, dance, soul, jazz swing, reggae, waltz, lullaby, and sad.
- **Five singers**: a woman, a high woman's voice, a man, a deep man's voice, and a soft voice, with more voices in the
  chorus. Or nobody, so that you can sing it yourself, with or without a flute that plays the tune.
- The strong parts of your words fall on the strong beats, and each verse has the same tune, like a real song.
- **Another tune** gives the same words new music. Choose the speed, the key, and how loud the band is.
- **Save** the song as a WAV sound file, as MIDI with the words for other music programs, or the lyrics as text.

## Good to know

Without an AI, the lyrics are put together from lines that were written for this app. The singers are made
from numbers, not from recordings, so they sound like a computer that sings. In our tests, a speech recognizer
understood about two thirds of the words when a voice sang alone, and about half with the band. Lively songs and lower voices
were clearest, and slow, soft songs with a high voice were hardest. Lines of 6 to 12 syllables sing best. If a name is sung wrong, write it the way it sounds. The words are English.

You may use the songs you make in any way you like. For words from an AI, the rules of that AI count too.

## The most important keys

- In the lyrics: Up and Down go from line to line. Enter changes a line. N: two other lines. A: add a line. Delete:
  take it away. Control with Up or Down: move it. Control Z: undo. R: read all of it. M: go on to the music.
- Space or P: play and stop. Comma and Period: 10 seconds back and on. W: where the song is now.
- Escape: back. F1: help. F2: what speaks. F4: softer music when something speaks.

On a phone, use the buttons.

## What speaks

Your screen reader, or the computer's or phone's own voice, or nothing. Large text and high contrast are there too.
Everything is saved by itself, and stays on your device. Song Shaker only uses the internet when you press a button that
asks Claude. Then it sends what you typed for it, and the lyrics it must change, to Anthropic, the maker of Claude, which
can keep requests for 30 days or more. Your key is kept on your device, apart from your songs: on Windows it is locked
to your account, on Linux it is a file that only you can read, and on Android it is left out of backups. On the web page it
is kept in the browser, so do not use a key there on a computer you share.

## Install

Every release has:

- Windows: `SongShaker-Setup.exe`, or `SongShaker-Windows.zip`.
- Linux: `SongShaker-Linux-Installer.sh`. Run `bash SongShaker-Linux-Installer.sh`. It works on Arch, Debian, Ubuntu,
  Fedora and NixOS (Sona).
- Android: `SongShaker.apk`.
- Web: `SongShaker-Web.zip`. Unpack it, and open `index.html`.

## Tests

`node tests/test_core.js` checks the words and rhymes, every pair of lines, tunes in every style, the sound and MIDI
files, the AI helper with many kinds of answers, and the pages with thousands of random keys. The windows are tested with
a pretend AI on the same computer, so the tests cost nothing. The other files in `tests` run the windows on a hidden screen,
listen to what a screen reader gets, and try the Linux download on each Linux family.

Developers: Carol and Josh (jhdrummer3).
Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL version 3 or later.

How words sound comes from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University; its
license is at the top of `www/dict.js`. The marks for common words come from the SCOWL word lists, Copyright 2000-2018
by Kevin Atkinson.
