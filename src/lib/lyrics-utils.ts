import type { Lyric, LyricPart } from "@braccato/types";
import {
  detectParser,
  LRCParser,
  PlainParser,
  QRCParser,
  SRTParser,
  TTMLParser,
} from "@braccato/parsers";

export interface ParsedLyricsResult {
  lyrics: Lyric[];
  format: "TTML" | "LRC" | "SRT" | "QRC" | "Auto-Synced Plain";
  songwriters: string[];
  hasWordTiming: boolean;
}

/**
 * Parses TTML, LRC (including Enhanced `<mm:ss.xx>` word stamps), SRT, QRC, or Plain text
 * using `@braccato/parsers`.
 *
 * When a user pastes or uploads plain untimed lyrics, we automatically distribute lines and
 * word-by-word karaoke timings evenly across `durationMs` so Braccato animates every word smoothly!
 */
export function parseLyricsWithBraccato(
  rawText: string,
  durationMs: number
): ParsedLyricsResult {
  const safeDurationMs = durationMs > 1000 ? durationMs : 180_000;
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      lyrics: [],
      format: "Auto-Synced Plain",
      songwriters: [],
      hasWordTiming: false,
    };
  }

  const parser = detectParser(trimmed);
  let format: ParsedLyricsResult["format"] = "Auto-Synced Plain";
  if (parser === TTMLParser) format = "TTML";
  else if (parser === LRCParser) format = "LRC";
  else if (parser === SRTParser) format = "SRT";
  else if (parser === QRCParser) format = "QRC";

  if (parser !== PlainParser) {
    const parsed = parser.parse(trimmed, safeDurationMs);
    const meta = parser.metadata(trimmed);
    const hasWordTiming = parsed.some((l) => l.parts && l.parts.length > 0);
    return {
      lyrics: parsed,
      format,
      songwriters: meta.songwriters ?? [],
      hasWordTiming,
    };
  }

  // Plain text: use PlainParser and auto-distribute word-by-word timing across the audio track
  const rawLines = PlainParser.parse(trimmed, safeDurationMs)
    .map((l) => l.words.trim())
    .filter((w) => w.length > 0 && !/^\[.*\]$/.test(w));

  if (rawLines.length === 0) {
    return {
      lyrics: [],
      format: "Auto-Synced Plain",
      songwriters: [],
      hasWordTiming: false,
    };
  }

  const introPadMs = Math.min(1200, safeDurationMs * 0.04);
  const outroPadMs = Math.min(1500, safeDurationMs * 0.05);
  const usableMs = Math.max(2000, safeDurationMs - introPadMs - outroPadMs);

  // Weight line durations by character/word length so longer lines get naturally more singing time
  const weights = rawLines.map((line) => Math.max(4, line.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursorMs = introPadMs;
  const synced: Lyric[] = rawLines.map((lineText, idx) => {
    const slotMs = (weights[idx] / totalWeight) * usableMs;
    const lineDurationMs = Math.max(900, slotMs * 0.9);
    const startTimeMs = Math.round(cursorMs);
    cursorMs += slotMs;

    const tokens = lineText.split(/\s+/).filter(Boolean);
    const tokenWeights = tokens.map((t) => Math.max(2, t.length));
    const totalTokenWeight = tokenWeights.reduce((a, b) => a + b, 0);

    let wordCursor = startTimeMs;
    const parts: LyricPart[] = tokens.map((token, tIdx) => {
      const wDur = Math.max(
        120,
        Math.round((tokenWeights[tIdx] / totalTokenWeight) * lineDurationMs)
      );
      const part: LyricPart = {
        startTimeMs: Math.round(wordCursor),
        durationMs: wDur,
        words: tIdx < tokens.length - 1 ? `${token} ` : token,
      };
      wordCursor += wDur;
      return part;
    });

    return {
      startTimeMs,
      durationMs: Math.round(lineDurationMs),
      words: lineText,
      parts,
    };
  });

  return {
    lyrics: synced,
    format: "Auto-Synced Plain",
    songwriters: [],
    hasWordTiming: true,
  };
}

/**
 * Extracts a 4-color rich palette from an image URL or data URL for the moving blurred mesh background.
 */
export async function extractPaletteFromImage(
  imageSrc: string
): Promise<[string, string, string, string]> {
  const fallback: [string, string, string, string] = [
    "#63584b",
    "#3d362d",
    "#8a7e6e",
    "#231f1a",
  ];
  if (typeof window === "undefined" || !imageSrc) return fallback;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 32;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Sample 4 quadrants to preserve natural spatial color variation
        const quadrants = [
          [0, 0, 16, 16],
          [16, 0, 32, 16],
          [0, 16, 16, 32],
          [16, 16, 32, 32],
        ];

        const colors = quadrants.map(([x0, y0, x1, y1]) => {
          let r = 0;
          let g = 0;
          let b = 0;
          let count = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * size + x) * 4;
              if (data[i + 3] < 40) continue;
              r += data[i];
              g += data[i + 1];
              b += data[i + 2];
              count++;
            }
          }
          if (count === 0) return "#4a433a";
          // Slightly darken/desaturate overly bright whites so white lyrics always pop
          let rr = Math.round(r / count);
          let gg = Math.round(g / count);
          let bb = Math.round(b / count);
          const lum = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
          if (lum > 155) {
            const factor = 145 / lum;
            rr = Math.round(rr * factor);
            gg = Math.round(gg * factor);
            bb = Math.round(bb * factor);
          }
          return `rgb(${rr}, ${gg}, ${bb})`;
        }) as [string, string, string, string];

        resolve(colors);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = imageSrc;
  });
}
