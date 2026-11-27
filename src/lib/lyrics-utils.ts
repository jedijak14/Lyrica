import type { Lyric } from "@braccato/types";
import {
  detectParser,
  LRCParser,
  PlainParser,
  QRCParser,
  SRTParser,
  TTMLParser,
} from "@braccato/parsers";

export type LyricSyncMode = "line" | "word";

export interface ParsedLyricsResult {
  lyrics: Lyric[];
  format: "TTML" | "LRC" | "SRT" | "QRC" | "Auto-Synced Plain";
  songwriters: string[];
  hasWordTiming: boolean;
  effectiveSyncMode: LyricSyncMode;
}

/**
 * Normalizes mobile & third-party LRC variations into standard `[mm:ss.xx]` LRC syntax
 * before passing to `@braccato/parsers`'s `detectParser` / `LRCParser`:
 * - Strips UTF-8 BOM (`\uFEFF`) and normalizes `\r\n` / `\r` to `\n`
 * - Converts `[mm:ss]` (no fractional seconds, common on mobile LRC apps) -> `[mm:ss.00]`
 * - Converts `[mm:ss:xx]` (colon before centiseconds) -> `[mm:ss.xx]`
 * - Converts `[mm:ss,xx]` (comma before centiseconds) -> `[mm:ss.xx]`
 * - Converts `<mm:ss>` / `<mm:ss:xx>` / `<mm:ss,xx>` word tags -> `<mm:ss.xx>`
 */
export function normalizeMobileLrcText(raw: string): string {
  const clean = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // Do not touch XML/TTML documents
  if (clean.includes("<tt") && clean.includes("</tt>")) {
    return clean;
  }

  return clean
    // [01:23:45] or [01:23,45] -> [01:23.45]
    .replace(/\[(\d{1,3}:\d{2})[:,](\d{1,3})\]/g, "[$1.$2]")
    // [01:23] -> [01:23.00]
    .replace(/\[(\d{1,3}:\d{2})\](?!\.)/g, "[$1.00]")
    // <01:23:45> or <01:23,45> -> <01:23.45>
    .replace(/<(\d{1,3}:\d{2})[:,](\d{1,3})>/g, "<$1.$2>")
    // <01:23> -> <01:23.00>
    .replace(/<(\d{1,3}:\d{2})>/g, "<$1.00>");
}

/**
 * Normalizes line start/duration times so every line has a clean, strictly non-overlapping
 * singing window for smooth line-by-line wave scrolling.
 */
function normalizeLineDurations(lines: Lyric[], totalDurationMs: number): Lyric[] {
  return lines.map((line, idx) => {
    const nextStart = lines[idx + 1]?.startTimeMs ?? totalDurationMs;
    const naturalGap = Math.max(600, nextStart - line.startTimeMs);
    const durationMs =
      line.durationMs && line.durationMs > 0
        ? line.durationMs
        : Math.max(600, Math.round(naturalGap * 0.94));
    return {
      ...line,
      durationMs,
    };
  });
}

/**
 * Strips sub-line word parts when in smooth Line-by-Line mode so both Braccato's live preview
 * (`deriveSyncType` -> `"synced"`) and the MP4 video exporter animate pure, silky line-by-line
 * wave scrolling without choppy per-word sweeps.
 */
function stripToSmoothLineSync(lines: Lyric[], totalDurationMs: number): Lyric[] {
  return normalizeLineDurations(lines, totalDurationMs).map((line) => ({
    startTimeMs: line.startTimeMs,
    durationMs: line.durationMs,
    words: line.words,
    isInstrumental: line.isInstrumental,
    agent: line.agent,
    translation: line.translation,
    translations: line.translations,
    romanization: line.romanization,
    parts: [],
  }));
}

/**
 * Parses TTML, LRC (including mobile `[mm:ss]`, `[mm:ss:xx]`, `[mm:ss,xx]`, or `[mm:ss.xx]`),
 * SRT, QRC, or Plain text using `@braccato/parsers`.
 */
