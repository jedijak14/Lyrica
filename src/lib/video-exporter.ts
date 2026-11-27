// High-Resolution Smooth Wave Lyric Video Exporter
// Primary pipeline: Non-blocking WebCodecs + mp4-muxer (`video/mp4` H.264 + AAC/Opus) with strict
// timeouts & deadlock guards on font loading, audio decoding, encoder queues, and flush calls.
// Automatic seamless fallback: Pre-cached bitmap MediaRecorder (`video/mp4` or `video/webm`) if
// WebCodecs stalls or rejects on any mobile/desktop device.

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { Lyric } from "@braccato/types";
import type {
  BackgroundTemplate,
  LayoutStyle,
  LyricThemeId,
  ResolutionSpec,
} from "./types";

export interface VideoExportOptions {
  resolution: ResolutionSpec;
  audioBlobOrUrl: Blob | string;
  durationSec: number;
  lyrics: Lyric[];
  coverArtUrl: string;
  title: string;
  artist: string;
  template: BackgroundTemplate;
  customVideoUrl?: string;
  dominantColors: [string, string, string, string];
  lyricThemeId: LyricThemeId;
  layoutStyle: LayoutStyle;
  syncMode?: "line" | "word";
  maxExportSeconds?: number;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}

interface WrappedWord {
  text: string;
  x: number;
  width: number;
  startTimeMs: number;
  durationMs: number;
}

interface LayoutLine {
  lyricIndex: number;
  rows: {
    words: WrappedWord[];
    yOffset: number;
    text: string;
  }[];
  totalHeight: number;
  startTimeMs: number;
  endTimeMs: number;
  sharpCanvas: HTMLCanvasElement;
  softBlurCanvas: HTMLCanvasElement;
  deepBlurCanvas: HTMLCanvasElement;
  padPx: number;
}

/** Races any promise against a strict ms timeout so nothing in export can ever hang indefinitely */
function withTimeout<T>(promise: Promise<T>, ms: number, fallbackValue: T): Promise<T> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        resolve(fallbackValue);
      }
    }, ms);
    promise
      .then((val) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(fallbackValue);
        }
      });
  });
}

/** Smooth cubic-bezier(0.22, 1, 0.36, 1)-like quintic ease-out wave curve */
function easeOutWave(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3.6);
}

/** Smooth hermite S-curve for opacity/blur crossfades */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return withTimeout(
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    }),
    4000,
    null
  );
}

/**
 * Fetches remote background video into an in-memory Blob URL first (with 6s timeout)
 * so frame seeking during offline MP4 export never stalls on network range requests!
 */
async function loadVideoInMemory(src?: string): Promise<{
  video: HTMLVideoElement | null;
  cleanupUrl?: string;
}> {
  if (!src) return { video: null };

  let effectiveSrc = src;
  let cleanupUrl: string | undefined;

  if (/^https?:\/\//i.test(src)) {
    try {
      const controller = new AbortController();
      const fetchTimer = setTimeout(() => controller.abort(), 6500);
      const res = await fetch(src, { mode: "cors", signal: controller.signal });
      clearTimeout(fetchTimer);
      if (res.ok) {
        const blob = await res.blob();
        cleanupUrl = URL.createObjectURL(blob);
        effectiveSrc = cleanupUrl;
      }
    } catch {
      // Fall back to direct URL if CORS fetch times out
    }
  }

  const video = await withTimeout(
    new Promise<HTMLVideoElement | null>((resolve) => {
      const vid = document.createElement("video");
      vid.crossOrigin = "anonymous";
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "auto";
      vid.onloadeddata = () => resolve(vid);
      vid.onerror = () => resolve(null);
      vid.src = effectiveSrc;
      vid.load();
    }),
    5000,
    null
  );

  if (!video && cleanupUrl) {
    URL.revokeObjectURL(cleanupUrl);
    return { video: null };
  }

  return { video, cleanupUrl };
}

function seekVideoFrame(video: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve) => {
    const dur =
      Number.isFinite(video.duration) && video.duration > 0.1 ? video.duration : 10;
    const loopedT = targetSec % dur;
    if (Math.abs(video.currentTime - loopedT) < 0.03 && video.readyState >= 2) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", finish);
      resolve();
    };
    const fallbackTimer = setTimeout(finish, 90);
    video.addEventListener(
      "seeked",
      () => {
        clearTimeout(fallbackTimer);
        finish();
      },
      { once: true }
    );
    try {
      video.currentTime = loopedT;
    } catch {
      clearTimeout(fallbackTimer);
      finish();
    }
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw =
    source instanceof HTMLVideoElement
      ? source.videoWidth || 1920
      : source.width || 800;
  const sh =
    source instanceof HTMLVideoElement
      ? source.videoHeight || 1080
      : source.height || 800;

  const scale = Math.max(dw / sw, dh / sh);
  const cw = sw * scale;
  const ch = sh * scale;
  const cx = dx + (dw - cw) / 2;
  const cy = dy + (dh - ch) / 2;
  ctx.drawImage(source, cx, cy, cw, ch);
}

