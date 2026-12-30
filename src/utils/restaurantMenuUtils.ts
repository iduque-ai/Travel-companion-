import type { RestaurantMenuItem } from '../types';

export type MenuCategory = RestaurantMenuItem['category'];

const ZERO_DECIMAL_CURRENCIES = new Set([
  'VND',
  'JPY',
  'KRW',
  'IDR',
  'CLP',
  'COP',
  'HUF',
  'ISK',
  'PYG',
  'TWD',
]);

/**
 * Parses a raw price value (number or string like "¥1,200", "60k", "12,50 €", "850-1000")
 * into a clean numeric amount in the restaurant's local currency.
 */
export function parseMenuPrice(raw: unknown, currencyCode: string = 'EUR'): number {
  const code = String(currencyCode || 'EUR').trim().toUpperCase();
  const isVnd = code === 'VND';
  const isZeroDecimal = ZERO_DECIMAL_CURRENCIES.has(code);

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return 0;
    if (isVnd && raw > 0 && raw < 500) {
      return Math.round(raw * 1000);
    }
    return isZeroDecimal ? Math.round(raw) : Math.round(raw * 100) / 100;
  }

  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  // Handle ranges like "900 - 1200" or "12€–15€" by taking the first clear price
  const rangePart = trimmed.split(/[-–—~]/)[0]?.trim() || trimmed;

  // Handle explicit "k" suffix (e.g., "60k", "55.5k")
  const kMatch = rangePart.match(/(\d+(?:[.,]\d+)?)\s*k\b/i);
  if (kMatch) {
    const val = parseFloat(kMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      return Math.round(val * 1000);
    }
  }

  // Strip currency letters & symbols, keep digits, commas, dots
  const numericOnly = rangePart.replace(/[^\d.,]/g, '');
  if (!numericOnly) return 0;

  let parsed = 0;

  // Case 1: Both comma and dot present (e.g., "1,250.50" or "1.250,50")
  if (numericOnly.includes(',') && numericOnly.includes('.')) {
    const lastComma = numericOnly.lastIndexOf(',');
    const lastDot = numericOnly.lastIndexOf('.');
    if (lastComma > lastDot) {
      // European format: 1.250,50
      parsed = parseFloat(numericOnly.replace(/\./g, '').replace(',', '.'));
    } else {
      // US format: 1,250.50
      parsed = parseFloat(numericOnly.replace(/,/g, ''));
    }
  } else if (numericOnly.includes(',')) {
    const parts = numericOnly.split(',');
    const lastLen = parts[parts.length - 1].length;
    if (parts.length > 2 || (lastLen === 3 && (isZeroDecimal || parts[0].length >= 1))) {
      // Thousands separator: "1,200" or "120,000"
      parsed = parseFloat(numericOnly.replace(/,/g, ''));
    } else {
      // Decimal separator: "12,50"
      parsed = parseFloat(numericOnly.replace(',', '.'));
    }
  } else if (numericOnly.includes('.')) {
    const parts = numericOnly.split('.');
    const lastLen = parts[parts.length - 1].length;
    if (parts.length > 2 || (lastLen === 3 && isZeroDecimal)) {
      // Thousands separator in zero-decimal currency: "60.000" or "1.200"
      parsed = parseFloat(numericOnly.replace(/\./g, ''));
    } else {
      parsed = parseFloat(numericOnly);
    }
  } else {
    parsed = parseFloat(numericOnly);
  }

  if (!Number.isFinite(parsed) || parsed < 0) return 0;

  // Vietnamese shorthand like "65" meaning 65,000 VND
  if (isVnd && parsed > 0 && parsed < 500) {
    return Math.round(parsed * 1000);
  }

  return isZeroDecimal ? Math.round(parsed) : Math.round(parsed * 100) / 100;
}

/**
 * Normalizes arbitrary category labels from LLM / OCR responses into the 4 standard categories.
 */
export function normalizeMenuCategory(raw: unknown): MenuCategory {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s.includes('bebida') ||
    s.includes('drink') ||
    s.includes('café') ||
    s.includes('cafe') ||
    s.includes('tea') ||
    s.includes('té') ||
    s.includes('beer') ||
    s.includes('cerveza') ||
    s.includes('vino') ||
    s.includes('wine') ||
    s.includes('sake') ||
    s.includes('cocktail')
  ) {
    return 'Bebidas & Cafés';
  }
  if (
    s.includes('postre') ||
    s.includes('dessert') ||
    s.includes('dulce') ||
    s.includes('sweet') ||
    s.includes('extra') ||
    s.includes('topping') ||
    s.includes('helado')
  ) {
    return 'Postres & Extras';
  }
  if (
    s.includes('entrante') ||
    s.includes('starter') ||
    s.includes('appetizer') ||
    s.includes('tapa') ||
    s.includes('side') ||
    s.includes('fritura') ||
    s.includes('gyoza') ||
    s.includes('ensalada') ||
    s.includes('salad') ||
    s.includes('snack')
  ) {
    return 'Entrantes & Frituras';
  }
  return 'Platos Principales';
}

