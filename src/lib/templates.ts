import type { BackgroundTemplate, LyricThemeId } from "./types";

export const PUBLIC_TEMPLATES: BackgroundTemplate[] = [
  {
    id: "cover-mesh",
    name: "Cover Art Ambient Mesh",
    subtitle: "Dynamic Apple Music-style fluid blur extracted from your cover art",
    sourceLabel: "Cover Art Palette Engine",
    fallbackColors: ["#5f5548", "#3e372e", "#877c6c", "#24201b"],
    overlayTint: "rgba(18, 16, 14, 0.28)",
  },
  {
    id: "ocean-waves",
    name: "Ocean Waves",
    subtitle: "Gentle turquoise & deep blue ocean waves rolling onto shore",
    sourceLabel: "Wikimedia Commons (CC BY-SA 4.0)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Waves_of_the_sea_(Video).webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d6/Waves_of_the_sea_%28Video%29.webm/Waves_of_the_sea_%28Video%29.webm.1080p.vp9.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Waves_of_the_sea_%28Video%29.webm/1280px-Waves_of_the_sea_%28Video%29.webm.jpg",
    fallbackColors: ["#0b3b59", "#146b8c", "#072033", "#2b9eb3"],
    overlayTint: "rgba(6, 22, 36, 0.42)",
  },
  {
    id: "pacific-sunset",
    name: "Pacific Ocean Sunset (4K)",
    subtitle: "Golden hour waves washing across Ocean Shores at dusk",
    sourceLabel: "Wikimedia Commons · 4K UHD (CC BY 3.0)",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:2022-08-06,_Pacific_Ocean_sunset_(Ocean_Shores,_Washington),_01.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/35/2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm/2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm.1080p.vp9.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm/1280px-2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm.jpg",
    fallbackColors: ["#7a3e26", "#c97a40", "#2c1d27", "#4f3341"],
    overlayTint: "rgba(24, 14, 12, 0.42)",
  },
  {
    id: "aurora-borealis",
    name: "Northern Lights Aurora",
    subtitle: "Lapland emerald & violet aurora curtains across starry skies",
    sourceLabel: "Wikimedia Commons Featured Media (CC BY 3.0)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Aurora_borealis_timelapse.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/d/df/Aurora_borealis_timelapse.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/Aurora_borealis_timelapse.webm/1280px-Aurora_borealis_timelapse.webm.jpg",
    fallbackColors: ["#0a2e2c", "#196e5b", "#141833", "#38b28b"],
    overlayTint: "rgba(6, 14, 22, 0.46)",
  },
  {
    id: "rainy-night",
    name: "Midnight Rain & Bokeh",
    subtitle: "Atmospheric rain streaks over warm streetlights at night",
    sourceLabel: "Wikimedia Commons (CC BY-SA 4.0)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Rainy_Night.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/85/Rainy_Night.webm/Rainy_Night.webm.1080p.vp9.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Rainy_Night.webm/1280px-Rainy_Night.webm.jpg",
    fallbackColors: ["#171d2b", "#2f3e59", "#0c0f17", "#61493b"],
    overlayTint: "rgba(10, 12, 18, 0.50)",
  },
  {
    id: "celestial-cosmos",
    name: "Deep Space Nebula (4K)",
    subtitle: "Hubble flight into star cluster Westerlund 2",
    sourceLabel: "NASA / ESA Hubble · 4K UHD",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Celestial_Fireworks-_Into_Star_Cluster_Westerlund_2.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4e/Celestial_Fireworks-_Into_Star_Cluster_Westerlund_2.webm/Celestial_Fireworks-_Into_Star_Cluster_Westerlund_2.webm.1080p.vp9.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Celestial_Fireworks-_Into_Star_Cluster_Westerlund_2.webm/1280px-Celestial_Fireworks-_Into_Star_Cluster_Westerlund_2.webm.jpg",
    fallbackColors: ["#1a102b", "#4a245e", "#090712", "#8f4f6e"],
    overlayTint: "rgba(8, 6, 16, 0.48)",
  },
];

export interface LyricThemeOption {
  id: LyricThemeId;
  name: string;
  description: string;
  braccatoCss: string;
}

