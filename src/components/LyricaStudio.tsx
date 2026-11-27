"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Music,
  Image as ImageIcon,
  FileText,
  Sparkles,
  Download,
  Play,
  Pause,
  RotateCcw,
  User,
  LogOut,
  Film,
  Waves,
  Globe,
  Search,
  Check,
  Loader2,
  Sliders,
  Layers,
  XCircle,
} from "lucide-react";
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
  const [audioFileName, setAudioFileName] = useState<string>("Demo Synth Track (Into The Wild)");
  const [durationSec, setDurationSec] = useState<number>(DEMO_TRACK_META.durationSec);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [coverArtUrl, setCoverArtUrl] = useState<string>(() => createDemoCoverDataUrl());
  const [coverArtName, setCoverArtName] = useState<string>("Editorial Cover Card");
  const [dominantColors, setDominantColors] = useState<[string, string, string, string]>([
    "#6d6253",
    "#4b4237",
    "#938775",
    "#241f19",
  ]);

  // Lyrics state
  const [lyricsRaw, setLyricsRaw] = useState<string>(DEMO_SYNCED_LYRICS);
  const [songKey, setSongKey] = useState<string>("demo-into-the-wild");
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

  // Check logged-in session on mount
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

  // Parse lyrics via @braccato/parsers
  const parsedLyricsInfo = useMemo(
    () => parseLyricsWithBraccato(lyricsRaw, durationSec * 1000),
    [lyricsRaw, durationSec]
  );

  // Audio upload handler
  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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

  // Lyrics file upload (.lrc, .ttml, .srt, .qrc, .txt)
  const handleLyricsFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLyricsRaw(reader.result);
        setSongKey(`lyrics-${Date.now()}`);
        setLyricsNotice(`Loaded ${file.name}`);
      }
    };
    reader.readAsText(file);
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
        setLyricsNotice(`Fetched synced lyrics from ${data.source}`);
      }
    } catch {
      setLyricsNotice("Could not reach lyric provider. Paste LRC/TTML/Plain directly.");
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

  // Generate full lyric video at chosen resolution (360p, 480p, 720p, 1080p, 1440p, 4K)
  const handleGenerateVideo = async () => {
    const resSpec =
      RESOLUTIONS.find((r) => r.id === selectedResolution) || RESOLUTIONS[3];

    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }

    setIsGenerating(true);
    setGenerationProgress(2);
    setGenerationStage(`Initializing ${resSpec.label} Braccato render pipeline...`);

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
      });

      // If logged in, save to user's account library (both API + IndexedDB high-res vault)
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
          `Render notice: ${(err as Error)?.message || "Could not complete export."}`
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
        subtitle: "Loaded from saved video preset",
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
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      {/* Hidden bound HTMLAudioElement driving <braccato-lyrics> */}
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

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090b]/85 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-white via-zinc-200 to-zinc-400 text-zinc-950 flex items-center justify-center font-black text-base shadow">
              L
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight text-white">
                  Lyrica
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-zinc-300 border border-white/10">
                  Powered by Braccato
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                Word-by-word synchronized lyric video studio · 360p to 4K UHD
              </p>
            </div>
          </div>

          {/* Center Navigation Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-900 border border-white/10">
            <button
              type="button"
              onClick={() => setActiveNavTab("studio")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                activeNavTab === "studio"
                  ? "bg-white text-zinc-950 shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generator Studio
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
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                activeNavTab === "library"
                  ? "bg-white text-zinc-950 shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              My Lyric Videos
              {user && savedVideos.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    activeNavTab === "library"
                      ? "bg-zinc-950 text-white"
                      : "bg-white/15 text-white"
                  }`}
                >
                  {savedVideos.length}
                </span>
              )}
            </button>
          </div>

          {/* Right Account Controls */}
          <div className="flex items-center gap-2.5">
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNavTab("library")}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white transition"
                >
                  <User className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="max-w-[130px] truncate">{user.displayName}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-400 hover:text-white transition"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialMode("login");
                    setAuthModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialMode("register");
                    setAuthModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold transition shadow"
                >
                  Create Account
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeNavTab === "library" && user ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {user.displayName}&apos;s Lyric Video Library
                </h1>
                <p className="text-sm text-zinc-400 mt-0.5">
                  Signed in as {user.email} · Watch, download, or reopen any of your Braccato lyric videos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNavTab("studio")}
                className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-200 transition inline-flex items-center gap-2 self-start"
              >
                <Sparkles className="w-4 h-4" />
                Create New Lyric Video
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
            {/* LEFT / TOP STAGE: Live Braccato Video Canvas + Transport + Export HUD */}
            <div className="xl:col-span-7 xl:sticky xl:top-22 space-y-4">
              <BraccatoPreview
                audioElement={audioElState}
                lyrics={parsedLyricsInfo.lyrics}
                songwriters={parsedLyricsInfo.songwriters}
                songKey={songKey}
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

              {/* Audio Scrubber & Playback Controls */}
              <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isGenerating}
                    className="w-10 h-10 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 transition flex items-center justify-center shrink-0 disabled:opacity-50"
                    aria-label={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={restartTrack}
                    disabled={isGenerating}
                    className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center justify-center shrink-0 disabled:opacity-50"
                    title="Restart from 0:00"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <div className="flex-1 flex items-center gap-3">
                    <span className="text-xs font-mono text-zinc-400 tabular-nums w-10 text-right">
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
                      className="flex-1 accent-white h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
                    />
                    <span className="text-xs font-mono text-zinc-400 tabular-nums w-10">
                      {formatClock(durationSec)}
                    </span>
                  </div>
                </div>

                {/* Resolution Selector + Generate Action Bar */}
                <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RESOLUTIONS.map((res) => {
                      const active = selectedResolution === res.id;
                      return (
                        <button
                          key={res.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => setSelectedResolution(res.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition border ${
                            active
                              ? "bg-white text-zinc-950 border-white shadow"
                              : "bg-zinc-950/80 text-zinc-300 border-white/10 hover:border-white/25"
                          }`}
                          title={res.description}
                        >
                          {res.id === "4k" ? "4K UHD" : res.id}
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
                      className="px-2.5 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-zinc-300 focus:outline-none"
                      title="Choose full song or quick clip export"
                    >
                      <option value="full">Full Track</option>
                      <option value="15">Quick 15s Clip</option>
                      <option value="30">30s Highlight</option>
                    </select>

                    {isGenerating ? (
                      <button
                        type="button"
                        onClick={handleCancelGeneration}
                        className="px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-xs font-semibold transition inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGenerateVideo}
                        className="px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 font-bold text-xs transition shadow-lg inline-flex items-center justify-center gap-2"
                      >
                        <Sparkles className="w-4 h-4" />
                        Generate {currentResSpec.id === "4k" ? "4K" : currentResSpec.id} Video
                      </button>
                    )}
                  </div>
                </div>

                {/* Completed Render Download Banner */}
                {lastExportResult && !isGenerating && (
                  <div className="mt-2 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <Check className="w-4 h-4" />
                        {lastExportResult.resolutionLabel} Lyric Video Ready!
                      </p>
                      <p className="text-[11px] text-zinc-300 mt-0.5">
                        {(lastExportResult.sizeBytes / (1024 * 1024)).toFixed(2)} MB ·{" "}
                        {user
                          ? "Saved automatically to My Lyric Videos."
                          : "Create an account or log in to save videos to your library."}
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
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition"
                        >
                          Save to Account
                        </button>
                      )}
                      <a
                        href={lastExportResult.url}
                        download={lastExportResult.filename}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-400 text-zinc-950 hover:bg-emerald-300 text-xs font-bold transition inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Video
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Step-by-Step Studio Inspector (Uploads, Braccato Lyrics, Public Templates, Styles) */}
            <div className="xl:col-span-5 space-y-5">
              {/* Section 1: Upload Audio, Cover Art & Track Metadata */}
              <section className="rounded-2xl bg-zinc-900/70 border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Music className="w-4 h-4 text-sky-400" />
                    1. Upload Audio & Cover Art
                  </h2>
                  <span className="text-[11px] text-zinc-400">MP3, WAV, FLAC, M4A, PNG, JPG</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Audio Dropzone */}
                  <label className="group cursor-pointer rounded-xl border border-dashed border-white/15 hover:border-white/35 bg-zinc-950/60 p-3.5 flex items-center gap-3 transition">
                    <div className="w-10 h-10 rounded-lg bg-sky-500/15 text-sky-300 flex items-center justify-center shrink-0">
                      <Music className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white group-hover:underline">
                        Upload Audio File
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {audioFileName}
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                  </label>

                  {/* Cover Art Dropzone */}
                  <label className="group cursor-pointer rounded-xl border border-dashed border-white/15 hover:border-white/35 bg-zinc-950/60 p-3.5 flex items-center gap-3 transition">
                    <div className="w-10 h-10 rounded-lg bg-white p-0.5 shrink-0 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverArtUrl}
                        alt="Cover preview"
                        className="w-full h-full object-cover rounded-[5px]"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white group-hover:underline flex items-center gap-1">
                        <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
                        Upload Cover Art
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {coverArtName}
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                      Song Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Song Title"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                      Artist Name
                    </label>
                    <input
                      type="text"
                      value={artist}
                      onChange={(e) => setArtist(e.target.value)}
                      placeholder="Artist Name"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>
              </section>

              {/* Section 2: Braccato Lyrics Input & Parser */}
              <section className="rounded-2xl bg-zinc-900/70 border border-white/10 p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-300" />
                    2. Braccato Lyrics Engine
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-semibold text-zinc-200">
                      Detected: {parsedLyricsInfo.format}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                      {parsedLyricsInfo.lyrics.length} lines
                    </span>
                  </div>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Upload or paste <strong>TTML</strong>, <strong>LRC</strong> (line or word-synced),{" "}
                  <strong>SRT</strong>, <strong>QRC</strong>, or <strong>Plain lyrics</strong> (auto-timed word-by-word across your audio).
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Upload Lyrics File
                    <input
                      type="file"
                      accept=".lrc,.ttml,.xml,.srt,.qrc,.txt,text/plain"
                      onChange={handleLyricsFileUpload}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleAutoFetchLyrics}
                    disabled={fetchingLyrics}
                    className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-200 text-xs font-medium transition inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {fetchingLyrics ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    Auto-Fetch Synced Lyrics
                  </button>
                </div>

                {lyricsNotice && (
                  <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px] text-zinc-300">
                    {lyricsNotice}
                  </div>
                )}

                <BraccatoLyricsEditor
                  value={lyricsRaw}
                  onChange={(val) => {
                    setLyricsRaw(val);
                  }}
                  placeholder="Paste LRC, TTML, SRT, QRC, or plain lyrics here..."
                />
              </section>

              {/* Section 3: Background Templates (Cover Blur, Ocean Waves, Public Website Search) */}
              <section className="rounded-2xl bg-zinc-900/70 border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Waves className="w-4 h-4 text-cyan-400" />
                    3. Background Templates
                  </h2>
                  <span className="text-[11px] text-zinc-400">Public Web & Cover Mesh</span>
                </div>

                {/* Curated Presets Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  {PUBLIC_TEMPLATES.map((tpl) => {
                    const isSelected = selectedTemplate.id === tpl.id && !discoveredTemplates.some((d) => d.videoUrl === selectedTemplate.videoUrl && selectedTemplate.id === "custom-url");
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplate(tpl)}
                        className={`group relative text-left rounded-xl p-3 border transition overflow-hidden ${
                          isSelected
                            ? "border-white bg-white/10 shadow"
                            : "border-white/10 bg-zinc-950/60 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                            style={{
                              background: `linear-gradient(135deg, ${tpl.fallbackColors[0]}, ${tpl.fallbackColors[1]})`,
                            }}
                          />
                          <span className="text-xs font-semibold text-white truncate">
                            {tpl.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 line-clamp-2 leading-snug">
                          {tpl.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Live Public Website Video Search (Wikimedia Commons Public Media) */}
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <label className="block text-xs font-semibold text-zinc-200">
                    Fetch Live Background Videos from Public Websites
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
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
                        placeholder="Search e.g. ocean waves, beach sunset, clouds, stars..."
                        className="w-full pl-8.5 pr-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSearchPublicTemplates()}
                      disabled={searchingTemplates}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition inline-flex items-center gap-1.5"
                    >
                      {searchingTemplates ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        "Fetch"
                      )}
                    </button>
                  </div>

                  {/* Quick topic chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {["ocean waves", "sunset beach", "northern lights", "clouds timelapse", "raindrops"].map(
                      (chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => {
                            setPublicSearchQuery(chip);
                            handleSearchPublicTemplates(chip);
                          }}
                          className="px-2.5 py-1 rounded-full bg-zinc-950 hover:bg-white/10 border border-white/10 text-[11px] text-zinc-300 transition"
                        >
                          {chip}
                        </button>
                      )
                    )}
                  </div>

                  {discoveredTemplates.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1 max-h-52 overflow-y-auto pr-1">
                      {discoveredTemplates.map((dt, idx) => {
                        const active = selectedTemplate.videoUrl === dt.videoUrl;
                        return (
                          <button
                            key={dt.key || `${dt.videoUrl}-${idx}`}
                            type="button"
                            onClick={() => setSelectedTemplate(dt)}
                            className={`text-left rounded-xl p-2 border transition flex items-center gap-2.5 ${
                              active
                                ? "border-cyan-400 bg-cyan-500/10"
                                : "border-white/10 bg-zinc-950/80 hover:border-white/25"
                            }`}
                          >
                            {dt.posterUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={dt.posterUrl}
                                alt={dt.name}
                                className="w-12 h-9 rounded object-cover shrink-0 bg-zinc-800"
                              />
                            ) : (
                              <div className="w-12 h-9 rounded bg-zinc-800 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-white truncate">
                                {dt.name}
                              </p>
                              <p className="text-[10px] text-zinc-400 truncate">
                                {dt.sourceLabel}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Custom direct MP4 / WebM URL input */}
                  <div className="pt-2">
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Or paste any direct public MP4 / WebM background URL:
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={customVideoUrlInput}
                        onChange={(e) => setCustomVideoUrlInput(e.target.value)}
                        placeholder="https://.../ocean-waves.webm"
                        className="flex-1 px-3 py-1.5 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!customVideoUrlInput.trim()) return;
                          setSelectedTemplate({
                            id: "custom-url",
                            name: "Custom Public Video",
                            subtitle: customVideoUrlInput.trim(),
                            sourceLabel: "Direct Public URL",
                            videoUrl: customVideoUrlInput.trim(),
                            fallbackColors: dominantColors,
                            overlayTint: "rgba(10, 14, 22, 0.42)",
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition"
                      >
                        Apply URL
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 4: Format Layout & Braccato Theme */}
              <section className="rounded-2xl bg-zinc-900/70 border border-white/10 p-5 space-y-4">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-400" />
                  4. Video Layout & Braccato Styling
                </h2>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-2">
                    Frame Composition
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "split-cover", label: "Split Cover (Classic)" },
                        { id: "minimal-card", label: "Header + Scroll" },
                        { id: "centered-stage", label: "Cinema Stage" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLayoutStyle(opt.id)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition ${
                          layoutStyle === opt.id
                            ? "bg-white text-zinc-950 border-white"
                            : "bg-zinc-950/70 text-zinc-300 border-white/10 hover:border-white/25"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-2 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    Braccato Typography & Blur Theme
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {LYRIC_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setLyricThemeId(th.id)}
                        className={`text-left p-2.5 rounded-xl border transition ${
                          lyricThemeId === th.id
                            ? "border-white bg-white/10"
                            : "border-white/10 bg-zinc-950/60 hover:border-white/25"
                        }`}
                      >
                        <p className="text-xs font-semibold text-white">{th.name}</p>
                        <p className="text-[10px] text-zinc-400 line-clamp-2 mt-0.5">
                          {th.description}
                        </p>
                      </button>
                    ))}
                  </div>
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
