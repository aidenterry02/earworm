# Earworm

A local-first journal for the tracks that get stuck in your head. Collect records in crates, loop the bar you can't let go of, and write down why it works.

Everything stays in your browser: tracks and crates in `localStorage`, uploaded audio in IndexedDB. There is no server or account.

## Run it

Needs Node 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Then open http://localhost:5173. `npm run build` type-checks and writes a production build to `dist/`, and `npm run preview` serves it.

## On your phone

Open the site in Chrome on Android, then choose **Install app** in Earworm's menu, or **Add to Home screen** in Chrome's. After the first visit it opens and plays without a connection. Only tracks added as links need one.

Installing needs an `https://` address. `.github/workflows/pages.yml` publishes every push to `main` on GitHub Pages.

## Backups

**Back up and restore** in the sidebar saves tracks, notes, crates and uploaded audio in one zip, and reads it back. The audio inside keeps its file names, so it can be used without Earworm too. It's also how you move a library between a phone and a computer, since the two don't sync.

## Shortcuts

| Key | What it does |
| --- | --- |
| `Space` | Play or pause |
| `L` | Loop on or off. With no points set, loops two bars from the playhead |
| `[` and `]` | Set loop start (A) and loop end (B) at the playhead |
| `/` | Search |
| `T` | Tap tempo, while a track's details are open |
| `Esc` | Close the details panel |

## Good to know

- **Demo tracks** are invented artists. Their audio is synthesized in the browser from the arrangements in `src/data/patches.ts`, so the notes and markers describe what you hear.
- **A-B loops** are gapless for uploads, demo tracks and links whose server allows cross-site reads. Other links are streamed, and their loops can have a tiny gap.
- **Links** must point at an audio file, not a YouTube, Spotify or SoundCloud page.
- **Speed** changes pitch too, like a turntable.
- **Clearing site data** for this address deletes your library, uploads included. Save a backup first.
- **Start over** with the demo library by clearing site data and reloading.

## Where things are

```
src/
  types/       Track, TimestampMarker, Crate
  data/        demo tracks, their arrangements, waveform generation and measurement
  audio/       synth renderer, playback decks, source loading and fallbacks
  hooks/       useAudioPlayer, useLocalStorage, lock screen controls, back button, installing
  lib/         filtering, keys and Camelot codes, IndexedDB, backups and zip files, formatting
  components/  the interface
sw.js          offline support, completed by vite.config.ts at build time
```
