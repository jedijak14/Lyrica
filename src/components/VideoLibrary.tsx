"use client";

import React, { useEffect, useState } from "react";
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
      <div className="rounded-xl border border-[#1c1917]/12 bg-white p-10 text-center">
        <p className="text-sm font-medium text-[#1c1917]">No rendered videos yet</p>
        <p className="text-xs text-[#78716c] max-w-md mx-auto mt-1">
          Render any track from the workspace at 480p, 720p, 1080p, or 4K and it will appear here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {playingVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="relative w-full max-w-4xl rounded-xl bg-[#141414] border border-white/15 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 text-white">
              <div className="flex items-baseline gap-2.5">
                <span className="text-sm font-medium">
                  {playingVideo.meta.title} — {playingVideo.meta.artist}
                </span>
                <span className="text-xs font-mono text-white/55">
                  {playingVideo.meta.width}×{playingVideo.meta.height}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(playingVideo.url);
                  setPlayingVideo(null);
                }}
                className="text-xs text-white/70 hover:text-white px-2 py-1"
              >
                Close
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
            className="rounded-xl border border-[#1c1917]/12 bg-white overflow-hidden flex flex-col"
          >
            <div
              className="relative aspect-video p-5 flex items-center gap-4"
              style={{
                background: `linear-gradient(135deg, ${
                  v.dominantColors?.[0] || "#5a5146"
                }, ${v.dominantColors?.[1] || "#24201b"})`,
              }}
            >
              <div className="w-20 h-20 rounded-[6px] bg-white p-1 shadow-lg shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={v.coverArtDataUrl}
                  alt={v.title}
                  className="w-full h-full object-cover rounded-[3px]"
                />
              </div>
              <div className="min-w-0 flex-1 text-white">
                <p className="font-semibold text-sm leading-snug line-clamp-2">
                  {v.title}
                </p>
                <p className="text-white/70 text-xs truncate mt-0.5">{v.artist}</p>
                <p className="font-mono text-[11px] text-white/75 mt-2">
                  {v.resolution.toUpperCase()} · {v.lyricsFormat}
                </p>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs font-mono text-[#78716c]">
                <span>{formatDuration(v.durationSec)}</span>
                <span>
                  {v.width}×{v.height}
                  {v.fileSizeBytes ? ` · ${formatBytes(v.fileSizeBytes)}` : ""}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleWatch(v)}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-[#1c1917] text-white font-medium hover:bg-[#292524] transition"
                >
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(v)}
                  className="py-1.5 px-3 rounded-lg border border-[#1c1917]/15 text-[#1c1917] hover:bg-[#efece7] transition"
                >
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => onLoadPresetIntoStudio(v)}
                  className="py-1.5 px-2.5 rounded-lg border border-[#1c1917]/15 text-[#57534e] hover:text-[#1c1917] hover:bg-[#efece7] transition"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteVideo(v.id)}
                  className="py-1.5 px-2.5 rounded-lg text-[#78716c] hover:text-[#b91c1c] hover:bg-[#fef2f2] transition"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
