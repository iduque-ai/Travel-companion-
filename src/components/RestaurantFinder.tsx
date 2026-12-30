import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  UtensilsCrossed,
  MapPin,
  Volume2,
  Plus,
  Check,
  Search,
  Crosshair,
  X,
  Map as MapIcon,
  List,
  BookOpen,
  ShieldAlert,
  Loader2,
  ChevronDown,
  ExternalLink,
  Heart,
} from 'lucide-react';
import {
  RestaurantItem,
  RestaurantScoreBreakdown,
  BudgetPreference,
  CuisineFilterType,
  ExchangeRatesData,
  CurrencyCode,
} from '../types';
import { RAW_RESTAURANTS_DATA } from '../data/restaurants';
import { CountryProfile } from '../data/countries';
import {
  findNearestCityInCountry,
  isGoogleMapsAllowedForCountry,
} from '../utils/countryUtils';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import {
  filterStrictRestaurants,
  sortRestaurants,
  matchesCuisineFilter,
  matchesRestaurantSearchQuery,
  getRestaurantSearchRelevance,
  normalizeSearchText,
  CUISINE_OPTIONS_CONFIG,
} from '../utils/restaurantAlgorithm';
import { checkRestaurantOpenStatus } from '../utils/openingHours';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  HotelCardData,
  getSavedHotelCard,
  subscribeHotelCard,
} from '../utils/hotelStorage';
import {
  ActiveAllergySummary,
  getActiveAllergySummary,
  subscribeAllergyProfile,
} from '../utils/allergyProfileStorage';
import {
  getFavoriteRestaurantIds,
  toggleFavoriteRestaurantId,
  subscribeFavoriteRestaurants,
} from '../utils/restaurantFavorites';
import { RestaurantMap } from './RestaurantMap';
import { RestaurantMenuModal } from './RestaurantMenuModal';
import { CitySelectionModal } from './CitySelectionModal';
import { useItineraryState } from '../utils/useItineraryState';
import { getRobustBrowserGeolocation, getSmartGeolocation } from '../utils/geolocation';
import { CITY_COORDINATES_MAP, VietnamCityDestination } from '../data/cities';
import {
  getDestinationTimeContext,
  getRestaurantDietaryAlert,
} from '../utils/travelIntelligence';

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
  onNavigateToAllergies,
  onOpenPermissionsModal,
  selectedCurrency = 'EUR',
}) => {
  const defaultCityName = selectedCountry.cities[0]?.name || selectedCountry.capital;

  // Core streamlined state
  const [selectedCity, setSelectedCity] = useState<string>(defaultCityName);
  const [searchInput, setSearchInput] = useState<string>('');
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [cuisineFilter, setCuisineFilter] = useState<CuisineFilterType>('all');
  const [budgetPref, setBudgetPref] = useState<BudgetPreference>('all');
  const [onlyOpenNow, setOnlyOpenNow] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('list');

  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantItem | null>(null);
  const [viewingMenuRestaurant, setViewingMenuRestaurant] = useState<RestaurantItem | null>(null);
  const [showAddToItineraryModal, setShowAddToItineraryModal] = useState<RestaurantItem | null>(null);
  const [selectedDayIdForAdd, setSelectedDayIdForAdd] = useState<string>('');
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('Almuerzo 13:00');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // City selection & GPS state
  const [isCityModalOpen, setIsCityModalOpen] = useState<boolean>(false);
  const [cityModalReason, setCityModalReason] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);

  // Live restaurant search results (Places API or Web-Grounded Gemini)
  const [liveRestaurants, setLiveRestaurants] = useState<RestaurantItem[]>([]);
  const [liveSources, setLiveSources] = useState<Array<{ title?: string; url: string }>>([]);
  const [liveQueryKey, setLiveQueryKey] = useState<string>('');
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [isDietaryDetailOpen, setIsDietaryDetailOpen] = useState<boolean>(false);
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [savedHotel, setSavedHotel] = useState<HotelCardData | null>(() =>
    getSavedHotelCard(selectedCountry.code)
  );
  const [savedAllergies, setSavedAllergies] = useState<ActiveAllergySummary>(() =>
    getActiveAllergySummary(selectedCountry.code)
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    getFavoriteRestaurantIds(selectedCountry.code)
  );

  useScrollLock(Boolean(showAddToItineraryModal));

  useEffect(() => {
    setSavedHotel(getSavedHotelCard(selectedCountry.code));
    const unsubHotel = subscribeHotelCard((h) => setSavedHotel(h), selectedCountry.code);
    setSavedAllergies(getActiveAllergySummary(selectedCountry.code));
    const unsubAllergy = subscribeAllergyProfile(selectedCountry.code, setSavedAllergies);
    setFavoriteIds(getFavoriteRestaurantIds(selectedCountry.code));
    const unsubFavs = subscribeFavoriteRestaurants(selectedCountry.code, setFavoriteIds);
    return () => {
      unsubHotel();
      unsubAllergy();
      unsubFavs();
    };
  }, [selectedCountry.code]);

  // Reset cleanly when country changes
  useEffect(() => {
    setSelectedCity(selectedCountry.cities[0]?.name || selectedCountry.capital);
    setSearchInput('');
    setActiveQuery('');
    setCuisineFilter('all');
    setBudgetPref('all');
    setOnlyOpenNow(false);
    setOnlyFavorites(false);
    setSelectedRestaurant(null);
    setLiveRestaurants([]);
    setLiveSources([]);
    setLiveQueryKey('');
    setLiveError(null);
    setUserCoords(null);
    setIsDietaryDetailOpen(false);
  }, [selectedCountry.code, selectedCountry.capital, selectedCountry.cities]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const cityCoordsLookup = useMemo(() => {
    const map: Record<string, { lat: number; lng: number; zoom: number }> =
      selectedCountry.isVietnamLegacy ? { ...CITY_COORDINATES_MAP } : {};
    for (const c of selectedCountry.cities) {
      map[c.name] = { lat: c.lat, lng: c.lng, zoom: 13 };
    }
    return map;
  }, [selectedCountry]);

  const fallbackCenter = useMemo(() => {
    const firstCity = selectedCountry.cities[0];
    return {
      lat: firstCity?.lat ?? 35.6762,
      lng: firstCity?.lng ?? 139.6503,
    };
  }, [selectedCountry.cities]);

  const mapCenter = useMemo(() => {
    if (selectedCity === 'Cerca de mí' && userCoords) {
      return { lat: userCoords.lat, lng: userCoords.lng, zoom: 14 };
    }
    const preset = cityCoordsLookup[selectedCity];
    if (preset) return preset;
    return { lat: fallbackCenter.lat, lng: fallbackCenter.lng, zoom: 12 };
  }, [selectedCity, userCoords, cityCoordsLookup, fallbackCenter]);

  const allowGoogleMaps = isGoogleMapsAllowedForCountry(selectedCountry);

  const timeContext = useMemo(
    () => getDestinationTimeContext(selectedCountry.timeZone),
    [selectedCountry.timeZone]
  );

  const hotelCoords = useMemo(() => {
    if (
      savedHotel &&
      typeof savedHotel.lat === 'number' &&
      typeof savedHotel.lng === 'number' &&
      Number.isFinite(savedHotel.lat) &&
      Number.isFinite(savedHotel.lng)
    ) {
      return { lat: savedHotel.lat, lng: savedHotel.lng };
    }
    return null;
  }, [savedHotel]);

  const effectiveProximityCoords = userCoords || hotelCoords;
  const proximitySource: 'gps' | 'hotel' | null = userCoords ? 'gps' : hotelCoords ? 'hotel' : null;

  const savedAllergyHintQuery = useMemo(() => {
    if (savedAllergies.tags.length === 0) return '';
    return savedAllergies.labels.join(' ');
  }, [savedAllergies]);

  const dietaryAlert = useMemo(
    () =>
      getRestaurantDietaryAlert(
        selectedCountry.code,
        cuisineFilter,
        activeQuery || searchInput || savedAllergyHintQuery
      ),
    [selectedCountry.code, cuisineFilter, activeQuery, searchInput, savedAllergyHintQuery]
  );

  // Translate dropdown cuisine filter into a search hint when user selects a cuisine without typing
  const cuisineSearchTerm = useMemo(() => {
    if (activeQuery.trim()) return activeQuery.trim();
    switch (cuisineFilter) {
      case 'vegetarian':
        return 'vegano vegetariano';
      case 'seafood':
        return 'marisco pescado';
      case 'cafe':
        return 'café especialidad postres';
      case 'western':
        return 'occidental pizza bistró';
      case 'street_food':
        return 'street food comida callejera';
      default:
        return '';
    }
  }, [activeQuery, cuisineFilter]);

  const expectedLiveKey = `${selectedCountry.code}|${selectedCity}|${cuisineSearchTerm.toLowerCase()}`;

  // Fetch live restaurants (Places API or Gemini Web Search Grounding) when online
  const fetchLiveRestaurants = useCallback(
    async (
      city: string,
      query: string,
      requestKey: string,
      coords?: { lat: number; lng: number } | null
    ) => {
      if (!isOnline) return;
      // For Vietnam default view with no query, use instant curated offline catalog without waiting on network
      if (!allowGoogleMaps && !query.trim()) {
        setLiveRestaurants([]);
        setLiveSources([]);
        setLiveQueryKey('');
        return;
      }

      setIsLoadingLive(true);
      setLiveError(null);
      try {
        const targetCoords = coords || cityCoordsLookup[city] || fallbackCenter;

        const resp = await fetch('/api/restaurants/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: query.trim(),
            city,
            lat: targetCoords.lat,
            lng: targetCoords.lng,
            countryCode: selectedCountry.code,
            countryName: selectedCountry.nameEs,
            currencyCode: selectedCountry.currency.code,
          }),
        });
        const json = await resp.json();
        if (resp.ok && json.success && Array.isArray(json.restaurants)) {
          setLiveRestaurants(json.restaurants);
          setLiveSources(Array.isArray(json.sources) ? json.sources : []);
          setLiveQueryKey(requestKey);
        } else {
          setLiveRestaurants([]);
          setLiveSources([]);
          setLiveQueryKey('');
          if (query.trim()) {
            setLiveError(json.error || 'No se pudieron cargar resultados en vivo; mostrando catálogo guardado.');
          }
        }
      } catch {
        setLiveRestaurants([]);
        setLiveSources([]);
        setLiveQueryKey('');
        if (query.trim()) {
          setLiveError('Sin conexión para buscar en vivo; mostrando catálogo guardado.');
        }
      } finally {
        setIsLoadingLive(false);
      }
    },
    [
      isOnline,
      allowGoogleMaps,
      cityCoordsLookup,
      fallbackCenter,
      selectedCountry.code,
      selectedCountry.nameEs,
      selectedCountry.currency.code,
    ]
  );

  // Auto-fetch when city, submitted query, cuisine filter (when online & non-legacy or explicit), or online status changes
  useEffect(() => {
    if (!isOnline) {
      setLiveRestaurants([]);
      setLiveSources([]);
      setLiveQueryKey('');
      return;
    }
    const shouldFetchLive =
      allowGoogleMaps || Boolean(activeQuery.trim());
    if (!shouldFetchLive) {
      setLiveRestaurants([]);
      setLiveSources([]);
      setLiveQueryKey('');
      return;
    }
    fetchLiveRestaurants(
      selectedCity,
      cuisineSearchTerm,
      expectedLiveKey,
      selectedCity === 'Cerca de mí' ? userCoords : null
    );
  }, [
    isOnline,
    allowGoogleMaps,
    selectedCity,
    activeQuery,
    cuisineSearchTerm,
    expectedLiveKey,
    userCoords,
    fetchLiveRestaurants,
  ]);

  // Instant typed filter + merged local/live restaurant pool
  const effectiveTypedQuery = searchInput.trim() || activeQuery.trim();
  const hasFreshLiveResults =
    isOnline && liveRestaurants.length > 0 && liveQueryKey === expectedLiveKey;

  const baseRestaurants = useMemo(() => {
    const localCatalog = selectedCountry.isVietnamLegacy
      ? RAW_RESTAURANTS_DATA
      : selectedCountry.starterRestaurants;

    const cityScopedLocal =
      !selectedCity || selectedCity.startsWith('Todo ') || selectedCity === 'Cerca de mí'
        ? localCatalog
        : (() => {
            const exact = localCatalog.filter(
              (r) => r.city.toLowerCase() === selectedCity.toLowerCase()
            );
            return exact.length > 0 ? exact : localCatalog;
          })();

    if (hasFreshLiveResults) {
      // If user explicitly searched in Vietnam, put curated local matches first and append unique live web results
      if (selectedCountry.isVietnamLegacy && activeQuery.trim()) {
        const localMatches = cityScopedLocal.filter((r) =>
          matchesRestaurantSearchQuery(r, activeQuery)
        );
        const seen = new Set(localMatches.map((r) => normalizeSearchText(r.name)));
        const extras = liveRestaurants.filter(
          (r) => !seen.has(normalizeSearchText(r.name))
        );
        return [...localMatches, ...extras];
      }
      return liveRestaurants;
    }

    return cityScopedLocal;
  }, [
    hasFreshLiveResults,
    liveRestaurants,
    selectedCountry,
    selectedCity,
    activeQuery,
  ]);

  const filteredAndScored = useMemo(() => {
    const isUsingLocalOnly = !hasFreshLiveResults;
    const queryForLocalFilter = isUsingLocalOnly
      ? effectiveTypedQuery
      : searchInput.trim() && searchInput.trim().toLowerCase() !== activeQuery.trim().toLowerCase()
      ? searchInput.trim()
      : '';

    const strictResult = filterStrictRestaurants(
      baseRestaurants,
      effectiveTypedQuery ? 0 : 4.2,
      effectiveTypedQuery ? 1 : 10
    );
    const pool = strictResult.filtered.length > 0 ? strictResult.filtered : baseRestaurants;

    const filtered = pool.filter((r) => {
      if (cuisineFilter !== 'all' && !matchesCuisineFilter(r, cuisineFilter)) {
        // When live results already came specifically for this cuisine search, keep them
        if (!(hasFreshLiveResults && !activeQuery.trim())) {
          return false;
        }
      }
      if (budgetPref === 'budget' && r.priceTier > 1) return false;
      if (budgetPref === 'moderate' && r.priceTier !== 2) return false;
      if (budgetPref === 'fine' && r.priceTier < 3) return false;

      if (onlyOpenNow) {
        if (typeof r.isOpenNow === 'boolean') {
          if (!r.isOpenNow) return false;
        } else if (r.openingHours) {
          if (!checkRestaurantOpenStatus(r.openingHours).isOpen) return false;
        }
      }

      if (onlyFavorites && !favoriteIds.includes(r.id)) {
        return false;
      }

      if (queryForLocalFilter && !matchesRestaurantSearchQuery(r, queryForLocalFilter)) {
        return false;
      }
      return true;
    });

    const sorted = sortRestaurants(filtered, 'algorithm', budgetPref, {
      userCoords: effectiveProximityCoords,
      mealMoment: timeContext.mealMoment,
      destHour: timeContext.destHour,
    });
    if (effectiveTypedQuery) {
      sorted.sort((a, b) => {
        const relDiff =
          getRestaurantSearchRelevance(b.restaurant, effectiveTypedQuery) -
          getRestaurantSearchRelevance(a.restaurant, effectiveTypedQuery);
        if (relDiff !== 0) return relDiff;
        return b.breakdown.finalScore - a.breakdown.finalScore;
      });
    }
    return sorted;
  }, [
    baseRestaurants,
    hasFreshLiveResults,
    effectiveTypedQuery,
    searchInput,
    activeQuery,
    cuisineFilter,
    budgetPref,
    onlyOpenNow,
    onlyFavorites,
    favoriteIds,
    effectiveProximityCoords,
    timeContext.mealMoment,
    timeContext.destHour,
  ]);

  // Keep selected restaurant synced in map view
  const activeMapRestaurant = useMemo(() => {
    if (selectedRestaurant && filteredAndScored.some((e) => e.restaurant.id === selectedRestaurant.id)) {
      return selectedRestaurant;
    }
    return filteredAndScored[0]?.restaurant || null;
  }, [selectedRestaurant, filteredAndScored]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
  };

  const handleRequestLocation = async () => {
    setIsLocating(true);
    try {
      const gps = await getRobustBrowserGeolocation({ timeoutMs: 6000 });
      if (gps.success && gps.data) {
        const { latitude, longitude, accuracy } = gps.data.coords;
        setUserCoords({ lat: latitude, lng: longitude, accuracy });
        const nearest = findNearestCityInCountry(selectedCountry, latitude, longitude);
        if (nearest && nearest.distanceKm <= 80) {
          setSelectedCity('Cerca de mí');
          showToast(`Mostrando restaurantes cerca de ${nearest.cityName}`);
        } else {
          setSelectedCity('Cerca de mí');
          showToast('Ubicación actualizada');
        }
        return;
      }
      const fallback = await getSmartGeolocation();
      if (fallback.success && fallback.data) {
        setUserCoords({
          lat: fallback.data.coords.latitude,
          lng: fallback.data.coords.longitude,
        });
        setSelectedCity('Cerca de mí');
        showToast('Ubicación aproximada detectada');
      } else {
        setCityModalReason('No pudimos obtener tu GPS. Elige una ciudad manualmente.');
        setIsCityModalOpen(true);
      }
    } catch {
      setCityModalReason('No pudimos obtener tu GPS. Elige una ciudad manualmente.');
      setIsCityModalOpen(true);
    } finally {
      setIsLocating(false);
    }
  };

  const handleSelectCityFromModal = (city: VietnamCityDestination) => {
    setSelectedCity(city.name);
    setSelectedRestaurant(null);
    setIsCityModalOpen(false);
    setCityModalReason(null);
  };

  const handleOpenItineraryModal = (restaurant: RestaurantItem) => {
    setShowAddToItineraryModal(restaurant);
    const activePlan = itineraryState.activePlan;
    if (activePlan && activePlan.days.length > 0) {
      setSelectedDayIdForAdd(activePlan.days[0].id);
    }
  };

  const handleConfirmAddToItinerary = () => {
    if (!showAddToItineraryModal || !selectedDayIdForAdd || !itineraryState.activePlan) return;
    itineraryState.addCustomStopToDay(
      itineraryState.activePlan.id,
      selectedDayIdForAdd,
      showAddToItineraryModal.name,
      selectedTimeSlot,
      showAddToItineraryModal.avgPriceVnd || 0,
      `${showAddToItineraryModal.district} · ${showAddToItineraryModal.mustOrderDish}`
    );
    showToast(`Añadido "${showAddToItineraryModal.name}" a tu itinerario`);
    setShowAddToItineraryModal(null);
  };

  const hasActiveFilters =
    cuisineFilter !== 'all' ||
    budgetPref !== 'all' ||
    onlyOpenNow ||
    onlyFavorites ||
    activeQuery.length > 0 ||
    searchInput.trim().length > 0;

  const getPriceLabel = (tier: number) => '€'.repeat(Math.min(3, Math.max(1, tier)));

  const getOpenLabel = (r: RestaurantItem): { text: string; isOpen: boolean } | null => {
    if (typeof r.isOpenNow === 'boolean') {
      return { text: r.isOpenNow ? 'Abierto' : 'Cerrado', isOpen: r.isOpenNow };
    }
    if (r.openingHours) {
      const status = checkRestaurantOpenStatus(r.openingHours);
      return { text: status.isOpen ? 'Abierto' : 'Cerrado', isOpen: status.isOpen };
    }
    return null;
  };

  const renderRestaurantCard = (
    restaurant: RestaurantItem,
    index: number,
    breakdown?: RestaurantScoreBreakdown,
    isMapSelected = false
  ) => {
    const openInfo = getOpenLabel(restaurant);
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${restaurant.name} ${restaurant.address || restaurant.city || selectedCountry.nameEs}`.trim()
    )}`;
    const summaryLine = restaurant.description || restaurant.mustOrderDish;

    // Single subtle inline signal (never stacked pills) prioritizing tourist-trap warning > ideal time > local gem
    const subtleSignal: { label: string; className: string; title?: string } | null =
      breakdown?.authenticityStatus === 'tourist_trap_risk'
        ? {
            label: 'Posible turístico',
            className: 'text-amber-700 dark:text-amber-400 font-medium',
            title: breakdown.authenticityReason || 'Señales de zona o perfil turístico',
          }
        : breakdown?.mealMomentMatch === 'ideal'
        ? {
            label: 'Ideal ahora',
            className: 'text-[#E5484D] dark:text-[#F06469] font-medium',
            title: `Encaja con la hora actual (${timeContext.mealLabel.toLowerCase()})`,
          }
        : breakdown?.authenticityStatus === 'authentic_local'
        ? {
            label: 'Muy local',
            className: 'text-emerald-700 dark:text-emerald-400 font-medium',
            title: 'Perfil tradicional y buena reputación orgánica',
          }
        : null;

    return (
      <article
        key={restaurant.id}
        className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1A1A1E] border transition-all flex flex-col justify-between gap-3.5 shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-none ${
          isMapSelected
            ? 'border-[#E5484D] dark:border-[#F06469] ring-1 ring-[#E5484D]/20 dark:ring-[#F06469]/25'
            : 'border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#D4D4DC] dark:hover:border-[#3A3A44]'
        }`}
      >
        <div className="space-y-2.5">
          {/* Row 1: Rank + Name + Audio */}
          <div className="flex items-start gap-3">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center font-sans font-bold text-xs shrink-0 mt-0.5 tabular-nums ${
                index === 0
                  ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                  : 'bg-[#F3F3F5] dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border border-[#E7E7EC] dark:border-[#2B2B33]'
              }`}
            >
              {index + 1}
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-display font-bold text-base sm:text-[17px] text-[#18181B] dark:text-[#F4F4F5] leading-snug tracking-tight">
                {restaurant.name}
              </h3>

              {/* Single Clean Zero-Pill Metadata Line */}
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-1 flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                  <span className="text-[#E5484D] dark:text-[#F06469]">★</span> {restaurant.rating.toFixed(1)}
                </span>
                <span className="tabular-nums">
                  ({restaurant.reviewsCount.toLocaleString('es-ES')})
                </span>
                <span>·</span>
                <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {getPriceLabel(restaurant.priceTier)}
                </span>
                {openInfo && (
                  <>
                    <span>·</span>
                    <span
                      className={
                        openInfo.isOpen
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                      }
                    >
                      {openInfo.text}
                    </span>
                  </>
                )}
                {restaurant.district && (
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[160px]">{restaurant.district}</span>
                  </span>
                )}
                {breakdown?.distanceKm !== undefined && breakdown.distanceKm <= 25 && (
                  <span
                    className="inline-flex items-center gap-1.5 tabular-nums text-[#52525B] dark:text-[#A1A1AA]"
                    title={
                      proximitySource === 'hotel' && savedHotel
                        ? `Distancia desde ${savedHotel.name}`
                        : 'Distancia desde tu ubicación'
                    }
                  >
                    <span aria-hidden="true">·</span>
                    <span>
                      {breakdown.distanceKm < 1.5
                        ? `${Math.max(1, Math.round(breakdown.distanceKm * 13))} min${
                            proximitySource === 'hotel' ? ' del hotel' : ''
                          }`
                        : `${breakdown.distanceKm.toFixed(1).replace('.', ',')} km${
                            proximitySource === 'hotel' ? ' del hotel' : ''
                          }`}
                    </span>
                  </span>
                )}
                {subtleSignal && (
                  <span className="inline-flex items-center gap-1.5" title={subtleSignal.title}>
                    <span aria-hidden="true">·</span>
                    <span className={subtleSignal.className}>{subtleSignal.label}</span>
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = toggleFavoriteRestaurantId(selectedCountry.code, restaurant.id);
                  setFavoriteIds(next);
                  showToast(
                    next.includes(restaurant.id)
                      ? `Guardado en favoritos: ${restaurant.name}`
                      : `Quitado de favoritos: ${restaurant.name}`
                  );
                }}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  favoriteIds.includes(restaurant.id)
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469]'
                    : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#E5484D]'
                }`}
                title={
                  favoriteIds.includes(restaurant.id)
                    ? 'Quitar de guardados'
                    : 'Guardar restaurante para tu viaje'
                }
                aria-label={
                  favoriteIds.includes(restaurant.id)
                    ? `Quitar ${restaurant.name} de guardados`
                    : `Guardar ${restaurant.name}`
                }
              >
                <Heart
                  className={`w-4 h-4 ${favoriteIds.includes(restaurant.id) ? 'fill-current' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  speakLocalLanguage(restaurant.nameVi || restaurant.name, selectedCountry.language.bcp47)
                }
                className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                title={`Escuchar pronunciación de ${restaurant.name}`}
                aria-label={`Escuchar pronunciación de ${restaurant.name}`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Concise specialty / description */}
          {summaryLine && (
            <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed line-clamp-2">
              {summaryLine}
            </p>
          )}
        </div>

        {/* Clean 3-Action Footer */}
        <div className="pt-3 border-t border-[#F0F0F4] dark:border-[#25252C] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewingMenuRestaurant(restaurant)}
            className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Ver carta</span>
          </button>

          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
            <span>Ruta</span>
          </a>

          <button
            type="button"
            onClick={() => handleOpenItineraryModal(restaurant)}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            title="Añadir al itinerario"
          >
            <Plus className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
            <span>Plan</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <section className="space-y-4">
      {/* Subtle Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-xs font-semibold shadow-lg flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-[#E5484D]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Clean Header Row */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
            Dónde comer
          </h2>
          <p className="text-xs sm:text-sm text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
            {isLoadingLive
              ? `Buscando sitios en ${selectedCity}...`
              : `${filteredAndScored.length} restaurantes en ${selectedCity} · Priorizados para ${timeContext.mealLabel.toLowerCase()} y locales auténticos`}
          </p>
        </div>

        {/* Clean 2-Option Segmented View Toggle */}
        <div className="inline-flex items-center p-1 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#2B2B33] shadow-[0_1px_3px_rgba(24,24,27,0.04)]">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Lista</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              viewMode === 'map'
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>Mapa</span>
          </button>
        </div>
      </div>

      {/* Unified Search & Compact Filters Card */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-none space-y-3">
        {/* Row 1: Search Pill + City Picker + GPS */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={`Buscar ramen, café, tapas o nombre en ${selectedCity}...`}
                className="w-full min-h-[44px] pl-10 pr-9 rounded-full bg-[#F5F5F7] dark:bg-[#232329] border border-transparent focus:border-[#E5484D] dark:focus:border-[#F06469] focus:bg-white dark:focus:bg-[#1A1A1E] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] focus:outline-none transition-colors"
              />
              {(searchInput || activeQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setActiveQuery('');
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={isLoadingLive}
              className="min-h-[44px] px-4 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113] text-xs font-semibold transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-70"
            >
              {isLoadingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>{isLoadingLive ? 'Buscando...' : 'Buscar'}</span>
            </button>
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCityModalReason(null);
                setIsCityModalOpen(true);
              }}
              className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-full bg-[#F5F5F7] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
              <span>{selectedCity}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              onClick={handleRequestLocation}
              disabled={isLocating}
              className="min-h-[44px] px-3.5 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white border border-[#FECDD3] dark:border-[#542228] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              title="Buscar restaurantes cerca de tu ubicación GPS"
            >
              {isLocating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Crosshair className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Cerca</span>
            </button>
          </div>
        </div>

        {/* Row 2: Single-row horizontally scrollable filters + smart meal-time chip */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <div className="relative shrink-0">
            <select
              aria-label="Tipo de cocina"
              value={cuisineFilter}
              onChange={(e) => setCuisineFilter(e.target.value as CuisineFilterType)}
              className="w-[108px] sm:w-auto truncate appearance-none min-h-[36px] pl-3 pr-7 rounded-full bg-[#F5F5F7] dark:bg-[#232329] border border-transparent hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D] cursor-pointer"
            >
              {CUISINE_OPTIONS_CONFIG.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.id === 'all' ? 'Cocina' : opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative shrink-0">
            <select
              aria-label="Presupuesto"
              value={budgetPref}
              onChange={(e) => setBudgetPref(e.target.value as BudgetPreference)}
              className="w-[92px] sm:w-auto truncate appearance-none min-h-[36px] pl-3 pr-7 rounded-full bg-[#F5F5F7] dark:bg-[#232329] border border-transparent hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D] cursor-pointer"
            >
              <option value="all">Precio</option>
              <option value="budget">€ Económico</option>
              <option value="moderate">€€ Moderado</option>
              <option value="fine">€€€ Especial</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
          </div>

          <button
            type="button"
            onClick={() => setOnlyOpenNow((v) => !v)}
            className={`shrink-0 min-h-[36px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              onlyOpenNow
                ? 'bg-[#E5484D] text-white border-[#E5484D]'
                : 'bg-[#F5F5F7] dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border-transparent hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
          >
            Abierto ahora
          </button>

          <button
            type="button"
            onClick={() => {
              if (timeContext.mealMoment === 'breakfast' || timeContext.mealMoment === 'snack') {
                setCuisineFilter('cafe');
                setSearchInput('');
                setActiveQuery('');
              } else {
                setOnlyOpenNow(true);
                setCuisineFilter('all');
              }
            }}
            title={`${timeContext.destTimeFormatted} en ${selectedCountry.nameEs}: ${timeContext.mealSuggestion}`}
            className="shrink-0 min-h-[36px] px-3 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#381B1F] text-[#E5484D] dark:text-[#F06469] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums"
          >
            {timeContext.destTimeFormatted} · {timeContext.mealLabel}
          </button>

          {favoriteIds.length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`shrink-0 min-h-[36px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                onlyFavorites
                  ? 'bg-[#E5484D] text-white border-[#E5484D]'
                  : 'bg-[#F5F5F7] dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border-transparent hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : 'text-[#E5484D]'}`} />
              <span>Guardados ({favoriteIds.length})</span>
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setCuisineFilter('all');
                setBudgetPref('all');
                setOnlyOpenNow(false);
                setOnlyFavorites(false);
                setSearchInput('');
                setActiveQuery('');
              }}
              className="shrink-0 min-h-[36px] px-2 text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer whitespace-nowrap"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Slim 1-Row Allergy Strip OR Expandable Contextual Hidden-Ingredient Alert */}
      {onNavigateToAllergies && (
        <div
          className={`px-3.5 py-2.5 rounded-2xl border transition-colors ${
            dietaryAlert
              ? 'bg-[#FFF7F7] dark:bg-[#241618] border-[#FECDD3] dark:border-[#542228]'
              : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33]'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldAlert className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                {dietaryAlert
                  ? savedAllergies.labels.length > 0 && !activeQuery.trim() && !searchInput.trim()
                    ? `Tus alergias (${savedAllergies.labels.slice(0, 2).join(', ')}) · Ingredientes ocultos en ${selectedCountry.nameEs}`
                    : `${dietaryAlert.headline} en ${selectedCountry.nameEs}`
                  : `¿Alergias o dieta? Ficha en ${selectedCountry.language.nameEs}`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {dietaryAlert && (
                <button
                  type="button"
                  onClick={() => setIsDietaryDetailOpen((v) => !v)}
                  aria-expanded={isDietaryDetailOpen}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap py-1"
                >
                  <span>{isDietaryDetailOpen ? 'Ocultar' : 'Detalles'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${isDietaryDetailOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateToAllergies}
                className="min-h-[32px] px-3 rounded-full border border-[#E5484D]/35 dark:border-[#F06469]/40 bg-[#FFF1F2]/70 dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {dietaryAlert ? 'Ficha' : 'Abrir ficha'}
              </button>
            </div>
          </div>

          {dietaryAlert && isDietaryDetailOpen && (
            <ul className="mt-2 pt-2 border-t border-[#FECDD3]/60 dark:border-[#542228] space-y-1 text-xs text-[#52525B] dark:text-[#D4D4D8] leading-relaxed">
              {dietaryAlert.traps.map((trap, idx) => (
                <li key={idx}>• {trap}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Live Error Banner (if any) */}
      {liveError && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
          {liveError}
        </div>
      )}

      {/* MAIN CONTENT: MAP OR LIST */}
      {viewMode === 'map' ? (
        <div className="space-y-4">
          <div className="rounded-2xl overflow-hidden border border-[#ECECF0] dark:border-[#2B2B33] bg-white dark:bg-[#1A1A1E]">
            <RestaurantMap
              center={{ lat: mapCenter.lat, lng: mapCenter.lng }}
              zoom={mapCenter.zoom}
              items={filteredAndScored}
              selectedRestaurantId={activeMapRestaurant?.id || null}
              onSelectRestaurant={(r) => setSelectedRestaurant(r)}
              onViewMenu={(r) => setViewingMenuRestaurant(r)}
              userLocation={userCoords}
              allowGoogleMaps={allowGoogleMaps}
              className="h-[380px] sm:h-[460px] w-full"
            />
          </div>

          {activeMapRestaurant && (() => {
            const activeIdx = filteredAndScored.findIndex((e) => e.restaurant.id === activeMapRestaurant.id);
            const activeEntry = activeIdx >= 0 ? filteredAndScored[activeIdx] : null;
            return (
              <div>
                {renderRestaurantCard(
                  activeMapRestaurant,
                  Math.max(0, activeIdx),
                  activeEntry?.breakdown,
                  true
                )}
              </div>
            );
          })()}
        </div>
      ) : isLoadingLive && (filteredAndScored.length === 0 || (Boolean(activeQuery.trim()) && !hasFreshLiveResults)) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-44 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] animate-pulse p-5 space-y-3"
            >
              <div className="h-5 w-2/3 rounded bg-[#ECECF0] dark:bg-[#27272F]" />
              <div className="h-3.5 w-1/2 rounded bg-[#F3F3F5] dark:bg-[#232329]" />
              <div className="h-3.5 w-5/6 rounded bg-[#F3F3F5] dark:bg-[#232329]" />
            </div>
          ))}
        </div>
      ) : filteredAndScored.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-[#1A1A1E] rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] space-y-3">
          <UtensilsCrossed className="w-8 h-8 text-[#A1A1AA] mx-auto" />
          <h3 className="font-display font-bold text-base text-[#18181B] dark:text-[#F4F4F5]">
            {effectiveTypedQuery
              ? `No encontramos «${effectiveTypedQuery}» en el catálogo local de ${selectedCity}`
              : 'No hay restaurantes con estos filtros'}
          </h3>
          <p className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
            {effectiveTypedQuery && isOnline && activeQuery.trim() !== effectiveTypedQuery
              ? 'Pulsa «Buscar» para buscar sitios reales en internet para esta ciudad.'
              : 'Prueba a quitar algún filtro o abrir la búsqueda directa en Google Maps.'}
          </p>
          <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
            {effectiveTypedQuery && isOnline && activeQuery.trim() !== effectiveTypedQuery && (
              <button
                type="button"
                onClick={() => setActiveQuery(effectiveTypedQuery)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Buscar «{effectiveTypedQuery}» en vivo</span>
              </button>
            )}
            {effectiveTypedQuery && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${effectiveTypedQuery} restaurante ${selectedCity} ${selectedCountry.nameEs}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#E5484D]" />
                <span>Abrir en Google Maps</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setCuisineFilter('all');
                setBudgetPref('all');
                setOnlyOpenNow(false);
                setSearchInput('');
                setActiveQuery('');
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-xs font-semibold cursor-pointer"
            >
              Restablecer filtros
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredAndScored.map((entry, idx) =>
              renderRestaurantCard(
                entry.restaurant,
                idx,
                entry.breakdown,
                selectedRestaurant?.id === entry.restaurant.id
              )
            )}
          </div>

          {hasFreshLiveResults && liveSources.length > 0 && (
            <div className="px-4 py-3 rounded-xl bg-[#FAFAFA] dark:bg-[#16161A] border border-[#ECECF0] dark:border-[#26262E] flex items-center gap-2 flex-wrap text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Fuentes web:</span>
              {liveSources.map((src, i) => (
                <a
                  key={`${src.url}-${i}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#E5484D] dark:text-[#F06469] hover:underline max-w-[200px] truncate"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">{src.title || src.url.replace(/^https?:\/\//, '')}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add to Itinerary Modal */}
      {showAddToItineraryModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-xs animate-fade-overlay"
            onClick={() => setShowAddToItineraryModal(null)}
          >
            <div
              className="bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] rounded-t-3xl sm:rounded-2xl max-w-sm w-full border border-[#ECECF0] dark:border-[#2B2B33] shadow-2xl overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-base truncate">Añadir al itinerario</h3>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                    {showAddToItineraryModal.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddToItineraryModal(null)}
                  className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] flex items-center justify-center cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold mb-1.5">Día del viaje</label>
                  {itineraryState.activePlan?.days && itineraryState.activePlan.days.length > 0 ? (
                    <select
                      value={selectedDayIdForAdd}
                      onChange={(e) => setSelectedDayIdForAdd(e.target.value)}
                      className="w-full min-h-[42px] bg-[#F5F5F7] dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#2B2B33] rounded-xl px-3 text-xs font-semibold focus:outline-none focus:border-[#E5484D]"
                    >
                      {itineraryState.activePlan.days.map((day) => (
                        <option key={day.id} value={day.id}>
                          Día {day.dayNumber}: {day.destinationCity}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[#E5484D] dark:text-[#F06469] bg-[#FFF1F2] dark:bg-[#2A1619] p-3 rounded-xl">
                      Crea un itinerario primero en la pestaña "Mi viaje".
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold mb-1.5">Momento</label>
                  <select
                    value={selectedTimeSlot}
                    onChange={(e) => setSelectedTimeSlot(e.target.value)}
                    className="w-full min-h-[42px] bg-[#F5F5F7] dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#2B2B33] rounded-xl px-3 text-xs font-semibold focus:outline-none focus:border-[#E5484D]"
                  >
                    <option value="Desayuno 08:30">Desayuno (08:30)</option>
                    <option value="Almuerzo 13:00">Almuerzo (13:00)</option>
                    <option value="Merienda / Café 16:30">Merienda / Café (16:30)</option>
                    <option value="Cena 20:00">Cena (20:00)</option>
                  </select>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddToItineraryModal(null)}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAddToItinerary}
                  disabled={!selectedDayIdForAdd}
                  className="min-h-[40px] px-4 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Streamlined Menu Modal */}
      {viewingMenuRestaurant && (
        <RestaurantMenuModal
          restaurant={viewingMenuRestaurant}
          onClose={() => setViewingMenuRestaurant(null)}
          ratesData={ratesData}
          selectedCurrency={selectedCurrency}
          selectedCountry={selectedCountry}
        />
      )}

      {/* City Picker Modal */}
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
    </section>
  );
};
