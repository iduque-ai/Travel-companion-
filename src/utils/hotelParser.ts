export interface ParsedHotelPaste {
  name?: string;
  address?: string;
  city?: string;
  phone?: string;
  notes?: string;
  lat?: number;
  lng?: number;
  mapsUrl?: string;
  searchQueryHint?: string;
}

const PHONE_REGEX = /\+?\d[\d\s().-]{6,20}\d/;

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' ')).trim();
  } catch {
    return raw.replace(/\+/g, ' ').trim();
  }
}

/**
 * Extracts hotel details from a Google Maps URL, Booking/Airbnb confirmation text,
 * or multi-line address snippet pasted by the traveler.
 */
export function parseHotelPasteInput(
  rawInput: string,
  defaultCity: string = ''
): ParsedHotelPaste {
  const text = (rawInput || '').trim();
  if (!text) return {};

  const result: ParsedHotelPaste = {};

  // 1. Detect Google Maps URLs (full or short links)
  const urlMatch = text.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    const urlStr = urlMatch[0].replace(/[),.;]+$/, '');
    if (/google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(urlStr)) {
      result.mapsUrl = urlStr;

      // Extract @lat,lng from Google Maps path
      const atCoords = urlStr.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (atCoords) {
        const lat = parseFloat(atCoords[1]);
        const lng = parseFloat(atCoords[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          result.lat = lat;
          result.lng = lng;
        }
      }

      // Extract !3dLAT!4dLNG precise pin coordinates if present
      const pinCoords = urlStr.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
      if (pinCoords) {
        const lat = parseFloat(pinCoords[1]);
        const lng = parseFloat(pinCoords[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          result.lat = lat;
          result.lng = lng;
        }
      }

      // Extract place name from /maps/place/NAME/...
      const placeMatch = urlStr.match(/\/maps\/place\/([^/@?]+)/i);
      if (placeMatch && placeMatch[1]) {
        const decodedPlace = safeDecode(placeMatch[1]);
        if (decodedPlace && !/^-?\d+\.\d+,-?\d+\.\d+$/.test(decodedPlace)) {
          const parts = decodedPlace.split(',').map((p) => p.trim()).filter(Boolean);
          result.name = parts[0];
          if (parts.length > 1) {
            result.address = parts.slice(1).join(', ');
          }
          result.searchQueryHint = decodedPlace;
        }
      }

      // Extract query from ?q=... or ?query=...
      try {
        const parsedUrl = new URL(urlStr);
        const q = parsedUrl.searchParams.get('q') || parsedUrl.searchParams.get('query');
        if (q) {
          const cleanedQ = q.trim();
          const coordOnly = cleanedQ.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
          if (coordOnly) {
            result.lat = parseFloat(coordOnly[1]);
            result.lng = parseFloat(coordOnly[2]);
          } else if (!result.name) {
            const parts = cleanedQ.split(',').map((p) => p.trim()).filter(Boolean);
            result.name = parts[0];
            if (parts.length > 1) {
              result.address = parts.slice(1).join(', ');
            }
            result.searchQueryHint = cleanedQ;
          }
        }
      } catch {
        // ignore malformed URL
      }

      // If the text before/after the URL contains a hotel name (e.g. shared from Google Maps app:
      // "Hotel Gracery Shinjuku https://maps.app.goo.gl/...")
      const remainder = text.replace(urlMatch[0], '').replace(/^[\s·\-–|:]+|[\s·\-–|:]+$/g, '').trim();
      if (remainder && !result.name) {
        const remLines = remainder.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (remLines[0]) {
          result.name = remLines[0].slice(0, 90);
          result.searchQueryHint = remLines.slice(0, 2).join(' ');
        }
        if (remLines[1] && !result.address) {
          result.address = remLines[1];
        }
      }

      if (defaultCity && !result.city) {
        result.city = defaultCity;
      }
      return result;
    }
  }

  // 2. Parse structured booking confirmation or multi-line address text
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Labeled address (Spanish or English)
    const addrMatch = line.match(/^(?:direcci[oó]n|address|ubicaci[oó]n|location)\s*[:：\-]\s*(.+)$/i);
    if (addrMatch && addrMatch[1] && !result.address) {
      result.address = addrMatch[1].trim();
      continue;
    }

    // Labeled phone
    const phoneLabelMatch = line.match(/^(?:tel[eé]fono|tel|phone|recepci[oó]n|contacto)\s*[:：\-]\s*(.+)$/i);
    if (phoneLabelMatch && phoneLabelMatch[1] && !result.phone) {
      const m = phoneLabelMatch[1].match(PHONE_REGEX);
      result.phone = (m ? m[0] : phoneLabelMatch[1]).trim();
      continue;
    }

    // Labeled hotel name
    const nameLabelMatch = line.match(/^(?:hotel|alojamiento|property|stay|hostal|apartamento)\s*[:：\-]\s*(.+)$/i);
    if (nameLabelMatch && nameLabelMatch[1] && !result.name) {
      result.name = nameLabelMatch[1].trim();
      continue;
    }

    // Labeled check-in / confirmation / room notes
    const noteMatch = line.match(/^(?:check-?in|habitaci[oó]n|room|pin|c[oó]digo|referencia|reserva)\s*[:：\-]\s*(.+)$/i);
    if (noteMatch) {
      result.notes = result.notes ? `${result.notes} · ${line}` : line;
      continue;
    }

    // Standalone phone line
    if (!result.phone && /^\+?[\d\s().-]{8,20}$/.test(line)) {
      result.phone = line;
      continue;
    }
  }

  // Fallback assignment for unlabeled lines
  const unlabeled = lines.filter(
    (l) =>
      !/^(?:direcci[oó]n|address|ubicaci[oó]n|location|tel[eé]fono|tel|phone|recepci[oó]n|contacto|hotel|alojamiento|property|stay|check-?in|habitaci[oó]n|room|pin|c[oó]digo|referencia|reserva)\s*[:：\-]/i.test(
        l
      ) && !/^\+?[\d\s().-]{8,20}$/.test(l)
  );

  if (!result.name && unlabeled.length > 0) {
    if (unlabeled.length === 1 && unlabeled[0].includes(',')) {
      const parts = unlabeled[0].split(',').map((p) => p.trim()).filter(Boolean);
      result.name = parts[0];
      if (parts.length > 1 && !result.address) {
        result.address = parts.slice(1).join(', ');
      }
    } else {
      result.name = unlabeled[0];
    }
  }

  if (!result.address && unlabeled.length > 1) {
    result.address = unlabeled.slice(1, 3).join(', ');
  }

  // Inline phone extraction if not caught as its own line
  if (!result.phone) {
    const inlinePhone = text.match(/\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/);
    if (inlinePhone) {
      result.phone = inlinePhone[0].trim();
    }
  }

  if (!result.searchQueryHint) {
    result.searchQueryHint = [result.name, result.address].filter(Boolean).join(' ').slice(0, 120);
  }

  if (defaultCity && !result.city) {
    result.city = defaultCity;
  }

  return result;
}

export function buildHotelDirectionsUrl(
  hotel: { name: string; address: string; city?: string; lat?: number; lng?: number; mapsUrl?: string },
  allowGoogleMaps: boolean = true
): string {
  if (allowGoogleMaps) {
    if (typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && Number.isFinite(hotel.lat) && Number.isFinite(hotel.lng)) {
      return `https://www.google.com/maps/dir/?api=1&destination=${hotel.lat},${hotel.lng}`;
    }
    const q = encodeURIComponent([hotel.name, hotel.address, hotel.city].filter(Boolean).join(', '));
    return `https://www.google.com/maps/search/?api=1&query=${q}`;
  }

  if (typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && Number.isFinite(hotel.lat) && Number.isFinite(hotel.lng)) {
    return `https://www.openstreetmap.org/directions?to=${hotel.lat},${hotel.lng}#map=16/${hotel.lat}/${hotel.lng}`;
  }
  const q = encodeURIComponent([hotel.name, hotel.address, hotel.city].filter(Boolean).join(', '));
  return `https://www.openstreetmap.org/search?query=${q}`;
}
