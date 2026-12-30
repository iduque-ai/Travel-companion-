export interface CountryEditorialPhotos {
  converter?: string;
  trip?: string;
  tour?: string;
}

export interface WikimediaSummaryPayload {
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
  originalimage?: {
    source?: string;
    width?: number;
    height?: number;
  };
}

const DISALLOWED_IMAGE_PATTERNS = [
  /\.svg(?:$|\?)/i,
  /\.gif(?:$|\?)/i,
  /\bflag[_\-\s]/i,
  /flag_of_/i,
  /bandera/i,
  /coat[_\-\s]?of[_\-\s]?arms/i,
  /escudo/i,
  /emblem/i,
  /blason/i,
  /seal_of/i,
  /orthographic/i,
  /locator/i,
  /location[_\-\s]?map/i,
  /relief[_\-\s]?map/i,
  /mapa[_\-\s]/i,
  /map_of_/i,
  /logo/i,
  /icon/i,
  /symbol/i,
  /blank_map/i,
  /administrative_divisions/i,
];

/**
 * Verifies a URL strictly belongs to upload.wikimedia.org over HTTPS
 * to prevent SSRF when proxying Wikimedia editorial photography.
 */
export function isAllowedWikimediaUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'upload.wikimedia.org') return false;
    if (!parsed.pathname.startsWith('/wikipedia/')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Filters out vector flags, coats of arms, maps, and icons so only
 * real photographic scenes are used as travel banner covers.
 */
export function isAcceptableScenicPhotoUrl(url: string): boolean {
  if (!isAllowedWikimediaUrl(url)) return false;
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    // keep raw url
  }
  if (!/\.(?:jpe?g|webp|png)(?:$|\?)/i.test(decoded)) {
    return false;
  }
  for (const pattern of DISALLOWED_IMAGE_PATTERNS) {
    if (pattern.test(decoded)) return false;
  }
  return true;
}

/**
 * Scales Wikimedia thumbnail URLs cleanly to a crisp editorial width
 * without downloading huge multi-megabyte originals.
 */
export function normalizeWikimediaPhotoUrl(url: string, targetWidth = 1280): string {
  if (!isAllowedWikimediaUrl(url)) return url;
  if (/\/\d+px-[^/]+$/i.test(url)) {
    return url.replace(/\/(\d+)px-([^/]+)$/i, `/${targetWidth}px-$2`);
  }
  return url;
}

/**
 * Selects the best scenic photograph from a Wikipedia REST summary response.
 * Rejects flags, maps, and extreme vertical portraits.
 */
export function selectWikimediaSummaryPhoto(
  summary: WikimediaSummaryPayload | null | undefined,
  targetWidth = 1280
): string | null {
  if (!summary || typeof summary !== 'object') return null;

  const candidates = [summary.thumbnail, summary.originalimage].filter(
    (item): item is NonNullable<WikimediaSummaryPayload['thumbnail']> =>
      Boolean(item && typeof item.source === 'string' && item.source.length > 0)
  );

  for (const candidate of candidates) {
    const src = candidate.source!;
    if (!isAcceptableScenicPhotoUrl(src)) continue;

    // Reject extreme vertical portraits or tiny thumbnails
    if (candidate.width && candidate.height) {
      const ratio = candidate.width / candidate.height;
      if (ratio < 0.85) continue;
      if (candidate.width < 220) continue;
    }

    return normalizeWikimediaPhotoUrl(src, targetWidth);
  }

  return null;
}

/**
 * Merges static bundled photos with dynamically fetched photos.
 * Bundled static photos always take priority; missing slots gracefully reuse
 * another photo from the SAME country so no country ever borrows another's imagery.
 */
export function mergeCountryPhotoSlots(
  staticSlots?: CountryEditorialPhotos | null,
  dynamicSlots?: CountryEditorialPhotos | null
): CountryEditorialPhotos {
  const rawConverter = staticSlots?.converter || dynamicSlots?.converter;
  const rawTrip = staticSlots?.trip || dynamicSlots?.trip;
  const rawTour = staticSlots?.tour || dynamicSlots?.tour;

  const anyAvailable = rawConverter || rawTrip || rawTour;
  if (!anyAvailable) return {};

  return {
    converter: rawConverter || rawTrip || rawTour,
    trip: rawTrip || rawConverter || rawTour,
    tour: rawTour || rawTrip || rawConverter,
  };
}
