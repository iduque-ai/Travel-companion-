import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  Search,
  X,
  Crosshair,
  Check,
  Compass,
  AlertTriangle,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { VIETNAM_CITIES_CATALOG, VietnamCityDestination } from '../data/cities';
import { CountryProfile } from '../data/countries';
import { useScrollLock } from '../hooks/useScrollLock';

interface CitySelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCity: (city: VietnamCityDestination) => void;
  selectedCountry?: CountryProfile;
  currentCityName?: string;
  reasonMessage?: string | null;
  onRetryGps?: () => void;
  isLocatingGps?: boolean;
  onOpenPermissionsModal?: () => void;
}

const LOCAL_STORAGE_RECENT_CITIES_KEY = 'vietnam_travel_recent_cities_v3';

// Quick access top cities
const POPULAR_CITY_IDS = [
  'city-hanoi',
  'city-sapa',
  'city-hoian',
  'city-danang',
  'city-ninhbinh',
  'city-saigon',
  'city-hue',
  'city-phuquoc',
  'city-hagiang',
  'city-halong',
  'city-dalat',
  'city-catba',
];

// Helper to remove accents and diacritics for instant flexible search
function normalizeSearchText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export const CitySelectionModal: React.FC<CitySelectionModalProps> = ({
  isOpen,
  onClose,
  onSelectCity,
  selectedCountry,
  currentCityName,
  reasonMessage,
  onRetryGps,
  isLocatingGps = false,
  onOpenPermissionsModal,
}) => {
  useScrollLock(isOpen);
  const isVietnam = !selectedCountry || selectedCountry.isVietnamLegacy;

  const activeCitiesCatalog: VietnamCityDestination[] = useMemo(() => {
    if (isVietnam) return VIETNAM_CITIES_CATALOG;
    return selectedCountry.cities.map((c) => ({
      id: c.id,
      name: c.name,
      nameVi: c.localName || c.name,
      nameEs: c.name,
      region: c.regionLabel || selectedCountry.nameEs,
      regionId: 'reg-hanoi-north',
      lat: c.lat,
      lng: c.lng,
      zoom: 13,
      icon: selectedCountry.flag,
      description: c.description,
      badge: c.regionLabel || selectedCountry.nameEs,
      highlights: c.sampleLandmarks,
      famousDishes: [],
    }));
  }, [isVietnam, selectedCountry]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRegionFilter, setSelectedRegionFilter] = useState<'all' | 'popular' | 'north' | 'central' | 'south'>('all');
  const [recentCities, setRecentCities] = useState<VietnamCityDestination[]>([]);
  const [liveResults, setLiveResults] = useState<VietnamCityDestination[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Load recent visited cities
  useEffect(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_RECENT_CITIES_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setRecentCities(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, [isOpen]);

  // Reset search and autofocus input on open
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setLiveResults([]);
      setIsSearchingLive(false);
      setSelectedRegionFilter('all');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCityPicked = (city: VietnamCityDestination) => {
    try {
      const updated = [city, ...recentCities.filter((c) => c.name.toLowerCase() !== city.name.toLowerCase())].slice(0, 5);
      setRecentCities(updated);
      localStorage.setItem(LOCAL_STORAGE_RECENT_CITIES_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    onSelectCity(city);
    onClose();
  };

  // Filter curated catalog with diacritic-resilient search
  const filteredCuratedCities = useMemo(() => {
    const query = normalizeSearchText(searchQuery);

    return activeCitiesCatalog.filter((city) => {
      // Region / Popular filter (only if Vietnam and no active search text)
      if (!query && isVietnam) {
        if (selectedRegionFilter === 'popular' && !POPULAR_CITY_IDS.includes(city.id)) return false;
        if (selectedRegionFilter === 'north' && !city.regionId.includes('north')) return false;
        if (selectedRegionFilter === 'central' && !city.regionId.includes('central')) return false;
        if (selectedRegionFilter === 'south' && !city.regionId.includes('south')) return false;
      }

      // Search match
      if (query) {
        const nameNorm = normalizeSearchText(city.name);
        const nameViNorm = normalizeSearchText(city.nameVi);
        const nameEsNorm = normalizeSearchText(city.nameEs);
        const regionNorm = normalizeSearchText(city.region);

        return (
          nameNorm.includes(query) ||
          nameViNorm.includes(query) ||
          nameEsNorm.includes(query) ||
          regionNorm.includes(query)
        );
      }

      return true;
    });
  }, [searchQuery, selectedRegionFilter, activeCitiesCatalog, isVietnam]);

  // Debounced live search across all Vietnam (for specific towns/villages)
  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      setLiveResults([]);
      setIsSearchingLive(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsSearchingLive(true);

    const timer = setTimeout(async () => {
      try {
        let foundCities: VietnamCityDestination[] = [];

        try {
          const params = new URLSearchParams({ q: query });
          if (selectedCountry?.code) params.set('countryCode', selectedCountry.code);
          if (selectedCountry?.nameEs) params.set('countryName', selectedCountry.nameEs);
          const res = await fetch(`/api/cities/search?${params.toString()}`, {
            signal: controller.signal,
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.cities) && data.cities.length > 0) {
              foundCities = data.cities;
            }
          }
        } catch {
          // fallback
        }

        if (foundCities.length === 0 && !controller.signal.aborted) {
          try {
            const countryName = selectedCountry?.nameEs || 'Vietnam';
            const isoParam =
              selectedCountry && !selectedCountry.isCustom
                ? `&countrycodes=${selectedCountry.code.toLowerCase()}`
                : isVietnam
                ? '&countrycodes=vn'
                : '';
            const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
              `${query}, ${countryName}`
            )}&format=json&addressdetails=1&limit=5${isoParam}`;
            const osmRes = await fetch(osmUrl, { signal: controller.signal });
            if (osmRes.ok) {
              const osmData = await osmRes.json();
              if (Array.isArray(osmData)) {
                foundCities = osmData
                  .filter((item: any) => {
                    const lat = parseFloat(item.lat);
                    const lon = parseFloat(item.lon);
                    return Number.isFinite(lat) && Number.isFinite(lon);
                  })
                  .map((item: any) => {
                    const addr = item.address || {};
                    const name =
                      addr.city ||
                      addr.town ||
                      addr.village ||
                      addr.municipality ||
                      item.name ||
                      query;
                    const state = addr.state || addr.province || countryName;
                    const lat = parseFloat(item.lat);
                    const lon = parseFloat(item.lon);

                    return {
                      id: `osm-${item.place_id || Math.random().toString(36).substring(7)}`,
                      name,
                      nameVi: item.name || name,
                      nameEs: name,
                      region: state,
                      regionId: 'reg-hanoi-north',
                      lat,
                      lng: lon,
                      zoom: 13,
                      icon: selectedCountry?.flag || '📍',
                      badge: 'OSM',
                      description: item.display_name,
                      highlights: [],
                      famousDishes: [],
                    };
                  });
              }
            }
          } catch {
            // ignore
          }
        }

        const curatedNormalized = new Set(activeCitiesCatalog.map((c) => normalizeSearchText(c.name)));
        const uniqueLive = foundCities.filter((c) => !curatedNormalized.has(normalizeSearchText(c.name)));

        if (!controller.signal.aborted) {
          setLiveResults(uniqueLive);
          setIsSearchingLive(false);
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          setIsSearchingLive(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedCountry, isVietnam, activeCitiesCatalog]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Modal Container: dvh constrained with reliable mobile inner scroll */}
      <div className="relative w-full max-w-lg bg-[#FAFAFA] dark:bg-[#111113] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#ECECF0] dark:border-[#2B2B33] overflow-hidden flex flex-col h-[86dvh] max-h-[660px]">
        {/* Modal Header */}
        <div className="relative p-4 sm:p-5 bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] border-b border-[#ECECF0] dark:border-[#2B2B33] shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <h3 id="city-modal-title" className="font-display text-base font-bold tracking-tight">
                Selecciona tu ciudad
              </h3>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer"
              title="Cerrar"
              aria-label="Cerrar selector de ciudad"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {reasonMessage && (
            <div className="p-2.5 bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] rounded-xl text-xs text-[#9F1239] dark:text-[#FDA4AF] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
                <span className="truncate">Sin señal GPS. Elige tu destino:</span>
              </div>

              {onRetryGps && (
                <button
                  type="button"
                  onClick={onRetryGps}
                  disabled={isLocatingGps}
                  className="px-3 py-1 bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-[11px] rounded-full transition flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Crosshair className={`w-3 h-3 ${isLocatingGps ? 'animate-spin' : ''}`} />
                  <span>{isLocatingGps ? 'Buscando...' : 'Mi ubicación'}</span>
                </button>
              )}
            </div>
          )}

          {/* Instant Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar ciudad en ${selectedCountry?.nameEs || 'Vietnam'}...`}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="w-full pl-10 pr-9 py-2.5 bg-[#F5F5F7] dark:bg-[#232329] border border-transparent focus:border-[#E5484D] dark:focus:border-[#F06469] focus:bg-white dark:focus:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] rounded-full text-xs sm:text-sm focus:outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Region Filter Tabs (Vietnam catalog only) */}
          {!searchQuery && isVietnam && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs pt-0.5">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'popular', label: 'Populares' },
                { id: 'north', label: 'Norte' },
                { id: 'central', label: 'Centro' },
                { id: 'south', label: 'Sur' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedRegionFilter(tab.id as any)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedRegionFilter === tab.id
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                      : 'bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable List Container */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-1.5">
          {isSearchingLive && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] rounded-xl text-xs font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Buscando en el mapa de {selectedCountry?.nameEs || 'Vietnam'}...</span>
            </div>
          )}

          {filteredCuratedCities.map((city) => {
            const isSelected = currentCityName === city.name;

            return (
              <button
                key={city.id}
                type="button"
                onClick={() => handleCityPicked(city)}
                className={`w-full min-h-[52px] text-left px-3.5 py-2.5 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] border-[#E5484D] dark:border-[#F06469] text-[#18181B] dark:text-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F5F5F7] dark:hover:bg-[#232329] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-lg shrink-0">{city.icon}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-bold text-sm">{city.name}</span>
                      {city.nameEs && city.nameEs !== city.name && (
                        <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] font-normal truncate hidden sm:inline">
                          ({city.nameEs})
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate block">
                      {city.region}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1">
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5484D] text-white text-[11px] font-semibold">
                      <Check className="w-3 h-3" />
                      <span>Activa</span>
                    </span>
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#A1A1AA]" />
                  )}
                </div>
              </button>
            );
          })}

          {liveResults.map((liveCity) => {
            const isSelected = currentCityName === liveCity.name;
            return (
              <button
                key={liveCity.id}
                type="button"
                onClick={() => handleCityPicked(liveCity)}
                className={`w-full min-h-[52px] text-left px-3.5 py-2.5 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] border-[#E5484D] text-[#18181B] dark:text-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F5F5F7] dark:hover:bg-[#232329] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-bold text-sm">{liveCity.name}</span>
                      <span className="text-[10px] text-[#E5484D] dark:text-[#F06469] font-semibold">
                        Mapa
                      </span>
                    </div>
                    <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate block">
                      {liveCity.region}
                    </span>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              </button>
            );
          })}

          {filteredCuratedCities.length === 0 && liveResults.length === 0 && !isSearchingLive && (
            <div className="text-center py-8 px-4 space-y-2">
              <Compass className="w-8 h-8 text-[#A1A1AA] mx-auto" />
              <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Sin resultados para "{searchQuery}"
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#E5484D] dark:text-[#F06469] font-semibold underline cursor-pointer"
              >
                Ver todas las ciudades
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between text-xs text-[#63636B] dark:text-[#A1A1AA] shrink-0">
          <span>{filteredCuratedCities.length} destinos disponibles</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 py-1.5 bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] font-semibold rounded-full transition cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
