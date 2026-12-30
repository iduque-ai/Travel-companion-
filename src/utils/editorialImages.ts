import { useEffect, useMemo, useState } from 'react';
import { CountryProfile } from '../data/countries';
import { CountryEditorialPhotos, mergeCountryPhotoSlots } from './countryPhotoUtils';

import hoiAnLanterns from '../assets/images/vietnam_hoian_lanterns_1798542811632.jpg';
import streetFood from '../assets/images/vietnam_street_food_1798542810835.jpg';
import ninhBinhKarsts from '../assets/images/vietnam_ninhbinh_karsts_1798542811191.jpg';
import hanoiTemple from '../assets/images/vietnam_hanoi_temple_1798542811488.jpg';

import japanKyotoLanterns from '../assets/images/japan_kyoto_lanterns_1798625758948.jpg';
import japanFujiPagoda from '../assets/images/japan_fuji_pagoda_1798625762091.jpg';
import japanTempleCourtyard from '../assets/images/japan_temple_courtyard_1798625761935.jpg';
import thailandBangkokTemple from '../assets/images/thailand_bangkok_temple_1798625764017.jpg';
import italyRomeTwilight from '../assets/images/italy_rome_twilight_1798625764373.jpg';
import franceParisSeine from '../assets/images/france_paris_seine_1798625762175.jpg';

export const EDITORIAL_IMAGES = {
  hoiAnLanterns,
  streetFood,
  ninhBinhKarsts,
  hanoiTemple,
  japanKyotoLanterns,
  japanFujiPagoda,
  japanTempleCourtyard,
  thailandBangkokTemple,
  italyRomeTwilight,
  franceParisSeine,
} as const;

const STATIC_COUNTRY_PHOTOS: Record<string, CountryEditorialPhotos> = {
  VN: {
    converter: hoiAnLanterns,
    trip: ninhBinhKarsts,
    tour: hanoiTemple,
  },
  JP: {
    converter: japanKyotoLanterns,
    trip: japanFujiPagoda,
    tour: japanTempleCourtyard,
  },
  TH: {
    converter: thailandBangkokTemple,
  },
  IT: {
    converter: italyRomeTwilight,
  },
  FR: {
    converter: franceParisSeine,
  },
};

const STORAGE_PREFIX = 'travel_country_photos_v1_';
const memoryPhotoCache = new Map<string, CountryEditorialPhotos>();
const inflightRequests = new Map<string, Promise<CountryEditorialPhotos>>();

export function getStaticCountryEditorialPhotos(countryCode: string): CountryEditorialPhotos {
  return STATIC_COUNTRY_PHOTOS[countryCode.toUpperCase()] || {};
}

function readCachedDynamicPhotos(countryCode: string): CountryEditorialPhotos | null {
  const key = countryCode.toUpperCase();
  if (memoryPhotoCache.has(key)) {
    return memoryPhotoCache.get(key) || null;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CountryEditorialPhotos;
    if (parsed && (parsed.converter || parsed.trip || parsed.tour)) {
      memoryPhotoCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedDynamicPhotos(countryCode: string, photos: CountryEditorialPhotos): void {
  const key = countryCode.toUpperCase();
  memoryPhotoCache.set(key, photos);
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(photos));
  } catch {
    // ignore quota errors
  }
}

async function fetchCountryPhotos(country: CountryProfile): Promise<CountryEditorialPhotos> {
  const key = country.code.toUpperCase();
  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const params = new URLSearchParams({
    code: key,
    country: country.nameEs,
    capital: country.capital,
    cities: country.cities
      .map((c) => c.name)
      .slice(0, 4)
      .join(','),
    landmarks: country.cities
      .flatMap((c) => c.sampleLandmarks || [])
      .slice(0, 6)
      .join(','),
  });

  const promise = fetch(`/api/country-photos?${params.toString()}`)
    .then(async (res) => {
      if (!res.ok) return {};
      const data = await res.json();
      const photos: CountryEditorialPhotos = data?.photos || {};
      if (photos.converter || photos.trip || photos.tour) {
        writeCachedDynamicPhotos(key, photos);
      }
      return photos;
    })
    .catch(() => ({}))
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}

/**
 * Returns authentic editorial cover photography for the active country across
 * Divisas (converter), Mi viaje (trip), and Audioguía (tour).
 * Uses instant bundled photos when available and automatically enriches any
 * remaining country slots via the server's Wikimedia Commons endpoint.
 */
export function useCountryEditorialPhotos(
  country: CountryProfile,
  isOnline = true
): CountryEditorialPhotos {
  const code = country.code.toUpperCase();
  const staticPhotos = useMemo(() => getStaticCountryEditorialPhotos(code), [code]);

  const [dynamicPhotos, setDynamicPhotos] = useState<CountryEditorialPhotos | null>(() =>
    readCachedDynamicPhotos(code)
  );

  useEffect(() => {
    const cached = readCachedDynamicPhotos(code);
    setDynamicPhotos(cached);

    const hasAllStatic = Boolean(staticPhotos.converter && staticPhotos.trip && staticPhotos.tour);
    const hasAllCached = Boolean(
      (staticPhotos.converter || cached?.converter) &&
        (staticPhotos.trip || cached?.trip) &&
        (staticPhotos.tour || cached?.tour)
    );

    if (hasAllStatic || hasAllCached || !isOnline) {
      return;
    }

    let cancelled = false;
    fetchCountryPhotos(country).then((fetched) => {
      if (!cancelled && (fetched.converter || fetched.trip || fetched.tour)) {
        setDynamicPhotos(fetched);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [code, country, isOnline, staticPhotos]);

  return useMemo(
    () => mergeCountryPhotoSlots(staticPhotos, dynamicPhotos),
    [staticPhotos, dynamicPhotos]
  );
}