function normalizeKey(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g, ' ')
    .trim();
}

export interface RawExtractedMenuItem {
  id?: string;
  nameLocal?: string;
  nameVi?: string;
  name?: string;
  nameEs?: string;
  phonetic?: string;
  description?: string;
  notes?: string;
  priceLocal?: number | string;
  priceVnd?: number | string;
  price?: number | string;
  category?: string;
  dietary?: string[];
  isSignature?: boolean;
}

/**
 * Cleans, validates, deduplicates, and sorts menu items returned from Gemini grounding or photo OCR.
 */
export function normalizeExtractedMenuItems(
  rawItems: RawExtractedMenuItem[],
  currencyCode: string = 'EUR',
  idPrefix: string = 'dish'
): RestaurantMenuItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];

  const seen = new Set<string>();
  const normalized: RestaurantMenuItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;

    const localName = String(item.nameLocal || item.nameVi || item.name || '').trim();
    const esName = String(item.nameEs || '').trim();

    if (!localName && !esName) continue;
    const primaryLocal = localName || esName;
    const primaryEs = esName || localName;

    // Filter out obvious placeholder junk
    if (
      primaryLocal.length < 2 ||
      /^dish\s*\d*$/i.test(primaryLocal) ||
      /^original local dish/i.test(primaryLocal)
    ) {
      continue;
    }

    const dedupeKey = normalizeKey(primaryLocal) || normalizeKey(primaryEs);
    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const priceVal = parseMenuPrice(
      item.priceLocal ?? item.priceVnd ?? item.price ?? 0,
      currencyCode
    );

    const description = String(item.description || item.notes || '').trim();
    const dietary = Array.isArray(item.dietary)
      ? item.dietary
          .map((d) => String(d || '').trim())
          .filter((d) => d.length > 0 && d.length <= 28)
          .slice(0, 3)
      : undefined;

    normalized.push({
      id: item.id || `${idPrefix}-${normalized.length + 1}-${dedupeKey.slice(0, 14).replace(/\s+/g, '-')}`,
      nameVi: primaryLocal,
      nameEs: primaryEs,
      phonetic: item.phonetic ? String(item.phonetic).trim() : undefined,
      description,
      priceVnd: priceVal,
      category: normalizeMenuCategory(item.category),
      dietary: dietary && dietary.length > 0 ? dietary : undefined,
      isSignature: Boolean(item.isSignature),
    });

    if (normalized.length >= 24) break;
  }

  // Sort signature dishes first while keeping original order within each group
  return normalized.sort((a, b) => Number(Boolean(b.isSignature)) - Number(Boolean(a.isSignature)));
}

/**
 * Merges newly extracted (e.g. OCR photo) menu items into the current menu list,
 * putting newly scanned items at the top and avoiding duplicates.
 */
