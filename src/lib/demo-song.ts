// Demo song data: rich word-by-word synced LRC/TTML + WebAudio procedural track generator
// so users can immediately test & generate a lyric video or upload their own audio, lyrics, & cover art.

export const DEMO_TRACK_META = {
  title: "Into The Wild",
  artist: "Coastal Horizon",
  durationSec: 32,
};

// Word-by-word Enhanced LRC supported natively by @braccato/parsers LRCParser
export const DEMO_SYNCED_LYRICS = `[ti:Into The Wild]
[ar:Coastal Horizon]
[au:Lyrica Studio]
[00:00.40] <00:00.40>Days <00:01.05>roll <00:01.65>by <00:02.25>beneath <00:02.95>the <00:03.35>open <00:03.90>sky
[00:04.60] <00:04.60>I <00:04.95>know <00:05.35>it <00:05.70>sounds <00:06.30>impossible, <00:07.30>but <00:07.65>we're <00:08.05>livin' <00:08.45>in <00:08.70>a <00:08.95>miracle
[00:09.80] <00:09.80>The <00:10.15>more <00:10.55>you <00:10.90>look, <00:11.55>the <00:11.90>more <00:12.35>you <00:12.70>know <00:13.20>that <00:13.65>we <00:14.05>are <00:14.40>not <00:14.85>alone
[00:15.80] <00:15.80>When <00:16.25>you <00:16.60>see <00:17.05>love <00:17.65>leave <00:18.20>a <00:18.55>mark
[00:19.40] <00:19.40>Healing <00:20.25>broken <00:21.10>hearts
[00:22.20] <00:22.20>You <00:22.65>see <00:23.15>chains <00:23.85>fall <00:24.45>apart
[00:25.60] <00:25.60>You <00:26.00>see <00:26.45>hope <00:27.05>rise <00:27.65>from <00:28.10>the <00:28.45>dark
[00:29.30] <00:29.30>It's <00:29.65>so <00:30.05>much <00:30.50>more <00:31.00>than <00:31.40>ordinary`;

/**
 * Generates a warm, atmospheric cover art SVG data URL resembling the editorial cover card aesthetic.
 */
export function createDemoCoverDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ded8ce"/>
        <stop offset="52%" stop-color="#b9afa0"/>
        <stop offset="100%" stop-color="#7c705f"/>
      </linearGradient>
      <radialGradient id="sun" cx="68%" cy="38%" r="55%">
        <stop offset="0%" stop-color="#f7f3eb" stop-opacity="0.9"/>
        <stop offset="65%" stop-color="#cbbba4" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#574d40" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="hill" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#4b4237"/>
        <stop offset="100%" stop-color="#241f19"/>
      </linearGradient>
    </defs>
    <rect width="800" height="800" fill="url(#bg)"/>
    <rect width="800" height="800" fill="url(#sun)"/>
    <circle cx="540" cy="300" r="145" fill="#f4efe6" opacity="0.65"/>
    <path d="M0 560 Q210 470 430 535 T800 495 L800 800 L0 800 Z" fill="#6d6253" opacity="0.65"/>
    <path d="M0 620 Q280 545 520 610 T800 585 L800 800 L0 800 Z" fill="url(#hill)"/>
    <g stroke="#6c7d47" stroke-width="4" fill="none" opacity="0.85">
      <path d="M510 800 C530 690, 585 610, 645 520"/>
      <path d="M460 800 C485 720, 520 650, 565 590"/>
    </g>
    <g fill="#7d8f52" opacity="0.9">
      <ellipse cx="645" cy="520" rx="14" ry="7" transform="rotate(-32 645 520)"/>
      <ellipse cx="615" cy="560" rx="15" ry="7" transform="rotate(24 615 560)"/>
      <ellipse cx="590" cy="595" rx="14" ry="7" transform="rotate(-28 590 595)"/>
      <ellipse cx="565" cy="590" rx="13" ry="6" transform="rotate(30 565 590)"/>
      <ellipse cx="542" cy="635" rx="15" ry="7" transform="rotate(-22 542 635)"/>
    </g>
    <rect x="20" y="20" width="760" height="760" rx="10" fill="none" stroke="#ffffff" stroke-width="14" opacity="0.85"/>
    <text x="58" y="96" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="900" letter-spacing="1.5" fill="#3a352f">COASTAL</text>
    <text x="58" y="140" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="900" letter-spacing="1.5" fill="#3a352f">HORIZON</text>
    <text x="58" y="186" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="900" letter-spacing="1" fill="#ffffff">INTO THE</text>
    <text x="58" y="230" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="900" letter-spacing="1" fill="#ffffff">WILD</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Synthesizes a pleasant, warm 32-second stereo WAV audio blob in the browser so the studio
 * plays immediately out-of-the-box before the user uploads their own MP3/WAV.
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

  // Warm indie-pop chord progression: Cmaj7 -> G -> Am7 -> Fmaj7 (4s per chord)
  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [196.0, 246.94, 293.66, 392.0],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
  ];

  // Gentle arpeggio notes
  const arpScale = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / 4) % chords.length;
    const chord = chords[chordIdx];
    const chordLocalT = t % 4;

    // Smooth pad envelope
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

    // Gentle acoustic pluck every 0.5s
    const beatIdx = Math.floor(t * 2);
    const beatLocal = (t * 2) % 1;
    const arpFreq = arpScale[beatIdx % arpScale.length];
    const pluckEnv = Math.exp(-beatLocal * 5.2) * Math.min(1, beatLocal / 0.015);
    const pluck =
      (Math.sin(2 * Math.PI * arpFreq * t) * 0.65 +
        Math.sin(4 * Math.PI * arpFreq * t) * 0.22) *
      pluckEnv *
      0.16;

    // Soft sub pulse on beats
    const pulseLocal = t % 1;
    const kickEnv = Math.exp(-pulseLocal * 12);
    const kick = Math.sin(2 * Math.PI * (65 - pulseLocal * 22) * pulseLocal) * kickEnv * 0.14;

    const sample = Math.max(-0.95, Math.min(0.95, pad * padEnv + pluck * padEnv + kick * padEnv));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}
