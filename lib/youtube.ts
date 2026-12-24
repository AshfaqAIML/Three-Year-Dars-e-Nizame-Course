export interface ParsedYouTubeEmbed {
  kind: "video" | "playlist";
  embedUrl: string;
  watchUrl: string;
  videoId: string | null;
  playlistId: string | null;
  startSeconds: number | null;
}

const VALID_VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;
const VALID_PLAYLIST_ID = /^[a-zA-Z0-9_-]{10,64}$/;

const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

function parseStartSeconds(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  // Handle formats like "1h2m30s", "12m10s", "90s"
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!match) return null;

  const hours = Number(match[1] ?? "0");
  const minutes = Number(match[2] ?? "0");
  const seconds = Number(match[3] ?? "0");
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : null;
}

/**
 * Parses YouTube watch, playlist, short, live, youtu.be, or embed URLs into
 * a privacy-enhanced `https://www.youtube-nocookie.com/embed/...` URL.
 * Returns null for non-YouTube or malformed URLs so iframes never load untrusted origins.
 */
export function parseYouTubeEmbedUrl(
  rawUrl: string | null | undefined
): ParsedYouTubeEmbed | null {
  if (!rawUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) return null;

  const segments = parsed.pathname.split("/").filter(Boolean);
  let videoId: string | null = null;
  let playlistId: string | null = null;

  const listParam = parsed.searchParams.get("list")?.trim() ?? null;
  if (listParam && VALID_PLAYLIST_ID.test(listParam)) {
    playlistId = listParam;
  }

  if (host === "youtu.be" || host === "www.youtu.be") {
    const candidate = segments[0]?.trim() ?? "";
    if (VALID_VIDEO_ID.test(candidate)) {
      videoId = candidate;
    }
  } else if (segments[0] === "watch") {
    const vParam = parsed.searchParams.get("v")?.trim() ?? "";
    if (VALID_VIDEO_ID.test(vParam)) {
      videoId = vParam;
    }
  } else if (
    segments[0] === "embed" &&
    segments[1] === "videoseries" &&
    playlistId
  ) {
    // Playlist-only embed URL
  } else if (
    (segments[0] === "embed" ||
      segments[0] === "shorts" ||
      segments[0] === "live") &&
    segments[1]
  ) {
    const candidate = segments[1].trim();
    if (VALID_VIDEO_ID.test(candidate)) {
      videoId = candidate;
    }
  }

  const startSeconds =
    parseStartSeconds(parsed.searchParams.get("t")) ??
    parseStartSeconds(parsed.searchParams.get("start"));

  if (videoId) {
    const query = new URLSearchParams({ rel: "0", modestbranding: "1" });
    if (playlistId) query.set("list", playlistId);
    if (startSeconds !== null) query.set("start", String(startSeconds));

    return {
      kind: "video",
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${query.toString()}`,
      watchUrl: parsed.toString(),
      videoId,
      playlistId,
      startSeconds,
    };
  }

  if (playlistId) {
    const query = new URLSearchParams({
      list: playlistId,
      rel: "0",
      modestbranding: "1",
    });

    return {
      kind: "playlist",
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?${query.toString()}`,
      watchUrl: parsed.toString(),
      videoId: null,
      playlistId,
      startSeconds: null,
    };
  }

  return null;
}