function buildCachedLineBitmaps(
  rows: LayoutLine["rows"],
  boxWidth: number,
  lineHeightPx: number,
  fontSize: number,
  scaleFactor: number,
  isStage: boolean
): {
  sharpCanvas: HTMLCanvasElement;
  softBlurCanvas: HTMLCanvasElement;
  deepBlurCanvas: HTMLCanvasElement;
  padPx: number;
} {
  const padPx = Math.ceil(24 * scaleFactor);
  const contentH = Math.max(lineHeightPx, rows.length * lineHeightPx);
  const cw = Math.max(64, Math.ceil(boxWidth + padPx * 2));
  const ch = Math.max(48, Math.ceil(contentH + padPx * 2));
  const fontSpec = `700 ${fontSize}px Satoshi, Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  const makeLayer = (blurRadius: number) => {
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const cctx = c.getContext("2d");
    if (!cctx) return c;
    cctx.font = fontSpec;
    cctx.textBaseline = "top";
    cctx.fillStyle = "#ffffff";
    if (blurRadius > 0.2) {
      cctx.filter = `blur(${blurRadius.toFixed(1)}px)`;
    }
    for (const row of rows) {
      const alignX = isStage
        ? Math.max(0, (boxWidth - cctx.measureText(row.text).width) / 2)
        : 0;
      cctx.fillText(row.text, padPx + alignX, padPx + row.yOffset);
    }
    return c;
  };

  return {
    sharpCanvas: makeLayer(0),
    softBlurCanvas: makeLayer(2.2 * scaleFactor),
    deepBlurCanvas: makeLayer(5.4 * scaleFactor),
    padPx,
  };
}

function computeLyricsLayout(
  ctx: CanvasRenderingContext2D,
  lyrics: Lyric[],
  maxWidth: number,
  fontSize: number,
  lineHeightPx: number,
  lineGapPx: number,
  scaleFactor: number,
  isStage: boolean
): LayoutLine[] {
  ctx.font = `700 ${fontSize}px Satoshi, Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  return lyrics.map((lyric, lIdx) => {
    const startMs = lyric.startTimeMs;
    const nextStartMs = lyrics[lIdx + 1]?.startTimeMs;
    const endMs =
      lyric.durationMs > 0
        ? lyric.startTimeMs + lyric.durationMs
        : (nextStartMs ?? lyric.startTimeMs + 4000);

    const hasTimedParts =
      lyric.parts && lyric.parts.some((p) => p.durationMs > 0);

    const rawParts = hasTimedParts
      ? lyric.parts!
      : (lyric.words || "")
          .split(/(\s+)/)
          .filter(Boolean)
          .map((w) => ({
            words: w,
            startTimeMs: startMs,
            durationMs: 0,
          }));

    const rows: LayoutLine["rows"] = [];
    let currentWords: WrappedWord[] = [];
    let cursorX = 0;

    for (const tok of rawParts) {
      if (!tok.words) continue;
      const w = ctx.measureText(tok.words).width;
      if (cursorX + w > maxWidth && currentWords.length > 0 && tok.words.trim() !== "") {
        rows.push({
          words: currentWords,
          yOffset: rows.length * lineHeightPx,
          text: currentWords.map((cw) => cw.text).join(""),
        });
        currentWords = [];
        cursorX = 0;
      }
      const trimmedIfLineStart =
        currentWords.length === 0 ? tok.words.replace(/^\s+/, "") : tok.words;
      const measuredW = ctx.measureText(trimmedIfLineStart).width;
      currentWords.push({
        text: trimmedIfLineStart,
        x: cursorX,
        width: measuredW,
        startTimeMs: tok.startTimeMs,
        durationMs: tok.durationMs,
      });
      cursorX += measuredW;
    }

    if (currentWords.length === 0) {
      rows.push({
        words: [],
        yOffset: 0,
        text: lyric.isInstrumental ? "•••" : "",
      });
    } else {
      rows.push({
        words: currentWords,
        yOffset: rows.length * lineHeightPx,
        text: currentWords.map((cw) => cw.text).join(""),
      });
    }

    const totalHeight = Math.max(lineHeightPx, rows.length * lineHeightPx) + lineGapPx;
    const bitmaps = buildCachedLineBitmaps(
      rows,
      maxWidth,
      lineHeightPx,
      fontSize,
      scaleFactor,
      isStage
    );

    return {
      lyricIndex: lIdx,
      rows,
      totalHeight,
      startTimeMs: startMs,
      endTimeMs: endMs,
      ...bitmaps,
    };
  });
}

async function fetchAudioArrayBuffer(audioBlobOrUrl: Blob | string): Promise<ArrayBuffer> {
  if (typeof audioBlobOrUrl !== "string") {
    return await audioBlobOrUrl.arrayBuffer();
  }
  const res = await fetch(audioBlobOrUrl);
  return await res.arrayBuffer();
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<{
  muxerCodec: "avc" | "vp9";
  config: VideoEncoderConfig;
} | null> {
  if (typeof VideoEncoder === "undefined") return null;

  const avcProfiles = [
    "avc1.640034",
    "avc1.640033",
    "avc1.640032",
    "avc1.64002a",
    "avc1.640028",
    "avc1.4d002a",
    "avc1.4d0028",
    "avc1.420028",
    "avc1.42001f",
  ];

  // Try no-preference first, then prefer-software as backup
  for (const hw of ["no-preference", "prefer-software"] as const) {
    for (const codec of avcProfiles) {
      try {
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration: hw,
          avc: { format: "avc" },
        };
        const support = await withTimeout(
          VideoEncoder.isConfigSupported(cfg),
          1200,
          { supported: false }
        );
        if (support.supported) {
          return { muxerCodec: "avc", config: cfg };
        }
      } catch {
        // try next
      }
    }
  }

  try {
    const vp9Cfg: VideoEncoderConfig = {
      codec: "vp09.00.10.08",
      width,
      height,
      bitrate,
      framerate: fps,
    };
    const vp9Support = await withTimeout(
      VideoEncoder.isConfigSupported(vp9Cfg),
      1200,
      { supported: false }
    );
    if (vp9Support.supported) {
      return { muxerCodec: "vp9", config: vp9Cfg };
    }
  } catch {
    // ignore
  }

  return null;
}

