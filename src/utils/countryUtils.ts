import {
  ALL_PREDEFINED_COUNTRIES,
  CountryProfile,
  DEFAULT_COUNTRY_CODE,
  GOOGLE_MAPS_PROHIBITED_COUNTRY_CODES,
} from '../data/countries';
import { CurrencyCode, ItineraryPlan } from '../types';

const COUNTRY_STORAGE_KEY = 'travel_companion_country_code_v1';
const CUSTOM_COUNTRIES_STORAGE_KEY = 'travel_companion_custom_countries_v1';

export function getSavedCustomCountries(): CountryProfile[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_COUNTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomCountry(profile: CountryProfile): CountryProfile[] {
  const existing = getSavedCustomCountries().filter((c) => c.code !== profile.code);
  const next = [profile, ...existing].slice(0, 12);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_COUNTRIES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }
  return next;
}

export function getAllAvailableCountries(): CountryProfile[] {
  const customs = getSavedCustomCountries();
  const seen = new Set(ALL_PREDEFINED_COUNTRIES.map((c) => c.code.toUpperCase()));
  const uniqueCustoms = customs.filter((c) => !seen.has(c.code.toUpperCase()));
  return [...uniqueCustoms, ...ALL_PREDEFINED_COUNTRIES];
}

export function getCountryByCode(code: string | null | undefined): CountryProfile {
  const all = getAllAvailableCountries();
  if (code) {
    const clean = code.trim().toUpperCase();
    const match = all.find((c) => c.code.toUpperCase() === clean);
    if (match) return match;
  }
  return (
    all.find((c) => c.code === DEFAULT_COUNTRY_CODE) || ALL_PREDEFINED_COUNTRIES[0]
  );
}

export function getSavedCountryCode(): string {
  if (typeof localStorage === 'undefined') return DEFAULT_COUNTRY_CODE;
  try {
    const saved = localStorage.getItem(COUNTRY_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().toUpperCase();
  } catch {
    // ignore
  }
  return DEFAULT_COUNTRY_CODE;
}

export function saveCountryCode(code: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(COUNTRY_STORAGE_KEY, code.trim().toUpperCase());
  } catch {
    // ignore
  }
}

export function normalizeSearchText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function filterCountries(
  countries: CountryProfile[],
  query: string,
  continent: string = 'Todos'
): CountryProfile[] {
  const q = normalizeSearchText(query);
  return countries.filter((c) => {
    const matchesContinent = continent === 'Todos' || c.continent === continent;
    if (!matchesContinent) return false;
    if (!q) return true;
    return (
      normalizeSearchText(c.nameEs).includes(q) ||
      normalizeSearchText(c.nativeName).includes(q) ||
      normalizeSearchText(c.capital).includes(q) ||
      normalizeSearchText(c.currency.code).includes(q) ||
      normalizeSearchText(c.currency.nameEs).includes(q) ||
      normalizeSearchText(c.language.nameEs).includes(q) ||
      c.cities.some((city) => normalizeSearchText(city.name).includes(q))
    );
  });
}

export function isGoogleMapsAllowedForCountry(country: Pick<CountryProfile, 'code' | 'googleMapsBlocked'>): boolean {
  if (country.googleMapsBlocked) return false;
  return !GOOGLE_MAPS_PROHIBITED_COUNTRY_CODES.has(country.code.toUpperCase());
}

/**
 * Calculates how many units of `targetCurrencyCode` equal 1 unit of `homeCurrencyCode`.
 * Uses USD-based rates map (`rates[code] = units per 1 USD`).
 */
export function calculateHomeToLocalRate(
  rates: Record<string, number>,
  homeCurrencyCode: CurrencyCode | string,
  localCurrencyCode: string,
  fallbackLocalPerUsd: number = 1
): number {
  const homePerUsd =
    rates[homeCurrencyCode] ||
    (homeCurrencyCode === 'USD' ? 1 : homeCurrencyCode === 'EUR' ? 0.9 : 1);
  const localPerUsd =
    rates[localCurrencyCode] ||
    (localCurrencyCode === 'USD' ? 1 : fallbackLocalPerUsd || 1);

  if (!homePerUsd || homePerUsd <= 0) return localPerUsd;
  return localPerUsd / homePerUsd;
}

/**
 * Formats a local currency amount cleanly for display.
 */