export function mergeMenuItems(
  existing: RestaurantMenuItem[],
  incoming: RestaurantMenuItem[]
): RestaurantMenuItem[] {
  if (!incoming.length) return existing;
  const seen = new Set<string>();
  const result: RestaurantMenuItem[] = [];

  for (const item of [...incoming, ...existing]) {
    const key = normalizeKey(item.nameVi || item.nameEs);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

const NON_RESTAURANT_NAME_PATTERNS = [
  /\bcooking\s+class\b/i,
  /\bculinary\s+(class|school|workshop)\b/i,
  /\bmaking\s+class\b/i,
  /\bfood\s+tour\b/i,
  /\bwalking\s+tour\b/i,
  /\bclase\s+de\s+cocina\b/i,
  /\btaller\s+de\s+(cocina|sushi|ramen|pasta)\b/i,
  /\bsushi\s+making\b/i,
  /\bramen\s+making\b/i,
];

const EXCLUDED_PLACE_TYPES = new Set([
  'travel_agency',
  'tour_agency',
  'school',
  'cooking_school',
  'grocery_store',
  'supermarket',
  'convenience_store',
  'lodging',
  'hotel',
]);

const FOOD_PLACE_TYPES = new Set([
  'restaurant',
  'cafe',
  'coffee_shop',
  'bakery',
  'bar',
  'meal_takeaway',
  'meal_delivery',
  'fast_food_restaurant',
  'ramen_restaurant',
  'sushi_restaurant',
  'japanese_restaurant',
  'italian_restaurant',
  'spanish_restaurant',
  'mexican_restaurant',
  'thai_restaurant',
  'vietnamese_restaurant',
  'seafood_restaurant',
  'steak_house',
  'pizza_restaurant',
  'vegetarian_restaurant',
  'vegan_restaurant',
  'ice_cream_shop',
  'tea_house',
  'pub',
  'bistro',
  'diner',
  'brunch_restaurant',
]);

/**
 * Returns true if a Google Places result is actually a cooking class, tour, or non-dining business.
 */
export function isNonRestaurantVenue(name: string, types: string[] = []): boolean {
  const cleanName = String(name || '').trim();
  if (NON_RESTAURANT_NAME_PATTERNS.some((re) => re.test(cleanName))) {
    return true;
  }

  const normalizedTypes = types.map((t) => String(t).toLowerCase());
  const hasFoodType = normalizedTypes.some(
    (t) => FOOD_PLACE_TYPES.has(t) || t.endsWith('_restaurant')
  );
  const hasExcludedType = normalizedTypes.some((t) => EXCLUDED_PLACE_TYPES.has(t));

  if (hasExcludedType && !hasFoodType) {
    return true;
  }

  return false;
}

/**
 * Extracts a clean neighborhood/district label from a Google Maps formattedAddress,
 * stripping postal codes (e.g. "〒111-0032", "28014") and country names.
 */
export function extractCleanDistrict(
  formattedAddress: string,
  fallbackCity: string = '',
  countryName: string = ''
): string {
  const cleanFallback = fallbackCity.trim() || countryName.trim() || 'Centro';
  if (!formattedAddress || typeof formattedAddress !== 'string') {
    return cleanFallback;
  }

  const countryLower = countryName.trim().toLowerCase();
  const cityLower = fallbackCity.trim().toLowerCase();

  const parts = formattedAddress
    .split(',')
    .map((p) =>
      p
        .replace(/〒\s*\d{3}-?\d{4}/g, '')
        .replace(/\b\d{4,6}(-\d{3,4})?\b/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((p) => {
      if (!p || p.length < 2) return false;
      const lower = p.toLowerCase();
      if (countryLower && (lower === countryLower || lower === 'japan' || lower === 'japón' || lower === 'spain' || lower === 'españa')) {
        return false;
      }
      // Exclude pure street/building numbers like "1-chome-34-6" or "3F"
      if (/^[\d\s\-−chōmechomefFbB]+$/i.test(p)) return false;
      return true;
    });

  // Prefer a part that is not identical to the city name (e.g. "Asakusa", "Shinjuku", "Chueca")
  const neighborhood = parts.find((p) => {
    const lower = p.toLowerCase();
    return (
      (!cityLower || (lower !== cityLower && !lower.includes('tokyo') && !lower.includes('city'))) &&
      !/\d/.test(p) &&
      p.length <= 28
    );
  });

  if (neighborhood) return neighborhood;

  // Fallback to a clean ward/district part (even if it contains "City", strip " City")
  const ward = parts.find((p) => p.length >= 3 && p.length <= 32 && !/\d{2,}/.test(p));
  if (ward) return ward.replace(/\s+City$/i, '').trim() || cleanFallback;

  return cleanFallback;
}

export interface WaiterOrderLine {
  id: string;
  nameLocal: string;
  nameEs: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/**
 * Builds clean structured lines and totals for showing a selected order to the waiter.
 */
export function buildWaiterOrderSummary(
  items: RestaurantMenuItem[],
  quantities: Record<string, number>
): {
  lines: WaiterOrderLine[];
  totalItems: number;
  totalLocal: number;
  hasMissingPrices: boolean;
} {
  const lines: WaiterOrderLine[] = [];
  let totalItems = 0;
  let totalLocal = 0;
  let hasMissingPrices = false;

  for (const item of items) {
    const qty = quantities[item.id] || 0;
    if (qty <= 0) continue;
    const unitPrice = Number(item.priceVnd) || 0;
    if (unitPrice <= 0) hasMissingPrices = true;
    const lineTotal = unitPrice * qty;
    totalItems += qty;
    totalLocal += lineTotal;
    lines.push({
      id: item.id,
      nameLocal: item.nameVi,
      nameEs: item.nameEs,
      quantity: qty,
      unitPrice,
      lineTotal,
    });
  }

  return { lines, totalItems, totalLocal, hasMissingPrices };
}
