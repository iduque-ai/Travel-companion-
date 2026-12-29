import { BigScreenPayload } from '../components/BigScreenCardModal';
import { CountryProfile } from '../data/countries';

export interface HotelCardData {
  name: string;
  address: string;
  city: string;
  phone?: string;
  notes?: string;
  updatedAt: number;
}

const LEGACY_STORAGE_KEY = 'vietnam_travel_hotel_card_v1';
const EVENT_NAME = 'travel-hotel-card-changed';

function storageKeyFor(countryCode: string = 'VN'): string {
  const clean = countryCode.trim().toUpperCase();
  return clean === 'VN' ? LEGACY_STORAGE_KEY : `travel_companion_hotel_${clean}_v1`;
}

export function getSavedHotelCard(countryCode: string = 'VN'): HotelCardData | null {
  try {
    const raw = localStorage.getItem(storageKeyFor(countryCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.name === 'string' &&
      parsed.name.trim() &&
      typeof parsed.address === 'string' &&
      parsed.address.trim()
    ) {
      return parsed as HotelCardData;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveHotelCard(
  data: Omit<HotelCardData, 'updatedAt'>,
  countryCode: string = 'VN'
): HotelCardData {
  const saved: HotelCardData = {
    name: data.name.trim(),
    address: data.address.trim(),
    city: data.city.trim(),
    phone: data.phone?.trim() || undefined,
    notes: data.notes?.trim() || undefined,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(storageKeyFor(countryCode), JSON.stringify(saved));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { countryCode, saved } }));
  } catch {
    // ignore storage errors
  }
  return saved;
}

export function clearHotelCard(countryCode: string = 'VN'): void {
  try {
    localStorage.removeItem(storageKeyFor(countryCode));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { countryCode, saved: null } }));
  } catch {
    // ignore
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
  const fullAddress = hotel.city
    ? `${hotel.address}, ${hotel.city}`
    : hotel.address;

  const extraParts: string[] = [];
  if (hotel.phone) extraParts.push(`Tel: ${hotel.phone}`);
  if (hotel.notes) extraParts.push(hotel.notes);

  const localPrompt =
    country?.language.taxiPromptLocal || 'Làm ơn đưa tôi về khách sạn này';
  const phoneticPrompt =
    country?.language.taxiPromptPhonetic || 'Lam on dua toi ve khach san nay';

  return {
    kind: 'phrase',
    kicker: `${localPrompt} · Llévame a mi hotel`,
    primaryText: hotel.name,
    secondaryText: fullAddress,
    phonetic: hotel.phone ? `Tel. hotel: ${hotel.phone}` : phoneticPrompt,
    note:
      extraParts.length > 0
        ? extraParts.join(' · ')
        : 'Muestra esta dirección al taxista o pulsa «Girar 180°»',
    speakText: `${localPrompt}: ${hotel.name}, ${fullAddress}`,
  };
}
