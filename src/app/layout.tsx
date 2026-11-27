import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lyrica — Braccato Lyric Video Generator (480p–4K)",
  description:
    "Upload audio, lyrics, and cover art to generate synchronized word-by-word Braccato lyric videos up to 4K Ultra HD with Ocean Waves and public background templates.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased dark">
      <body className="min-h-full flex flex-col bg-[#09090b] text-zinc-100">
        {children}
      </body>
    </html>
  );
}
