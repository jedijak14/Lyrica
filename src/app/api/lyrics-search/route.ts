import { NextResponse } from "next/server";
import type { Lyric } from "@braccato/types";
import {
  createBLyricsProvider,
  createLRCLibPlainProvider,
  createLRCLibSyncedProvider,
  ProviderChain,
} from "@braccato/provider-blyrics";

function formatTimestamp(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toFixed(2).padStart(5, "0")}`;
}

function serializeLyricsToEnhancedLrc(
  lyrics: Lyric[],
  song: string,
  artist: string,
  songwriters?: string[]
): string {
  const header = [
    `[ti:${song}]`,
    `[ar:${artist}]`,
    ...(songwriters && songwriters.length > 0
      ? [`[au:${songwriters.join(", ")}]`]
      : []),
  ];

  const lines = lyrics.map((line) => {
    const lineStamp = `[${formatTimestamp(line.startTimeMs)}]`;
    if (line.parts && line.parts.length > 0) {
      const wordStamps = line.parts
        .map((p) => `<${formatTimestamp(p.startTimeMs)}>${p.words}`)
        .join("");
      return `${lineStamp} ${wordStamps}`;
    }
    return `${lineStamp} ${line.words}`;
  });

  return [...header, ...lines].join("\n");
}

/**
 * Fetches synchronized lyrics using `@braccato/provider-blyrics`
 * (Better Lyrics + LRCLib synced/plain chain).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const song = (searchParams.get("song") || "").trim();
  const artist = (searchParams.get("artist") || "").trim();
  const durationSec = Number(searchParams.get("duration") || "180");

  if (!song || !artist) {
    return NextResponse.json(
      { error: "Please provide both song title and artist name." },
      { status: 400 }
    );
  }

  try {
    const chain = new ProviderChain();
    chain.register({
      key: "blyrics",
      displayName: "Better Lyrics",
      syncType: "syllable",
      fetch: createBLyricsProvider(),
    });
    chain.register({
      key: "lrclib-synced",
      displayName: "LRCLib Synced",
      syncType: "line",
      fetch: createLRCLibSyncedProvider(),
    });
    chain.register({
      key: "lrclib-plain",
      displayName: "LRCLib Plain",
      syncType: "unsynced",
      fetch: createLRCLibPlainProvider(),
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const result = await chain.fetchLyrics({
      song,
      artist,
      duration: Math.round(durationSec * 1000),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!result || !result.lyrics || result.lyrics.length === 0) {
      return NextResponse.json(
        { error: "No synced lyrics found on public providers for this track." },
        { status: 404 }
      );
    }

    const raw = serializeLyricsToEnhancedLrc(
      result.lyrics,
      song,
      artist,
      result.songwriters
    );

    return NextResponse.json({
      raw,
      source: result.source,
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not reach external lyric provider right now. Paste or upload your LRC/TTML/SRT/Plain lyrics directly.",
      },
      { status: 502 }
    );
  }
}
