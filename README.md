# Melody Sparkler

This app had other names before: Song Spark until version 1.1.0, Song Shaker until 1.4.0, Song Sparks in 1.5.0,
Sparkling Song Studio in 1.6.0, and Melody Lyric Sparkler until 1.8.0. It is the same app, and your songs are still there.

Make a whole song in one app. First the lyrics, then the music: Melody Sparkler writes a tune for your words, and a
singer and a band perform it. Everything works with the keyboard, and everything on the screen is also spoken. Made
for blind and sighted songwriters alike. For Windows, Linux and Android, and it also runs in a web browser.

## Step 1: the lyrics

- **Make lyrics for me**: choose from 13 themes, such as love, faith, family, home, the open road, Christmas or a
  birthday. You can put in a name, a thing or a place of your own, and the line that comes back in the chorus.
- **Write or paste my own lyrics**: verses, choruses and bridges are found by themselves, or you name them.
- **Change them line by line**: every line can be changed, moved or taken away. Melody Sparkler gives you words that rhyme,
  whole lines that rhyme, and two other lines when you do not like these. You can hear one line sung. When you change a
  chorus, the other choruses change too.

### An AI helper, if you want one

An AI can write the lyrics from what you say in your own words, change lyrics you have, or give you lines. It is off
until you choose it. There are three ways:

- **Any AI you already use**: Melody Sparkler copies a request. Paste it into the AI, and paste the answer back. This needs no
  setup and works on every device.
- **Claude, straight from the app**: with your own key from platform.claude.com. This uses the internet and costs money,
  usually a few cents for a song. A Claude subscription is not the same as a key. You choose the model; Claude Opus 5.6
  is the one it starts with. If a safety check of Claude stops a song that is fine, another Claude model may answer.
- **Ollama, on Windows and Linux**: a free AI on your own computer, from ollama.com. Nothing leaves your computer. It is
  slower and simpler.

Read what an AI wrote before you share it. It can make mistakes, or write a line that is like a song that exists.

## Step 2: the music

- **Any genre of music**: choose from 114 genres, from Afrobeat to worship, with blues, metal, bluegrass, salsa, rap, techno,
  Celtic, Bollywood, classical and many more. Or type any name in the box under the list, such as zydeco or drill.
- **Mix genres**: type country rap or Celtic punk. The last word gives the beat, the first word gives the players. Words such as
  slow, happy, acoustic or electronic change the sound, and so do instruments, such as flute jazz. The app says what it made of
  the name. When it does not know a name, it says so and makes up a sound for it.
- **Who sings**: one of five built-in singers, Chiaki with her real voice, or you. See below.
- The strong parts of your words fall on the strong beats, and each verse has the same tune, like a real song.
- **Another tune** gives the same words new music. Choose the speed, the key, and how loud the band is.
- **Download** the song as a WAV sound file, as MIDI with the words for other music programs, or the lyrics as text.

## As many songs as you like

There is no limit to the number of songs, only the room on your device. Ten thousand songs take about 12 megabytes. The list
shows 50 at a time and goes on by itself, and a box finds a song by a word from its name or its lyrics. On Android, a very
large collection, of a few thousand songs, does not fit in the phone's own backup.

## My tracks, your progress, and signing in

- **My tracks**: when a song is finished, it goes to My tracks by itself, with its sound. K on the first page goes there. Play a
  track, download it as a WAV file or as a smaller FLAC file, download all of them on a computer, open its lyrics and music, or delete it. A song you change and make again is a new track, so you
  can compare. The sound is packed as FLAC, without loss at 16 bits; a song of 3 minutes takes about 20 megabytes. You can turn
  this off in the settings. Songs that you finished before version 2.0.0 get a track when you make them again.
- **Links**: C copies a link to a song, for a message or an email. Whoever opens it gets a web page that makes the same song and
  plays it, without the app. The words and the tune are inside the link; the song is not uploaded, but everyone with the link can
  read and hear it. Your recorded voice does not go along, and Chiaki does not sing on the web page. A link can also be pasted
  in the app, on the page Song links.
- **Your progress**: everything is saved by itself. Control S, or the button Save my progress, saves it now and says that it
  worked. When you open the app again, the first button goes on where you were. A finished song is not made again: it plays at once.
- **Sign in**: you can make an account with a name and a password. Nobody has to. The songs you have go with the first account.
  Everyone who uses the device can have an account, with songs, tracks, recordings and settings of their own.

An account is on your device only. There is no website behind it, so it does not go to your other devices. The password keeps
others out of your songs in this app, but it does not lock the files on the disk. It is kept only as a hash (PBKDF2), so nobody
can tell you what it was: write a hint for yourself. A key for Claude, and the singer Chiaki, are shared by everyone on the device.

## Who sings