export function formatLocalCurrency(
  amount: number,
  country: Pick<CountryProfile, 'currency'>,
  options?: { compact?: boolean }
): string {
  const { symbol, useThousandsInput } = country.currency;
  if (!Number.isFinite(amount)) return `0 ${symbol}`;

  if (options?.compact && useThousandsInput && Math.abs(amount) >= 1000) {
    const k = Math.round(amount / 1000);
    return `${k.toLocaleString('es-ES')}k ${symbol}`;
  }

  const hasDecimals =
    !useThousandsInput &&
    country.currency.code !== 'JPY' &&
    country.currency.code !== 'KRW' &&
    country.currency.code !== 'CLP' &&
    country.currency.code !== 'ISK' &&
    Math.abs(amount) < 100 &&
    Math.abs(amount % 1) > 0.005;

  return `${amount.toLocaleString('es-ES', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })} ${symbol}`;
}

/**
 * Creates a custom CountryProfile when a traveler enters any destination country not in the predefined catalog.
 */
export function createCustomCountryProfile(input: {
  nameEs: string;
  capital?: string;
  currencyCode?: string;
  currencySymbol?: string;
  languageNameEs?: string;
  languageCode?: string;
}): CountryProfile {
  const cleanName = input.nameEs.trim();
  const slug = normalizeSearchText(cleanName)
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 6)
    .toUpperCase();
  const code = `X_${slug || 'DST'}`;
  const cleanCapital = (input.capital || cleanName).trim();
  const currCode = (input.currencyCode || 'USD').trim().toUpperCase().slice(0, 3);
  const currSym = (input.currencySymbol || currCode).trim();
  const langName = (input.languageNameEs || 'Inglés').trim();
  const langCode = (input.languageCode || 'en').trim().toLowerCase();

  return {
    code,
    nameEs: cleanName,
    nativeName: cleanName,
    flag: '🌍',
    continent: 'Europa',
    capital: cleanCapital,
    timeZone: 'UTC',
    utcOffsetLabel: 'Hora local',
    isCustom: true,
    currency: {
      code: currCode,
      nameEs: currCode,
      symbol: currSym,
      useThousandsInput: false,
      defaultDailyBudget: 100,
      fallbackRatePerUsd: 1,
      banknotes: [
        { value: 5, short: `5 ${currSym}`, full: `5 ${currSym}`, note: 'Cambio', band: '#0E5E4D' },
        { value: 10, short: `10 ${currSym}`, full: `10 ${currSym}`, note: 'Bajo', band: '#2563EB' },
        { value: 20, short: `20 ${currSym}`, full: `20 ${currSym}`, note: 'Medio', band: '#7C3AED' },
        { value: 50, short: `50 ${currSym}`, full: `50 ${currSym}`, note: 'Habitual', band: '#D97706' },
        { value: 100, short: `100 ${currSym}`, full: `100 ${currSym}`, note: 'Alto', band: '#DC2626' },
      ],
      streetPrices: [
        { label: 'Café / Bebida', amount: 4 },
        { label: 'Comida local', amount: 15 },
        { label: 'Transporte urbano', amount: 3 },
        { label: 'Cena restaurante', amount: 30 },
      ],
      bargainQuotes: [20, 50, 100],
    },
    language: {
      nameEs: langName,
      code: langCode,
      bcp47: langCode.includes('-') ? langCode : `${langCode}-${langCode.toUpperCase()}`,
      greeting: 'Hello',
      greetingPhonetic: 'Saludo local',
      taxiPromptLocal: `Please take me to this hotel (${cleanCapital})`,
      taxiPromptPhonetic: `Llévame a este hotel en ${cleanCapital}`,
      guideName: `Guía local de ${cleanName}`,
      rideAppName: 'Uber / Taxi',
    },
    emergency: {
      ambulance: '112',
      police: '112',
      fire: '112',
      embassyName: `Consulado de España en ${cleanName}`,
      embassyAddress: `Consulta la red consular oficial para ${cleanName}`,
      embassyPhone: '+34 91 394 89 00',
      consularEmergencyPhone: '+34 91 394 89 00',
      embassyUrl: 'https://www.exteriores.gob.es/es/EmbajadasConsulados/Paginas/index.aspx',
      phrases: [
        { local: 'I need urgent medical help!', phonetic: 'Ai nid er-yent me-di-kal jelp!', es: '¡Necesito ayuda médica urgente!' },
      ],
    },
    cities: [
      {
        id: `${code.toLowerCase()}-main`,
        name: cleanCapital,
        localName: cleanCapital,
        lat: 40.4168,
        lng: -3.7038,
        regionLabel: cleanName,
        description: `Planifica tu viaje personalizado en ${cleanName}.`,
        sampleLandmarks: [`Centro Histórico de ${cleanCapital}`, `Mercado local de ${cleanCapital}`],
      },
    ],
    starterPhrases: [
      { id: `${code}-1`, category: 'cortesia', spanish: 'Hola, muchas gracias', vietnamese: 'Hello, thank you very much', phonetic: 'Usa el traductor arriba para pasarlo a ' + langName, priority: true },
      { id: `${code}-2`, category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: 'How much is this?', phonetic: 'Traducible al instante en Modo Conversación', priority: true },
    ],
    starterDishes: [],
    starterPois: [],
    starterRestaurants: [],
  };
}

