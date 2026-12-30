const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type SharedExpenseCategory = 'food' | 'transport' | 'shopping' | 'tickets' | 'other';

export interface CountrySnapshotInput {
  hotelName?: string;
  hotelAddress?: string;
  hotelLocalAddress?: string;
  hotelCity?: string;
  hotelLat?: number;
  hotelLng?: number;
  allergyIds?: string[];
  checklistDoneIds?: string[];
  customChecklistLabels?: string[];
  favoriteRestaurantIds?: string[];
}

export interface SharedExpenseInput {
  label: string;
  category: SharedExpenseCategory;
  amountLocal: number;
  amountHome: number;
  currencyCode: string;
}

export interface SharedStopInput {
  dayNumber: number;
  title: string;
  notes?: string;
  timeSlot?: string;
  isVisited?: boolean;
}

export function generateInviteCode(countryCode: string, randomSource?: () => number): string {
  const prefix = (countryCode || 'TR')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3) || 'TR';
  const rand = randomSource || Math.random;
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(rand() * INVITE_ALPHABET.length) % INVITE_ALPHABET.length;
    suffix += INVITE_ALPHABET[idx];
  }
  return `${prefix}-${suffix}`;
}

export function normalizeInviteCode(raw: string): string | null {
  const cleaned = (raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{4,32}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function sanitizeStringArray(arr: unknown, maxLen: number, maxItemLen = 120): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxItemLen);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxLen) break;
  }
  return out;
}

/**
 * Produces a strictly whitelisted Firestore CountrySnapshot payload matching firestore.rules.
 */
export function buildCountrySnapshotPayload(
  uid: string,
  countryCode: string,
  input: CountrySnapshotInput
): Record<string, unknown> {
  const cleanCode = (countryCode || 'VN').trim().toUpperCase().slice(0, 8);
  const payload: Record<string, unknown> = {
    countryCode: cleanCode,
    ownerId: uid.trim().slice(0, 128),
  };

  if (typeof input.hotelName === 'string' && input.hotelName.trim()) {
    payload.hotelName = input.hotelName.trim().slice(0, 160);
  }
  if (typeof input.hotelAddress === 'string' && input.hotelAddress.trim()) {
    payload.hotelAddress = input.hotelAddress.trim().slice(0, 300);
  }
  if (typeof input.hotelLocalAddress === 'string' && input.hotelLocalAddress.trim()) {
    payload.hotelLocalAddress = input.hotelLocalAddress.trim().slice(0, 300);
  }
  if (typeof input.hotelCity === 'string' && input.hotelCity.trim()) {
    payload.hotelCity = input.hotelCity.trim().slice(0, 100);
  }
  if (
    typeof input.hotelLat === 'number' &&
    Number.isFinite(input.hotelLat) &&
    input.hotelLat >= -90 &&
    input.hotelLat <= 90
  ) {
    payload.hotelLat = input.hotelLat;
  }
  if (
    typeof input.hotelLng === 'number' &&
    Number.isFinite(input.hotelLng) &&
    input.hotelLng >= -180 &&
    input.hotelLng <= 180
  ) {
    payload.hotelLng = input.hotelLng;
  }

  payload.allergyIds = sanitizeStringArray(input.allergyIds, 30, 40);
  payload.checklistDoneIds = sanitizeStringArray(input.checklistDoneIds, 60, 80);
  payload.customChecklistLabels = sanitizeStringArray(input.customChecklistLabels, 40, 120);
  payload.favoriteRestaurantIds = sanitizeStringArray(input.favoriteRestaurantIds, 60, 120);

  return payload;
}

const VALID_EXPENSE_CATEGORIES = new Set<SharedExpenseCategory>([
  'food',
  'transport',
  'shopping',
  'tickets',
  'other',
]);

export function buildSharedExpensePayload(
  paidByUid: string,
  paidByName: string,
  input: SharedExpenseInput
): Record<string, unknown> {
  const label = input.label.trim().slice(0, 120);
  if (!label) {
    throw new Error('Escribe un concepto para el gasto.');
  }
  const category: SharedExpenseCategory = VALID_EXPENSE_CATEGORIES.has(input.category)
    ? input.category
    : 'other';
  const amountLocal = Math.max(0, Math.min(1000000000, Number(input.amountLocal) || 0));
  const amountHome = Math.max(0, Math.min(1000000, Number(input.amountHome) || 0));
  const currencyCode = (input.currencyCode || 'EUR').trim().toUpperCase().slice(0, 8);
  const cleanName = (paidByName || 'Viajero').trim().slice(0, 120) || 'Viajero';

  return {
    label,
    category,
    amountLocal: Math.round(amountLocal * 100) / 100,
    amountHome: Math.round(amountHome * 100) / 100,
    currencyCode: currencyCode.length >= 2 ? currencyCode : 'EUR',
    paidByUid: paidByUid.trim().slice(0, 128),
    paidByName: cleanName,
  };
}

export function buildSharedStopPayload(
  addedByUid: string,
  input: SharedStopInput
): Record<string, unknown> {
  const title = input.title.trim().slice(0, 160);
  if (!title) {
    throw new Error('Escribe el nombre de la parada o plan.');
  }
  const dayNumber = Math.max(1, Math.min(60, Math.round(Number(input.dayNumber) || 1)));
  const payload: Record<string, unknown> = {
    dayNumber,
    title,
    isVisited: Boolean(input.isVisited),
    addedByUid: addedByUid.trim().slice(0, 128),
  };
  if (typeof input.notes === 'string' && input.notes.trim()) {
    payload.notes = input.notes.trim().slice(0, 400);
  }
  if (typeof input.timeSlot === 'string' && input.timeSlot.trim()) {
    payload.timeSlot = input.timeSlot.trim().slice(0, 40);
  }
  return payload;
}

export function mapLocalCategoryToShared(category: string): SharedExpenseCategory {
  if (category === 'food' || category === 'transport' || category === 'shopping' || category === 'tickets') {
    return category;
  }
  return 'other';
}