async function pickSupportedAudioCodec(
  sampleRate: number,
  numberOfChannels: number
): Promise<{ muxerCodec: "aac" | "opus"; encoderCodec: string } | null> {
  if (typeof AudioEncoder === "undefined") return null;

  for (const candidate of [
    { muxerCodec: "aac" as const, encoderCodec: "mp4a.40.2" },
    { muxerCodec: "opus" as const, encoderCodec: "opus" },
  ]) {
    try {
      const support = await withTimeout(
        AudioEncoder.isConfigSupported({
          codec: candidate.encoderCodec,
          sampleRate,
          numberOfChannels,
          bitrate: 192_000,
        }),
        1000,
        { supported: false }
      );
      if (support.supported) return candidate;
    } catch {
      // try next
    }
  }
  return null;
}

/**
 * Resamples any decoded AudioBuffer to standard 48,000 Hz stereo via OfflineAudioContext
 * so AAC (`mp4a.40.2`) and Opus WebCodecs encoders never hang or reject unusual rates like 22,050 Hz!
 */
async function resampleAudioTo48k(
  sourceBuffer: AudioBuffer,
  targetDurationSec: number
): Promise<AudioBuffer> {
  const targetSampleRate = 48000;
  const channels = Math.min(2, Math.max(1, sourceBuffer.numberOfChannels));
  const frameCount = Math.max(1, Math.ceil(targetDurationSec * targetSampleRate));

  if (sourceBuffer.sampleRate === targetSampleRate && sourceBuffer.length >= frameCount) {
    return sourceBuffer;
  }

  try {
    const offlineCtx = new OfflineAudioContext(channels, frameCount, targetSampleRate);
    const src = offlineCtx.createBufferSource();
    src.buffer = sourceBuffer;
    src.connect(offlineCtx.destination);
    src.start(0);
    return await withTimeout(offlineCtx.startRendering(), 4000, sourceBuffer);
  } catch {
    return sourceBuffer;
  }
}

/** Wait until `condition()` is true, or reject after `timeoutMs` so no loop can ever freeze */
async function waitUntilOrThrow(
  condition: () => boolean,
  timeoutMs: number,
  timeoutMsg: string,
  signal?: AbortSignal
): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (!condition()) {
    if (signal?.aborted) {
      throw new DOMException("Video generation cancelled", "AbortError");
    }
    if (performance.now() > deadline) {
      throw new Error(timeoutMsg);
    }
    await new Promise((r) => setTimeout(r, 6));
  }
}

