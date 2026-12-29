import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  UtensilsCrossed,
  Star,
  MapPin,
  Volume2,
  Navigation,
  Plus,
  Check,
  Search,
  Crosshair,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  Map as MapIcon,
  List,
  RefreshCw,
  Globe,
  BookOpen,
  ExternalLink,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import {
  RestaurantItem,
  BudgetPreference,
  CuisineFilterType,
  RestaurantSortOption,
  ExchangeRatesData,
  CurrencyCode,
} from '../types';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { RAW_RESTAURANTS_DATA } from '../data/restaurants';
import { CountryProfile } from '../data/countries';
import {
  calculateHomeToLocalRate,
  formatLocalCurrency,
  isGoogleMapsAllowedForCountry,
} from '../utils/countryUtils';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import {
  filterStrictRestaurants,
  sortRestaurants,
  matchesCuisineFilter,
  CUISINE_OPTIONS_CONFIG,
  BUDGET_TIER_CONFIG,
} from '../utils/restaurantAlgorithm';
import { checkRestaurantOpenStatus, formatFullOpeningHours } from '../utils/openingHours';
import { useScrollLock } from '../hooks/useScrollLock';
import { RestaurantMap, getRestaurantTheme } from './RestaurantMap';
import { EditorialBanner } from './EditorialBanner';
import { EDITORIAL_IMAGES } from '../utils/editorialImages';
import { RestaurantMenuModal } from './RestaurantMenuModal';
import { CitySelectionModal } from './CitySelectionModal';
import { useItineraryState } from '../utils/useItineraryState';
import {
  getRobustBrowserGeolocation,
  getSmartGeolocation,
  watchSmartGeolocation,
} from '../utils/geolocation';
import { CITY_COORDINATES_MAP, VietnamCityDestination } from '../data/cities';

interface RestaurantFinderProps {
  ratesData: ExchangeRatesData;
  isOnline: boolean;
  itineraryState: ReturnType<typeof useItineraryState>;
  selectedCountry: CountryProfile;
  onNavigateToItinerary?: () => void;
  onToggleOnlineMode?: () => void;
  onNavigateToAllergies?: () => void;
  onOpenPermissionsModal?: () => void;
  selectedCurrency?: CurrencyCode;
}

