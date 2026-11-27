"use client";

import React, { useEffect, useRef } from "react";
import type { Lyric } from "@braccato/types";
import "@braccato/core/styles/variables.css";
import "@braccato/core/styles/lyrics.css";
import "@braccato/core/styles/instrumental.css";
import "@braccato/core/styles/stage.css";
import type { BackgroundTemplate, LayoutStyle, LyricThemeId } from "@/lib/types";
import { LYRIC_THEMES } from "@/lib/templates";

interface BraccatoElement extends HTMLElement {
  lyrics: Lyric[] | null;
  lyricsOptions: {
    loaderVisible?: boolean;
    noLyrics?: boolean;
    language?: string;
    songwriters?: string[];
    songKey?: string;
  };
  tickOptions: {
    smoothScroll?: boolean;
    followPausedSeeks?: boolean;
    passiveScrollEnabled?: boolean;
    countEveryUserScroll?: boolean;
  };
  source: string | HTMLMediaElement | null;
  currentTime: number;
  playing: boolean;
  theme: string;
  layout: "scroll" | "stage";
  host: {
    getScrollElement?: () => HTMLElement | null;
  };
  renderer: {
    relayout: (measureLines?: boolean) => void;
    tick: (currentTimeS: number, options?: Record<string, unknown>) => void;
  } | null;
}

export interface BraccatoPreviewProps {
  audioElement: HTMLAudioElement | null;
  lyrics: Lyric[];
  songwriters?: string[];
  songKey: string;
  coverArtUrl: string;
  title: string;
  artist: string;
  template: BackgroundTemplate;
  customVideoUrl?: string;
  dominantColors: [string, string, string, string];
  lyricThemeId: LyricThemeId;
  layoutStyle: LayoutStyle;
  isGenerating?: boolean;
  generationProgress?: number;
  generationStageText?: string;
  resolutionBadge?: string;
}

