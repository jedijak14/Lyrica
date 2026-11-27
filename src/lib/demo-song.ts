// Demo song data: clean line-synced LRC + warm stereo WAV audio generator
// so users can immediately preview smooth wave scrolling or upload their own audio, lyrics, & cover art.

export const DEMO_TRACK_META = {
  title: "Quiet Tide",
  artist: "North Coast",
  durationSec: 32,
};

// Standard line-synced LRC for silky-smooth line-by-line wave scroll out of the box
export const DEMO_SYNCED_LYRICS = `[ti:Quiet Tide]
[ar:North Coast]
[00:00.50] Morning light settles across the bay
[00:04.40] Silver water moving slow against the stone
[00:08.60] Every distant wave returns in time
[00:12.60] Carrying the hush we used to know
[00:16.50] Hold the horizon steady in your hands
[00:20.40] Let the salt air clear what went unsaid
[00:24.30] Even when the tide pulls far from shore
[00:28.10] It finds its way back home again`;

/**
 * Generates an understated minimalist coastal photograph-style album cover data URL.
 */
export function createDemoCoverDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
    <defs>
      <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#c9cfd4"/>
        <stop offset="54%" stop-color="#dfe2e4"/>
        <stop offset="56%" stop-color="#7c8b95"/>
        <stop offset="100%" stop-color="#2c3740"/>
      </linearGradient>
      <radialGradient id="haze" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#f5f2eb" stop-opacity="0.72"/>
        <stop offset="70%" stop-color="#d5d8da" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#2c3740" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="water" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#697985"/>
        <stop offset="35%" stop-color="#475662"/>
        <stop offset="100%" stop-color="#1e262d"/>
      </linearGradient>
    </defs>
    <rect width="800" height="800" fill="url(#sky)"/>
    <rect width="800" height="500" fill="url(#haze)"/>
    <rect y="444" width="800" height="356" fill="url(#water)"/>
    <g stroke="#e8ecef" stroke-opacity="0.28" fill="none">
      <line x1="0" y1="456" x2="800" y2="456" stroke-width="1.5"/>
      <line x1="80" y1="478" x2="720" y2="478" stroke-width="1.2"/>
      <line x1="140" y1="508" x2="660" y2="508" stroke-width="1"/>
      <line x1="40" y1="548" x2="760" y2="548" stroke-width="1.4"/>
      <line x1="190" y1="598" x2="610" y2="598" stroke-width="1"/>
    </g>
    <text x="64" y="96" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, sans-serif" font-size="18" font-weight="600" letter-spacing="4" fill="#2c3740" opacity="0.82">NORTH COAST</text>
    <text x="64" y="736" font-family="-apple-system, BlinkMacSystemFont, Helvetica Neue, sans-serif" font-size="28" font-weight="500" letter-spacing="0.5" fill="#f4f3ef" opacity="0.9">Quiet Tide</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Synthesizes a warm 32-second WAV audio blob in the browser so the preview
 * plays immediately before the user uploads their own MP3/WAV.
 */
export function synthesizeDemoWavBlob(durationSec = 32): Blob {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, numSamples * 2, true);

  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [196.0, 246.94, 293.66, 392.0],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
  ];

  const arpScale = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / 4) % chords.length;
    const chord = chords[chordIdx];
    const chordLocalT = t % 4;

    const padEnv =
      Math.min(1, chordLocalT / 0.35) *
      Math.min(1, (4 - chordLocalT) / 0.45) *
      Math.min(1, t / 0.5) *
      Math.min(1, (durationSec - t) / 1.2);

    let pad = 0;
    for (let c = 0; c < chord.length; c++) {
      const freq = chord[c];
      pad += Math.sin(2 * Math.PI * freq * t) * 0.12;
      pad += Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.06;
    }

    const beatIdx = Math.floor(t * 2);
    const beatLocal = (t * 2) % 1;
    const arpFreq = arpScale[beatIdx % arpScale.length];
    const pluckEnv = Math.exp(-beatLocal * 5.2) * Math.min(1, beatLocal / 0.015);
    const pluck =
      (Math.sin(2 * Math.PI * arpFreq * t) * 0.65 +
        Math.sin(4 * Math.PI * arpFreq * t) * 0.22) *
      pluckEnv *
      0.15;

    const pulseLocal = t % 1;
    const kickEnv = Math.exp(-pulseLocal * 12);
    const kick = Math.sin(2 * Math.PI * (65 - pulseLocal * 22) * pulseLocal) * kickEnv * 0.12;

    const sample = Math.max(-0.95, Math.min(0.95, pad * padEnv + pluck * padEnv + kick * padEnv));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}
