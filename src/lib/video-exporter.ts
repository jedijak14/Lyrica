// High-resolution Lyric Video Export Engine
// Renders 360p, 480p, 720p, 1080p, 1440p, and 4K (3840×2160) lyric videos synchronized with audio,
// cover art card, public background video templates (Ocean Waves, Pacific Sunset, Aurora, etc.),
// and Braccato-parsed word-by-word karaoke sweep & progressive depth-of-field blur.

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
}

function pickSupportedMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  if (typeof MediaRecorder === "undefined") return "video/webm";
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadVideo(src?: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.preload = "auto";

    let settled = false;
    const finish = (v: HTMLVideoElement | null) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };

    const timer = setTimeout(() => finish(null), 7000);
    vid.oncanplay = () => {
      clearTimeout(timer);
      finish(vid);
    };
    vid.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    vid.src = src;
    vid.load();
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

function computeLyricsLayout(
  ctx: CanvasRenderingContext2D,
  lyrics: Lyric[],
  maxWidth: number,
  fontSize: number,
  lineHeightPx: number,
  lineGapPx: number
): LayoutLine[] {
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  return lyrics.map((lyric, lIdx) => {
    const startMs = lyric.startTimeMs;
    const endMs =
      lyric.durationMs > 0
        ? lyric.startTimeMs + lyric.durationMs
        : (lyrics[lIdx + 1]?.startTimeMs ?? lyric.startTimeMs + 4000);

    // Build word tokens from Braccato's `parts` or fallback to whitespace split
    const rawParts =
      lyric.parts && lyric.parts.length > 0
        ? lyric.parts
        : lyric.words
            .split(/(\s+)/)
            .filter(Boolean)
            .map((w, idx, arr) => {
              const dur = Math.max(150, (endMs - startMs) / Math.max(1, arr.length));
              return {
                words: w,
                startTimeMs: startMs + idx * dur,
                durationMs: dur,
              };
            });

    // Group adjacent non-whitespace syllable parts into visual words so words don't wrap mid-syllable
    const tokens: { text: string; startTimeMs: number; durationMs: number }[] = [];
    for (const part of rawParts) {
      if (!part.words) continue;
      tokens.push({
        text: part.words,
        startTimeMs: part.startTimeMs,
        durationMs: Math.max(80, part.durationMs),
      });
    }

    const rows: LayoutLine["rows"] = [];
    let currentWords: WrappedWord[] = [];
    let cursorX = 0;

    for (const tok of tokens) {
      const w = ctx.measureText(tok.text).width;
      if (cursorX + w > maxWidth && currentWords.length > 0 && tok.text.trim() !== "") {
        rows.push({
          words: currentWords,
          yOffset: rows.length * lineHeightPx,
          text: currentWords.map((cw) => cw.text).join(""),
        });
        currentWords = [];
        cursorX = 0;
      }
      const trimmedIfLineStart =
        currentWords.length === 0 ? tok.text.replace(/^\s+/, "") : tok.text;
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

    if (currentWords.length > 0) {
      rows.push({
        words: currentWords,
        yOffset: rows.length * lineHeightPx,
        text: currentWords.map((cw) => cw.text).join(""),
      });
    }

    const totalHeight = Math.max(lineHeightPx, rows.length * lineHeightPx) + lineGapPx;
    return {
      lyricIndex: lIdx,
      rows,
      totalHeight,
      startTimeMs: startMs,
      endTimeMs: endMs,
    };
  });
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
    maxExportSeconds,
    signal,
    onProgress,
  } = options;

  onProgress?.(4, "Preparing high-resolution canvas & loading media assets...");

  const W = resolution.width;
  const H = resolution.height;
  const scaleFactor = H / 1080;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Could not initialize 2D rendering context for export.");
  }

  // Pre-render blurred cover mesh onto a compact offscreen buffer for ultra-fast 4K compositing
  const coverImg = await loadImage(coverArtUrl);
  const videoSrc =
    template.id === "custom-url"
      ? customVideoUrl || template.videoUrl
      : template.videoUrl;
  const bgVideo = await loadVideo(videoSrc);

  onProgress?.(12, "Building Braccato word-by-word timing & layout geometry...");

  const meshCanvas = document.createElement("canvas");
  meshCanvas.width = 320;
  meshCanvas.height = 180;
  const meshCtx = meshCanvas.getContext("2d");

  const activeColors =
    template.id === "cover-mesh" ? dominantColors : template.fallbackColors;

  // Prepare audio element & WebAudio MediaStreamDestination
  const audioUrl =
    typeof audioBlobOrUrl === "string"
      ? audioBlobOrUrl
      : URL.createObjectURL(audioBlobOrUrl);
  const revokeAudio = typeof audioBlobOrUrl !== "string";

  const audio = new Audio();
  audio.crossOrigin = "anonymous";
  audio.src = audioUrl;
  audio.preload = "auto";

  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => resolve(), 4000);
    audio.onloadedmetadata = () => {
      clearTimeout(t);
      resolve();
    };
    audio.onerror = () => {
      clearTimeout(t);
      reject(new Error("Could not load audio track for rendering."));
    };
  });

  const targetDurationSec = Math.min(
    maxExportSeconds || durationSec || audio.duration || 30,
    audio.duration || durationSec || 30
  );

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtx();
  const sourceNode = audioCtx.createMediaElementSource(audio);
  const destNode = audioCtx.createMediaStreamDestination();
  // Route exclusively to MediaRecorder stream so export doesn't blare over speakers unexpectedly
  sourceNode.connect(destNode);

  // Typography & column metrics matching the preview stage
  const isStage = layoutStyle === "centered-stage";
  const isMinimal = layoutStyle === "minimal-card";

  const fontSize = Math.round(
    (isStage ? 58 : isMinimal ? 50 : 48) * scaleFactor
  );
  const lineHeightPx = Math.round(fontSize * 1.32);
  const lineGapPx = Math.round(34 * scaleFactor);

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

  const layoutLines = computeLyricsLayout(
    ctx,
    lyrics,
    lyricsBoxW,
    fontSize,
    lineHeightPx,
    lineGapPx
  );

  // Cumulative Y tops for smooth scrolling
  const lineTops: number[] = [];
  let accumY = 0;
  for (const ll of layoutLines) {
    lineTops.push(accumY);
    accumY += ll.totalHeight;
  }

  // Smooth spring/exponential scroll tracker
  let currentScrollY = 0;
  const targetAnchorY = Math.round(H * 0.37);

  const mimeType = pickSupportedMimeType();
  // Cap FPS slightly on 4K if needed to keep real-time encoding smooth on all laptops
  const captureFps = resolution.id === "4k" ? 30 : resolution.fps;
  const canvasStream = canvas.captureStream(captureFps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...destNode.stream.getAudioTracks(),
  ]);

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: resolution.bitrateBps,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let animFrameId = 0;

  const drawFrame = (timeSec: number) => {
    const timeMs = timeSec * 1000;

    // 1. Render moving background (blurred cover mesh or public background video)
    if (bgVideo && bgVideo.readyState >= 2) {
      drawCoverImage(ctx, bgVideo, 0, 0, W, H);
    } else if (meshCtx) {
      meshCtx.fillStyle = activeColors[3] || "#161514";
      meshCtx.fillRect(0, 0, 320, 180);
      if (coverImg && template.id === "cover-mesh") {
        meshCtx.save();
        meshCtx.globalAlpha = 0.55;
        meshCtx.filter = "blur(22px)";
        const driftX = Math.sin(timeSec * 0.25) * 18;
        const driftY = Math.cos(timeSec * 0.2) * 14;
        meshCtx.drawImage(coverImg, -30 + driftX, -30 + driftY, 380, 240);
        meshCtx.restore();
      }

      // Moving organic blobs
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
        85 + Math.sin(timeSec * 0.42) * 55,
        55 + Math.cos(timeSec * 0.35) * 35,
        145,
        activeColors[0],
        0.78
      );
      drawBlob(
        240 + Math.cos(timeSec * 0.38) * 50,
        130 + Math.sin(timeSec * 0.31) * 35,
        155,
        activeColors[1],
        0.72
      );
      drawBlob(
        160 + Math.sin(timeSec * 0.29 + 1.4) * 60,
        95 + Math.cos(timeSec * 0.44 + 0.8) * 40,
        130,
        activeColors[2],
        0.6
      );

      ctx.drawImage(meshCanvas, 0, 0, W, H);
    }

    // Subtle cinematic vignette overlay
    const vig = ctx.createRadialGradient(
      W * 0.32,
      H * 0.5,
      W * 0.1,
      W * 0.5,
      H * 0.5,
      W * 0.78
    );
    vig.addColorStop(0, "rgba(0,0,0,0.12)");
    vig.addColorStop(0.7, template.overlayTint || "rgba(12,12,14,0.34)");
    vig.addColorStop(1, "rgba(0,0,0,0.62)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // 2. Draw Left Cover Art Card (Image 2 signature layout) or Minimal header
    if (layoutStyle === "split-cover" && coverImg) {
      const cardSize = Math.round(470 * scaleFactor);
      const cardX = Math.round(W * 0.065);
      const cardY = Math.round((H - cardSize) * 0.47);
      const borderPad = Math.round(11 * scaleFactor);
      const radius = Math.round(18 * scaleFactor);

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.46)";
      ctx.shadowBlur = Math.round(48 * scaleFactor);
      ctx.shadowOffsetY = Math.round(20 * scaleFactor);
      ctx.fillStyle = "#ffffff";
      drawRoundedRect(ctx, cardX, cardY, cardSize, cardSize, radius);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(
        ctx,
        cardX + borderPad,
        cardY + borderPad,
        cardSize - borderPad * 2,
        cardSize - borderPad * 2,
        Math.max(4, radius - borderPad / 2)
      );
      ctx.clip();
      drawCoverImage(
        ctx,
        coverImg,
        cardX + borderPad,
        cardY + borderPad,
        cardSize - borderPad * 2,
        cardSize - borderPad * 2
      );
      ctx.restore();

      if (title || artist) {
        ctx.save();
        ctx.font = `700 ${Math.round(24 * scaleFactor)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.fillText(title, cardX + Math.round(4 * scaleFactor), cardY + cardSize + Math.round(38 * scaleFactor));
        ctx.font = `500 ${Math.round(19 * scaleFactor)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = "rgba(255,255,255,0.62)";
        ctx.fillText(artist, cardX + Math.round(4 * scaleFactor), cardY + cardSize + Math.round(66 * scaleFactor));
        ctx.restore();
      }
    } else if (layoutStyle === "minimal-card" && coverImg) {
      const thumb = Math.round(82 * scaleFactor);
      const tx = lyricsBoxX;
      const ty = Math.round(64 * scaleFactor);
      ctx.save();
      ctx.fillStyle = "#ffffff";
      drawRoundedRect(ctx, tx, ty, thumb, thumb, Math.round(12 * scaleFactor));
      ctx.fill();
      const pad = Math.round(5 * scaleFactor);
      drawRoundedRect(ctx, tx + pad, ty + pad, thumb - pad * 2, thumb - pad * 2, Math.round(8 * scaleFactor));
      ctx.clip();
      drawCoverImage(ctx, coverImg, tx + pad, ty + pad, thumb - pad * 2, thumb - pad * 2);
      ctx.restore();

      ctx.save();
      ctx.font = `700 ${Math.round(28 * scaleFactor)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(title, tx + thumb + Math.round(20 * scaleFactor), ty + Math.round(38 * scaleFactor));
      ctx.font = `500 ${Math.round(20 * scaleFactor)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillText(artist, tx + thumb + Math.round(20 * scaleFactor), ty + Math.round(66 * scaleFactor));
      ctx.restore();
    }

    // 3. Determine active lyric index (with Braccato's 0.45s early scroll lookahead)
    let activeIdx = 0;
    for (let i = 0; i < layoutLines.length; i++) {
      if (timeMs + 140 >= layoutLines[i].startTimeMs) {
        activeIdx = i;
      } else {
        break;
      }
    }

    const desiredScrollY = lineTops[activeIdx] ?? 0;
    currentScrollY += (desiredScrollY - currentScrollY) * 0.14;

    // 4. Render Braccato word-by-word lyrics with progressive depth-of-field blur & glow sweep
    ctx.save();
    const clipTop = isMinimal ? Math.round(175 * scaleFactor) : Math.round(55 * scaleFactor);
    const clipBottom = H - Math.round(55 * scaleFactor);
    ctx.beginPath();
    ctx.rect(lyricsBoxX - Math.round(30 * scaleFactor), clipTop, lyricsBoxW + Math.round(60 * scaleFactor), clipBottom - clipTop);
    ctx.clip();

    ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textBaseline = "top";

    const glowColor =
      lyricThemeId === "neon-glow"
        ? "rgba(125, 211, 252, 0.85)"
        : "rgba(255, 255, 255, 0.55)";

    for (let i = 0; i < layoutLines.length; i++) {
      const ll = layoutLines[i];
      const dist = i - activeIdx;
      if (Math.abs(dist) > 6) continue;
      if (isStage && Math.abs(dist) > 1) continue;

      const baseLineY = targetAnchorY + (lineTops[i] - currentScrollY);
      if (baseLineY + ll.totalHeight < clipTop - 80 || baseLineY > clipBottom + 80) {
        continue;
      }

      const isCurrent =
        i === activeIdx &&
        timeMs + 160 >= ll.startTimeMs &&
        timeMs <= ll.endTimeMs + 450;

      // Progressive blur & opacity matching Image 2
      let blurPx = 0;
      let lineAlpha = 1;
      if (!isCurrent) {
        const absD = Math.max(1, Math.abs(dist));
        if (dist < 0) {
          // Past sung lines blur more strongly (top of Image 2)
          blurPx = Math.min(9, absD * 3.2) * scaleFactor;
          lineAlpha = Math.max(0.14, 0.42 - (absD - 1) * 0.14);
        } else {
          // Upcoming lines below active line
          blurPx = Math.min(7, (absD - 0.35) * 1.65) * scaleFactor;
          lineAlpha = Math.max(0.2, 0.56 - (absD - 1) * 0.1);
        }
      }

      ctx.save();
      if (blurPx > 0.4) {
        ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      }

      for (const row of ll.rows) {
        const rowY = baseLineY + row.yOffset;
        const rowAlignOffsetX = isStage
          ? Math.max(0, (lyricsBoxW - ctx.measureText(row.text).width) / 2)
          : 0;

        if (!isCurrent) {
          ctx.fillStyle = `rgba(255, 255, 255, ${lineAlpha.toFixed(3)})`;
          ctx.fillText(row.text, lyricsBoxX + rowAlignOffsetX, rowY);
        } else {
          // Active line: render each word with Braccato's smooth left-to-right sweep & letter lift
          for (const w of row.words) {
            const wx = lyricsBoxX + rowAlignOffsetX + w.x;
            const prog = Math.max(
              0,
              Math.min(1, (timeMs + 115 - w.startTimeMs) / Math.max(100, w.durationMs))
            );

            // Subtle Braccato word crest lift while actively sung
            const liftY =
              prog > 0 && prog < 1
                ? -Math.sin(prog * Math.PI) * (3.2 * scaleFactor)
                : 0;

            // Base inactive word layer
            ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
            ctx.fillText(w.text, wx, rowY + liftY);

            // Swept active white highlight + soft halo
            if (prog > 0) {
              ctx.save();
              ctx.beginPath();
              ctx.rect(
                wx - 4 * scaleFactor,
                rowY - 12 * scaleFactor,
                w.width * prog + 8 * scaleFactor,
                lineHeightPx + 24 * scaleFactor
              );
              ctx.clip();

              if (prog < 1) {
                ctx.shadowColor = glowColor;
                ctx.shadowBlur = Math.round(18 * scaleFactor);
              }
              ctx.fillStyle = "#ffffff";
              ctx.fillText(w.text, wx, rowY + liftY);
              ctx.restore();
            }
          }
        }
      }

      ctx.restore();
    }

    ctx.restore();
  };

  onProgress?.(18, `Encoding ${resolution.label} (${W}×${H}) video & audio stream...`);

  return new Promise((resolve, reject) => {
    let finished = false;

    const cleanup = () => {
      cancelAnimationFrame(animFrameId);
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
      const finalBlob = new Blob(chunks, { type: mimeType });
      onProgress?.(100, "Finalizing lyric video master...");
      resolve({ blob: finalBlob, mimeType });
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error("MediaRecorder encountered an encoding error."));
    };

    recorder.start(250);
    if (bgVideo) {
      bgVideo.currentTime = 0;
      bgVideo.play().catch(() => {});
    }
    audio.currentTime = 0;
    audioCtx.resume().catch(() => {});
    audio.play().catch((err) => {
      finished = true;
      cleanup();
      reject(err);
    });

    const tick = () => {
      if (finished) return;
      const t = audio.currentTime;
      drawFrame(t);

      const pct = Math.min(99, 18 + (t / Math.max(1, targetDurationSec)) * 80);
      onProgress?.(
        pct,
        `Rendering ${resolution.label} (${W}×${H}) · ${t.toFixed(1)}s / ${targetDurationSec.toFixed(1)}s`
      );

      if (audio.ended || t >= targetDurationSec) {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        return;
      }
      animFrameId = requestAnimationFrame(tick);
    };

    drawFrame(0);
    animFrameId = requestAnimationFrame(tick);
  });
}