export function BraccatoPreview({
  audioElement,
  lyrics,
  songwriters = [],
  songKey,
  coverArtUrl,
  title,
  artist,
  template,
  customVideoUrl,
  dominantColors,
  lyricThemeId,
  layoutStyle,
  isGenerating = false,
  generationProgress = 0,
  generationStageText = "",
}: BraccatoPreviewProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const braccatoContainerRef = useRef<HTMLDivElement | null>(null);
  const braccatoElRef = useRef<BraccatoElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  // Keep latest props in refs so async element initialization always applies fresh values
  const latestRef = useRef({
    audioElement,
    lyrics,
    songwriters,
    songKey,
    lyricThemeId,
    layoutStyle,
  });
  latestRef.current = {
    audioElement,
    lyrics,
    songwriters,
    songKey,
    lyricThemeId,
    layoutStyle,
  };

  // Mount & rebuild <braccato-lyrics> cleanly whenever layoutStyle changes
  // (since layoutStyle swaps the DOM container & scroller element).
  useEffect(() => {
    let cancelled = false;

    import("@braccato/core/element").then(() => {
      if (cancelled || !braccatoContainerRef.current) return;

      // Tear down any previous instance first so only one renderer exists in the document
      if (braccatoElRef.current) {
        braccatoElRef.current.remove();
        braccatoElRef.current = null;
      }

      const state = latestRef.current;
      const el = document.createElement("braccato-lyrics") as BraccatoElement;
      el.style.display = "block";
      el.style.width = "100%";

      // Configure properties BEFORE appending so connectedCallback builds once cleanly
      const themeObj =
        LYRIC_THEMES.find((t) => t.id === state.lyricThemeId) || LYRIC_THEMES[0];
      el.theme = themeObj.braccatoCss;
      el.layout = state.layoutStyle === "centered-stage" ? "stage" : "scroll";
      el.tickOptions = {
        smoothScroll: true,
        followPausedSeeks: true,
        passiveScrollEnabled: true,
      };
      if (state.layoutStyle !== "centered-stage") {
        el.host = {
          getScrollElement: () => scrollerRef.current,
        };
      }
      el.lyricsOptions = {
        songwriters: state.songwriters,
        songKey: state.songKey,
      };
      el.lyrics = state.lyrics;
      if (state.audioElement) {
        el.source = state.audioElement;
      }

      braccatoContainerRef.current.replaceChildren(el);
      braccatoElRef.current = el;

      // Ensure accurate initial line geometry after layout settles
      requestAnimationFrame(() => {
        if (!cancelled && braccatoElRef.current === el) {
          el.renderer?.relayout(true);
        }
      });
    });

    return () => {
      cancelled = true;
      if (braccatoElRef.current) {
        braccatoElRef.current.remove();
        braccatoElRef.current = null;
      }
    };
  }, [layoutStyle]);

  // Sync audio source changes
  useEffect(() => {
    const el = braccatoElRef.current;
    if (!el) return;
    el.source = audioElement;
  }, [audioElement]);

  // Sync theme changes
  useEffect(() => {
    const el = braccatoElRef.current;
    if (!el) return;
    const themeObj =
      LYRIC_THEMES.find((t) => t.id === lyricThemeId) || LYRIC_THEMES[0];
    el.theme = themeObj.braccatoCss;
  }, [lyricThemeId]);

  // Sync lyrics changes
  useEffect(() => {
    const el = braccatoElRef.current;
    if (!el) return;
    el.lyricsOptions = {
      songwriters,
      songKey,
    };
    el.lyrics = lyrics;
    requestAnimationFrame(() => {
      el.renderer?.relayout(true);
    });
  }, [lyrics, songwriters, songKey]);

  const activeVideoSrc =
    template.id === "custom-url"
      ? customVideoUrl || template.videoUrl
      : template.videoUrl;

  const colors =
    template.id === "cover-mesh" ? dominantColors : template.fallbackColors;

  return (
    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#141414] ring-1 ring-black/15 select-none">
      {/* Background layer */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ backgroundColor: colors[3] || "#1c1917" }}
      >
        {template.id === "cover-mesh" && coverArtUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverArtUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-70 lyrica-slow-drift"
          />
        )}

        <div
          className="absolute -top-1/4 -left-1/4 w-[85%] h-[85%] rounded-full blur-[95px] opacity-80 lyrica-blob-1"
          style={{ background: colors[0] }}
        />
        <div
          className="absolute -bottom-1/4 -right-1/4 w-[85%] h-[85%] rounded-full blur-[105px] opacity-75 lyrica-blob-2"
          style={{ background: colors[1] }}
        />
        <div
          className="absolute top-1/4 left-1/3 w-[65%] h-[65%] rounded-full blur-[95px] opacity-65 lyrica-blob-3"
          style={{ background: colors[2] }}
        />

        {activeVideoSrc && (
          <video
            ref={bgVideoRef}
            key={activeVideoSrc}
            src={activeVideoSrc}
            poster={template.posterUrl}
            crossOrigin="anonymous"
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover opacity-88 transition-opacity duration-500"
          />
        )}

        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 28% 50%, rgba(0,0,0,0.06) 0%, ${template.overlayTint} 72%, rgba(0,0,0,0.52) 100%)`,
          }}
        />
      </div>

      {/* Main Lyric Video Frame */}
      <div
        className={`relative z-10 w-full h-full transition-opacity duration-300 ${
          isGenerating ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        {layoutStyle === "split-cover" && (
          <div className="w-full h-full grid grid-cols-12 items-center px-3 sm:px-10 md:px-14 gap-3 sm:gap-6 md:gap-10">
            <div className="col-span-5 flex items-center justify-center">
              <div className="relative w-full max-w-[350px] aspect-square rounded-[8px] sm:rounded-[10px] bg-white p-[4px] sm:p-[8px] shadow-[0_22px_50px_rgba(0,0,0,0.38)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverArtUrl}
                  alt={title || "Cover Art"}
                  className="w-full h-full object-cover rounded-[4px] sm:rounded-[5px]"
                />
              </div>
            </div>

            <div className="col-span-7 h-full relative flex items-center overflow-hidden">
              {/* IMPORTANT: No `scroll-smooth` class here — Braccato runs its own 60fps staggered wave scroll */}
              <div
                ref={scrollerRef}
                className="lyrica-lyrics-scroller w-full h-[90%] overflow-y-auto pr-1.5 sm:pr-3"
              >
                <div ref={braccatoContainerRef} className="w-full min-h-full" />
              </div>
            </div>
          </div>
        )}

        {layoutStyle === "minimal-card" && (
          <div className="w-full h-full flex flex-col px-8 sm:px-14 py-8">
            <div className="flex items-center gap-3.5 mb-2 shrink-0">
              <div className="w-12 h-12 rounded-md bg-white p-1 shadow-lg shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverArtUrl}
                  alt={title}
                  className="w-full h-full object-cover rounded-[3px]"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-white font-semibold text-sm sm:text-base truncate">
                  {title}
                </h3>
                <p className="text-white/65 text-xs truncate">{artist}</p>
              </div>
            </div>
            <div
              ref={scrollerRef}
              className="lyrica-lyrics-scroller flex-1 overflow-y-auto px-1"
            >
              <div ref={braccatoContainerRef} className="w-full min-h-full" />
            </div>
          </div>
        )}

        {layoutStyle === "centered-stage" && (
          <div className="w-full h-full relative flex flex-col items-center justify-center px-10 py-8 text-center">
            <div
              ref={scrollerRef}
              className="w-full h-[82%] relative flex items-center justify-center"
            >
              <div ref={braccatoContainerRef} className="w-full h-full relative" />
            </div>
          </div>
        )}
      </div>

      {/* Moving Smoky Generation Canvas (matches Image 1) */}
      {isGenerating && (
        <div className="absolute inset-0 z-30 overflow-hidden bg-[#161616]">
          <div className="absolute -top-1/4 -left-1/5 w-[80%] h-[85%] rounded-full bg-[#4d4d4f] blur-[105px] lyrica-smoke-1" />
          <div className="absolute -bottom-1/3 -right-1/5 w-[82%] h-[85%] rounded-full bg-[#3f3f42] blur-[115px] lyrica-smoke-2" />
          <div className="absolute top-1/5 left-1/3 w-[55%] h-[55%] rounded-full bg-[#666669] blur-[125px] lyrica-smoke-3" />
          <div className="absolute bottom-1/6 left-1/4 w-[55%] h-[55%] rounded-full bg-[#0c0c0d] blur-[95px] opacity-85 lyrica-blob-2" />

          <div className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-4 bg-gradient-to-t from-black/45 to-transparent">
            <div className="min-w-0">
              <p className="text-xs font-mono text-white/80 truncate">
                {generationStageText || "Encoding smooth MP4 frames..."}
              </p>
              <div className="mt-2 w-56 sm:w-72 h-[3px] bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white/90 transition-all duration-150"
                  style={{
                    width: `${Math.max(2, Math.min(100, generationProgress))}%`,
                  }}
                />
              </div>
            </div>
            <span className="text-xs font-mono text-white/75 tabular-nums">
              {Math.round(generationProgress)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