export const LYRIC_THEMES: LyricThemeOption[] = [
  {
    id: "apple-editorial",
    name: "Editorial Blur (Signature)",
    description: "Crisp white active lyrics with soft progressive depth-of-field blur on surrounding lines",
    braccatoCss: `
/* blyrics-target-scroll-pos-ratio = 0.36; */
/* blyrics-early-scroll-consider-s = 0.54; */
/* blyrics-line-scroll-duration = 700ms; */

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --blyrics-font-size: clamp(1.45rem, 2.55vw, 2.45rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.28;
  --blyrics-padding: 0.9rem;
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.30);
  --blyrics-glow-color: rgba(255, 255, 255, 0.48);
  --blyrics-scale: 0.97;
  --blyrics-active-scale: 1;
}

/* Progressive depth-of-field blur matching Apple Music / Better Lyrics */
.blyrics--line:not(:is(.blyrics--active, .blyrics--animating)) {
  filter: blur(1.4px);
  opacity: 0.78;
  transition: filter 0.42s ease, opacity 0.42s ease;
}

.blyrics--line:is(.blyrics--active, .blyrics--animating) {
  filter: blur(0px);
  opacity: 1;
}

.blyrics--line:has(+ .blyrics--line + .blyrics--line:is(.blyrics--active, .blyrics--animating)),
.blyrics--line:has(+ .blyrics--line:is(.blyrics--active, .blyrics--animating)) {
  filter: blur(3.6px);
  opacity: 0.42;
}

.blyrics--line:is(.blyrics--active, .blyrics--animating) + .blyrics--line:not(:is(.blyrics--active, .blyrics--animating)) {
  filter: blur(0.6px);
  opacity: 0.88;
}

.blyrics--line:is(.blyrics--active, .blyrics--animating) + .blyrics--line + .blyrics--line:not(:is(.blyrics--active, .blyrics--animating)) {
  filter: blur(1.3px);
  opacity: 0.72;
}

.blyrics--line:is(.blyrics--active, .blyrics--animating) + .blyrics--line + .blyrics--line + .blyrics--line:not(:is(.blyrics--active, .blyrics--animating)) {
  filter: blur(2.4px);
  opacity: 0.56;
}

.blyrics--line:is(.blyrics--active, .blyrics--animating) + .blyrics--line + .blyrics--line + .blyrics--line + .blyrics--line:not(:is(.blyrics--active, .blyrics--animating)) {
  filter: blur(4px);
  opacity: 0.36;
}

.blyrics-user-scrolling .blyrics--line {
  filter: none !important;
  opacity: 0.92 !important;
}
`,
  },
  {
    id: "sustain-blur",
    name: "Sustain Wave",
    description: "Gentle per-letter wave crest with smooth focus falloff",
    braccatoCss: `
/* blyrics-target-scroll-pos-ratio = 0.42; */
/* blyrics-letter-wave = true; */

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), system-ui, sans-serif;
  --blyrics-font-size: clamp(1.5rem, 2.7vw, 2.6rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.3;
  --blyrics-padding: 1rem;
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.24);
  --blyrics-glow-color: rgba(255, 248, 230, 0.6);
  --blyrics-letter-wave-transform: translateY(-0.075em);
  --blyrics-letter-wave-settle: translateY(-0.025em);
  --blyrics-letter-wave-duration: 0.85s;
}
`,
  },
  {
    id: "neon-glow",
    name: "Luminous Halo",
    description: "Vibrant syllable karaoke sweep with atmospheric word bloom",
    braccatoCss: `
/* blyrics-target-scroll-pos-ratio = 0.4; */
/* blyrics-long-word-threshold = 650; */

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), system-ui, sans-serif;
  --blyrics-font-size: clamp(1.55rem, 2.8vw, 2.7rem);
  --blyrics-font-weight: 800;
  --blyrics-line-height: 1.28;
  --blyrics-padding: 1rem;
  --blyrics-lyric-active-color: #f8fafc;
  --blyrics-lyric-inactive-color: rgba(226, 232, 240, 0.22);
  --blyrics-glow-color: rgba(125, 211, 252, 0.85);
  --blyrics-highlight-glow-radius-from: 1.15rem;
}
`,
  },
  {
    id: "stage-cinema",
    name: "Cinema Spotlight",
    description: "High-contrast centered vocal spotlight for dramatic widescreen exports",
    braccatoCss: `
/* blyrics-target-scroll-pos-ratio = 0.45; */

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), system-ui, sans-serif;
  --blyrics-font-size: clamp(1.65rem, 3vw, 2.85rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.32;
  --blyrics-padding: 1.1rem;
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.18);
  --blyrics-glow-color: rgba(255, 255, 255, 0.65);
}
`,
  },
];