/**
 * Generates clean starter itinerary plans for any non-Vietnam country.
 */
export function buildDefaultItinerariesForCountry(country: CountryProfile): ItineraryPlan[] {
  const cities = country.cities.length > 0 ? country.cities : [
    { id: 'c1', name: country.capital, localName: country.capital, lat: 0, lng: 0, regionLabel: country.nameEs, description: '', sampleLandmarks: [] },
  ];

  const days = cities.slice(0, 4).map((city, idx) => {
    const cityPois = country.starterPois.filter((p) => p.city === city.name);
    const stops =
      cityPois.length > 0
        ? cityPois.slice(0, 3).map((poi, sIdx) => ({
            id: `${country.code.toLowerCase()}-d${idx + 1}-s${sIdx + 1}`,
            poiId: poi.id,
            customName: poi.nameEs,
            timeSlot: sIdx === 0 ? '09:30 Mañana' : sIdx === 1 ? '13:30 Mediodía' : '17:00 Tarde',
            ticketVnd: poi.ticketVnd,
            notes: poi.travelerTips,
            isVisited: false,
          }))
        : city.sampleLandmarks.slice(0, 2).map((lm, sIdx) => ({
            id: `${country.code.toLowerCase()}-d${idx + 1}-lm${sIdx + 1}`,
            customName: lm,
            timeSlot: sIdx === 0 ? '10:00 Mañana' : '16:00 Tarde',
            ticketVnd: 0,
            notes: `Explorar ${lm} en ${city.name}`,
            isVisited: false,
          }));

    return {
      id: `${country.code.toLowerCase()}-day-${idx + 1}`,
      dayNumber: idx + 1,
      destinationCity: city.name,
      title: `Día ${idx + 1}: ${city.name}`,
      notes: city.description,
      stops,
    };
  });

  return [
    {
      id: `plan-${country.code.toLowerCase()}-essential`,
      title: `Ruta Esencial por ${country.nameEs}`,
      description: `Itinerario base por ${cities.slice(0, 4).map((c) => c.name).join(', ')}. Personalízalo libremente.`,
      destinations: cities.slice(0, 4).map((c) => c.name),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      days,
    },
  ];
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function findNearestCityInCountry(
  country: Pick<CountryProfile, 'cities' | 'capital'>,
  lat: number,
  lng: number
): { cityName: string; distanceKm: number; isLikelyInsideCountry: boolean } {
  const cities = country.cities || [];
  if (cities.length === 0) {
    return { cityName: country.capital, distanceKm: 0, isLikelyInsideCountry: false };
  }
  let best = cities[0];
  let bestDist = haversineDistanceKm(lat, lng, best.lat, best.lng);
  for (let i = 1; i < cities.length; i++) {
    const d = haversineDistanceKm(lat, lng, cities[i].lat, cities[i].lng);
    if (d < bestDist) {
      bestDist = d;
      best = cities[i];
    }
  }
  return {
    cityName: best.name,
    distanceKm: bestDist,
    isLikelyInsideCountry: bestDist <= 900,
  };
}

/**
 * Deduplicates landmark/monument names using normalized substring matching so
 * e.g. "Cruce de Shibuya" is not added alongside "Cruce de Shibuya y Hachikō".
 */
export function dedupeLandmarkNames(primaryNames: string[], extraNames: string[]): string[] {
  const normalize = (s: string) =>
    normalizeSearchText(s)
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const accepted: string[] = [];
  const acceptedNorms: string[] = [];

  const tryAdd = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const norm = normalize(clean);
    if (!norm) return;
    const isDuplicate = acceptedNorms.some(
      (existing) => existing === norm || existing.includes(norm) || norm.includes(existing)
    );
    if (!isDuplicate) {
      accepted.push(clean);
      acceptedNorms.push(norm);
    }
  };

  primaryNames.forEach(tryAdd);
  extraNames.forEach(tryAdd);
  return accepted;
}

