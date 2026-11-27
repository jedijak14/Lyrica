"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { BraccatoPreview } from "./BraccatoPreview";
import { BraccatoLyricsEditor } from "./BraccatoLyricsEditor";
import { AuthModal } from "./AuthModal";
import { VideoLibrary } from "./VideoLibrary";
import {
  DEMO_SYNCED_LYRICS,
  DEMO_TRACK_META,
  createDemoCoverDataUrl,
  synthesizeDemoWavBlob,
} from "@/lib/demo-song";
import {
  extractPaletteFromImage,
  parseLyricsWithBraccato,
  readLyricsFileText,
  type LyricSyncMode,
} from "@/lib/lyrics-utils";
import { LYRIC_THEMES, PUBLIC_TEMPLATES } from "@/lib/templates";
import {
  RESOLUTIONS,
  type BackgroundTemplate,
  type LayoutStyle,
  type LyricThemeId,
  type SavedLyricVideo,
  type UserProfile,
  type VideoResolution,
} from "@/lib/types";
import { renderLyricVideoFile } from "@/lib/video-exporter";
import {
  deleteVaultVideo,
  listVaultVideosForUser,
  storeVideoAssetInVault,
} from "@/lib/client-vault";

export function LyricaStudio() {
  // Auth & Library state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<"login" | "register">("register");
  const [activeNavTab, setActiveNavTab] = useState<"studio" | "library">("studio");
  const [savedVideos, setSavedVideos] = useState<SavedLyricVideo[]>([]);

  // Track & Media state
  const [title, setTitle] = useState(DEMO_TRACK_META.title);
  const [artist, setArtist] = useState(DEMO_TRACK_META.artist);
  const [audioUrl, setAudioUrl] = useState<string>("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioFileName, setAudioFileName] = useState<string>("quiet-tide-demo.wav");
  const [durationSec, setDurationSec] = useState<number>(DEMO_TRACK_META.durationSec);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [coverArtUrl, setCoverArtUrl] = useState<string>(() => createDemoCoverDataUrl());
  const [coverArtName, setCoverArtName] = useState<string>("coastal-cover.svg");
  const [dominantColors, setDominantColors] = useState<[string, string, string, string]>([
    "#5d6d78",
    "#3a4752",
    "#829099",
    "#1e262d",
  ]);

  // Lyrics state — defaults to smooth Line-by-Line wave scroll ("line")
  const [lyricsRaw, setLyricsRaw] = useState<string>(DEMO_SYNCED_LYRICS);
  const [syncMode, setSyncMode] = useState<LyricSyncMode>("line");
  const [songKey, setSongKey] = useState<string>("demo-quiet-tide");
  const [fetchingLyrics, setFetchingLyrics] = useState(false);
  const [lyricsNotice, setLyricsNotice] = useState<string | null>(null);

  // Templates & Visuals state
  const [selectedTemplate, setSelectedTemplate] = useState<BackgroundTemplate>(
    PUBLIC_TEMPLATES[0]
  );
  const [publicSearchQuery, setPublicSearchQuery] = useState("");
  const [discoveredTemplates, setDiscoveredTemplates] = useState<
    Array<BackgroundTemplate & { key?: string }>
  >([]);
  const [searchingTemplates, setSearchingTemplates] = useState(false);
  const [customVideoUrlInput, setCustomVideoUrlInput] = useState("");

  const [lyricThemeId, setLyricThemeId] = useState<LyricThemeId>("apple-editorial");
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>("split-cover");
  const [selectedResolution, setSelectedResolution] =
    useState<VideoResolution>("1080p");

  // Generation / Export state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStage, setGenerationStage] = useState("");
  const [exportDurationCap, setExportDurationCap] = useState<"full" | "15" | "30">("full");
  const [lastExportResult, setLastExportResult] = useState<{
    url: string;
    filename: string;
    resolutionLabel: string;
    sizeBytes: number;
    mimeType: string;
  } | null>(null);

  const abortExportRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioElState, setAudioElState] = useState<HTMLAudioElement | null>(null);

  const setAudioRefCallback = useCallback((node: HTMLAudioElement | null) => {
    audioRef.current = node;
    setAudioElState(node);
  }, []);

  // Synthesize initial demo WAV on mount so live Braccato player works immediately
  useEffect(() => {
    const wav = synthesizeDemoWavBlob(DEMO_TRACK_META.durationSec);
    setAudioBlob(wav);
    const url = URL.createObjectURL(wav);
    setAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, []);

  // Extract cover art palette whenever coverArtUrl changes
  useEffect(() => {
    let active = true;
    extractPaletteFromImage(coverArtUrl).then((palette) => {
      if (active) setDominantColors(palette);
    });
    return () => {
      active = false;
    };
  }, [coverArtUrl]);

  const refreshLibrary = useCallback(async (currentUser: UserProfile | null) => {
    if (!currentUser) {
      setSavedVideos([]);
      return;
    }
    const localItems = await listVaultVideosForUser(currentUser.id);
    try {
      const res = await fetch("/api/videos");
      if (res.ok) {
        const data = await res.json();
        const serverItems = (data.videos || []) as SavedLyricVideo[];
        const mergedMap = new Map<string, SavedLyricVideo>();
        for (const item of [...serverItems, ...localItems]) {
          mergedMap.set(item.id, item);
        }
        const merged = Array.from(mergedMap.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        setSavedVideos(merged);
        return;
      }
    } catch {
      // fallback to IndexedDB vault
    }
    setSavedVideos(localItems);
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          refreshLibrary(data.user);
        }
      })
      .catch(() => {});
  }, [refreshLibrary]);

  // Parse lyrics via @braccato/parsers honoring smooth line-by-line wave mode
  const parsedLyricsInfo = useMemo(
    () => parseLyricsWithBraccato(lyricsRaw, durationSec * 1000, syncMode),
    [lyricsRaw, durationSec, syncMode]
  );

  // Audio upload handler (accepts audio/* plus common mobile file extensions when OSes omit MIME)
  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(file);
    setAudioBlob(file);
    setAudioUrl(nextUrl);
    setAudioFileName(file.name);
    const guessedTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    if (title === DEMO_TRACK_META.title) {
      setTitle(guessedTitle);
    }
    setSongKey(`song-${Date.now()}`);
    setIsPlaying(false);
    setCurrentTime(0);
  };

  // Cover Art upload handler
  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCoverArtName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverArtUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Lyrics file upload (.lrc, .ttml, .srt, .qrc, .txt — works on iOS Files & Android SAF)
  const handleLyricsFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await readLyricsFileText(file);
      setLyricsRaw(text);
      setSongKey(`lyrics-${Date.now()}`);
      setLyricsNotice(`Loaded ${file.name}`);
    } catch {
      setLyricsNotice("Could not read file. Try pasting your LRC text below.");
    }
  };

  // Fetch synced lyrics using @braccato/provider-blyrics
  const handleAutoFetchLyrics = async () => {
    setFetchingLyrics(true);
    setLyricsNotice(null);
    try {
      const params = new URLSearchParams({
        song: title,
        artist,
        duration: String(Math.round(durationSec || 180)),
      });
      const res = await fetch(`/api/lyrics-search?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setLyricsNotice(data.error || "No public synced lyrics found.");
      } else if (data.raw) {
        setLyricsRaw(data.raw);
        setSongKey(`fetched-${Date.now()}`);
        setLyricsNotice(`Loaded from ${data.source}`);
      }
    } catch {
      setLyricsNotice("Could not reach lyric provider. Paste LRC, TTML, or plain text.");
    } finally {
      setFetchingLyrics(false);
    }
  };

  // Fetch public background templates from Wikimedia Commons API
  const handleSearchPublicTemplates = async (queryOverride?: string) => {
    const q = (queryOverride ?? publicSearchQuery).trim();
    if (!q) {
      setDiscoveredTemplates([]);
      return;
    }
    setSearchingTemplates(true);
    try {
      const res = await fetch(`/api/templates?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (Array.isArray(data.templates)) {
        setDiscoveredTemplates(data.templates);
      }
    } catch {
      setDiscoveredTemplates([]);
    } finally {
      setSearchingTemplates(false);
    }
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const restartTrack = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
  };

  // Render lag-free MP4 lyric video at chosen resolution
  const handleGenerateVideo = async () => {
    const resSpec =
      RESOLUTIONS.find((r) => r.id === selectedResolution) || RESOLUTIONS[3];

    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }

    setIsGenerating(true);
    setGenerationProgress(2);
    setGenerationStage(`Preparing ${resSpec.label} MP4 pipeline...`);

    const abortController = new AbortController();
    abortExportRef.current = abortController;

    try {
      const maxSec =
        exportDurationCap === "15"
          ? 15
          : exportDurationCap === "30"
          ? 30
          : durationSec;

      const { blob, mimeType } = await renderLyricVideoFile({
        resolution: resSpec,
        audioBlobOrUrl: audioBlob || audioUrl,
        durationSec: durationSec || 32,
        lyrics: parsedLyricsInfo.lyrics,
        coverArtUrl,
        title,
        artist,
        template: selectedTemplate,
        customVideoUrl:
          selectedTemplate.id === "custom-url"
            ? customVideoUrlInput || selectedTemplate.videoUrl
            : undefined,
        dominantColors,
        lyricThemeId,
        layoutStyle,
        syncMode: parsedLyricsInfo.effectiveSyncMode,
        maxExportSeconds: maxSec,
        signal: abortController.signal,
        onProgress: (pct, stage) => {
          setGenerationProgress(pct);
          setGenerationStage(stage);
        },
      });

      if (lastExportResult?.url) {
        URL.revokeObjectURL(lastExportResult.url);
      }

      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      const safeSlug =
        (title || "lyric-video").toLowerCase().replace(/[^a-z0-9]+/g, "-") ||
        "lyric-video";
      const filename = `${safeSlug}-${resSpec.id}.${ext}`;
      const downloadUrl = URL.createObjectURL(blob);

      setLastExportResult({
        url: downloadUrl,
        filename,
        resolutionLabel: resSpec.label,
        sizeBytes: blob.size,
        mimeType,
      });

      if (user) {
        const record: SavedLyricVideo = {
          id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          userId: user.id,
          title: title || "Untitled Track",
          artist: artist || "Unknown Artist",
          resolution: resSpec.id,
          width: resSpec.width,
          height: resSpec.height,
          fps: resSpec.fps,
          durationSec: Math.min(maxSec, durationSec || 32),
          templateId: selectedTemplate.id,
          customVideoUrl:
            selectedTemplate.id === "custom-url"
              ? customVideoUrlInput || selectedTemplate.videoUrl
              : undefined,
          lyricThemeId,
          layoutStyle,
          lyricsRaw,
          lyricsFormat: parsedLyricsInfo.format,
          coverArtDataUrl: coverArtUrl,
          dominantColors,
          createdAt: new Date().toISOString(),
          fileSizeBytes: blob.size,
          mimeType,
        };

        await storeVideoAssetInVault(record, blob);
        await fetch("/api/videos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(record),
        }).catch(() => {});

        await refreshLibrary(user);
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setLyricsNotice(
          `Export failed: ${(err as Error)?.message || "Could not complete render."}`
        );
      }
    } finally {
      setIsGenerating(false);
      abortExportRef.current = null;
    }
  };

  const handleCancelGeneration = () => {
    abortExportRef.current?.abort();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setSavedVideos([]);
    setActiveNavTab("studio");
  };

  const handleLoadPreset = (video: SavedLyricVideo) => {
    setTitle(video.title);
    setArtist(video.artist);
    setLyricsRaw(video.lyricsRaw);
    setCoverArtUrl(video.coverArtDataUrl);
    setDominantColors(video.dominantColors);
    setSelectedResolution(video.resolution);
    setLyricThemeId(video.lyricThemeId);
    setLayoutStyle(video.layoutStyle);
    const foundTpl = PUBLIC_TEMPLATES.find((t) => t.id === video.templateId);
    if (foundTpl) {
      setSelectedTemplate(foundTpl);
    } else if (video.customVideoUrl) {
      setCustomVideoUrlInput(video.customVideoUrl);
      setSelectedTemplate({
        id: "custom-url",
        name: "Custom Public Video",
        subtitle: "Loaded from saved video",
        sourceLabel: "Public URL",
        videoUrl: video.customVideoUrl,
        fallbackColors: video.dominantColors,
        overlayTint: "rgba(10,12,18,0.45)",
      });
    }
    setSongKey(`preset-${video.id}`);
    setActiveNavTab("studio");
  };

  const handleDeleteSavedVideo = async (videoId: string) => {
    await deleteVaultVideo(videoId);
    await fetch(`/api/videos?id=${encodeURIComponent(videoId)}`, {
      method: "DELETE",
    }).catch(() => {});
    if (user) {
      await refreshLibrary(user);
    }
  };

  const currentResSpec =
    RESOLUTIONS.find((r) => r.id === selectedResolution) || RESOLUTIONS[3];

  const formatClock = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen bg-[#f7f5f2] text-[#1c1917] flex flex-col">
      {/* Bound HTMLAudioElement driving <braccato-lyrics> */}
      <audio
        ref={setAudioRefCallback}
        src={audioUrl || undefined}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDurationSec(d);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      {/* Clean Editorial Header */}
      <header className="sticky top-0 z-40 border-b border-[#1c1917]/10 bg-[#f7f5f2]/92 backdrop-blur-md">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-6">
            <button
              type="button"
              onClick={() => setActiveNavTab("studio")}
              className="font-semibold text-base tracking-tight text-[#1c1917]"
            >
              lyrica
            </button>

            <nav className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveNavTab("studio")}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  activeNavTab === "studio"
                    ? "bg-[#1c1917] text-white"
                    : "text-[#57534e] hover:text-[#1c1917]"
                }`}
              >
                Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    setAuthInitialMode("login");
                    setAuthModalOpen(true);
                  } else {
                    setActiveNavTab("library");
                  }
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition inline-flex items-center gap-1.5 ${
                  activeNavTab === "library"
                    ? "bg-[#1c1917] text-white"
                    : "text-[#57534e] hover:text-[#1c1917]"
                }`}
              >
                Library
                {user && savedVideos.length > 0 && (
                  <span className="font-mono text-[11px] opacity-75">
                    ({savedVideos.length})
                  </span>
                )}
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {user ? (
              <>
                <span className="text-[#57534e] hidden sm:inline">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-2.5 py-1 rounded-md border border-[#1c1917]/15 text-[#57534e] hover:text-[#1c1917] hover:bg-white transition"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialMode("login");
                    setAuthModalOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-md text-[#57534e] hover:text-[#1c1917] transition"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialMode("register");
                    setAuthModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#1c1917] text-white hover:bg-[#292524] font-medium transition"
                >
                  Create account
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeNavTab === "library" && user ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1c1917]/10">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#1c1917]">
                  Saved Videos
                </h1>
                <p className="text-xs text-[#57534e] mt-0.5">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNavTab("studio")}
                className="px-3.5 py-2 rounded-lg bg-[#1c1917] text-white font-medium text-xs hover:bg-[#292524] transition self-start"
              >
                Back to studio
              </button>
            </div>

            <VideoLibrary
              videos={savedVideos}
              onLoadPresetIntoStudio={handleLoadPreset}
              onDeleteVideo={handleDeleteSavedVideo}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT STAGE: Live Braccato Video Frame + Playback & MP4 Export Bar */}
            <div className="xl:col-span-7 xl:sticky xl:top-20 space-y-3">
              <BraccatoPreview
                audioElement={audioElState}
                lyrics={parsedLyricsInfo.lyrics}
                songwriters={parsedLyricsInfo.songwriters}
                songKey={`${songKey}-${parsedLyricsInfo.effectiveSyncMode}`}
                coverArtUrl={coverArtUrl}
                title={title}
                artist={artist}
                template={selectedTemplate}
                customVideoUrl={customVideoUrlInput}
                dominantColors={dominantColors}
                lyricThemeId={lyricThemeId}
                layoutStyle={layoutStyle}
                isGenerating={isGenerating}
                generationProgress={generationProgress}
                generationStageText={generationStage}
                resolutionBadge={currentResSpec.label}
              />

              {/* Transport & Export Bar */}
              <div className="rounded-xl bg-white border border-[#1c1917]/12 p-4 space-y-3.5">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isGenerating}
                    className="w-9 h-9 rounded-lg bg-[#1c1917] text-white hover:bg-[#292524] transition flex items-center justify-center shrink-0 disabled:opacity-40"
                    aria-label={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={restartTrack}
                    disabled={isGenerating}
                    className="w-9 h-9 rounded-lg border border-[#1c1917]/15 text-[#57534e] hover:text-[#1c1917] hover:bg-[#f7f5f2] flex items-center justify-center shrink-0 disabled:opacity-40"
                    title="Restart from 0:00"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <span className="text-xs font-mono text-[#57534e] tabular-nums w-10 text-right">
                    {formatClock(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, durationSec)}
                    step={0.05}
                    value={Math.min(currentTime, durationSec)}
                    disabled={isGenerating}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setCurrentTime(next);
                      if (audioRef.current) {
                        audioRef.current.currentTime = next;
                      }
                    }}
                    className="flex-1 accent-[#1c1917] h-1.5 bg-[#e7e4de] rounded-lg cursor-pointer"
                  />
                  <span className="text-xs font-mono text-[#78716c] tabular-nums w-10">
                    {formatClock(durationSec)}
                  </span>
                </div>

                {/* Resolution & Render Controls */}
                <div className="pt-3 border-t border-[#1c1917]/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1">
                    {RESOLUTIONS.map((res) => {
                      const active = selectedResolution === res.id;
                      return (
                        <button
                          key={res.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => setSelectedResolution(res.id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
                            active
                              ? "bg-[#1c1917] text-white font-medium"
                              : "bg-[#f7f5f2] text-[#57534e] hover:text-[#1c1917]"
                          }`}
                          title={res.description}
                        >
                          {res.id === "4k" ? "4K" : res.id}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={exportDurationCap}
                      disabled={isGenerating}
                      onChange={(e) =>
                        setExportDurationCap(e.target.value as "full" | "15" | "30")
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-[#f7f5f2] border border-[#1c1917]/15 text-xs text-[#1c1917] focus:outline-none"
                    >
                      <option value="full">Full length</option>
                      <option value="15">First 15s</option>
                      <option value="30">First 30s</option>
                    </select>

                    {isGenerating ? (
                      <button
                        type="button"
                        onClick={handleCancelGeneration}
                        className="px-3.5 py-1.5 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] text-[#b91c1c] text-xs font-medium transition"
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGenerateVideo}
                        className="px-4 py-1.5 rounded-lg bg-[#1c1917] text-white hover:bg-[#292524] font-medium text-xs transition"
                      >
                        Export {currentResSpec.id === "4k" ? "4K" : currentResSpec.id} MP4
                      </button>
                    )}
                  </div>
                </div>

                {/* Completed Export Banner */}
                {lastExportResult && !isGenerating && (
                  <div className="p-3 rounded-lg bg-[#f7f5f2] border border-[#1c1917]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs">
                      <p className="font-medium text-[#1c1917]">
                        {lastExportResult.filename} ({(lastExportResult.sizeBytes / (1024 * 1024)).toFixed(1)} MB)
                      </p>
                      <p className="text-[#78716c] mt-0.5">
                        {user
                          ? "Saved to your library."
                          : "Sign in to keep a copy in your library."}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!user && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthInitialMode("register");
                            setAuthModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-md border border-[#1c1917]/15 bg-white text-[#1c1917] text-xs font-medium hover:bg-[#efece7] transition"
                        >
                          Save to account
                        </button>
                      )}
                      <a
                        href={lastExportResult.url}
                        download={lastExportResult.filename}
                        className="px-3.5 py-1.5 rounded-md bg-[#1c1917] text-white hover:bg-[#292524] text-xs font-medium transition"
                      >
                        Download
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Clean Inspector */}
            <div className="xl:col-span-5 space-y-4">
              {/* Track & Artwork */}
              <section className="rounded-xl bg-white border border-[#1c1917]/12 p-5 space-y-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                    Audio & Artwork
                  </h2>
                  <span className="text-[11px] font-mono text-[#78716c]">
                    MP3 · WAV · FLAC · PNG · JPG
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="cursor-pointer rounded-lg border border-[#1c1917]/15 hover:border-[#1c1917]/40 bg-[#fcfbf9] px-3 py-2.5 block transition">
                    <span className="block text-xs font-medium text-[#1c1917]">
                      Choose audio
                    </span>
                    <span className="block text-[11px] font-mono text-[#78716c] truncate mt-0.5">
                      {audioFileName}
                    </span>
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aac,.opus"
                      onChange={handleAudioUpload}
                      className="sr-only"
                    />
                  </label>

                  <label className="cursor-pointer rounded-lg border border-[#1c1917]/15 hover:border-[#1c1917]/40 bg-[#fcfbf9] px-3 py-2.5 flex items-center gap-2.5 transition">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverArtUrl}
                      alt=""
                      className="w-8 h-8 rounded object-cover border border-[#1c1917]/10 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#1c1917]">
                        Choose cover
                      </span>
                      <span className="block text-[11px] font-mono text-[#78716c] truncate">
                        {coverArtName}
                      </span>
                    </div>
                    <input
                      type="file"
                      accept="image/*,.png,.jpg,.jpeg,.webp"
                      onChange={handleCoverUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#57534e] mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Track title"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]/45"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#57534e] mb-1">
                      Artist
                    </label>
                    <input
                      type="text"
                      value={artist}
                      onChange={(e) => setArtist(e.target.value)}
                      placeholder="Artist"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]/45"
                    />
                  </div>
                </div>
              </section>

              {/* Lyrics & Motion Mode */}
              <section className="rounded-xl bg-white border border-[#1c1917]/12 p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                    Lyrics
                  </h2>
                  <span className="text-[11px] font-mono text-[#78716c]">
                    {parsedLyricsInfo.format} · {parsedLyricsInfo.lyrics.length} lines
                  </span>
                </div>

                {/* Smooth Wave Line Scroll vs Word-by-Word selector */}
                <div className="flex items-center justify-between gap-2 p-1 rounded-lg bg-[#f7f5f2] border border-[#1c1917]/10">
                  <button
                    type="button"
                    onClick={() => setSyncMode("line")}
                    className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition ${
                      syncMode === "line"
                        ? "bg-white text-[#1c1917] shadow-xs"
                        : "text-[#57534e] hover:text-[#1c1917]"
                    }`}
                  >
                    Line Wave Scroll
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncMode("word")}
                    className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition ${
                      syncMode === "word"
                        ? "bg-white text-[#1c1917] shadow-xs"
                        : "text-[#57534e] hover:text-[#1c1917]"
                    }`}
                  >
                    Word Sync
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Note: On iOS Safari & Android Chrome, restrictive `accept=".lrc,text/plain"` greys out `.lrc` files
                      in the Files / Drive picker because mobile OSes map `.lrc` to `public.data` / `application/octet-stream`.
                      Omitting `accept` (while using `sr-only` instead of `display:none`) lets mobile users pick any `.lrc` file! */}
                  <label className="relative cursor-pointer px-2.5 py-1.5 rounded-md border border-[#1c1917]/15 bg-[#fcfbf9] hover:bg-[#efece7] text-xs text-[#1c1917] transition inline-block">
                    Import .lrc / .ttml / .srt / .txt
                    <input
                      type="file"
                      onChange={handleLyricsFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleAutoFetchLyrics}
                    disabled={fetchingLyrics}
                    className="px-2.5 py-1.5 rounded-md border border-[#1c1917]/15 bg-[#fcfbf9] hover:bg-[#efece7] text-xs text-[#1c1917] transition disabled:opacity-50"
                  >
                    {fetchingLyrics ? "Searching..." : "Find synced lyrics"}
                  </button>
                </div>

                {lyricsNotice && (
                  <p className="text-[11px] font-mono text-[#57534e] bg-[#f7f5f2] px-2.5 py-1.5 rounded-md">
                    {lyricsNotice}
                  </p>
                )}

                <BraccatoLyricsEditor
                  value={lyricsRaw}
                  onChange={setLyricsRaw}
                  placeholder="[00:01.00] Paste LRC, TTML, SRT, or plain lyrics..."
                />
              </section>

              {/* Background Templates (Cover Blur, Ocean Waves, Public Search) */}
              <section className="rounded-xl bg-white border border-[#1c1917]/12 p-5 space-y-3.5">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                    Background
                  </h2>
                  <span className="text-[11px] text-[#78716c]">
                    Cover blur & public footage
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {PUBLIC_TEMPLATES.map((tpl) => {
                    const isSelected =
                      selectedTemplate.id === tpl.id &&
                      !discoveredTemplates.some(
                        (d) =>
                          d.videoUrl === selectedTemplate.videoUrl &&
                          selectedTemplate.id === "custom-url"
                      );
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplate(tpl)}
                        className={`text-left rounded-lg p-2.5 border transition ${
                          isSelected
                            ? "border-[#1c1917] bg-[#f7f5f2]"
                            : "border-[#1c1917]/12 bg-[#fcfbf9] hover:border-[#1c1917]/30"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${tpl.fallbackColors[0]}, ${tpl.fallbackColors[1]})`,
                            }}
                          />
                          <span className="text-xs font-medium text-[#1c1917] truncate">
                            {tpl.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#78716c] line-clamp-1 mt-0.5">
                          {tpl.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Public Website Video Search */}
                <div className="pt-3 border-t border-[#1c1917]/10 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={publicSearchQuery}
                      onChange={(e) => setPublicSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSearchPublicTemplates();
                        }
                      }}
                      placeholder="Search public videos (ocean waves, sunset, clouds...)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-xs text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]/45"
                    />
                    <button
                      type="button"
                      onClick={() => handleSearchPublicTemplates()}
                      disabled={searchingTemplates}
                      className="px-3 py-1.5 rounded-lg border border-[#1c1917]/15 bg-[#f7f5f2] hover:bg-[#efece7] text-xs font-medium text-[#1c1917] transition"
                    >
                      {searchingTemplates ? "..." : "Search"}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {["ocean waves", "sunset beach", "clouds", "northern lights", "rain"].map(
                      (chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => {
                            setPublicSearchQuery(chip);
                            handleSearchPublicTemplates(chip);
                          }}
                          className="px-2 py-0.5 rounded bg-[#f7f5f2] hover:bg-[#efece7] text-[11px] text-[#57534e] transition"
                        >
                          {chip}
                        </button>
                      )
                    )}
                  </div>

                  {discoveredTemplates.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1 max-h-44 overflow-y-auto">
                      {discoveredTemplates.map((dt, idx) => {
                        const active = selectedTemplate.videoUrl === dt.videoUrl;
                        return (
                          <button
                            key={dt.key || `${dt.videoUrl}-${idx}`}
                            type="button"
                            onClick={() => setSelectedTemplate(dt)}
                            className={`text-left rounded-lg p-2 border transition flex items-center gap-2 ${
                              active
                                ? "border-[#1c1917] bg-[#f7f5f2]"
                                : "border-[#1c1917]/12 bg-[#fcfbf9] hover:border-[#1c1917]/30"
                            }`}
                          >
                            {dt.posterUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={dt.posterUrl}
                                alt=""
                                className="w-10 h-7 rounded object-cover shrink-0 bg-[#e7e4de]"
                              />
                            ) : (
                              <div className="w-10 h-7 rounded bg-[#e7e4de] shrink-0" />
                            )}
                            <span className="text-[11px] font-medium text-[#1c1917] truncate">
                              {dt.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <input
                      type="url"
                      value={customVideoUrlInput}
                      onChange={(e) => setCustomVideoUrlInput(e.target.value)}
                      placeholder="Direct MP4 / WebM URL..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-xs text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]/45"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customVideoUrlInput.trim()) return;
                        setSelectedTemplate({
                          id: "custom-url",
                          name: "Custom Video",
                          subtitle: customVideoUrlInput.trim(),
                          sourceLabel: "Direct URL",
                          videoUrl: customVideoUrlInput.trim(),
                          fallbackColors: dominantColors,
                          overlayTint: "rgba(10, 14, 22, 0.42)",
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#1c1917]/15 bg-[#f7f5f2] hover:bg-[#efece7] text-xs font-medium text-[#1c1917] transition"
                    >
                      Use URL
                    </button>
                  </div>
                </div>
              </section>

              {/* Layout & Blur Styling */}
              <section className="rounded-xl bg-white border border-[#1c1917]/12 p-5 space-y-3.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                  Composition & Focus
                </h2>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "split-cover", label: "Split Cover" },
                      { id: "minimal-card", label: "Header + Scroll" },
                      { id: "centered-stage", label: "Center Stage" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayoutStyle(opt.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                        layoutStyle === opt.id
                          ? "bg-[#1c1917] text-white border-[#1c1917]"
                          : "bg-[#fcfbf9] text-[#57534e] border-[#1c1917]/15 hover:text-[#1c1917]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {LYRIC_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setLyricThemeId(th.id)}
                      className={`text-left p-2.5 rounded-lg border transition ${
                        lyricThemeId === th.id
                          ? "border-[#1c1917] bg-[#f7f5f2]"
                          : "border-[#1c1917]/12 bg-[#fcfbf9] hover:border-[#1c1917]/30"
                      }`}
                    >
                      <p className="text-xs font-medium text-[#1c1917]">{th.name}</p>
                      <p className="text-[11px] text-[#78716c] line-clamp-1 mt-0.5">
                        {th.description}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authInitialMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          refreshLibrary(loggedInUser);
        }}
      />
    </div>
  );
}