export async function renderLyricVideoFile(
  options: VideoExportOptions
): Promise<{ blob: Blob; mimeType: string }> {
  const {
    resolution,
    audioBlobOrUrl,
    durationSec,
    lyrics,
    coverArtUrl,
    title,
    artist,
    template,
    customVideoUrl,
    dominantColors,
    lyricThemeId,
    layoutStyle,
    syncMode = "line",
    maxExportSeconds,
    signal,
    onProgress,
  } = options;

  onProgress?.(4, "Loading cover art & background visual...");

  const W = resolution.width - (resolution.width % 2);
  const H = resolution.height - (resolution.height % 2);
  const scaleFactor = H / 1080;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Could not initialize 2D rendering context.");
  }

  const coverImg = await loadImage(coverArtUrl);
  const videoSrc =
    template.id === "custom-url"
      ? customVideoUrl || template.videoUrl
      : template.videoUrl;
  const { video: bgVideo, cleanupUrl: bgVideoBlobUrl } =
    await loadVideoInMemory(videoSrc);

  try {
    // Pre-bake blurred cover base once onto offscreen canvas
    const blurredCoverBase = document.createElement("canvas");
    blurredCoverBase.width = 360;
    blurredCoverBase.height = 202;
    const blurredCoverCtx = blurredCoverBase.getContext("2d");
    if (blurredCoverCtx && coverImg) {
      blurredCoverCtx.filter = "blur(26px)";
      blurredCoverCtx.drawImage(coverImg, -40, -40, 440, 282);
      blurredCoverCtx.filter = "none";
    }

    const meshCanvas = document.createElement("canvas");
    meshCanvas.width = 360;
    meshCanvas.height = 202;
    const meshCtx = meshCanvas.getContext("2d");

    const activeColors =
      template.id === "cover-mesh" ? dominantColors : template.fallbackColors;

    // Pre-render static left cover card onto its own offscreen layer
    const coverCardLayer = document.createElement("canvas");
    coverCardLayer.width = W;
    coverCardLayer.height = H;
    const cardLayerCtx = coverCardLayer.getContext("2d");

    const isStage = layoutStyle === "centered-stage";
    const isMinimal = layoutStyle === "minimal-card";

    const fontSize = Math.round((isStage ? 54 : isMinimal ? 46 : 44) * scaleFactor);
    const lineHeightPx = Math.round(fontSize * 1.33);
    const lineGapPx = Math.round(32 * scaleFactor);

    const lyricsBoxX = isStage
      ? Math.round(W * 0.1)
      : isMinimal
      ? Math.round(W * 0.08)
      : Math.round(W * 0.45);
    const lyricsBoxW = isStage
      ? Math.round(W * 0.8)
      : isMinimal
      ? Math.round(W * 0.84)
      : Math.round(W * 0.48);

    // Load local Satoshi face with a strict 1.2s cap (never await `document.fonts.ready` without a timeout!)
    if (typeof document !== "undefined" && document.fonts) {
      await withTimeout(
        document.fonts.load(`700 ${fontSize}px Satoshi`),
        1200,
        []
      );
    }

    if (cardLayerCtx && coverImg) {
      if (layoutStyle === "split-cover") {
        const cardSize = Math.round(465 * scaleFactor);
        const cardX = Math.round(W * 0.065);
        const cardY = Math.round((H - cardSize) * 0.48);
        const borderPad = Math.round(11 * scaleFactor);
        const radius = Math.round(16 * scaleFactor);

        cardLayerCtx.save();
        cardLayerCtx.shadowColor = "rgba(0, 0, 0, 0.45)";
        cardLayerCtx.shadowBlur = Math.round(44 * scaleFactor);
        cardLayerCtx.shadowOffsetY = Math.round(18 * scaleFactor);
        cardLayerCtx.fillStyle = "#ffffff";
        drawRoundedRect(cardLayerCtx, cardX, cardY, cardSize, cardSize, radius);
        cardLayerCtx.fill();
        cardLayerCtx.restore();

        cardLayerCtx.save();
        drawRoundedRect(
          cardLayerCtx,
          cardX + borderPad,
          cardY + borderPad,
          cardSize - borderPad * 2,
          cardSize - borderPad * 2,
          Math.max(4, radius - borderPad / 2)
        );
        cardLayerCtx.clip();
        drawCoverImage(
          cardLayerCtx,
          coverImg,
          cardX + borderPad,
          cardY + borderPad,
          cardSize - borderPad * 2,
          cardSize - borderPad * 2
        );
        cardLayerCtx.restore();
      } else if (layoutStyle === "minimal-card") {
        const thumb = Math.round(80 * scaleFactor);
        const tx = lyricsBoxX;
        const ty = Math.round(62 * scaleFactor);
        cardLayerCtx.save();
        cardLayerCtx.fillStyle = "#ffffff";
        drawRoundedRect(cardLayerCtx, tx, ty, thumb, thumb, Math.round(10 * scaleFactor));
        cardLayerCtx.fill();
        const pad = Math.round(5 * scaleFactor);
        drawRoundedRect(
          cardLayerCtx,
          tx + pad,
          ty + pad,
          thumb - pad * 2,
          thumb - pad * 2,
          Math.round(7 * scaleFactor)
        );
        cardLayerCtx.clip();
        drawCoverImage(
          cardLayerCtx,
          coverImg,
          tx + pad,
          ty + pad,
          thumb - pad * 2,
          thumb - pad * 2
        );
        cardLayerCtx.restore();

        cardLayerCtx.save();
        cardLayerCtx.font = `700 ${Math.round(28 * scaleFactor)}px Satoshi, Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        cardLayerCtx.fillStyle = "#ffffff";
        cardLayerCtx.fillText(
          title,
          tx + thumb + Math.round(20 * scaleFactor),
          ty + Math.round(36 * scaleFactor)
        );
        cardLayerCtx.font = `500 ${Math.round(20 * scaleFactor)}px Satoshi, Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        cardLayerCtx.fillStyle = "rgba(255,255,255,0.65)";
        cardLayerCtx.fillText(
          artist,
          tx + thumb + Math.round(20 * scaleFactor),
          ty + Math.round(64 * scaleFactor)
        );
        cardLayerCtx.restore();
      }
    }

    onProgress?.(10, "Pre-rendering lyric wave bitmaps...");

    const layoutLines = computeLyricsLayout(
      ctx,
      lyrics,
      lyricsBoxW,
      fontSize,
      lineHeightPx,
      lineGapPx,
      scaleFactor,
      isStage
    );

    const lineTops: number[] = [];
    let accumY = 0;
    for (const ll of layoutLines) {
      lineTops.push(accumY);
      accumY += ll.totalHeight;
    }

    const targetAnchorY = Math.round(H * 0.38);

    const drawDeterministicFrame = (timeSec: number) => {
      const timeMs = timeSec * 1000;

      if (bgVideo && bgVideo.readyState >= 2) {
        drawCoverImage(ctx, bgVideo, 0, 0, W, H);
      } else if (meshCtx) {
        meshCtx.fillStyle = activeColors[3] || "#161514";
        meshCtx.fillRect(0, 0, 360, 202);

        if (coverImg && template.id === "cover-mesh") {
          meshCtx.save();
          meshCtx.globalAlpha = 0.65;
          const driftX = Math.sin(timeSec * 0.24) * 16;
          const driftY = Math.cos(timeSec * 0.19) * 12;
          meshCtx.drawImage(blurredCoverBase, driftX, driftY);
          meshCtx.restore();
        }

        const drawBlob = (
          cx: number,
          cy: number,
          r: number,
          color: string,
          alpha: number
        ) => {
          const grad = meshCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
          grad.addColorStop(0, color);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          meshCtx.save();
          meshCtx.globalAlpha = alpha;
          meshCtx.fillStyle = grad;
          meshCtx.beginPath();
          meshCtx.arc(cx, cy, r, 0, Math.PI * 2);
          meshCtx.fill();
          meshCtx.restore();
        };

        drawBlob(
          95 + Math.sin(timeSec * 0.4) * 58,
          62 + Math.cos(timeSec * 0.32) * 36,
          155,
          activeColors[0],
          0.78
        );
        drawBlob(
          265 + Math.cos(timeSec * 0.36) * 52,
          142 + Math.sin(timeSec * 0.29) * 36,
          165,
          activeColors[1],
          0.72
        );
        drawBlob(
          180 + Math.sin(timeSec * 0.27 + 1.3) * 62,
          102 + Math.cos(timeSec * 0.41 + 0.8) * 42,
          140,
          activeColors[2],
          0.62
        );

        ctx.drawImage(meshCanvas, 0, 0, W, H);
      }

      const vig = ctx.createRadialGradient(
        W * 0.32,
        H * 0.5,
        W * 0.1,
        W * 0.5,
        H * 0.5,
        W * 0.8
      );
      vig.addColorStop(0, "rgba(0,0,0,0.08)");
      vig.addColorStop(0.72, template.overlayTint || "rgba(12,12,14,0.34)");
      vig.addColorStop(1, "rgba(0,0,0,0.58)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      if ((layoutStyle === "split-cover" || layoutStyle === "minimal-card") && coverImg) {
        ctx.drawImage(coverCardLayer, 0, 0);
      }

      if (layoutLines.length === 0) return;

      const scrollLeadMs = 220;
      let activeIdx = 0;
      for (let i = 0; i < layoutLines.length; i++) {
        if (timeMs + scrollLeadMs >= layoutLines[i].startTimeMs) {
          activeIdx = i;
        } else {
          break;
        }
      }

      const scrollYForLine = (lineIdx: number): number => {
        if (activeIdx === 0) return lineTops[0] ?? 0;
        const prevScrollY = lineTops[activeIdx - 1] ?? 0;
        const nextScrollY = lineTops[activeIdx] ?? 0;
        const transitionStartMs = layoutLines[activeIdx].startTimeMs - scrollLeadMs;
        const absRel = Math.min(6, Math.abs(lineIdx - activeIdx));
        const staggerDelayMs = lineIdx > activeIdx ? absRel * 42 : absRel * 22;
        const durationMs = 740 + absRel * 75;
        const elapsed = timeMs - (transitionStartMs + staggerDelayMs);
        const t = easeOutWave(elapsed / durationMs);
        return prevScrollY + (nextScrollY - prevScrollY) * t;
      };

      ctx.save();
      const clipTop = isMinimal ? Math.round(170 * scaleFactor) : Math.round(50 * scaleFactor);
      const clipBottom = H - Math.round(50 * scaleFactor);
      ctx.beginPath();
      ctx.rect(
        lyricsBoxX - Math.round(36 * scaleFactor),
        clipTop,
        lyricsBoxW + Math.round(72 * scaleFactor),
        clipBottom - clipTop
      );
      ctx.clip();

      const usePureBlurTheme =
        lyricThemeId === "apple-editorial" || lyricThemeId === "neon-glow";

      for (let i = 0; i < layoutLines.length; i++) {
        const ll = layoutLines[i];
        const dist = i - activeIdx;
        if (Math.abs(dist) > 6) continue;
        if (isStage && Math.abs(dist) > 1) continue;

        const lineScrollY = scrollYForLine(i);
        const baseLineY = targetAnchorY + (lineTops[i] - lineScrollY);

        if (baseLineY + ll.totalHeight < clipTop - 90 || baseLineY > clipBottom + 90) {
          continue;
        }

        const enterMix = smoothstep(ll.startTimeMs - 180, ll.startTimeMs + 260, timeMs);
        const exitMix =
          i < layoutLines.length - 1
            ? 1 -
              smoothstep(
                layoutLines[i + 1].startTimeMs - 220,
                layoutLines[i + 1].startTimeMs + 240,
                timeMs
              )
            : 1 - smoothstep(ll.endTimeMs + 200, ll.endTimeMs + 800, timeMs);
        const activeStrength =
          i === activeIdx ? enterMix : i === activeIdx - 1 ? exitMix * 0.65 : 0;

        const lineScale = 0.968 + 0.032 * activeStrength;

        const topFade = smoothstep(clipTop - 20, clipTop + 95 * scaleFactor, baseLineY);
        const bottomFade =
          1 - smoothstep(clipBottom - 125 * scaleFactor, clipBottom + 10, baseLineY);
        const viewportMaskAlpha = topFade * bottomFade;

        if (viewportMaskAlpha <= 0.01) continue;

        ctx.save();
        const pivotX = isStage ? lyricsBoxX + lyricsBoxW / 2 : lyricsBoxX;
        const pivotY = baseLineY + (ll.totalHeight - lineGapPx) / 2;
        ctx.translate(pivotX, pivotY);
        ctx.scale(lineScale, lineScale);
        ctx.translate(-pivotX, -pivotY);

        const drawX = lyricsBoxX - ll.padPx;
        const drawY = baseLineY - ll.padPx;

        const hasRichWordMode =
          syncMode === "word" &&
          i === activeIdx &&
          ll.rows.some((r) => r.words.some((w) => w.durationMs > 0));

        if (hasRichWordMode) {
          ctx.font = `700 ${fontSize}px Satoshi, Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          ctx.textBaseline = "top";
          for (const row of ll.rows) {
            const rowY = baseLineY + row.yOffset;
            const alignX = isStage
              ? Math.max(0, (lyricsBoxW - ctx.measureText(row.text).width) / 2)
              : 0;
            for (const w of row.words) {
              const wx = lyricsBoxX + alignX + w.x;
              const prog = Math.max(
                0,
                Math.min(1, (timeMs + 100 - w.startTimeMs) / Math.max(120, w.durationMs))
              );
              ctx.globalAlpha = 0.32 * viewportMaskAlpha;
              ctx.fillStyle = "#ffffff";
              ctx.fillText(w.text, wx, rowY);
              if (prog > 0) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(
                  wx - 2 * scaleFactor,
                  rowY - 10 * scaleFactor,
                  w.width * prog + 4 * scaleFactor,
                  lineHeightPx + 20 * scaleFactor
                );
                ctx.clip();
                ctx.globalAlpha = viewportMaskAlpha;
                ctx.fillStyle = "#ffffff";
                ctx.fillText(w.text, wx, rowY);
                ctx.restore();
              }
            }
          }
        } else {
          const absDist = Math.abs(dist);
          let inactiveAlpha = 0.34;
          if (dist < 0) {
            inactiveAlpha = Math.max(0.16, 0.42 - (absDist - 1) * 0.12);
          } else if (dist > 0) {
            inactiveAlpha = Math.max(0.18, 0.56 - (absDist - 1) * 0.11);
          }

          if (!usePureBlurTheme) {
            const alpha =
              (inactiveAlpha + (1 - inactiveAlpha) * activeStrength) * viewportMaskAlpha;
            ctx.globalAlpha = alpha;
            ctx.drawImage(ll.sharpCanvas, drawX, drawY);
          } else {
            const blurCanvas =
              dist < 0 || absDist >= 2 ? ll.deepBlurCanvas : ll.softBlurCanvas;

            if (activeStrength < 0.995) {
              ctx.globalAlpha =
                inactiveAlpha * (1 - activeStrength) * viewportMaskAlpha;
              ctx.drawImage(blurCanvas, drawX, drawY);
            }
            if (activeStrength > 0.005) {
              ctx.globalAlpha = activeStrength * viewportMaskAlpha;
              ctx.drawImage(ll.sharpCanvas, drawX, drawY);
            }
          }
        }

        ctx.restore();
      }

      ctx.restore();
    };

    onProgress?.(13, "Decoding & preparing 48kHz audio master...");

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const decodeCtx = new AudioCtx();
    let decodedAudio: AudioBuffer | null = null;
    try {
      const rawBuf = await withTimeout(
        fetchAudioArrayBuffer(audioBlobOrUrl),
        5000,
        new ArrayBuffer(0)
      );
      if (rawBuf.byteLength > 0) {
        decodedAudio = await withTimeout(
          decodeCtx.decodeAudioData(rawBuf.slice(0)),
          5000,
          null
        );
      }
    } catch {
      decodedAudio = null;
    } finally {
      decodeCtx.close().catch(() => {});
    }

    const actualAudioDuration = decodedAudio?.duration || durationSec || 30;
    const targetDurationSec = Math.max(
      1,
      Math.min(maxExportSeconds || actualAudioDuration, actualAudioDuration)
    );

    if (decodedAudio) {
      decodedAudio = await resampleAudioTo48k(decodedAudio, targetDurationSec);
    }

    // Use 30fps for fast, rock-solid offline MP4 encoding across mobile & desktop
    const exportFps = 30;

    const videoCodecChoice = await pickSupportedVideoCodec(
      W,
      H,
      exportFps,
      resolution.bitrateBps
    );
    const audioCodecChoice = decodedAudio
      ? await pickSupportedAudioCodec(
          decodedAudio.sampleRate,
          Math.min(2, decodedAudio.numberOfChannels)
        )
      : null;

    if (videoCodecChoice && typeof VideoFrame !== "undefined") {
      try {
        return await renderOfflineMp4WithWebCodecs({
          W,
          H,
          fps: exportFps,
          resolutionLabel: resolution.label,
          targetDurationSec,
          canvas,
          bgVideo,
          decodedAudio,
          videoCodecChoice,
          audioCodecChoice,
          drawDeterministicFrame,
          signal,
          onProgress,
        });
      } catch (err) {
        // If user cancelled, propagate immediately
        if ((err as Error)?.name === "AbortError" || signal?.aborted) {
          throw err;
        }
        // Otherwise seamlessly fall back to MediaRecorder so export NEVER gets stuck!
        onProgress?.(18, "Switching to direct hardware recorder...");
      }
    }

    return await renderFallbackMediaRecorder({
      W,
      H,
      fps: exportFps,
      bitrateBps: resolution.bitrateBps,
      resolutionLabel: resolution.label,
      targetDurationSec,
      audioBlobOrUrl,
      canvas,
      bgVideo,
      drawDeterministicFrame,
      signal,
      onProgress,
    });
  } finally {
    if (bgVideoBlobUrl) {
      URL.revokeObjectURL(bgVideoBlobUrl);
    }
  }
}

async function renderOfflineMp4WithWebCodecs(params: {
  W: number;
  H: number;
  fps: number;
  resolutionLabel: string;
  targetDurationSec: number;
  canvas: HTMLCanvasElement;
  bgVideo: HTMLVideoElement | null;
  decodedAudio: AudioBuffer | null;
  videoCodecChoice: {
    muxerCodec: "avc" | "vp9";
    config: VideoEncoderConfig;
  };
  audioCodecChoice: { muxerCodec: "aac" | "opus"; encoderCodec: string } | null;
  drawDeterministicFrame: (timeSec: number) => void;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<{ blob: Blob; mimeType: string }> {
  const {
    W,
    H,
    fps,
    resolutionLabel,
    targetDurationSec,
    canvas,
    bgVideo,
    decodedAudio,
    videoCodecChoice,
    audioCodecChoice,
    drawDeterministicFrame,
    signal,
    onProgress,
  } = params;

  const numChannels = decodedAudio ? Math.min(2, decodedAudio.numberOfChannels) : 2;
  const sampleRate = decodedAudio?.sampleRate || 48000;
  const includeAudio = Boolean(decodedAudio && audioCodecChoice);

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: videoCodecChoice.muxerCodec,
      width: W,
      height: H,
      frameRate: fps,
    },
    ...(includeAudio && audioCodecChoice
      ? {
          audio: {
            codec: audioCodecChoice.muxerCodec,
            numberOfChannels: numChannels,
            sampleRate,
          },
        }
      : {}),
    fastStart: "in-memory",
  });

  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        encoderError = e instanceof Error ? e : new Error(String(e));
      }
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure(videoCodecChoice.config);

  try {
    // 1. Encode audio with backpressure + timeout guard
    if (includeAudio && decodedAudio && audioCodecChoice) {
      onProgress?.(16, "Encoding 48kHz audio track...");
      let audioErr: Error | null = null;
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          try {
            muxer.addAudioChunk(chunk, meta);
          } catch (e) {
            audioErr = e instanceof Error ? e : new Error(String(e));
          }
        },
        error: (err) => {
          audioErr = err instanceof Error ? err : new Error(String(err));
        },
      });

      audioEncoder.configure({
        codec: audioCodecChoice.encoderCodec,
        sampleRate,
        numberOfChannels: numChannels,
        bitrate: 192_000,
      });

      const totalSamples = Math.min(
        decodedAudio.length,
        Math.floor(targetDurationSec * sampleRate)
      );
      const chunkFrames = 1024 * 4;
      const ch0 = decodedAudio.getChannelData(0);
      const ch1 = numChannels > 1 ? decodedAudio.getChannelData(1) : ch0;

      for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
        if (signal?.aborted) {
          audioEncoder.close();
          throw new DOMException("Video generation cancelled", "AbortError");
        }
        if (audioErr) {
          audioEncoder.close();
          throw audioErr;
        }

        const len = Math.min(chunkFrames, totalSamples - offset);
        const planar = new Float32Array(len * numChannels);
        planar.set(ch0.subarray(offset, offset + len), 0);
        if (numChannels > 1) {
          planar.set(ch1.subarray(offset, offset + len), len);
        }

        while (audioEncoder.encodeQueueSize > 12 && !audioErr) {
          await new Promise((r) => setTimeout(r, 2));
        }

        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: len,
          numberOfChannels: numChannels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }

      const flushed = await withTimeout(audioEncoder.flush().then(() => true), 5000, false);
      if (audioEncoder.state !== "closed") audioEncoder.close();
      if (!flushed || audioErr) {
        throw audioErr ?? new Error("AudioEncoder flush timed out");
      }
    }

    // 2. Encode video frames with strict queue deadlock protection
    const totalFrames = Math.max(1, Math.ceil(targetDurationSec * fps));
    const frameDurationUs = Math.round(1_000_000 / fps);

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal?.aborted) {
        throw new DOMException("Video generation cancelled", "AbortError");
      }
      if (encoderError || videoEncoder.state !== "configured") {
        throw encoderError ?? new Error("VideoEncoder closed unexpectedly");
      }

      const timeSec = frameIdx / fps;
      if (bgVideo) {
        await seekVideoFrame(bgVideo, timeSec);
      }

      drawDeterministicFrame(timeSec);

      await waitUntilOrThrow(
        () =>
          videoEncoder.encodeQueueSize <= 6 ||
          encoderError !== null ||
          videoEncoder.state !== "configured",
        4000,
        "Hardware video encoder queue stalled",
        signal
      );

      if (encoderError || videoEncoder.state !== "configured") {
        throw encoderError ?? new Error("VideoEncoder failed");
      }

      const timestampUs = Math.round(timeSec * 1_000_000);
      const vf = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      const isKeyFrame = frameIdx % (fps * 2) === 0;
      try {
        videoEncoder.encode(vf, { keyFrame: isKeyFrame });
      } finally {
        vf.close();
      }

      if (frameIdx % 2 === 0 || frameIdx === totalFrames - 1) {
        const pct = Math.min(98, 18 + ((frameIdx + 1) / totalFrames) * 80);
        onProgress?.(
          pct,
          `Encoding MP4 (${resolutionLabel}) · Frame ${frameIdx + 1}/${totalFrames}`
        );
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    onProgress?.(99, "Finalizing MP4 container...");
    const videoFlushed = await withTimeout(
      videoEncoder.flush().then(() => true),
      8000,
      false
    );
    if (!videoFlushed || encoderError) {
      throw encoderError ?? new Error("VideoEncoder flush timed out");
    }

    muxer.finalize();
    const mp4Blob = new Blob([target.buffer], { type: "video/mp4" });
    onProgress?.(100, "MP4 lyric video ready");
    return { blob: mp4Blob, mimeType: "video/mp4" };
  } finally {
    if (videoEncoder.state !== "closed") {
      try {
        videoEncoder.close();
      } catch {
        // ignore
      }
    }
  }
}

function pickFallbackRecorderMimeType(): string {
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  if (typeof MediaRecorder === "undefined") return "video/mp4";
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

async function renderFallbackMediaRecorder(params: {
  W: number;
  H: number;
  fps: number;
  bitrateBps: number;
  resolutionLabel: string;
  targetDurationSec: number;
  audioBlobOrUrl: Blob | string;
  canvas: HTMLCanvasElement;
  bgVideo: HTMLVideoElement | null;
  drawDeterministicFrame: (timeSec: number) => void;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<{ blob: Blob; mimeType: string }> {
  const {
    W,
    H,
    fps,
    bitrateBps,
    resolutionLabel,
    targetDurationSec,
    audioBlobOrUrl,
    canvas,
    bgVideo,
    drawDeterministicFrame,
    signal,
    onProgress,
  } = params;

  const audioUrl =
    typeof audioBlobOrUrl === "string"
      ? audioBlobOrUrl
      : URL.createObjectURL(audioBlobOrUrl);
  const revokeAudio = typeof audioBlobOrUrl !== "string";

  const audio = new Audio();
  audio.crossOrigin = "anonymous";
  audio.src = audioUrl;
  audio.preload = "auto";

  await withTimeout(
    new Promise<void>((resolve) => {
      audio.onloadedmetadata = () => resolve();
      audio.onerror = () => resolve();
    }),
    3000,
    undefined
  );

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtx();
  const sourceNode = audioCtx.createMediaElementSource(audio);
  const destNode = audioCtx.createMediaStreamDestination();
  sourceNode.connect(destNode);

  const mimeType = pickFallbackRecorderMimeType();
  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...destNode.stream.getAudioTracks(),
  ]);

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: bitrateBps,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let intervalId: ReturnType<typeof setInterval> | null = null;

  return new Promise((resolve, reject) => {
    let finished = false;
    const startWallMs = performance.now();

    const cleanup = () => {
      if (intervalId !== null) clearInterval(intervalId);
      audio.pause();
      if (bgVideo) bgVideo.pause();
      if (revokeAudio) URL.revokeObjectURL(audioUrl);
      audioCtx.close().catch(() => {});
    };

    if (signal) {
      signal.addEventListener(
        "abort",
        () => {
          if (finished) return;
          finished = true;
          if (recorder.state !== "inactive") recorder.stop();
          cleanup();
          reject(new DOMException("Video generation cancelled", "AbortError"));
        },
        { once: true }
      );
    }

    recorder.onstop = () => {
      if (finished && signal?.aborted) return;
      finished = true;
      cleanup();
      onProgress?.(100, "Video ready");
      resolve({ blob: new Blob(chunks, { type: mimeType }), mimeType });
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error("Video recorder encountered an error."));
    };

    recorder.start(250);
    if (bgVideo) {
      bgVideo.currentTime = 0;
      bgVideo.play().catch(() => {});
    }
    audio.currentTime = 0;
    audioCtx.resume().catch(() => {});
    audio.play().catch(() => {
      // Even if mobile blocks audio.play(), wall-clock fallback below advances & finishes cleanly
    });

    // Use `setInterval` instead of `requestAnimationFrame` so export NEVER pauses if user switches tabs!
    intervalId = setInterval(() => {
      if (finished) return;
      const wallSec = (performance.now() - startWallMs) / 1000;
      const t = audio.paused ? wallSec : Math.max(audio.currentTime, wallSec * 0.95);
      drawDeterministicFrame(t);

      const pct = Math.min(99, 18 + (t / Math.max(1, targetDurationSec)) * 80);
      onProgress?.(
        pct,
        `Recording ${resolutionLabel} (${W}×${H}) · ${t.toFixed(1)}s / ${targetDurationSec.toFixed(1)}s`
      );

      if (audio.ended || t >= targetDurationSec) {
        if (recorder.state !== "inactive") recorder.stop();
      }
    }, Math.round(1000 / fps));

    drawDeterministicFrame(0);
  });
}
