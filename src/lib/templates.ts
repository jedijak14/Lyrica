import type { BackgroundTemplate, LyricThemeId } from "./types";

export const PUBLIC_TEMPLATES: BackgroundTemplate[] = [
  {
    id: "cover-mesh",
    name: "Cover Art Blur",
    subtitle: "Ambient palette extracted from your cover art",
    sourceLabel: "Cover Art Palette",
    fallbackColors: ["#5f5548", "#3e372e", "#877c6c", "#24201b"],
    overlayTint: "rgba(18, 16, 14, 0.28)",
  },
  {
    id: "ocean-waves",
    name: "Ocean Waves",
    subtitle: "Gentle turquoise & deep blue waves rolling onto shore",
    sourceLabel: "Wikimedia Commons (CC BY-SA 4.0)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Waves_of_the_sea_(Video).webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/d/d6/Waves_of_the_sea_%28Video%29.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Waves_of_the_sea_%28Video%29.webm/1280px-Waves_of_the_sea_%28Video%29.webm.jpg",
    fallbackColors: ["#0b3b59", "#146b8c", "#072033", "#2b9eb3"],
    overlayTint: "rgba(6, 22, 36, 0.40)",
  },
  {
    id: "pacific-sunset",
    name: "Pacific Sunset Waves",
    subtitle: "Golden hour waves washing across Ocean Shores at dusk",
    sourceLabel: "Wikimedia Commons (CC BY 3.0)",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:2022-08-06,_Pacific_Ocean_sunset_(Ocean_Shores,_Washington),_01.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/3/35/2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm/1280px-2022-08-06%2C_Pacific_Ocean_sunset_%28Ocean_Shores%2C_Washington%29%2C_01.webm.jpg",
    fallbackColors: ["#7a3e26", "#c97a40", "#2c1d27", "#4f3341"],
    overlayTint: "rgba(24, 14, 12, 0.42)",
  },
  {
    id: "aurora-borealis",
    name: "Northern Lights",
    subtitle: "Lapland aurora curtains moving across night skies",
    sourceLabel: "Wikimedia Commons (CC BY 3.0)",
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
    name: "Midnight Rain",
    subtitle: "Rain streaks over warm evening city bokeh",
    sourceLabel: "Wikimedia Commons (CC BY-SA 4.0)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Rainy_Night.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/8/85/Rainy_Night.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Rainy_Night.webm/1280px-Rainy_Night.webm.jpg",
    fallbackColors: ["#171d2b", "#2f3e59", "#0c0f17", "#61493b"],
    overlayTint: "rgba(10, 12, 18, 0.50)",
  },
  {
    id: "celestial-cosmos",
    name: "Ocean Moon Glint",
    subtitle: "Earth horizon & ocean moon reflection from orbit",
    sourceLabel: "NASA Public Domain",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Ocean_Moon_Glint_and_City_Night_Lights_in_4K.webm",
    videoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/b/b9/Ocean_Moon_Glint_and_City_Night_Lights_in_4K.webm",
    posterUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Ocean_Moon_Glint_and_City_Night_Lights_in_4K.webm/1280px-Ocean_Moon_Glint_and_City_Night_Lights_in_4K.webm.jpg",
    fallbackColors: ["#121c2e", "#263f63", "#080d17", "#4f6d8f"],
    overlayTint: "rgba(8, 12, 20, 0.46)",
  },
];

export interface LyricThemeOption {
  id: LyricThemeId;
  name: string;
  description: string;
  braccatoCss: string;
}

const SMOOTH_WAVE_SCROLL_RULES = `
/* blyrics-target-scroll-pos-ratio = 0.38; */
/* blyrics-early-scroll-consider-s = 0.42; */
/* blyrics-line-synced-animation-delay = 0; */
/* blyrics-line-scroll-duration = calc(780ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 85ms); */
/* blyrics-line-scroll-above-duration = calc(720ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 65ms); */
/* blyrics-line-scroll-below-duration = calc(800ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 95ms); */
/* blyrics-line-scroll-timing-function = cubic-bezier(0.22, 1, 0.36, 1); */
`;

