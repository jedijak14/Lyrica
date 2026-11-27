# Lyrica — Braccato Lyric Video Studio

Full-stack synchronized lyric video generator powered by [`@braccato/core`](https://github.com/better-lyrics/braccato), `@braccato/parsers`, `@braccato/highlight`, and `@braccato/provider-blyrics`.

## Features

- **Braccato Word-by-Word Lyrics Engine**: Renders real-time synchronized lyrics with `<braccato-lyrics>`, supporting TTML, LRC (including Enhanced `<mm:ss.xx>` word stamps), SRT, QRC, and automatic word-by-word timing for plain lyrics.
- **Editorial Cover Art + Progressive Blur**: Displays your uploaded cover art card alongside depth-of-field blurred scrolling lyrics over an animated palette mesh or public video template.
- **Moving Smoky Generation HUD**: Fluid animated dark charcoal/mist generation view with live frame-encoding progress.
- **Multi-Resolution Export up to 4K UHD**: Choose `360p`, `480p`, `720p`, `1080p`, `1440p (2K)`, or `4K Ultra HD (3840×2160)` video generation with synchronized audio.
- **Ocean Waves & Live Public Templates**: Includes curated public-domain/CC backgrounds (Ocean Waves, Pacific Ocean Sunset 4K, Northern Lights Aurora, Midnight Rain, Deep Space Nebula) plus live search from Wikimedia Commons and custom direct video URLs.
- **Accounts & Personal Video Library**: Register and log in to save, replay, reopen, and download your generated lyric videos.

## Local Development

```bash
npm install
npm run dev
```