- **Five built-in singers**: a woman, a high woman's voice, a man, a deep man's voice, and a soft voice, with more voices in
  the chorus. They work everywhere, at once, and sound like a computer that sings.
- **Chiaki, on Windows and Linux**: a singer made from a real voice. She sings as a woman, as a young man, or as a man
  with a deep voice, and is much easier to understand. The app downloads her when you ask for her: 450 megabytes, one
  time, free. After that she works without the internet. A song takes her about as long as the singing lasts.
- **Me: I sing it myself**: put on headphones. The band plays, with a soft singer or a flute in your ear to help you, or
  the band alone. You sing, and the app puts your voice on the beat and mixes it with the band. You can move your voice a
  little earlier or later, and let the app move your notes onto the tune.
- **Me: I read it, and the app makes me sing**: the app says a line, you hear a beep, and you read the line aloud in your
  normal voice. When you are silent, the next line comes. Then your own voice sings the tune. Every line is read only
  once, also when it comes back, and you can change the tune, the speed and the key later without reading again.
- **Nobody**: only the band, with or without a flute that plays the tune.

The microphone is only on after you press a button to record. Your recordings stay on your device. They are not in
Android's backups, and a button takes them away.

Chiaki is the voicebank CHiAKi 1.8.3 for DiffSinger, from chiaki.ch. She has her own terms, which come with her in the
file `terms.txt` and are at https://huggingface.co/chiakic/chiaki-diffsinger. You may use songs with her in any way,
also to sell them. When you share one, write: `Vocal: CHiAKi (DiffSinger)`. You may not use her to pretend to be somebody.

## Good to know

The band is made by the computer. A genre gets its beat, its chords, its scale and its kind of instruments, but not the finest
details of real players from that tradition. Some fast genres, such as punk and drum and bass, count their beats in half time.

Without an AI, the lyrics are put together from lines that were written for this app. The built-in singers are made
from numbers, not from recordings. In our tests, a speech recognizer
understood about two thirds of the words when a voice sang alone, and about half with the band. Lively songs and lower voices
were clearest, and slow, soft songs with a high voice were hardest. Of Chiaki alone it understood
nearly every word. Lines of 6 to 12 syllables sing best. If a name is sung wrong, write it the way it sounds. The words are English.

You may use the songs you make in any way you like. For words from an AI, the rules of that AI count too.

## The most important keys

- In the lyrics: Up and Down go from line to line. Enter changes a line. N: two other lines. A: add a line. Delete:
  take it away. Control with Up or Down: move it. Control Z: undo. R: read all of it. M: go on to the music.
- Space or P: play and stop. Comma and Period: 10 seconds back and on. W: where the song is now.
- Control S: save my progress. K: my tracks. Escape: back. F1: help. F2: what speaks. F4: softer music when something speaks.

On a phone, use the buttons.

## What speaks

Your screen reader, or the computer's or phone's own voice, or nothing. Large text and high contrast are there too.
Everything is saved by itself, and stays on your device. Melody Sparkler only uses the internet when you press the button that
downloads Chiaki, or a button that asks Claude. Then it sends what you typed for it, and the lyrics it must change, to Anthropic, the maker of Claude, which
can keep requests for 30 days or more. Your key is kept on your device, apart from your songs: on Windows it is locked
to your account, on Linux it is a file that only you can read, and on Android it is left out of backups. On the web page it
is kept in the browser, so do not use a key there on a computer you share.

## Install

Every release has:

- Windows: `MelodySparkler-Setup.exe`, or `MelodySparkler-Windows.zip`.
- Linux: `MelodySparkler-Linux-Installer.sh`. Run `bash MelodySparkler-Linux-Installer.sh`. It works on Arch, Debian, Ubuntu,
  Fedora and NixOS (Sona).
- Android: `MelodySparkler.apk`.
- Web: `MelodySparkler-Web.zip`. Unpack it, and open `index.html`.

## Tests

`node tests/test_core.js` checks the words and rhymes, every pair of lines, tunes in every style, the sound and MIDI
files, the AI helper with many kinds of answers, accounts and tracks, and the pages with thousands of random keys. Recording is tested with a
sound file in place of a microphone. The windows are tested with
a pretend AI on the same computer, so the tests cost nothing. The other files in `tests` run the windows on a hidden screen,
listen to what a screen reader gets, and try the Linux download on each Linux family.

Developers: Carol and Josh (jhdrummer3).
Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL version 3 or later.

How words sound comes from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University; its
license is at the top of `www/dict.js`. The marks for common words come from the SCOWL word lists, Copyright 2000-2018
by Kevin Atkinson. The singer Chiaki is made by the people of chiaki.ch; her vocoder is Copyright 2026 Chiaki.C, Apache
License 2.0. Her models run with ONNX Runtime, Copyright (C) Microsoft Corporation, MIT license, and NumPy, BSD license.