export function parseLyricsWithBraccato(
  rawText: string,
  durationMs: number,
  syncMode: LyricSyncMode = "line"
): ParsedLyricsResult {
  const safeDurationMs = durationMs > 1000 ? durationMs : 180_000;
  const normalizedInput = normalizeMobileLrcText(rawText).trim();
  if (!normalizedInput) {
    return {
      lyrics: [],
      format: "Auto-Synced Plain",
      songwriters: [],
      hasWordTiming: false,
      effectiveSyncMode: "line",
    };
  }

  const parser = detectParser(normalizedInput);
  let format: ParsedLyricsResult["format"] = "Auto-Synced Plain";
  if (parser === TTMLParser) format = "TTML";
  else if (parser === LRCParser) format = "LRC";
  else if (parser === SRTParser) format = "SRT";
  else if (parser === QRCParser) format = "QRC";

  if (parser !== PlainParser) {
    const parsed = parser.parse(normalizedInput, safeDurationMs);
    const meta = parser.metadata(normalizedInput);
    const sourceHasWordTiming = parsed.some(
      (l) => !l.isInstrumental && l.parts && l.parts.some((p) => p.durationMs > 0)
    );

    const useWordMode = syncMode === "word" && sourceHasWordTiming;
    const normalized = useWordMode
      ? normalizeLineDurations(parsed, safeDurationMs)
      : stripToSmoothLineSync(parsed, safeDurationMs);

    return {
      lyrics: normalized,
      format,
      songwriters: meta.songwriters ?? [],
      hasWordTiming: sourceHasWordTiming,
      effectiveSyncMode: useWordMode ? "word" : "line",
    };
  }

  // Plain text: distribute line timings proportionally across track duration
  const rawLines = PlainParser.parse(normalizedInput, safeDurationMs)
    .map((l) => l.words.trim())
    .filter((w) => w.length > 0 && !/^\[.*\]$/.test(w));

  if (rawLines.length === 0) {
    return {
      lyrics: [],
      format: "Auto-Synced Plain",
      songwriters: [],
      hasWordTiming: false,
      effectiveSyncMode: "line",
    };
  }

  const introPadMs = Math.min(1000, safeDurationMs * 0.035);
  const outroPadMs = Math.min(1400, safeDurationMs * 0.045);
  const usableMs = Math.max(2000, safeDurationMs - introPadMs - outroPadMs);

  const weights = rawLines.map((line) => Math.max(5, line.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursorMs = introPadMs;
  const lineSynced: Lyric[] = rawLines.map((lineText, idx) => {
    const slotMs = (weights[idx] / totalWeight) * usableMs;
    const lineDurationMs = Math.max(850, slotMs * 0.94);
    const startTimeMs = Math.round(cursorMs);
    cursorMs += slotMs;

    if (syncMode === "word") {
      const tokens = lineText.split(/\s+/).filter(Boolean);
      const tokenWeights = tokens.map((t) => Math.max(2, t.length));
      const totalTokenWeight = tokenWeights.reduce((a, b) => a + b, 0);
      let wordCursor = startTimeMs;
      const parts = tokens.map((token, tIdx) => {
        const wDur = Math.max(
          110,
          Math.round((tokenWeights[tIdx] / totalTokenWeight) * lineDurationMs)
        );
        const part = {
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
    }

    return {
      startTimeMs,
      durationMs: Math.round(lineDurationMs),
      words: lineText,
      parts: [],
    };
  });

  return {
    lyrics: lineSynced,
    format: "Auto-Synced Plain",
    songwriters: [],
    hasWordTiming: syncMode === "word",
    effectiveSyncMode: syncMode,
  };
}

/**
 * Reads an uploaded `.lrc`, `.ttml`, `.srt`, `.qrc`, or `.txt` file reliably on both
 * desktop and mobile OSes (handling UTF-8, UTF-16 LE/BE BOMs from mobile editors, etc.).
 */
export async function readLyricsFileText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // Detect UTF-16 BOMs often produced by mobile note/lyric apps
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(buf);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(buf);
  }
  return new TextDecoder("utf-8").decode(buf);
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
          let rr = Math.round(r / count);
          let gg = Math.round(g / count);
          let bb = Math.round(bbValue(b, count));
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

function bbValue(sum: number, count: number): number {
  return sum / count;
}
