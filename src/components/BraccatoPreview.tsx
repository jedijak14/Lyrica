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
  source: string | HTMLMediaElement | null;
  currentTime: number;
  playing: boolean;
  theme: string;
  layout: "scroll" | "stage";
  host: {
    getScrollElement?: () => HTMLElement;
  };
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
  resolutionBadge = "1080p",
}: BraccatoPreviewProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const braccatoContainerRef = useRef<HTMLDivElement | null>(null);
  const braccatoElRef = useRef<BraccatoElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  // Register <braccato-lyrics> custom element client-side once and mount into container
  useEffect(() => {
    let cancelled = false;
    import("@braccato/core/element").then(() => {
      if (cancelled || !braccatoContainerRef.current) return;
      if (!braccatoElRef.current) {
        const el = document.createElement("braccato-lyrics") as BraccatoElement;
        el.style.display = "block";
        el.style.width = "100%";
        if (scrollerRef.current) {
          el.host = {
            getScrollElement: () => scrollerRef.current as HTMLElement,
          };
        }
        braccatoContainerRef.current.innerHTML = "";
        braccatoContainerRef.current.appendChild(el);
        braccatoElRef.current = el;
      }

      const el = braccatoElRef.current;
      if (el) {
        if (audioElement) {
          el.source = audioElement;
        }
        const themeObj =
          LYRIC_THEMES.find((t) => t.id === lyricThemeId) || LYRIC_THEMES[0];
        el.theme = themeObj.braccatoCss;
        el.layout = layoutStyle === "centered-stage" ? "stage" : "scroll";
        el.lyricsOptions = {
          songwriters,
          songKey,
        };
        el.lyrics = lyrics;
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync audio source
  useEffect(() => {
    const el = braccatoElRef.current;
    if (!el) return;
    el.source = audioElement;
  }, [audioElement]);

  // Sync theme & layout
  useEffect(() => {
    const el = braccatoElRef.current;
    if (!el) return;
    const themeObj =
      LYRIC_THEMES.find((t) => t.id === lyricThemeId) || LYRIC_THEMES[0];
    el.theme = themeObj.braccatoCss;
    el.layout = layoutStyle === "centered-stage" ? "stage" : "scroll";
    if (scrollerRef.current && layoutStyle !== "centered-stage") {
      el.host = {
        getScrollElement: () => scrollerRef.current as HTMLElement,
      };
    }
  }, [lyricThemeId, layoutStyle]);

  // Sync parsed lyrics
  useEffect(() => {
    const el = braccatoElRef.current;
    if (!el) return;
    el.lyricsOptions = {
      songwriters,
      songKey,
    };
    el.lyrics = lyrics;
  }, [lyrics, songwriters, songKey]);

  const activeVideoSrc =
    template.id === "custom-url" ? customVideoUrl || template.videoUrl : template.videoUrl;

  const colors =
    template.id === "cover-mesh" ? dominantColors : template.fallbackColors;

  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-[#121214] select-none">
      {/* Layer 1: Fluid moving mesh background (always active underneath or primary for cover-mesh & generating state) */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ backgroundColor: colors[3] || "#161514" }}
      >
        {/* Blurred cover art base when using cover-mesh */}
        {template.id === "cover-mesh" && coverArtUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverArtUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-65 lyrica-slow-drift"
          />
        )}

        {/* Moving organic aurora / smoke blobs (like Image 1, continuously breathing & drifting) */}
        <div
          className="absolute -top-1/4 -left-1/4 w-[85%] h-[85%] rounded-full blur-[90px] opacity-80 lyrica-blob-1"
          style={{ background: colors[0] }}
        />
        <div
          className="absolute -bottom-1/4 -right-1/4 w-[85%] h-[85%] rounded-full blur-[100px] opacity-75 lyrica-blob-2"
          style={{ background: colors[1] }}
        />
        <div
          className="absolute top-1/4 left-1/3 w-[65%] h-[65%] rounded-full blur-[95px] opacity-65 lyrica-blob-3"
          style={{ background: colors[2] }}
        />

        {/* Public template video layer (Ocean Waves, Pacific Sunset, Aurora, Rainy Night, Hubble, or Custom URL) */}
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
            className="absolute inset-0 w-full h-full object-cover opacity-85 transition-opacity duration-700"
          />
        )}

        {/* Atmospheric tint & subtle film vignette so white Braccato lyrics always pop */}
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 28% 50%, rgba(0,0,0,0.08) 0%, ${template.overlayTint} 70%, rgba(0,0,0,0.58) 100%)`,
          }}
        />
      </div>

      {/* Layer 2: Main Lyric Video Foreground Stage (resembling Image 2: crisp framed cover art on left + scrolling Braccato lyrics on right) */}
      <div
        className={`relative z-10 w-full h-full transition-all duration-500 ${
          isGenerating ? "scale-[0.985] opacity-35 blur-md" : "opacity-100"
        }`}
      >
        {layoutStyle === "split-cover" && (
          <div className="w-full h-full grid grid-cols-12 items-center px-6 sm:px-10 md:px-14 gap-6 md:gap-10">
            {/* Left column: Crisp white-bordered album cover card (matches Image 2) */}
            <div className="col-span-5 flex flex-col items-start justify-center">
              <div className="relative w-full max-w-[340px] aspect-square rounded-xl bg-white p-1.5 sm:p-2 shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition-transform duration-500 hover:scale-[1.015]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverArtUrl}
                  alt={title || "Cover Art"}
                  className="w-full h-full object-cover rounded-[7px]"
                />
              </div>
              {(title || artist) && (
                <div className="mt-3.5 pl-1 max-w-[340px]">
                  <p className="text-white/95 font-bold text-sm sm:text-base tracking-tight truncate drop-shadow">
                    {title}
                  </p>
                  <p className="text-white/60 text-xs sm:text-sm font-medium truncate">
                    {artist}
                  </p>
                </div>
              )}
            </div>

            {/* Right column: Braccato scrolling word-by-word lyrics */}
            <div className="col-span-7 h-full relative flex items-center overflow-hidden">
              <div
                ref={scrollerRef}
                className="lyrica-lyrics-scroller w-full h-[86%] overflow-y-auto pr-4 scroll-smooth"
              >
                <div ref={braccatoContainerRef} className="w-full min-h-full" />
              </div>
            </div>
          </div>
        )}

        {layoutStyle === "minimal-card" && (
          <div className="w-full h-full flex flex-col px-8 sm:px-14 py-8">
            <div className="flex items-center gap-4 mb-2 shrink-0">
              <div className="w-14 h-14 rounded-lg bg-white p-1 shadow-xl shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverArtUrl}
                  alt={title}
                  className="w-full h-full object-cover rounded"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-white font-bold text-base sm:text-lg truncate">
                  {title}
                </h3>
                <p className="text-white/65 text-xs sm:text-sm truncate">{artist}</p>
              </div>
            </div>
            <div
              ref={scrollerRef}
              className="lyrica-lyrics-scroller flex-1 overflow-y-auto px-2"
            >
              <div ref={braccatoContainerRef} className="w-full min-h-full" />
            </div>
          </div>
        )}

        {layoutStyle === "centered-stage" && (
          <div className="w-full h-full relative flex flex-col items-center justify-center px-10 py-8 text-center">
            <div className="absolute top-6 left-6 flex items-center gap-3 bg-black/30 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverArtUrl}
                alt={title}
                className="w-9 h-9 rounded-md object-cover border border-white/40"
              />
              <div className="text-left">
                <p className="text-xs font-semibold text-white leading-tight">{title}</p>
                <p className="text-[11px] text-white/65 leading-tight">{artist}</p>
              </div>
            </div>
            <div
              ref={scrollerRef}
              className="w-full h-[78%] relative flex items-center justify-center"
            >
              <div ref={braccatoContainerRef} className="w-full h-full relative" />
            </div>
          </div>
        )}
      </div>

      {/* Top-right live badge */}
      <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-black/45 text-white/85 backdrop-blur-md border border-white/15">
          Braccato Engine · {resolutionBadge}
        </span>
      </div>

      {/* Layer 3: Moving Smoky Charcoal Generation Area Overlay (matches Image 1 aesthetic, but moving!) */}
      {isGenerating && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden">
          {/* Moving dark charcoal / silver-mist smoky shader backdrop */}
          <div className="absolute inset-0 bg-[#141416]/90 backdrop-blur-2xl overflow-hidden">
            <div className="absolute -top-1/3 -left-1/4 w-[90%] h-[90%] rounded-full bg-[#4a4a4f] blur-[110px] opacity-55 lyrica-smoke-1" />
            <div className="absolute -bottom-1/3 -right-1/4 w-[85%] h-[85%] rounded-full bg-[#36363a] blur-[120px] opacity-65 lyrica-smoke-2" />
            <div className="absolute top-1/4 left-1/4 w-[60%] h-[60%] rounded-full bg-[#686870] blur-[130px] opacity-35 lyrica-smoke-3" />
            <div className="absolute bottom-1/5 left-1/3 w-[50%] h-[50%] rounded-full bg-[#09090b] blur-[90px] opacity-80 lyrica-blob-2" />
          </div>

          {/* Generation status HUD */}
          <div className="relative z-10 flex flex-col items-center max-w-md px-6 text-center">
            <div className="relative w-16 h-16 mb-5 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-white/15" />
              <div
                className="absolute inset-0 rounded-full border-2 border-white border-t-transparent animate-spin"
                style={{ animationDuration: "1.15s" }}
              />
              <span className="text-xs font-bold text-white tabular-nums">
                {Math.round(generationProgress)}%
              </span>
            </div>

            <h3 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
              Generating {resolutionBadge} Lyric Video
            </h3>
            <p className="mt-1.5 text-xs sm:text-sm text-white/65">
              {generationStageText ||
                "Synthesizing Braccato word-by-word sweeps & compositing frames..."}
            </p>

            <div className="mt-5 w-64 sm:w-80 h-1.5 rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-200"
                style={{ width: `${Math.max(3, Math.min(100, generationProgress))}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
