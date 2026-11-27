import { NextResponse } from "next/server";
import { PUBLIC_TEMPLATES } from "@/lib/templates";

/**
 * Discovers live background video templates from public websites (Wikimedia Commons MediaWiki API)
 * for any search query (e.g., "ocean waves", "sunset beach", "aurora", "rain", "clouds", "nebula"),
 * returning CORS-friendly, direct WebM/MP4 streams with thumbnails and license metadata.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim();

  if (!query) {
    return NextResponse.json({ templates: PUBLIC_TEMPLATES, source: "curated" });
  }

  try {
    const apiUrl = new URL("https://commons.wikimedia.org/w/api.php");
    apiUrl.searchParams.set("action", "query");
    apiUrl.searchParams.set("generator", "search");
    apiUrl.searchParams.set("gsrsearch", `filetype:video ${query}`);
    apiUrl.searchParams.set("gsrnamespace", "6"); // File:
    apiUrl.searchParams.set("gsrlimit", "8");
    apiUrl.searchParams.set("prop", "imageinfo");
    apiUrl.searchParams.set("iiprop", "url|size|mime|extmetadata");
    apiUrl.searchParams.set("iiurlwidth", "1280");
    apiUrl.searchParams.set("format", "json");
    apiUrl.searchParams.set("origin", "*");

    const res = await fetch(apiUrl.toString(), {
      headers: {
        "User-Agent": "LyricaBraccatoStudio/1.0 (https://github.com/jedijak14/Lyrica)",
      },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new Error(`Commons status ${res.status}`);
    }

    const data = await res.json();
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];

    const discovered = (pages as Array<Record<string, unknown>>)
      .map((page, idx) => {
        const infoArr = page.imageinfo as Array<Record<string, unknown>> | undefined;
        const info = infoArr?.[0];
        if (!info || typeof info.url !== "string") return null;
        const mime = String(info.mime || "");
        if (!mime.includes("webm") && !mime.includes("mp4") && !mime.includes("ogg")) {
          return null;
        }
        const rawTitle = String(page.title || "")
          .replace(/^File:/i, "")
          .replace(/\.(webm|ogv|ogg|mp4)$/i, "")
          .replace(/_/g, " ");

        const ext = (info.extmetadata || {}) as Record<string, { value?: string }>;
        const license = ext.LicenseShortName?.value || "Wikimedia Public Media";

        return {
          id: "custom-url" as const,
          key: `commons-${page.pageid || idx}`,
          name: rawTitle.slice(0, 48),
          subtitle: `${ Number(info.width || 1920) }×${ Number(info.height || 1080) } · Fetched live from Wikimedia Commons`,
          sourceLabel: `Wikimedia Commons (${license})`,
          sourceUrl: String(info.descriptionurl || info.url),
          videoUrl: String(info.url),
          posterUrl: typeof info.thumburl === "string" ? info.thumburl : undefined,
          fallbackColors: ["#0d3550", "#165c7d", "#081c2b", "#298fa6"] as [
            string,
            string,
            string,
            string,
          ],
          overlayTint: "rgba(8, 16, 26, 0.45)",
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      templates: discovered.length > 0 ? discovered : PUBLIC_TEMPLATES,
      source: discovered.length > 0 ? "wikimedia-live" : "curated-fallback",
    });
  } catch {
    // Graceful fallback filtering curated public templates if outbound public search isn't reachable
    const lower = query.toLowerCase();
    const filtered = PUBLIC_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(lower) ||
        t.subtitle.toLowerCase().includes(lower)
    );
    return NextResponse.json({
      templates: filtered.length > 0 ? filtered : PUBLIC_TEMPLATES,
      source: "curated-fallback",
    });
  }
}