export const RestaurantFinder: React.FC<RestaurantFinderProps> = ({
  ratesData,
  isOnline,
  itineraryState,
  selectedCountry,
  onNavigateToItinerary,
  onToggleOnlineMode,
  onNavigateToAllergies,
  onOpenPermissionsModal,
  selectedCurrency = 'EUR',
}) => {
  const defaultCityName = selectedCountry.cities[0]?.name || selectedCountry.capital;
  // Budget & Filter State
  const [budgetPref, setBudgetPref] = useState<BudgetPreference>('all');
  const [cuisineFilter, setCuisineFilter] = useState<CuisineFilterType>('all');
  const [onlyOpenNow, setOnlyOpenNow] = useState<boolean>(false);
  const [selectedCity, setSelectedCity] = useState<string>(defaultCityName);
  const [sortOption, setSortOption] = useState<RestaurantSortOption>('algorithm');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Reset city and selected restaurant when country changes
  useEffect(() => {
    setSelectedCity(selectedCountry.cities[0]?.name || selectedCountry.capital);
    setSelectedRestaurant(null);
    setSearchQuery('');
    setLiveRestaurants([]);
  }, [selectedCountry.code]);

  const cityCoordsLookup = useMemo(() => {
    const map: Record<string, { lat: number; lng: number; zoom: number }> = selectedCountry.isVietnamLegacy
      ? { ...CITY_COORDINATES_MAP }
      : {};
    for (const c of selectedCountry.cities) {
      map[c.name] = { lat: c.lat, lng: c.lng, zoom: 13 };
    }
    return map;
  }, [selectedCountry]);

  const handleSelectCity = useCallback((city: string) => {
    setSelectedCity(city);
    setSelectedRestaurant(null);
  }, []);

  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantItem | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');

  // Modal states
  const [showAddToItineraryModal, setShowAddToItineraryModal] = useState<RestaurantItem | null>(null);
  useScrollLock(Boolean(showAddToItineraryModal));
  const [viewingMenuRestaurant, setViewingMenuRestaurant] = useState<RestaurantItem | null>(null);
  const [menuModalInitialTab, setMenuModalInitialTab] = useState<'dishes' | 'photos' | 'reviews' | 'tips'>('dishes');
  const [menuModalInitialPhotoCategory, setMenuModalInitialPhotoCategory] = useState<'all' | 'menu_board' | 'bill' | 'dish' | 'atmosphere'>('all');

  const handleOpenMenuModal = useCallback((
    restaurant: RestaurantItem,
    tab: 'dishes' | 'photos' | 'reviews' | 'tips' = 'dishes',
    photoCategory: 'all' | 'menu_board' | 'bill' | 'dish' | 'atmosphere' = 'all'
  ) => {
    setViewingMenuRestaurant(restaurant);
    setMenuModalInitialTab(tab);
    setMenuModalInitialPhotoCategory(photoCategory);
  }, []);

  const [selectedDayIdForAdd, setSelectedDayIdForAdd] = useState<string>('');
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('Almuerzo 13:00');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Manual City Selection Modal State
  const [isCityModalOpen, setIsCityModalOpen] = useState<boolean>(false);
  const [cityModalReason, setCityModalReason] = useState<string | null>(null);

  // Quality Rating Filter: always strictly active (>=4.5★ & >=10 reviews)
  const strictRatingFilter = true;

  // Geolocation State
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isLiveTracking, setIsLiveTracking] = useState<boolean>(false);
  const stopWatchRef = useRef<(() => void) | null>(null);

  // Clean up live watch on unmount
  useEffect(() => {
    return () => {
      if (stopWatchRef.current) {
        stopWatchRef.current();
        stopWatchRef.current = null;
      }
    };
  }, []);

  // Live online Google Places search state
  const [liveRestaurants, setLiveRestaurants] = useState<RestaurantItem[]>([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState<boolean>(false);
  const [liveSearchError, setLiveSearchError] = useState<string | null>(null);

  // Trigger toast notification
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  // Handle manual city selection from modal
  const handleSelectCityFromModal = useCallback(
    (city: VietnamCityDestination) => {
      if (stopWatchRef.current) {
        stopWatchRef.current();
        stopWatchRef.current = null;
      }
      setIsLiveTracking(false);
      setSelectedCity(city.name);
      setUserCoords({ lat: city.lat, lng: city.lng, accuracy: 25 });
      setSelectedRestaurant(null);
      setSortOption('algorithm');
      try {
        localStorage.setItem('vietnam_travel_selected_city', city.name);
      } catch {}
      showToast(`📍 Ubicación ajustada a ${city.name}. Buscador y mapa centrados.`);
      setIsCityModalOpen(false);
      setCityModalReason(null);
    },
    [showToast]
  );

  // Toggle continuous real-time live GPS tracking
  const toggleLiveTracking = useCallback(() => {
    // If active, pause
    if (isLiveTracking) {
      if (stopWatchRef.current) {
        stopWatchRef.current();
        stopWatchRef.current = null;
      }
      setIsLiveTracking(false);
      showToast('⏸️ Rastreo en tiempo real pausado.');
      return;
    }

    if (stopWatchRef.current) {
      stopWatchRef.current();
      stopWatchRef.current = null;
    }

    showToast('🛰️ Conectando sensor GPS en tiempo real...');
    setIsLocating(true);

    const stopFn = watchSmartGeolocation(
      (result) => {
        setIsLocating(false);
        setIsLiveTracking(true);
        const { coords, isInsideVietnam, closestCity, distanceToVietnamKm } = result;

        // Set user coordinates regardless of country
        setUserCoords({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });

        if (isInsideVietnam) {
          setSelectedCity('Cerca de mí');
          setSortOption('distance');
          const acc = coords.accuracy ? `(±${Math.round(coords.accuracy)}m)` : '';
          showToast(`📍 Posición en tiempo real actualizada en ${closestCity || 'Vietnam'} ${acc}`);
        } else {
          showToast(`🛰️ GPS en tiempo real activo: ${coords.latitude.toFixed(3)}°N, ${coords.longitude.toFixed(3)}°E (a ${distanceToVietnamKm.toLocaleString()} km de Vietnam).`);
        }
      },
      (error) => {
        setIsLocating(false);
        setIsLiveTracking(false);
        if (stopWatchRef.current) {
          stopWatchRef.current();
          stopWatchRef.current = null;
        }

        const isIframe = typeof window !== 'undefined' && window.self !== window.top;
        if (error.code === 'PERMISSION_DENIED') {
          setCityModalReason(
            isIframe
              ? 'El visor de AI Studio bloquea el GPS por seguridad en iframe. Abre la app en el navegador directo para activar la antena GPS en tiempo real o selecciona tu ciudad:'
              : 'Permiso de ubicación no concedido en el navegador. Revisa los permisos o elige tu ciudad en el modal:'
          );
          setIsCityModalOpen(true);
        } else {
          showToast(`Aviso GPS: ${error.message}`);
        }
      }
    );

    stopWatchRef.current = stopFn;
  }, [isLiveTracking, showToast]);

  // Dynamic filter thresholds
  const minRatingThreshold = strictRatingFilter ? 4.5 : 4.0;
  const minReviewsThreshold = strictRatingFilter ? 10 : 5;

  const baseRawRestaurants = useMemo(
    () => (selectedCountry.isVietnamLegacy ? RAW_RESTAURANTS_DATA : selectedCountry.starterRestaurants),
    [selectedCountry]
  );

  // Quality filter for offline curated dataset
  const { filtered: approvedRestaurants } = useMemo(() => {
    return filterStrictRestaurants(baseRawRestaurants, minRatingThreshold, minReviewsThreshold);
  }, [baseRawRestaurants, minRatingThreshold, minReviewsThreshold]);

  // Live Online Google Places fetching when in online mode
  useEffect(() => {
    if (!isOnline) {
      setLiveRestaurants([]);
      setIsSearchingOnline(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingOnline(true);
    setLiveSearchError(null);

    const cityCoord = cityCoordsLookup[selectedCity] || selectedCountry.cities[0];

    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/restaurants/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: searchQuery,
            city: selectedCity,
            countryCode: selectedCountry.code,
            countryName: selectedCountry.nameEs,
            currencyCode: selectedCountry.currency.code,
            lat: userCoords?.lat ?? cityCoord?.lat,
            lng: userCoords?.lng ?? cityCoord?.lng,
          }),
          signal: controller.signal,
        });

        const data = await response.json().catch(() => null);
        if (response.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        if (!response.ok) {
          throw new Error('Error al conectar con la búsqueda en vivo');
        }

        if (data && data.success && Array.isArray(data.restaurants)) {
          setLiveRestaurants(data.restaurants);
        } else {
          setLiveRestaurants([]);
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.warn('Live restaurant fetch failed:', err?.message);
          setLiveSearchError('Búsqueda online no disponible momentáneamente. Usando catálogo local.');
        }
      } finally {
        setIsSearchingOnline(false);
      }
    }, searchQuery.trim() ? 350 : 20);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOnline, searchQuery, selectedCity, userCoords?.lat, userCoords?.lng, selectedCountry.code]);

  // Count how many matching venues were excluded by strict quality filter
  const hiddenMatchingCount = useMemo(() => {
    if (!strictRatingFilter) return 0;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return 0;

    let count = 0;
    // Check in raw curated offline
    RAW_RESTAURANTS_DATA.forEach((r) => {
      const isLowQuality = r.rating < 4.5 || r.reviewsCount < 10;
      if (isLowQuality) {
        const matches =
          r.name.toLowerCase().includes(q) ||
          r.nameVi.toLowerCase().includes(q) ||
          r.specialties.some((s) => s.toLowerCase().includes(q)) ||
          r.mustOrderDish.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q);
        if (matches) count++;
      }
    });

    // Check in live online results
    liveRestaurants.forEach((r) => {
      if (r.rating < 4.5 || r.reviewsCount < 10) {
        const matches =
          r.name.toLowerCase().includes(q) ||
          r.nameVi.toLowerCase().includes(q) ||
          r.mustOrderDish.toLowerCase().includes(q);
        if (matches) count++;
      }
    });

    return count;
  }, [strictRatingFilter, searchQuery, liveRestaurants]);

  // Combined Pool: In Online mode, displays all live Google Places results + enriched curated highlights
  const displayPool = useMemo(() => {
    const hasSearch = searchQuery.trim().length > 0;

    // OFFLINE MODE: filter offline catalog
    if (!isOnline) {
      const sourceList = hasSearch ? baseRawRestaurants : approvedRestaurants;
      return sourceList.filter((restaurant) => {
        if (hasSearch) {
          const q = searchQuery.toLowerCase().trim();
          const matchesName =
            restaurant.name.toLowerCase().includes(q) ||
            restaurant.nameVi.toLowerCase().includes(q);
          const matchesSpecialties = restaurant.specialties.some((s) => s.toLowerCase().includes(q));
          const matchesMustOrder = restaurant.mustOrderDish.toLowerCase().includes(q);
          const matchesDistrict = restaurant.district.toLowerCase().includes(q);
          const matchesDesc = restaurant.description.toLowerCase().includes(q);

          if (!matchesName && !matchesSpecialties && !matchesMustOrder && !matchesDistrict && !matchesDesc) {
            return false;
          }

          // If manual search query is typed and matches, let it through even if in another city
          if (selectedCity !== 'Todo Vietnam' && selectedCity !== 'Cerca de mí') {
            if (restaurant.city === selectedCity) return true;
            return matchesName;
          }
          return true;
        }

        if (
          selectedCity !== 'Todo Vietnam' &&
          selectedCity !== 'Cerca de mí' &&
          restaurant.city !== selectedCity
        ) {
          return false;
        }

        return true;
      });
    }

    // ONLINE MODE: merge live Google Places results with curated favorites
    const combined: RestaurantItem[] = [];
    const seenNames = new Set<string>();

    const normalizeName = (n: string) =>
      n.toLowerCase().replace(/restaurant|quán|nhà hàng|vietnamese|food|&|cafe|bistro/gi, '').trim();

    // 1. Add results from Google Places API
    // When searching manually, keep all matching results (ratings and review counts are clearly displayed on cards)
    const qualityLive = liveRestaurants.filter((item) => {
      if (hasSearch) return true;
      if (item.rating < minRatingThreshold || item.reviewsCount < minReviewsThreshold) {
        return false;
      }
      return true;
    });

    qualityLive.forEach((item) => {
      const key = normalizeName(item.name);
      if (!seenNames.has(key)) {
        seenNames.add(key);
        combined.push(item);
      }
    });

    // 2. Add or enrich with curated recommendations (when searching, search entire catalog)
    const curatedSource = hasSearch ? baseRawRestaurants : approvedRestaurants;
    curatedSource.forEach((curated) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName =
          curated.name.toLowerCase().includes(q) ||
          curated.nameVi.toLowerCase().includes(q);
        const matchesSpecialties = curated.specialties.some((s) => s.toLowerCase().includes(q));
        const matchesMustOrder = curated.mustOrderDish.toLowerCase().includes(q);
        const matchesDistrict = curated.district.toLowerCase().includes(q);
        const matchesDesc = curated.description.toLowerCase().includes(q);

        if (!matchesName && !matchesSpecialties && !matchesMustOrder && !matchesDistrict && !matchesDesc) {
          return;
        }

        if (selectedCity !== 'Todo Vietnam' && selectedCity !== 'Cerca de mí') {
          if (curated.city !== selectedCity && !matchesName) {
            return;
          }
        }
      } else if (
        selectedCity !== 'Todo Vietnam' &&
        selectedCity !== 'Cerca de mí' &&
        curated.city !== selectedCity
      ) {
        return;
      }

      const key = normalizeName(curated.name);
      const existingIdx = combined.findIndex((c) => normalizeName(c.name) === key);
      if (existingIdx >= 0) {
        // Enrich Google Maps place with curated tips, michelin notes & dish picks
        combined[existingIdx] = {
          ...combined[existingIdx],
          mustOrderDish: curated.mustOrderDish || combined[existingIdx].mustOrderDish,
          specialties: curated.specialties?.length ? curated.specialties : combined[existingIdx].specialties,
          travelerTips: curated.travelerTips || combined[existingIdx].travelerTips,
          michelinGuide: curated.michelinGuide,
          badgeLabel: curated.badgeLabel || combined[existingIdx].badgeLabel,
          category: curated.category,
        };
      } else {
        combined.push({
          ...curated,
          source: 'offline_curated',
        });
      }
    });

    return combined;
  }, [
    isOnline,
    approvedRestaurants,
    liveRestaurants,
    selectedCity,
    searchQuery,
    minRatingThreshold,
    minReviewsThreshold,
  ]);

  // Algorithmic sorting with budget affinity, cuisine filter and open now filter
  const sortedScoredEntries = useMemo(() => {
    let list = displayPool.filter((r) => matchesCuisineFilter(r, cuisineFilter));
    if (onlyOpenNow) {
      list = list.filter((r) => checkRestaurantOpenStatus(r.openingHours).isOpen);
    }
    return sortRestaurants(list, sortOption, budgetPref, userCoords);
  }, [displayPool, cuisineFilter, onlyOpenNow, sortOption, budgetPref, userCoords]);

  // Total count of currently open restaurants in current view pool
  const openCount = useMemo(() => {
    const cuisineFiltered = displayPool.filter((r) => matchesCuisineFilter(r, cuisineFilter));
    return cuisineFiltered.filter((r) => checkRestaurantOpenStatus(r.openingHours).isOpen).length;
  }, [displayPool, cuisineFilter]);

  // Base map center for current city/area
  const currentMapCenter = useMemo(() => {
    if (userCoords && (selectedCity === 'Cerca de mí' || !cityCoordsLookup[selectedCity])) {
      return { lat: userCoords.lat, lng: userCoords.lng };
    }
    const fallbackCity = selectedCountry.cities[0] || { lat: 35.6762, lng: 139.6503 };
    return (
      cityCoordsLookup[selectedCity] || {
        lat: fallbackCity.lat,
        lng: fallbackCity.lng,
        zoom: 13,
      }
    );
  }, [userCoords, selectedCity, cityCoordsLookup, selectedCountry.cities]);

  // Format currency helpers
  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    selectedCountry.currency.code,
    selectedCountry.currency.fallbackRatePerUsd
  );
  const currInfo = getCurrencyInfo(selectedCurrency);

  const formatLocalToHome = useCallback(
    (localAmount: number) => {
      const val = homeToLocalRate > 0 ? localAmount / homeToLocalRate : 0;
      if (selectedCurrency === 'JPY') {
        return `${Math.round(val).toLocaleString('es-ES')} ¥`;
      }
      return `${val.toFixed(1)} ${currInfo.symbol}`;
    },
    [homeToLocalRate, selectedCurrency, currInfo]
  );

  // Handle GPS location request with robust browser geolocation and precision filter
  const handleRequestLocation = useCallback(async () => {
    if (userCoords && selectedCity === 'Cerca de mí') {
      setUserCoords(null);
      setSelectedCity('Sa Pa');
      setSortOption('algorithm');
      showToast('📍 Modo GPS desactivado. Mostrando restaurantes de Sa Pa.');
      return;
    }

    setIsLocating(true);
    showToast('🛰️ Leyendo coordenadas GPS con filtro de precisión...');

    try {
      // Robust browser API call with precision filter
      const res = await getRobustBrowserGeolocation({ maxAccuracyMeters: 2500, timeoutMs: 7000 });
      setIsLocating(false);

      if (res.success) {
        const { coords, isInsideVietnam, closestPoi, distanceToClosestPoiKm, closestCity, distanceToVietnamKm } = res.data;
        setUserCoords({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });

        if (isInsideVietnam) {
          setSelectedCity('Cerca de mí');
          setSortOption('distance');
          const cityName = closestCity || closestPoi.city || 'Sa Pa';
          const accInfo = coords.accuracy ? ` (±${Math.round(coords.accuracy)}m)` : '';
          showToast(
            `📍 GPS exacto fijado en ${cityName}${accInfo} • Cerca de ${closestPoi.nameEs} (${distanceToClosestPoiKm} km). Ordenado por cercanía.`
          );
        } else {
          // User is outside Vietnam -> User coords are set so blue dot is visible!
          showToast(
            `🛰️ GPS detectado en ${coords.latitude.toFixed(3)}°N, ${coords.longitude.toFixed(3)}°E (a ${distanceToVietnamKm.toLocaleString()} km de Vietnam). Punto azul activo en mapa.`
          );
        }
      } else {
        // Failed exact reading or failed precision filter
        const err = res.error;
        if (err.rawCoords) {
          setUserCoords({ lat: err.rawCoords.latitude, lng: err.rawCoords.longitude, accuracy: err.rawCoords.accuracy });
        }
        let reason = 'No se pudo obtener la posición GPS exacta del navegador.';
        if (err.code === 'LOW_ACCURACY') {
          reason = `🛰️ Precisión GPS moderada (±${err.accuracy}m). Se ha fijado tu punto aproximado en el mapa. Si prefieres afinarlo a tu ciudad actual, selecciónala:`;
        } else if (err.code === 'PERMISSION_DENIED') {
          reason = 'Permiso de ubicación no concedido en el navegador o bloqueado por el visor web. Selecciona manualmente tu ciudad:';
        } else if (err.code === 'POSITION_UNAVAILABLE' || err.code === 'TIMEOUT') {
          reason = 'Señal satelital no disponible o tiempo de espera agotado. Elige tu ciudad para ajustar el mapa y buscador:';
        }

        setCityModalReason(reason);
        setIsCityModalOpen(true);
        showToast('📍 Abre el selector manual para ajustar tu ciudad.');
      }
    } catch {
      setIsLocating(false);
      setCityModalReason('No se pudo conectar al sensor GPS del navegador. Elige tu ciudad actual:');
      setIsCityModalOpen(true);
    }
  }, [userCoords, selectedCity, showToast]);

  // Handle selecting a restaurant and optionally scrolling to the map (toggle off if clicked again)
  const handleSelectRestaurant = useCallback(
    (restaurant: RestaurantItem, scrollToMap: boolean = false) => {
      setSelectedRestaurant((prev) => (prev?.id === restaurant.id ? null : restaurant));
      if (scrollToMap) {
        const mapSection = document.getElementById('restaurant-map-section');
        if (mapSection) {
          mapSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    },
    []
  );

  // Handle Add to Itinerary
  const handleConfirmAddToItinerary = () => {
    if (!showAddToItineraryModal) return;
    const activePlan = itineraryState.activePlan;
    if (!activePlan || activePlan.days.length === 0) {
      showToast('Crea un itinerario primero en la pestaña "Itinerario"');
      setShowAddToItineraryModal(null);
      return;
    }

    const dayId = selectedDayIdForAdd || activePlan.days[0].id;
    const targetDay = activePlan.days.find((d) => d.id === dayId) || activePlan.days[0];
    const notes = `🍽️ Recomendación: ${showAddToItineraryModal.mustOrderDish} | 📍 ${showAddToItineraryModal.address}`;

    itineraryState.addCustomStopToDay(
      activePlan.id,
      targetDay.id,
      `${showAddToItineraryModal.name} (${showAddToItineraryModal.nameVi})`,
      selectedTimeSlot,
      showAddToItineraryModal.avgPriceVnd,
      notes
    );

    showToast(`¡Añadido al Día ${targetDay.dayNumber}!`);
    setShowAddToItineraryModal(null);
  };

  const toggleExpandCard = (id: string) => {
    setExpandedCardId((prev) => (prev === id ? null : id));
  };

  const renderRestaurantDetails = (r: RestaurantItem) => {
    const services: string[] = [];
    if (r.hasAirConditioning) services.push('Aire acondicionado');
    services.push(r.isCashOnly ? 'Solo efectivo' : 'Acepta tarjeta');
    if (r.grabFoodDelivery) services.push('GrabFood');
    if (r.michelinGuide) services.push(`Guía Michelin (${r.michelinGuide})`);

    return (
      <div className="pt-3 border-t border-[#E3E8E5] text-xs text-[#4E635D] space-y-2.5 animate-fade-in">
        {r.description &&
          !r.description.includes('tiempo real en Google Maps') &&
          !r.description.includes('reseñas verificadas') && (
            <p className="leading-relaxed text-[#11221E]">{r.description}</p>
          )}

        {r.openingHours && (
          <div className="flex items-start gap-2">
            <Clock className="w-3.5 h-3.5 text-[#0F6251] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#11221E] font-semibold mr-1">Horario:</strong>
              <span>{formatFullOpeningHours(r.openingHours)}</span>
            </div>
          </div>
        )}

        <div className="text-xs text-[#4E635D]">
          <strong className="text-[#11221E] font-semibold mr-1">Servicios:</strong>
          <span>{services.join(' · ')}</span>
        </div>

        {r.travelerTips &&
          !r.travelerTips.toLowerCase().includes('abierto ahora') &&
          !r.travelerTips.toLowerCase().includes('comprobar horario') && (
            <div className="flex items-start gap-2 text-[#11221E]">
              <Sparkles className="w-3.5 h-3.5 text-[#0F6251] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="text-[#0F6251] font-semibold mr-1">Consejo:</strong>
                <span>{r.travelerTips}</span>
              </div>
            </div>
          )}

        {r.address && (
          <div className="flex items-start gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#C2272D] shrink-0 mt-0.5" />
            <span className="leading-snug">{r.address}</span>
          </div>
        )}
      </div>
    );
  };

  const renderMetaLine = (r: RestaurantItem) => {
    const eurPrice = formatLocalToHome(r.avgPriceVnd);
    const localPriceStr = formatLocalCurrency(r.avgPriceVnd, selectedCountry, {
      compact: selectedCountry.currency.useThousandsInput,
    });
    const status = checkRestaurantOpenStatus(r.openingHours);
    return (
      <div className="flex items-center gap-x-2 gap-y-1 flex-wrap text-[13px] text-[#4C615B]">
        <span className="text-[#10231F] font-bold inline-flex items-center gap-1 tabular-nums">
          <Star className="w-3.5 h-3.5 fill-[#C88A22] text-[#C88A22]" />
          {r.rating.toFixed(1)}
        </span>
        <span className="tabular-nums text-xs">({r.reviewsCount.toLocaleString('es-ES')})</span>
        <span aria-hidden="true" className="text-[#B8C4BE]">·</span>
        <span className="text-[#0E5E4D] font-mono font-bold tabular-nums">
          {localPriceStr}
        </span>
        <span className="font-mono text-xs text-[#4C615B] tabular-nums">({eurPrice})</span>
        <span aria-hidden="true" className="text-[#B8C4BE]">·</span>
        <span
          className={`font-semibold ${status.isOpen ? 'text-[#0E5E4D]' : 'text-[#C2272D]'}`}
          title={status.statusText}
        >
          {status.isOpen ? 'Abierto' : 'Cerrado'}
        </span>
        {r.michelinGuide && (
          <>
            <span aria-hidden="true" className="text-[#B8C4BE]">·</span>
            <span className="font-semibold text-[#C2272D]">Michelin</span>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 bg-[#11221E] text-white px-4 py-2.5 rounded-full shadow-lg border border-white/10 flex items-center gap-2 text-xs font-medium animate-fade-in">
          <Check className="w-4 h-4 text-[#7BE3C0] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* APPETIZING EDITORIAL GASTRONOMY BANNER */}
      <EditorialBanner
        imageSrc={EDITORIAL_IMAGES.streetFood}
        imageAlt={`Gastronomía local en ${selectedCountry.nameEs}`}
        kicker={`${selectedCountry.flag} ${selectedCountry.nameEs} · ${selectedCity === 'Cerca de mí' ? 'Cerca de ti' : selectedCity}`}
        title={<h1>Dónde comer</h1>}
        subtitle={`${sortedScoredEntries.length} ${
          sortedScoredEntries.length === 1 ? 'local recomendado' : 'locales recomendados'
        } con nota alta, platos estrella y precios orientativos`}
        compact
        actions={
          <>
            <button
              type="button"
              onClick={toggleLiveTracking}
              disabled={isLocating}
              title={
                isLiveTracking
                  ? 'Ubicación en tiempo real activa. Pulsa para pausar.'
                  : 'Buscar restaurantes cercanos a tu ubicación actual'
              }
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap backdrop-blur-sm border ${
                isLiveTracking
                  ? 'bg-[#0E5E4D] text-white border-[#7BE3C0]/50'
                  : userCoords && selectedCity === 'Cerca de mí'
                  ? 'bg-white text-[#10231F] border-white'
                  : 'bg-white/14 hover:bg-white/24 text-white border-white/25'
              }`}
            >
              <Crosshair className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
              <span>{isLocating ? 'Buscando...' : 'Cerca de mí'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCityModalReason(null);
                setIsCityModalOpen(true);
              }}
              title={`Cambiar ciudad en ${selectedCountry.nameEs}`}
              className="min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold bg-white hover:bg-[#E9F3EF] text-[#10231F] transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs"
            >
              <MapPin className="w-3.5 h-3.5 text-[#0E5E4D]" />
              <span>{selectedCity}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
          </>
        }
      />

      {/* UNIFIED COMPACT FILTER & VIEW TOOLBAR */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          {/* Segmented View Toggle */}
          <div className="inline-flex items-center p-1 bg-[#E8ECE9] rounded-xl self-start shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                viewMode === 'map'
                  ? 'bg-white text-[#11221E] shadow-2xs'
                  : 'text-[#4E635D] hover:text-[#11221E]'
              }`}
            >
              <MapIcon className={`w-3.5 h-3.5 ${viewMode === 'map' ? 'text-[#0F6251]' : 'text-[#5E706A]'}`} />
              <span>Mapa</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-white text-[#11221E] shadow-2xs'
                  : 'text-[#4E635D] hover:text-[#11221E]'
              }`}
            >
              <List className={`w-3.5 h-3.5 ${viewMode === 'list' ? 'text-[#0F6251]' : 'text-[#5E706A]'}`} />
              <span>Lista ({sortedScoredEntries.length})</span>
            </button>
          </div>

          {/* Cuisine Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1 min-w-0">
            {CUISINE_OPTIONS_CONFIG.map((opt) => {
              const isSelected = cuisineFilter === opt.id;
              const shortLabels: Record<string, string> = {
                all: 'Todas',
                local: 'Local',
                street_food: 'Street Food',
                vegetarian: 'Vegetariana',
                western: 'Occidental',
                seafood: 'Marisco',
                cafe: 'Café',
              };
              const displayLabel = shortLabels[opt.id] || opt.label;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCuisineFilter(opt.id)}
                  title={opt.shortDescription}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                    isSelected
                      ? 'bg-[#0F6251] text-white border-[#0F6251]'
                      : 'bg-white hover:bg-[#E8ECE9] text-[#4E635D] hover:text-[#11221E] border-[#D7DFDA]'
                  }`}
                >
                  {displayLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Secondary Price + Open Now Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(['all', 'budget', 'moderate', 'fine'] as BudgetPreference[]).map((tierKey) => {
            const isSelected = budgetPref === tierKey;
            const labels: Record<BudgetPreference, string> = selectedCountry.isVietnamLegacy
              ? {
                  all: 'Todos los precios',
                  budget: '<3€',
                  moderate: '3–7€',
                  fine: '>7€',
                }
              : {
                  all: 'Todos los precios',
                  budget: 'Económico',
                  moderate: 'Medio',
                  fine: 'Especial',
                };
            return (
              <button
                key={tierKey}
                type="button"
                onClick={() => setBudgetPref(tierKey)}
                className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                  isSelected
                    ? 'bg-[#11221E] text-white border-[#11221E] font-semibold'
                    : 'bg-white hover:bg-[#E8ECE9] text-[#4E635D] hover:text-[#11221E] border-[#D7DFDA]'
                }`}
              >
                {labels[tierKey]}
              </button>
            );
          })}

          <span className="text-[#CBD5D0] select-none px-0.5" aria-hidden="true">·</span>

          <button
            type="button"
            onClick={() => setOnlyOpenNow(!onlyOpenNow)}
            className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
              onlyOpenNow
                ? 'bg-[#0F6251] text-white border-[#0F6251]'
                : 'bg-white hover:bg-[#E8ECE9] text-[#4E635D] hover:text-[#11221E] border-[#D7DFDA]'
            }`}
            title="Mostrar únicamente locales abiertos ahora"
          >
            Abierto ahora ({openCount})
          </button>
        </div>
      </div>

      {/* Streamlined Live Status Bar (Only appears when live searching or tracking) */}
      {(isSearchingOnline || isLiveTracking) && (
        <div className="bg-[#11221E] px-4 py-2.5 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2 text-white animate-fade-in">
          <div className="flex items-center gap-2 min-w-0">
            {isSearchingOnline ? (
              <span className="text-[#7BE3C0] flex items-center gap-1.5 font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Buscando restaurantes cercanos...
              </span>
            ) : (
              <span className="text-white/90">Mostrando restaurantes cerca de tu ubicación</span>
            )}
          </div>

          {isLiveTracking && (
            <button
              type="button"
              onClick={toggleLiveTracking}
              className="px-3 py-1 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              Pausar ubicación
            </button>
          )}
        </div>
      )}

      {/* Main Content Area */}
      {viewMode === 'map' ? (
        /* MAP VIEW: Unified single card with flush map + hairline-separated docked preview */
        <div
          id="restaurant-map-section"
          className="bg-white rounded-2xl border border-[#D7DFDA] overflow-hidden divide-y divide-[#E3E8E5]"
        >
          <RestaurantMap
            center={currentMapCenter}
            zoom={selectedCity === 'Cerca de mí' ? 15 : (cityCoordsLookup[selectedCity]?.zoom || 13)}
            items={sortedScoredEntries}
            selectedRestaurantId={selectedRestaurant?.id || (sortedScoredEntries.length > 0 ? sortedScoredEntries[0].restaurant.id : null)}
            onSelectRestaurant={(restaurant) => {
              setSelectedRestaurant(restaurant);
            }}
            onDeselectRestaurant={() => {
              // Keep selected to maintain docked panel
            }}
            onViewMenu={(r) => {
              setViewingMenuRestaurant(r);
            }}
            userLocation={userCoords}
            userLocationLabel={isLiveTracking ? 'Tu posición en tiempo real' : 'Tu ubicación'}
            isLiveTracking={isLiveTracking}
            onToggleLiveTracking={toggleLiveTracking}
            allowGoogleMaps={isGoogleMapsAllowedForCountry(selectedCountry)}
            className="h-[380px] sm:h-[440px]"
          />

          {/* Docked Selected Restaurant Panel (flush inside the same card) */}
          {(() => {
            const activeRestaurant = selectedRestaurant || (sortedScoredEntries.length > 0 ? sortedScoredEntries[0].restaurant : null);
            if (!activeRestaurant) return null;

            const activeRankIndex = sortedScoredEntries.findIndex((e) => e.restaurant.id === activeRestaurant.id);
            const rankNumber = activeRankIndex >= 0 ? activeRankIndex + 1 : 1;
            const isTop1 = activeRankIndex === 0;
            const theme = getRestaurantTheme(activeRankIndex >= 0 ? activeRankIndex : 0, activeRestaurant.priceTier);
            const isExpanded = expandedCardId === activeRestaurant.id;

            return (
              <div className="p-4 sm:p-5 bg-white text-[#11221E] space-y-3.5 animate-fade-in">
                {/* Row 1: Rank + Name + Audio Orb */}
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-bold text-xs shrink-0 ${theme.bg} ${theme.border} ${theme.text}`}
                    title={`Restaurante #${rankNumber}`}
                  >
                    <span>{isTop1 ? '★1' : rankNumber}</span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="font-serif font-bold text-lg text-[#11221E] leading-tight">
                      {activeRestaurant.name}
                    </h4>
                    {activeRestaurant.nameVi && activeRestaurant.nameVi !== activeRestaurant.name && (
                      <p className="text-xs text-[#4E635D] italic truncate mt-0.5" title={activeRestaurant.nameVi}>
                        {activeRestaurant.nameVi}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => speakLocalLanguage(activeRestaurant.nameVi || activeRestaurant.name, selectedCountry.language.bcp47)}
                    className="w-11 h-11 rounded-full bg-[#EAF5F1] hover:bg-[#0F6251] text-[#0F6251] hover:text-white border border-[#CBE4DB] transition-colors cursor-pointer flex items-center justify-center shrink-0"
                    title={`Escuchar pronunciación: ${activeRestaurant.nameVi || activeRestaurant.name}`}
                    aria-label={`Escuchar pronunciación de ${activeRestaurant.name}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Unboxed Metadata Line */}
                {renderMetaLine(activeRestaurant)}

                {/* Recommended Dish Prose */}
                <p className="text-xs sm:text-sm text-[#11221E] leading-relaxed">
                  <span className="text-[#0F6251] font-semibold mr-1.5">Plato estrella:</span>
                  <span>{activeRestaurant.mustOrderDish}</span>
                </p>

                {/* Action Row */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E3E8E5] flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleOpenMenuModal(activeRestaurant, 'dishes')}
                      className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 whitespace-nowrap"
                      title="Ver carta de platos, precios y fotos"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Ver carta</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenMenuModal(activeRestaurant, 'photos', 'menu_board')}
                      className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#EAF5F1] hover:bg-[#DCEEE8] text-[#0F6251] border border-[#CBE4DB] font-semibold text-xs transition-colors cursor-pointer active:scale-95 whitespace-nowrap"
                      title="Ver fotos reales de la carta con precios"
                    >
                      Precios
                    </button>

                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${activeRestaurant.name} ${activeRestaurant.address || activeRestaurant.city || selectedCountry.nameEs}`.trim())}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#11221E] border border-[#D7DFDA] font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      title="Abrir en Google Maps"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#C2272D]" />
                      <span>Maps</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAddToItineraryModal(activeRestaurant);
                        const activePlan = itineraryState.activePlan;
                        if (activePlan && activePlan.days.length > 0) {
                          setSelectedDayIdForAdd(activePlan.days[0].id);
                        }
                      }}
                      className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#11221E] border border-[#D7DFDA] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      title="Añadir a un día del itinerario"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#0F6251]" />
                      <span>Itinerario</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpandCard(activeRestaurant.id)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ml-auto"
                  >
                    <span>{isExpanded ? 'Menos' : 'Detalles'}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {isExpanded && renderRestaurantDetails(activeRestaurant)}
              </div>
            );
          })()}
        </div>
      ) : (
        /* LIST VIEW: Clean Porcelain Restaurant Cards */
        <div className="space-y-3">
          {sortedScoredEntries.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-[#D7DFDA] space-y-3">
              <UtensilsCrossed className="w-8 h-8 text-[#9DB0A8] mx-auto" />
              <h4 className="font-semibold text-[#11221E] text-sm">No hay restaurantes con los filtros actuales</h4>
              <p className="text-xs text-[#4E635D] max-w-md mx-auto leading-relaxed">
                Prueba a seleccionar todos los precios o todas las cocinas.
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBudgetPref('all');
                    setCuisineFilter('all');
                    setOnlyOpenNow(false);
                  }}
                  className="min-h-[40px] px-4 py-2 bg-[#11221E] hover:bg-[#0F6251] text-white rounded-full text-xs font-semibold transition-colors cursor-pointer"
                >
                  Restablecer filtros
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {sortedScoredEntries.map((entry, index) => {
                const { restaurant } = entry;
                const isTop1 = index === 0;
                const number = index + 1;
                const isExpanded = expandedCardId === restaurant.id;
                const isSelected = selectedRestaurant?.id === restaurant.id;
                const theme = getRestaurantTheme(index, restaurant.priceTier);

                return (
                  <div
                    key={restaurant.id}
                    id={`restaurant-card-${restaurant.id}`}
                    className={`p-4 sm:p-5 card-editorial text-[#10231F] rounded-2xl transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-3.5 ${
                      isSelected
                        ? 'border-[#0F6251] ring-2 ring-[#0F6251]/15'
                        : isTop1
                        ? 'border-[#0F6251]/55'
                        : 'border-[#D7DFDA] hover:border-[#0F6251]/50'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Row 1: Rank + Name + Audio Orb */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-bold text-xs shrink-0 ${theme.bg} ${theme.border} ${theme.text}`}
                          title={`Restaurante #${number}`}
                        >
                          <span>{isTop1 ? '★1' : number}</span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <h4 className="font-serif font-bold text-base sm:text-lg text-[#11221E] leading-tight">
                            {restaurant.name}
                          </h4>
                          {restaurant.nameVi && restaurant.nameVi !== restaurant.name && (
                            <p className="text-xs text-[#4E635D] italic truncate mt-0.5" title={restaurant.nameVi}>
                              {restaurant.nameVi}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakLocalLanguage(restaurant.nameVi || restaurant.name, selectedCountry.language.bcp47);
                          }}
                          className="w-11 h-11 rounded-full bg-[#EAF5F1] hover:bg-[#0F6251] text-[#0F6251] hover:text-white border border-[#CBE4DB] transition-colors cursor-pointer flex items-center justify-center shrink-0"
                          title={`Escuchar pronunciación: ${restaurant.nameVi || restaurant.name}`}
                          aria-label={`Escuchar pronunciación de ${restaurant.name}`}
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      {renderMetaLine(restaurant)}

                      <p className="text-xs sm:text-sm text-[#11221E] leading-relaxed">
                        <span className="text-[#0F6251] font-semibold mr-1.5">Plato estrella:</span>
                        <span>{restaurant.mustOrderDish}</span>
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E3E8E5] flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRestaurant(restaurant);
                              setViewMode('map');
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-colors whitespace-nowrap"
                            title="Ver este restaurante en el mapa"
                          >
                            <MapIcon className="w-3.5 h-3.5" />
                            <span>Mapa</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenMenuModal(restaurant, 'dishes')}
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#EAF5F1] hover:bg-[#DCEEE8] text-[#0F6251] border border-[#CBE4DB] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                            title="Ver carta de platos, precios y fotos"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Carta</span>
                          </button>

                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name} ${restaurant.address || restaurant.city || selectedCountry.nameEs}`.trim())}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#11221E] border border-[#D7DFDA] font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            title="Abrir en Google Maps"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#C2272D]" />
                            <span>Maps</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => {
                              setShowAddToItineraryModal(restaurant);
                              const activePlan = itineraryState.activePlan;
                              if (activePlan && activePlan.days.length > 0) {
                                setSelectedDayIdForAdd(activePlan.days[0].id);
                              }
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#11221E] border border-[#D7DFDA] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                            title="Añadir a un día del itinerario"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#0F6251]" />
                            <span>Plan</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleExpandCard(restaurant.id)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ml-auto"
                        >
                          <span>{isExpanded ? 'Menos' : 'Detalles'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {isExpanded && renderRestaurantDetails(restaurant)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Restaurant to Itinerary Modal */}
      {showAddToItineraryModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#11221E]/65 backdrop-blur-xs animate-fade-overlay"
            onClick={() => setShowAddToItineraryModal(null)}
          >
            <div
              className="bg-white rounded-[22px] max-w-sm w-full max-h-[88dvh] flex flex-col border border-[#D7DFDA] shadow-2xl overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-white/10 border border-white/15 text-[#7BE3C0] flex items-center justify-center shrink-0">
                    <UtensilsCrossed className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-serif font-bold text-base text-white leading-tight">
                      Añadir al itinerario
                    </h3>
                    <p className="text-xs text-white/70 truncate">
                      {showAddToItineraryModal.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddToItineraryModal(null)}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5 text-xs bg-[#F4F6F3]">
                <div>
                  <label className="block font-semibold text-[#11221E] mb-1.5">
                    Día del viaje
                  </label>
                  {itineraryState.activePlan?.days && itineraryState.activePlan.days.length > 0 ? (
                    <select
                      value={selectedDayIdForAdd}
                      onChange={(e) => setSelectedDayIdForAdd(e.target.value)}
                      className="w-full bg-white border border-[#D7DFDA] rounded-xl px-3 py-2.5 text-xs text-[#11221E] font-semibold focus:outline-none focus:border-[#0F6251]"
                    >
                      {itineraryState.activePlan.days.map((day) => (
                        <option key={day.id} value={day.id}>
                          Día {day.dayNumber}: {day.destinationCity}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[#0F6251] bg-[#EAF5F1] border border-[#CBE4DB] p-3 rounded-xl">
                      Crea un itinerario primero en la pestaña "Itinerario".
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-[#11221E] mb-1.5">
                    Momento del día
                  </label>
                  <select
                    value={selectedTimeSlot}
                    onChange={(e) => setSelectedTimeSlot(e.target.value)}
                    className="w-full bg-white border border-[#D7DFDA] rounded-xl px-3 py-2.5 text-xs text-[#11221E] font-semibold focus:outline-none focus:border-[#0F6251]"
                  >
                    <option value="Desayuno 08:30">Desayuno (08:30)</option>
                    <option value="Almuerzo 12:30">Almuerzo (12:30)</option>
                    <option value="Merienda / Café 16:30">Merienda / Café (16:30)</option>
                    <option value="Cena 19:30">Cena (19:30)</option>
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-white border border-[#D7DFDA] text-[#4E635D]">
                  <span className="font-semibold text-[#11221E]">Plato recomendado: </span>
                  <span>{showAddToItineraryModal.mustOrderDish}</span>
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-5 py-3.5 bg-white border-t border-[#E3E8E5] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddToItineraryModal(null)}
                  className="px-4 py-2 rounded-xl text-[#4E635D] hover:bg-[#F4F6F3] font-semibold text-xs cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAddToItinerary}
                  className="px-4 py-2 bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirmar</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Restaurant Menu & Reviews Photos Modal */}
      {viewingMenuRestaurant && (
        <RestaurantMenuModal
          restaurant={viewingMenuRestaurant}
          onClose={() => setViewingMenuRestaurant(null)}
          ratesData={ratesData}
          selectedCurrency={selectedCurrency}
          initialTab={menuModalInitialTab}
          initialPhotoCategory={menuModalInitialPhotoCategory}
        />
      )}

      {/* Manual City Selection Modal */}
      <CitySelectionModal
        isOpen={isCityModalOpen}
        onClose={() => {
          setIsCityModalOpen(false);
          setCityModalReason(null);
        }}
        onSelectCity={handleSelectCityFromModal}
        selectedCountry={selectedCountry}
        currentCityName={selectedCity}
        reasonMessage={cityModalReason}
        onRetryGps={handleRequestLocation}
        isLocatingGps={isLocating}
        onOpenPermissionsModal={onOpenPermissionsModal}
      />
    </div>
  );
};
