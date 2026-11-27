import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "lyrica — synchronized lyric video render tool",
  description:
    "Upload audio, lyrics, and cover art to render word-by-word synchronized lyric videos with Braccato from 480p to 4K.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f7f5f2] text-[#1c1917]">
        {children}
      </body>
    </html>
  );
}
