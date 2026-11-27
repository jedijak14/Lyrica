"use client";

import React, { useEffect, useState } from "react";
import {
  Download,
  Film,
  Play,
  Trash2,
  Sparkles,
  Clock,
  MonitorPlay,
  X,
} from "lucide-react";
import type { SavedLyricVideo } from "@/lib/types";
import { loadVideoBlobFromVault } from "@/lib/client-vault";

interface VideoLibraryProps {
  videos: SavedLyricVideo[];
  onLoadPresetIntoStudio: (video: SavedLyricVideo) => void;
  onDeleteVideo: (videoId: string) => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VideoLibrary({
  videos,
  onLoadPresetIntoStudio,
  onDeleteVideo,
}: VideoLibraryProps) {
  const [playingVideo, setPlayingVideo] = useState<{
    meta: SavedLyricVideo;
    url: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (playingVideo?.url) {
        URL.revokeObjectURL(playingVideo.url);
      }
    };
  }, [playingVideo]);

  const handleWatch = async (video: SavedLyricVideo) => {
    const blob = await loadVideoBlobFromVault(video.id);
    if (!blob) {
      // Load project settings directly into live Braccato studio player
      onLoadPresetIntoStudio(video);
      return;
    }
    if (playingVideo?.url) URL.revokeObjectURL(playingVideo.url);
    const url = URL.createObjectURL(blob);
    setPlayingVideo({ meta: video, url });
  };

  const handleDownload = async (video: SavedLyricVideo) => {
    const blob = await loadVideoBlobFromVault(video.id);
    if (!blob) {
      onLoadPresetIntoStudio(video);
      return;
    }
    const url = URL.createObjectURL(blob);
    const ext = (video.mimeType || "").includes("mp4") ? "mp4" : "webm";
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(video.title || "lyric-video")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-${video.resolution}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  if (videos.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-10 text-center">
        <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-3.5">
          <Film className="w-6 h-6 text-zinc-400" />
        </div>
        <h3 className="text-base font-semibold text-white">
          No generated lyric videos yet
        </h3>
        <p className="text-xs text-zinc-400 max-w-md mx-auto mt-1.5">
          Upload your audio, lyrics, and cover art in the Studio above, pick any resolution from 360p to 4K Ultra HD, and click Generate Lyric Video to save it to your account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {playingVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-4xl rounded-2xl bg-zinc-950 border border-white/15 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div>
                <h4 className="text-sm font-bold text-white">
                  {playingVideo.meta.title} — {playingVideo.meta.artist}
                </h4>
                <p className="text-xs text-zinc-400">
                  {playingVideo.meta.resolution.toUpperCase()} ({playingVideo.meta.width}×
                  {playingVideo.meta.height}) · Braccato Synced Render
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(playingVideo.url);
                  setPlayingVideo(null);
                }}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              src={playingVideo.url}
              controls
              autoPlay
              className="w-full aspect-video bg-black"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {videos.map((v) => (
          <div
            key={v.id}
            className="group rounded-2xl border border-white/10 bg-zinc-900/65 hover:border-white/25 transition overflow-hidden flex flex-col"
          >
            {/* Card preview banner */}
            <div
              className="relative aspect-video overflow-hidden p-4 flex items-center gap-3.5"
              style={{
                background: `linear-gradient(135deg, ${v.dominantColors?.[0] || "#4e463b"}, ${
                  v.dominantColors?.[1] || "#23201b"
                })`,
              }}
            >
              <div className="w-20 h-20 rounded-lg bg-white p-1 shadow-xl shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={v.coverArtDataUrl}
                  alt={v.title}
                  className="w-full h-full object-cover rounded"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-white font-bold text-sm leading-snug line-clamp-2 drop-shadow">
                  {v.title}
                </p>
                <p className="text-white/70 text-xs truncate mt-0.5">{v.artist}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded-md bg-black/45 text-white text-[10px] font-bold uppercase tracking-wider">
                    {v.resolution.toUpperCase()}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/15 text-white/90 text-[10px] font-medium">
                    {v.lyricsFormat}
                  </span>
                </div>
              </div>
            </div>

            {/* Metadata & actions */}
            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDuration(v.durationSec)}
                </span>
                <span>
                  {v.width}×{v.height}
                  {v.fileSizeBytes ? ` · ${formatBytes(v.fileSizeBytes)}` : ""}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleWatch(v)}
                  className="flex-1 py-2 px-3 rounded-xl bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-200 transition inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Watch
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(v)}
                  className="py-2 px-3 rounded-xl bg-white/10 text-white font-medium text-xs hover:bg-white/15 transition inline-flex items-center justify-center gap-1.5"
                  title="Download video file"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onLoadPresetIntoStudio(v)}
                  className="py-2 px-3 rounded-xl bg-white/10 text-white font-medium text-xs hover:bg-white/15 transition inline-flex items-center justify-center gap-1.5"
                  title="Open in Studio"
                >
                  <MonitorPlay className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteVideo(v.id)}
                  className="py-2 px-2.5 rounded-xl bg-red-500/10 text-red-300 hover:bg-red-500/20 transition"
                  title="Delete from library"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
