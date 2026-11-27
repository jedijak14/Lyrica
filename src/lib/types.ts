export type VideoResolution = "360p" | "480p" | "720p" | "1080p" | "1440p" | "4k";

export interface ResolutionSpec {
  id: VideoResolution;
  label: string;
  badge: string;
  width: number;
  height: number;
  bitrateBps: number;
  fps: number;
  description: string;
}

export const RESOLUTIONS: ResolutionSpec[] = [
  {
    id: "360p",
    label: "360p SD",
    badge: "SD",
    width: 640,
    height: 360,
    bitrateBps: 1_500_000,
    fps: 30,
    description: "640 × 360 · Fast lightweight preview",
  },
  {
    id: "480p",
    label: "480p SD",
    badge: "SD",
    width: 854,
    height: 480,
    bitrateBps: 2_800_000,
    fps: 30,
    description: "854 × 480 · Standard definition",
  },
  {
    id: "720p",
    label: "720p HD",
    badge: "HD",
    width: 1280,
    height: 720,
    bitrateBps: 6_000_000,
    fps: 30,
    description: "1280 × 720 · Crisp HD social share",
  },
  {
    id: "1080p",
    label: "1080p Full HD",
    badge: "FHD",
    width: 1920,
    height: 1080,
    bitrateBps: 12_000_000,
    fps: 60,
    description: "1920 × 1080 · Studio Full HD 60fps",
  },
  {
    id: "1440p",
    label: "1440p QHD",
    badge: "2K",
    width: 2560,
    height: 1440,
    bitrateBps: 20_000_000,
    fps: 60,
    description: "2560 × 1440 · Quad HD master",
  },
  {
    id: "4k",
    label: "4K Ultra HD",
    badge: "4K",
    width: 3840,
    height: 2160,
    bitrateBps: 35_000_000,
    fps: 60,
    description: "3840 × 2160 · Cinema 4K UHD",
  },
];

export type BackgroundTemplateId =
  | "cover-mesh"
  | "ocean-waves"
  | "pacific-sunset"
  | "aurora-borealis"
  | "rainy-night"
  | "celestial-cosmos"
  | "custom-url";

export interface BackgroundTemplate {
  id: BackgroundTemplateId;
  name: string;
  subtitle: string;
  sourceLabel: string;
  sourceUrl?: string;
  videoUrl?: string;
  posterUrl?: string;
  fallbackColors: [string, string, string, string];
  overlayTint: string;
}

export type LyricThemeId = "apple-editorial" | "sustain-blur" | "neon-glow" | "stage-cinema";

export type LayoutStyle = "split-cover" | "centered-stage" | "minimal-card";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface SavedLyricVideo {
  id: string;
  userId: string;
  title: string;
  artist: string;
  resolution: VideoResolution;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  templateId: BackgroundTemplateId;
  customVideoUrl?: string;
  lyricThemeId: LyricThemeId;
  layoutStyle: LayoutStyle;
  lyricsRaw: string;
  lyricsFormat: string;
  coverArtDataUrl: string;
  dominantColors: [string, string, string, string];
  createdAt: string;
  fileSizeBytes?: number;
  mimeType?: string;
  /** Local object URL / IndexedDB key reference when stored on client */
  localAssetKey?: string;
}