export const LYRIC_THEMES: LyricThemeOption[] = [
  {
    id: "apple-editorial",
    name: "Wave Scroll Blur",
    description: "Silky staggered wave scroll with soft depth-of-field blur",
    braccatoCss: `
${SMOOTH_WAVE_SCROLL_RULES}

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --blyrics-font-size: clamp(0.92rem, 2.25vw, 2.25rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.28;
  --blyrics-padding: clamp(0.38rem, 0.85vw, 0.72rem);
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.32);
  --blyrics-glow-color: rgba(255, 255, 255, 0.38);
  --blyrics-lyric-highlight-fade-in-duration: 0.45s;
  --blyrics-lyric-highlight-fade-out-duration: 0.55s;
  --blyrics-scale: 0.965;
  --blyrics-active-scale: 1;
  --blyrics-scale-transition-duration: 0.48s;
  --blyrics-line-enter-easing: cubic-bezier(0.22, 1, 0.36, 1);
  --blyrics-line-exit-easing: cubic-bezier(0.22, 1, 0.36, 1);
}

/* Progressive depth-of-field blur matching Image 2 */
.blyrics--line:not(.blyrics--active) {
  filter: blur(1.4px);
  opacity: 0.72;
  transition: filter 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.55s cubic-bezier(0.22, 1, 0.36, 1);
}

.blyrics--line.blyrics--active {
  filter: blur(0px);
  opacity: 1;
  transition: filter 0.45s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.blyrics--line:has(+ .blyrics--line.blyrics--active) {
  filter: blur(2.8px);
  opacity: 0.42;
}

.blyrics--line:has(+ .blyrics--line + .blyrics--line.blyrics--active),
.blyrics--line:has(+ .blyrics--line + .blyrics--line + .blyrics--line.blyrics--active) {
  filter: blur(4.2px);
  opacity: 0.26;
}

.blyrics--line.blyrics--active + .blyrics--line:not(.blyrics--active) {
  filter: blur(0.6px);
  opacity: 0.84;
}

.blyrics--line.blyrics--active + .blyrics--line + .blyrics--line:not(.blyrics--active) {
  filter: blur(1.5px);
  opacity: 0.66;
}

.blyrics--line.blyrics--active + .blyrics--line + .blyrics--line + .blyrics--line:not(.blyrics--active) {
  filter: blur(2.6px);
  opacity: 0.48;
}

.blyrics--line.blyrics--active + .blyrics--line + .blyrics--line + .blyrics--line + .blyrics--line:not(.blyrics--active) {
  filter: blur(3.8px);
  opacity: 0.32;
}
`,
  },
  {
    id: "sustain-blur",
    name: "Crisp Editorial",
    description: "Clean unblurred lines with gentle wave motion and smooth fade",
    braccatoCss: `
${SMOOTH_WAVE_SCROLL_RULES}

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), system-ui, sans-serif;
  --blyrics-font-size: clamp(0.92rem, 2.25vw, 2.25rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.3;
  --blyrics-padding: clamp(0.4rem, 0.85vw, 0.75rem);
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.28);
  --blyrics-glow-color: rgba(255, 248, 235, 0.35);
  --blyrics-lyric-highlight-fade-in-duration: 0.48s;
  --blyrics-lyric-highlight-fade-out-duration: 0.55s;
  --blyrics-scale: 0.97;
  --blyrics-active-scale: 1;
  --blyrics-scale-transition-duration: 0.5s;
}
`,
  },
  {
    id: "neon-glow",
    name: "Soft Bloom",
    description: "Subtle atmospheric halo on the active sung line",
    braccatoCss: `
${SMOOTH_WAVE_SCROLL_RULES}

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), system-ui, sans-serif;
  --blyrics-font-size: clamp(0.95rem, 2.35vw, 2.35rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.28;
  --blyrics-padding: clamp(0.42rem, 0.9vw, 0.78rem);
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.24);
  --blyrics-glow-color: rgba(186, 230, 253, 0.65);
  --blyrics-highlight-glow-radius-from: 0.95rem;
  --blyrics-lyric-highlight-fade-in-duration: 0.45s;
  --blyrics-scale: 0.965;
  --blyrics-active-scale: 1;
}

.blyrics--line:not(.blyrics--active) {
  filter: blur(1.2px);
  opacity: 0.68;
  transition: filter 0.5s ease, opacity 0.5s ease;
}

.blyrics--line.blyrics--active {
  filter: blur(0px);
  opacity: 1;
}
`,
  },
  {
    id: "stage-cinema",
    name: "High Contrast",
    description: "Bright vocal focus with deeply dimmed surrounding lines",
    braccatoCss: `
${SMOOTH_WAVE_SCROLL_RULES}

.blyrics-container {
  --blyrics-font-family: var(--font-geist-sans), system-ui, sans-serif;
  --blyrics-font-size: clamp(0.98rem, 2.45vw, 2.45rem);
  --blyrics-font-weight: 700;
  --blyrics-line-height: 1.3;
  --blyrics-padding: clamp(0.44rem, 0.95vw, 0.82rem);
  --blyrics-lyric-active-color: #ffffff;
  --blyrics-lyric-inactive-color: rgba(255, 255, 255, 0.16);
  --blyrics-glow-color: rgba(255, 255, 255, 0.45);
  --blyrics-lyric-highlight-fade-in-duration: 0.45s;
  --blyrics-scale: 0.96;
  --blyrics-active-scale: 1;
}
`,
  },
];
