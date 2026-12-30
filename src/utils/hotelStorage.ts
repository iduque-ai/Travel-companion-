import { BigScreenPayload } from '../components/BigScreenCardModal';
import { CountryProfile } from '../data/countries';

export interface HotelCardData {
  id?: string;
  name: string;
  address: string;
  localAddress?: string;
  city: string;
  phone?: string;
  notes?: string;
  lat?: number;
  lng?: number;
  mapsUrl?: string;
  rating?: number;
  updatedAt: number;
}

interface HotelStoreV2 {
  activeId: string | null;
  hotels: HotelCardData[];
}

const LEGACY_STORAGE_KEY = 'vietnam_travel_hotel_card_v1';
const EVENT_NAME = 'travel-hotel-card-changed';

function legacyStorageKeyFor(countryCode: string = 'VN'): string {
  const clean = countryCode.trim().toUpperCase();
  return clean === 'VN' ? LEGACY_STORAGE_KEY : `travel_companion_hotel_${clean}_v1`;
}

function listStorageKeyFor(countryCode: string = 'VN'): string {
  const clean = countryCode.trim().toUpperCase();
  return `travel_companion_hotels_v2_${clean}`;
}

function createHotelId(): string {
  return `hotel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeHotel(raw: any): HotelCardData | null {
  if (!raw || typeof raw.name !== 'string' || !raw.name.trim() || typeof raw.address !== 'string' || !raw.address.trim()) {
    return null;
  }
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : createHotelId(),
    name: raw.name.trim(),
    address: raw.address.trim(),
    localAddress: typeof raw.localAddress === 'string' && raw.localAddress.trim() ? raw.localAddress.trim() : undefined,
    city: typeof raw.city === 'string' ? raw.city.trim() : '',
    phone: typeof raw.phone === 'string' && raw.phone.trim() ? raw.phone.trim() : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    lat: typeof raw.lat === 'number' && Number.isFinite(raw.lat) ? raw.lat : undefined,
    lng: typeof raw.lng === 'number' && Number.isFinite(raw.lng) ? raw.lng : undefined,
    mapsUrl: typeof raw.mapsUrl === 'string' && raw.mapsUrl.trim() ? raw.mapsUrl.trim() : undefined,
    rating: typeof raw.rating === 'number' && Number.isFinite(raw.rating) ? raw.rating : undefined,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

function readStore(countryCode: string = 'VN'): HotelStoreV2 {
  try {
    const rawV2 = localStorage.getItem(listStorageKeyFor(countryCode));
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      const hotels: HotelCardData[] = Array.isArray(parsed?.hotels)
        ? parsed.hotels.map(normalizeHotel).filter((h: HotelCardData | null): h is HotelCardData => Boolean(h))
        : [];
      const activeId =
        typeof parsed?.activeId === 'string' && hotels.some((h: HotelCardData) => h.id === parsed.activeId)
          ? parsed.activeId
          : hotels[0]?.id || null;
      return { activeId, hotels };
    }

    // Transparent migration from v1 single-hotel key
    const rawV1 = localStorage.getItem(legacyStorageKeyFor(countryCode));
    if (rawV1) {
      const single = normalizeHotel(JSON.parse(rawV1));
      if (single) {
        const migrated: HotelStoreV2 = { activeId: single.id!, hotels: [single] };
        localStorage.setItem(listStorageKeyFor(countryCode), JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return { activeId: null, hotels: [] };
}

function writeStore(store: HotelStoreV2, countryCode: string = 'VN'): void {
  try {
    localStorage.setItem(listStorageKeyFor(countryCode), JSON.stringify(store));
    const active = store.hotels.find((h) => h.id === store.activeId) || store.hotels[0] || null;
    if (active) {
      localStorage.setItem(legacyStorageKeyFor(countryCode), JSON.stringify(active));
    } else {
      localStorage.removeItem(legacyStorageKeyFor(countryCode));
    }
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { countryCode, saved: active, hotels: store.hotels } }));
  } catch {
    // ignore storage errors
  }
}

export function getSavedHotels(countryCode: string = 'VN'): { hotels: HotelCardData[]; activeId: string | null } {
  return readStore(countryCode);
}

export function getSavedHotelCard(countryCode: string = 'VN'): HotelCardData | null {
  const store = readStore(countryCode);
  if (store.hotels.length === 0) return null;
  return store.hotels.find((h) => h.id === store.activeId) || store.hotels[0] || null;
}

export function saveHotelCard(
  data: Omit<HotelCardData, 'updatedAt'>,
  countryCode: string = 'VN'
): HotelCardData {
  const store = readStore(countryCode);
  const id = data.id && data.id.trim() ? data.id.trim() : createHotelId();

  const saved: HotelCardData = {
    id,
    name: data.name.trim(),
    address: data.address.trim(),
    localAddress: data.localAddress?.trim() || undefined,
    city: data.city.trim(),
    phone: data.phone?.trim() || undefined,
    notes: data.notes?.trim() || undefined,
    lat: typeof data.lat === 'number' && Number.isFinite(data.lat) ? data.lat : undefined,
    lng: typeof data.lng === 'number' && Number.isFinite(data.lng) ? data.lng : undefined,
    mapsUrl: data.mapsUrl?.trim() || undefined,
    rating: typeof data.rating === 'number' && Number.isFinite(data.rating) ? data.rating : undefined,
    updatedAt: Date.now(),
  };

  const existingIdx = store.hotels.findIndex((h) => h.id === id);
  const nextHotels =
    existingIdx >= 0
      ? store.hotels.map((h, idx) => (idx === existingIdx ? saved : h))
      : [saved, ...store.hotels];

  writeStore({ activeId: saved.id!, hotels: nextHotels }, countryCode);
  return saved;
}

export function setActiveHotelCard(hotelId: string, countryCode: string = 'VN'): HotelCardData | null {
  const store = readStore(countryCode);
  const target = store.hotels.find((h) => h.id === hotelId) || null;
  if (!target) return null;
  writeStore({ activeId: target.id!, hotels: store.hotels }, countryCode);
  return target;
}

export function deleteHotelCard(hotelId: string, countryCode: string = 'VN'): HotelCardData | null {
  const store = readStore(countryCode);
  const nextHotels = store.hotels.filter((h) => h.id !== hotelId);
  const nextActiveId =
    store.activeId === hotelId ? nextHotels[0]?.id || null : store.activeId;
  writeStore({ activeId: nextActiveId, hotels: nextHotels }, countryCode);
  return nextHotels.find((h) => h.id === nextActiveId) || null;
}

export function clearHotelCard(countryCode: string = 'VN'): void {
  const active = getSavedHotelCard(countryCode);
  if (active?.id) {
    deleteHotelCard(active.id, countryCode);
  } else {
    writeStore({ activeId: null, hotels: [] }, countryCode);
  }
}

export function subscribeHotelCard(
  cb: (hotel: HotelCardData | null) => void,
  countryCode: string = 'VN'
): () => void {
  const handler = () => cb(getSavedHotelCard(countryCode));
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}

export function buildHotelBigScreenPayload(
  hotel: HotelCardData,
  country?: CountryProfile
): BigScreenPayload {
  const fullAddress = hotel.city && !hotel.address.toLowerCase().includes(hotel.city.toLowerCase())
    ? `${hotel.address}, ${hotel.city}`
    : hotel.address;

  const extraParts: string[] = [];
  if (hotel.localAddress && hotel.localAddress !== hotel.address) {
    extraParts.push(hotel.localAddress);
  }
  if (hotel.phone) extraParts.push(`Tel: ${hotel.phone}`);
  if (hotel.notes) extraParts.push(hotel.notes);

  const localPrompt =
    country?.language.taxiPromptLocal || 'Làm ơn đưa tôi về khách sạn này';
  const phoneticPrompt =
    country?.language.taxiPromptPhonetic || 'Lam on dua toi ve khach san nay';

  // If we have a local-script address (e.g. Japanese Kanji), display it prominently right under the hotel name!
  const primarySecondary =
    hotel.localAddress && hotel.localAddress !== hotel.address
      ? hotel.localAddress
      : fullAddress;

  const noteText =
    hotel.localAddress && hotel.localAddress !== hotel.address
      ? [fullAddress, hotel.phone ? `Tel: ${hotel.phone}` : '', hotel.notes || ''].filter(Boolean).join(' · ')
      : extraParts.length > 0
      ? extraParts.join(' · ')
      : 'Muestra esta dirección al taxista o pulsa «Girar 180°»';

  return {
    kind: 'phrase',
    kicker: `${localPrompt} · Llévame a mi hotel`,
    primaryText: hotel.name,
    secondaryText: primarySecondary,
    phonetic: hotel.phone ? `Tel. hotel: ${hotel.phone}` : phoneticPrompt,
    note: noteText,
    speakText: `${localPrompt}: ${hotel.name}, ${primarySecondary}`,
  };
}
