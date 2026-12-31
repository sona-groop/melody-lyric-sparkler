# Song Spark

Make a whole song in one app. First the lyrics, then the music: Song Spark writes a tune for your words, and a
singer and a band perform it. Everything works with the keyboard, and everything on the screen is also spoken. Made
for blind and sighted songwriters alike. For Windows, Linux and Android, and it also runs in a web browser.

## Step 1: the lyrics

- **Make lyrics for me**: choose from 13 themes, such as love, faith, family, home, the open road, Christmas or a
  birthday. You can put in a name, a thing or a place of your own, and the line that comes back in the chorus.
- **Write or paste my own lyrics**: verses, choruses and bridges are found by themselves, or you name them.
- **Change them line by line**: every line can be changed, moved or taken away. Song Spark gives you words that rhyme,
  whole lines that rhyme, and two other lines when you do not like these. You can hear one line sung. When you change a
  chorus, the other choruses change too.

## Step 2: the music

- **13 styles**: pop, ballad, country, folk, rock, gospel, dance, soul, jazz swing, reggae, waltz, lullaby, and sad.
- **Five singers**: a woman, a high woman's voice, a man, a deep man's voice, and a soft voice, with more voices in the
  chorus. Or nobody, so that you can sing it yourself, with or without a flute that plays the tune.
- The strong parts of your words fall on the strong beats, and each verse has the same tune, like a real song.
- **Another tune** gives the same words new music. Choose the speed, the key, and how loud the band is.
- **Save** the song as a WAV sound file, as MIDI with the words for other music programs, or the lyrics as text.

## Good to know

The lyrics are put together from lines that were written for this app; it is not a chat program. The singers are made
from numbers, not from recordings, so they sound like a computer that sings. In our tests, a speech recognizer
understood about two thirds of the words when a voice sang alone, and about half with the band. Lively songs and lower voices
were clearest, and slow, soft songs with a high voice were hardest. Lines of 6 to 12 syllables sing best. If a name is sung wrong, write it the way it sounds. The words are English.

You may use the songs you make in any way you like.

## The most important keys

- In the lyrics: Up and Down go from line to line. Enter changes a line. N: two other lines. A: add a line. Delete:
  take it away. Control with Up or Down: move it. Control Z: undo. R: read all of it. M: go on to the music.
- Space or P: play and stop. Comma and Period: 10 seconds back and on. W: where the song is now.
- Escape: back. F1: help. F2: what speaks. F4: softer music when something speaks.

On a phone, use the buttons.

## What speaks

Your screen reader, or the computer's or phone's own voice, or nothing. Large text and high contrast are there too.
Everything is saved by itself, and stays on your device. Song Spark never uses the internet.

## Install

Every release has:

- Windows: `SongSpark-Setup.exe`, or `SongSpark-Windows.zip`.
- Linux: `SongSpark-Linux-Installer.sh`. Run `bash SongSpark-Linux-Installer.sh`. It works on Arch, Debian, Ubuntu,
  Fedora and NixOS (Sona).
- Android: `SongSpark.apk`.
- Web: `SongSpark-Web.zip`. Unpack it, and open `index.html`.

## Tests

`node tests/test_core.js` checks the words and rhymes, every pair of lines, tunes in every style, the sound and MIDI
files, and the pages with thousands of random keys. The other files in `tests` run the windows on a hidden screen,
listen to what a screen reader gets, and try the Linux download on each Linux family.

Developers: Carol and Josh (jhdrummer3).
Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL version 3 or later.

How words sound comes from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University; its
license is at the top of `www/dict.js`. The marks for common words come from the SCOWL word lists, Copyright 2000-2018
by Kevin Atkinson.
