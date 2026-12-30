import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  MapPin,
  Clock,
  Ticket,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Navigation,
  ExternalLink,
  Volume2,
  Sparkles,
  Share2,
  Copy,
  Check,
  ChevronRight,
  ChevronDown,
  Info,
  Compass,
  AlertTriangle,
  Download,
  Layers,
  Wand2,
  X,
  Edit2,
  Eye,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Flame,
  ArrowRight,
  Building2,
  Droplets,
  CreditCard,
  TrainFront,
  Plug,
  Users,
  Plane,
  Receipt,
} from 'lucide-react';
import {
  ItineraryPlan,
  ItineraryDay,
  ItineraryStop,
  PointOfInterest,
  ExchangeRatesData,
  CurrencyCode,
} from '../types';
import { ItineraryState } from '../utils/useItineraryState';
import { POINTS_OF_INTEREST, REGION_PACKS } from '../data/pois';
import { EditorialBanner } from './EditorialBanner';
import { useCountryEditorialPhotos } from '../utils/editorialImages';
import { VIETNAM_CITIES_CATALOG, VietnamCityDestination } from '../data/cities';
import { DEFAULT_ITINERARIES } from '../data/defaultItineraries';
import { TripInteractiveMap } from './TripInteractiveMap';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { optimizeStopsOrder, buildMultiStopGoogleMapsUrl } from '../utils/routeOptimizer';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { CountryProfile } from '../data/countries';
import {
  buildDefaultItinerariesForCountry,
  calculateHomeToLocalRate,
  formatLocalCurrency,
  isGoogleMapsAllowedForCountry,
} from '../utils/countryUtils';
import { useScrollLock } from '../hooks/useScrollLock';
import { BigScreenPayload } from './BigScreenCardModal';
import {
  HotelCardData,
  getSavedHotelCard,
  subscribeHotelCard,
  buildHotelBigScreenPayload,
} from '../utils/hotelStorage';
import { buildHotelDirectionsUrl } from '../utils/hotelParser';
import {
  getCountrySurvivalGuide,
  getDestinationTimeContext,
} from '../utils/travelIntelligence';
import { CountryChecklistCard } from './CountryChecklistCard';
import { addTravelExpense } from '../utils/expenseStorage';

interface TripPlannerProps {
  ratesData: ExchangeRatesData;
  isOnline: boolean;
  itineraryState: ItineraryState;
  selectedCurrency?: CurrencyCode;
  selectedCountry: CountryProfile;
  onStartFreeTour?: (poi: PointOfInterest) => void;
  onOpenPermissionsModal?: () => void;
  onOpenHotelModal?: () => void;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
  onOpenCloudModal?: (section?: 'backup' | 'shared') => void;
  onOpenOfflinePackModal?: () => void;
}

export const TripPlanner: React.FC<TripPlannerProps> = ({
  ratesData,
  isOnline,
  itineraryState,
  selectedCurrency = 'EUR',
  selectedCountry,
  onStartFreeTour,
  onOpenPermissionsModal,
  onOpenHotelModal,
  onOpenBigScreen,
  onOpenCloudModal,
  onOpenOfflinePackModal,
}) => {
  const {
    plans,
    activePlan,
    activePlanId,
    selectedDayId,
    currentDay,
    setSelectedDayId,
    setActivePlanId,
    updatePlans,
    addPoiToDay,
    addCustomStopToDay,
    removeStopFromDay,
    toggleStopVisited,
    reorderStopsInDay,
    addDay,
    removeDay,
    updateDay,
    updatePlanTitle,
    createNewPersonalPlan,
    clearPlanStops,
  } = itineraryState;

  const allowGoogleMaps = isGoogleMapsAllowedForCountry(selectedCountry);
  const rideAppLabel = selectedCountry.language.rideAppName || 'Taxi';
  const sameCurrency = selectedCurrency === selectedCountry.currency.code;
  const countryPhotos = useCountryEditorialPhotos(selectedCountry, isOnline);
  const survivalGuide = useMemo(
    () => getCountrySurvivalGuide(selectedCountry),
    [selectedCountry]
  );
  const timeContext = useMemo(
    () => getDestinationTimeContext(selectedCountry.timeZone),
    [selectedCountry.timeZone]
  );

  // Currency calculations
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
      return `${val.toFixed(2).replace('.', ',')} ${currInfo.symbol}`;
    },
    [homeToLocalRate, selectedCurrency, currInfo]
  );

  const formatLocalAmount = useCallback(
    (localAmount: number, compact = false) =>
      formatLocalCurrency(localAmount, selectedCountry, { compact }),
    [selectedCountry]
  );

  // Country-scoped catalogs
  const countryPois = useMemo<PointOfInterest[]>(() => {
    return selectedCountry.isVietnamLegacy ? POINTS_OF_INTEREST : selectedCountry.starterPois;
  }, [selectedCountry]);

  const countryCitiesCatalog = useMemo<VietnamCityDestination[]>(() => {
    if (selectedCountry.isVietnamLegacy) return VIETNAM_CITIES_CATALOG;
    return selectedCountry.cities.map((c) => ({
      id: c.id,
      name: c.name,
      nameEs: c.name,
      nameVi: c.localName,
      region: c.regionLabel,
      regionId: c.id,
      lat: c.lat,
      lng: c.lng,
      zoom: 13,
      description: c.description,
      icon: selectedCountry.flag,
      badge: c.regionLabel || selectedCountry.nameEs,
      highlights: c.sampleLandmarks || [],
      famousDishes: [],
    }));
  }, [selectedCountry]);

  const inspirationTemplates = useMemo<ItineraryPlan[]>(() => {
    return selectedCountry.isVietnamLegacy
      ? DEFAULT_ITINERARIES
      : buildDefaultItinerariesForCountry(selectedCountry);
  }, [selectedCountry]);

  // Layout View mode: 'split' (Map on top/side + Stops) vs 'map-expanded' vs 'list-only'
  const [mapExpanded, setMapExpanded] = useState<boolean>(false);
  const [mapEngine, setMapEngine] = useState<'google' | 'osm'>(() => {
    return isOnline && allowGoogleMaps ? 'google' : 'osm';
  });
  const [isPracticalGuideOpen, setIsPracticalGuideOpen] = useState<boolean>(false);
  const [loggedTicketStopIds, setLoggedTicketStopIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setMapEngine(isOnline && allowGoogleMaps ? 'google' : 'osm');
  }, [isOnline, allowGoogleMaps]);

  useEffect(() => {
    setIsPracticalGuideOpen(false);
    setLoggedTicketStopIds({});
  }, [selectedCountry.code]);

  // Modal states
  const [isAddPoiModalOpen, setIsAddPoiModalOpen] = useState<boolean>(false);
  const [isCustomStopModalOpen, setIsCustomStopModalOpen] = useState<boolean>(false);
  const [isCitySelectorOpen, setIsCitySelectorOpen] = useState<boolean>(false);
  const [isInspirationModalOpen, setIsInspirationModalOpen] = useState<boolean>(false);
  const [isEditTripTitleOpen, setIsEditTripTitleOpen] = useState<boolean>(false);
  const [selectedPoiDetail, setSelectedPoiDetail] = useState<PointOfInterest | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => void;
  } | null>(null);

  // Form states
  const [customStopName, setCustomStopName] = useState<string>('');
  const [customStopTimeSlot, setCustomStopTimeSlot] = useState<string>('Mañana 10:00');
  const [customStopCostVnd, setCustomStopCostVnd] = useState<number>(0);
  const [customStopNotes, setCustomStopNotes] = useState<string>('');
  const [newTripTitleInput, setNewTripTitleInput] = useState<string>('');

  // Lock background scrolling when any modal is open
  const isAnyModalOpen = Boolean(
    confirmDialog ||
    selectedPoiDetail ||
    isAddPoiModalOpen ||
    isCustomStopModalOpen ||
    isCitySelectorOpen ||
    isInspirationModalOpen ||
    isEditTripTitleOpen
  );
  useScrollLock(isAnyModalOpen);

  useEffect(() => {
    if (!isAnyModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDialog) setConfirmDialog(null);
        else if (selectedPoiDetail) setSelectedPoiDetail(null);
        else if (isEditTripTitleOpen) setIsEditTripTitleOpen(false);
        else if (isCustomStopModalOpen) setIsCustomStopModalOpen(false);
        else if (isCitySelectorOpen) setIsCitySelectorOpen(false);
        else if (isInspirationModalOpen) setIsInspirationModalOpen(false);
        else if (isAddPoiModalOpen) setIsAddPoiModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isAnyModalOpen,
    confirmDialog,
    selectedPoiDetail,
    isEditTripTitleOpen,
    isCustomStopModalOpen,
    isCitySelectorOpen,
    isInspirationModalOpen,
    isAddPoiModalOpen,
  ]);

  // Toast / notification banner
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedGrabId, setCopiedGrabId] = useState<string | null>(null);
  const [savedHotel, setSavedHotel] = useState<HotelCardData | null>(() =>
    getSavedHotelCard(selectedCountry.code)
  );
  const [copiedHotelGrab, setCopiedHotelGrab] = useState<boolean>(false);

  useEffect(() => {
    setSavedHotel(getSavedHotelCard(selectedCountry.code));
    return subscribeHotelCard((h) => setSavedHotel(h), selectedCountry.code);
  }, [selectedCountry.code]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Current Day info
  const day = currentDay || activePlan?.days[0] || null;

  // Find destination city configuration
  const currentCityConfig = useMemo(() => {
    const fallbackCity = countryCitiesCatalog[0] || VIETNAM_CITIES_CATALOG[1];
    if (!day) return fallbackCity;
    const found = countryCitiesCatalog.find(
      (c) =>
        c.name.toLowerCase() === day.destinationCity.toLowerCase() ||
        c.nameVi.toLowerCase() === day.destinationCity.toLowerCase() ||
        c.nameEs.toLowerCase().includes(day.destinationCity.toLowerCase())
    );
    return found || fallbackCity;
  }, [day, countryCitiesCatalog]);

  // Recommended POIs for current city
  const cityRecommendedPois = useMemo(() => {
    if (!day) return [];
    const exact = countryPois.filter(
      (p) =>
        p.city.toLowerCase() === day.destinationCity.toLowerCase() ||
        p.regionId === currentCityConfig.regionId
    );
    return exact.length > 0 ? exact : countryPois;
  }, [day, currentCityConfig, countryPois]);

  // Stops of current day mapped with coordinates
  const dayStopsWithPois = useMemo(() => {
    if (!day) return [];
    return day.stops.map((stop, index) => {
      const poi = stop.poiId ? countryPois.find((p) => p.id === stop.poiId) : undefined;
      return {
        stop,
        stopId: stop.id,
        isVisited: stop.isVisited,
        timeSlot: stop.timeSlot,
        index: index + 1,
        poi,
        title: stop.customName || poi?.nameEs || 'Parada',
        vietnameseTitle: poi?.nameVi || '',
        lat: poi ? poi.lat : currentCityConfig.lat + (index * 0.005 - 0.01),
        lng: poi ? poi.lng : currentCityConfig.lng + (index * 0.005 - 0.01),
        ticketVnd: stop.ticketVnd || poi?.ticketVnd || 0,
      };
    });
  }, [day, currentCityConfig, countryPois]);

  // Map route polyline coordinates
  const mapRouteCoordinates = useMemo(() => {
    return dayStopsWithPois
      .filter((s) => s.poi !== undefined)
      .map((s) => ({
        lat: s.lat,
        lng: s.lng,
        label: `${s.index}. ${s.title}`,
      }));
  }, [dayStopsWithPois]);

  // Total stats for the day
  const dayStats = useMemo(() => {
    if (!day) return { total: 0, visited: 0, ticketsVnd: 0 };
    const total = day.stops.length;
    const visited = day.stops.filter((s) => s.isVisited).length;
    const ticketsVnd = day.stops.reduce((acc, s) => acc + (s.ticketVnd || 0), 0);
    return { total, visited, ticketsVnd };
  }, [day]);

  // Total stats for whole trip
  const tripStats = useMemo(() => {
    if (!activePlan) return { totalDays: 0, totalStops: 0, visitedStops: 0, totalTicketsVnd: 0 };
    let totalStops = 0;
    let visitedStops = 0;
    let totalTicketsVnd = 0;
    activePlan.days.forEach((d) => {
      totalStops += d.stops.length;
      visitedStops += d.stops.filter((s) => s.isVisited).length;
      totalTicketsVnd += d.stops.reduce((acc, s) => acc + (s.ticketVnd || 0), 0);
    });
    return {
      totalDays: activePlan.days.length,
      totalStops,
      visitedStops,
      totalTicketsVnd,
    };
  }, [activePlan]);

  // Handle Ride / Taxi Address copy
  const handleCopyGrabAddress = (stopItem: (typeof dayStopsWithPois)[0]) => {
    const textToCopy = stopItem.vietnameseTitle
      ? `${stopItem.vietnameseTitle}, ${day?.destinationCity || selectedCountry.nameEs}`
      : `${stopItem.title}, ${day?.destinationCity || selectedCountry.nameEs}`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy);
    }
    setCopiedGrabId(stopItem.stop.id);
    showToast(`Dirección copiada para ${rideAppLabel}: "${textToCopy}"`);
    setTimeout(() => setCopiedGrabId(null), 2500);
  };

  // Optimize stops order
  const handleOptimizeRoute = () => {
    if (!activePlan || !day || day.stops.length < 2) return;
    const optimized = optimizeStopsOrder(day.stops);
    reorderStopsInDay(activePlan.id, day.id, optimized.orderedStops);
    showToast('Paradas reordenadas para minimizar desplazamientos.');
  };

  // Open in Google Maps
  const handleOpenGoogleMapsRoute = () => {
    if (!day) return;
    const url = buildMultiStopGoogleMapsUrl(day.stops);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // Export trip summary to text
  const handleExportTripToText = () => {
    if (!activePlan) return;
    let text = `${selectedCountry.flag} ${activePlan.title.toUpperCase()}\n`;
    text += `Días: ${tripStats.totalDays} | Paradas: ${tripStats.totalStops} | Presupuesto entradas: ${formatLocalAmount(tripStats.totalTicketsVnd)}${sameCurrency ? '' : ` (${formatLocalToHome(tripStats.totalTicketsVnd)})`}\n`;
    text += `----------------------------------------------------\n\n`;

    activePlan.days.forEach((d) => {
      text += `DÍA ${d.dayNumber}: ${d.destinationCity.toUpperCase()} - ${d.title}\n`;
      if (d.stops.length === 0) {
        text += `   (Día libre / Sin paradas programadas)\n`;
      } else {
        d.stops.forEach((s, idx) => {
          const poi = s.poiId ? countryPois.find((p) => p.id === s.poiId) : undefined;
          text += `   ${idx + 1}. [${s.timeSlot || 'Libre'}] ${s.customName || poi?.nameEs} ${s.isVisited ? '✓' : ''}\n`;
          if (poi?.nameVi) text += `      ${selectedCountry.flag} ${poi.nameVi}\n`;
          if (s.ticketVnd && s.ticketVnd > 0) {
            text += `      Entrada: ${formatLocalAmount(s.ticketVnd)}\n`;
          }
        });
      }
      text += `\n`;
    });

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      showToast('Itinerario completo copiado al portapapeles.');
    }
  };

  // Handle adding custom stop
  const handleSaveCustomStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !day || !customStopName.trim()) return;
    addCustomStopToDay(
      activePlan.id,
      day.id,
      customStopName.trim(),
      customStopTimeSlot,
      customStopCostVnd,
      customStopNotes.trim()
    );
    setCustomStopName('');
    setCustomStopCostVnd(0);
    setCustomStopNotes('');
    setIsCustomStopModalOpen(false);
    showToast(`✓ Parada "${customStopName}" añadida al Día ${day.dayNumber}`);
  };

  // Change destination city of current day
  const handleChangeDayCity = (city: VietnamCityDestination) => {
    if (!day) return;
    updateDay(day.id, {
      destinationCity: city.name,
      title: `Día ${day.dayNumber}: ${city.name}`,
    });
    setIsCitySelectorOpen(false);
    showToast(`📍 Ciudad del Día ${day.dayNumber} cambiada a ${city.name}`);
  };

  return (
    <div className="space-y-4 pb-12 animate-fade-in text-[#18181B] dark:text-[#F4F4F5]">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 max-w-sm bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] px-4 py-2.5 rounded-full shadow-lg border border-black/10 dark:border-white/10 text-xs flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#F06469] dark:text-[#E5484D] shrink-0" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* COMPACT MOBILE HEADER (keeps Mi hotel, Claves prácticas & Checklist immediately visible) */}
      <div className="sm:hidden flex items-center justify-between gap-2 pb-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-display font-bold text-lg tracking-tight text-[#18181B] dark:text-[#F4F4F5] truncate">
              {activePlan?.title || `Mi viaje por ${selectedCountry.nameEs}`}
            </h1>
            <button
              type="button"
              onClick={() => {
                setNewTripTitleInput(activePlan?.title || `Mi viaje por ${selectedCountry.nameEs}`);
                setIsEditTripTitleOpen(true);
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] shrink-0 cursor-pointer"
              aria-label="Editar nombre del viaje"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
            {tripStats.totalDays} {tripStats.totalDays === 1 ? 'día' : 'días'} · {tripStats.visitedStops}/{tripStats.totalStops} visitadas
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenOfflinePackModal && (
            <button
              id="btn-trip-offline-mobile"
              type="button"
              onClick={onOpenOfflinePackModal}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center cursor-pointer"
              title="Preparar para modo avión"
              aria-label="Preparar para modo avión"
            >
              <Plane className="w-4 h-4 text-[#E5484D]" />
            </button>
          )}
          {onOpenCloudModal && (
            <button
              id="btn-trip-group-mobile"
              type="button"
              onClick={() => onOpenCloudModal('shared')}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center cursor-pointer"
              title="Viaje compartido en grupo"
              aria-label="Viaje compartido en grupo"
            >
              <Users className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsInspirationModalOpen(true)}
            className="h-9 px-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            title="Plantillas de viaje"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E5484D]" />
            <span>Rutas</span>
          </button>
        </div>
      </div>

      {/* DESKTOP / TABLET CLEAN BRIGHT 2B JOURNEY HEADER */}
      <div className="hidden sm:block">
      <EditorialBanner
        imageSrc={countryPhotos.trip}
        imageAlt={`Paisaje editorial de viaje para planificar tu ruta en ${selectedCountry.nameEs}`}
        compact
        title={
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="truncate font-display">
              {activePlan?.title || `Mi viaje por ${selectedCountry.nameEs}`}
            </h1>
            <button
              type="button"
              onClick={() => {
                setNewTripTitleInput(activePlan?.title || `Mi viaje por ${selectedCountry.nameEs}`);
                setIsEditTripTitleOpen(true);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#71717A] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] transition cursor-pointer shrink-0"
              title="Editar nombre del viaje"
              aria-label="Editar nombre del viaje"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>
        }
        subtitle={`Ruta diaria por ${selectedCountry.nameEs}, mapa interactivo y presupuesto de entradas`}
        actions={
          <>
            {onOpenOfflinePackModal && (
              <button
                id="btn-trip-offline-desktop"
                type="button"
                onClick={onOpenOfflinePackModal}
                className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] border border-[#E7E7EC] dark:border-[#32323B] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                title="Preparar país para modo avión"
              >
                <Plane className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                <span>Modo avión</span>
              </button>
            )}

            {onOpenCloudModal && (
              <button
                id="btn-trip-group-desktop"
                type="button"
                onClick={() => onOpenCloudModal('shared')}
                className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] border border-[#E7E7EC] dark:border-[#32323B] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                title="Compartir gastos y paradas en tiempo real con tu grupo"
              >
                <Users className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                <span>En grupo</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportTripToText}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] border border-[#E7E7EC] dark:border-[#32323B] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Copiar resumen del viaje en texto para notas o WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
              <span>Compartir</span>
            </button>

            <button
              type="button"
              onClick={() => setIsInspirationModalOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] border border-[#E7E7EC] dark:border-[#32323B] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Ver sugerencias de rutas clásicas"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
              <span>Plantillas</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmDialog({
                  title: 'Crear nuevo viaje',
                  message:
                    'Se abrirá un plan en blanco desde cero. Podrás volver a tus rutas anteriores cuando quieras.',
                  confirmLabel: 'Crear viaje',
                  tone: 'primary',
                  onConfirm: () => {
                    createNewPersonalPlan(`Mi ruta por ${selectedCountry.nameEs}`);
                    showToast('Nuevo viaje en blanco creado');
                  },
                });
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-xs active:scale-95"
              title="Comenzar una nueva ruta"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo viaje</span>
            </button>
          </>
        }
        footer={
          <div className="grid grid-cols-3 divide-x divide-[#ECECF0] dark:divide-[#2B2B33]">
            <div className="pr-3 sm:pr-5">
              <span className="text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA] block">
                Duración
              </span>
              <span className="text-base sm:text-lg font-bold font-display text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                {tripStats.totalDays} {tripStats.totalDays === 1 ? 'día' : 'días'}
              </span>
            </div>

            <div className="px-3 sm:px-5">
              <span className="text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA] block">
                Visitadas
              </span>
              <span className="text-base sm:text-lg font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                {tripStats.visitedStops} / {tripStats.totalStops}
              </span>
            </div>

            <div className="pl-3 sm:pl-5">
              <span className="text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA] block">
                Entradas
              </span>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-base sm:text-lg font-bold font-display text-[#E5484D] dark:text-[#F06469] tabular-nums">
                  {formatLocalAmount(tripStats.totalTicketsVnd, selectedCountry.currency.useThousandsInput)}
                </span>
                {!sameCurrency && (
                  <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                    ≈ {formatLocalToHome(tripStats.totalTicketsVnd)}
                  </span>
                )}
              </div>
            </div>
          </div>
        }
      />
      </div>

      {/* COMPACT "TAKE ME TO MY HOTEL" TAXI / RIDE CARD */}
      {onOpenHotelModal && (
        <section
          aria-label="Tarjeta de mi hotel para taxistas"
          className={`bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b px-4 py-3 sm:px-5 flex items-center justify-between gap-3 ${
            savedHotel ? 'flex-wrap sm:flex-nowrap' : 'flex-nowrap'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              {savedHotel ? (
                <>
                  <div className="text-[11px] font-semibold text-[#E5484D] dark:text-[#F06469]">
                    Mi hotel · Taxi y {rideAppLabel}
                  </div>
                  <div className="text-[14px] font-bold font-display text-[#18181B] dark:text-[#F4F4F5] truncate">
                    {savedHotel.name}
                  </div>
                  <div className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                    {savedHotel.address}
                    {savedHotel.city && !savedHotel.address.toLowerCase().includes(savedHotel.city.toLowerCase())
                      ? `, ${savedHotel.city}`
                      : ''}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[13px] font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                    Mi hotel
                  </div>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                    Tarjeta en grande para taxi y {rideAppLabel}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className={`flex items-center gap-2 flex-wrap ${savedHotel ? 'w-full sm:w-auto sm:shrink-0' : 'shrink-0'}`}>
            {savedHotel ? (
              <>
                {onOpenBigScreen && (
                  <button
                    type="button"
                    onClick={() => onOpenBigScreen(buildHotelBigScreenPayload(savedHotel, selectedCountry))}
                    className="min-h-[38px] px-3.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Taxista</span>
                  </button>
                )}
                <a
                  href={buildHotelDirectionsUrl(savedHotel, allowGoogleMaps)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                  <span>Ir</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const txt = savedHotel.localAddress
                      ? `${savedHotel.name}\n${savedHotel.localAddress}`
                      : `${savedHotel.name}, ${savedHotel.address}`;
                    navigator.clipboard?.writeText(txt).catch(() => {});
                    setCopiedHotelGrab(true);
                    showToast(`Dirección del hotel copiada para ${rideAppLabel}`);
                    setTimeout(() => setCopiedHotelGrab(false), 2000);
                  }}
                  className="min-h-[38px] px-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedHotelGrab ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                      <span>{rideAppLabel}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenHotelModal}
                  className="min-h-[38px] px-3 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] border border-[#E7E7EC] dark:border-[#32323B] text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                >
                  Gestionar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenHotelModal}
                className="min-h-[36px] px-3.5 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E5E5EA] dark:border-[#32323B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                <span>Añadir</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* SMART COUNTRY SURVIVAL GUIDE — COLLAPSIBLE PROGRESSIVE DISCLOSURE */}
      <section
        aria-label={`Claves prácticas en ${selectedCountry.nameEs}`}
        className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setIsPracticalGuideOpen((v) => !v)}
          aria-expanded={isPracticalGuideOpen}
          className="w-full px-4 py-3 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFC] dark:hover:bg-[#202026] transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <h2 className="font-display font-bold text-[14px] text-[#18181B] dark:text-[#F4F4F5]">
              Claves prácticas en {selectedCountry.nameEs}
            </h2>
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate mt-0.5 tabular-nums">
              {survivalGuide.tapWater.headline} · {survivalGuide.plugFromSpain.headline} · {timeContext.diffLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] shrink-0">
            <span>{isPracticalGuideOpen ? 'Ocultar' : 'Ver'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isPracticalGuideOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {isPracticalGuideOpen && (
          <div className="px-4 pb-4 pt-3 sm:px-5 border-t border-[#F0F0F4] dark:border-[#25252C] space-y-3">
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
              En España son las{' '}
              <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                {timeContext.spainTimeFormatted}
              </strong>{' '}
              ({timeContext.spainCallLabel})
            </p>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#222228] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA]">
                  <Droplets
                    className={`w-3.5 h-3.5 shrink-0 ${
                      survivalGuide.tapWater.status === 'safe'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : survivalGuide.tapWater.status === 'caution'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-[#E5484D] dark:text-[#F06469]'
                    }`}
                  />
                  <span>Agua del grifo</span>
                </div>
                <div className="font-display font-bold text-[13px] text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                  {survivalGuide.tapWater.headline}
                </div>
                <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] leading-snug">
                  {survivalGuide.tapWater.detail}
                </p>
              </div>

              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#222228] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA]">
                  <CreditCard className="w-3.5 h-3.5 shrink-0 text-[#E5484D] dark:text-[#F06469]" />
                  <span>Pagos</span>
                </div>
                <div className="font-display font-bold text-[13px] text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                  {survivalGuide.payment.headline}
                </div>
                <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] leading-snug">
                  {survivalGuide.payment.detail}
                </p>
              </div>

              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#222228] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA]">
                  <TrainFront className="w-3.5 h-3.5 shrink-0 text-[#E5484D] dark:text-[#F06469]" />
                  <span>Moverse</span>
                </div>
                <div className="font-display font-bold text-[13px] text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                  {survivalGuide.transport.headline}
                </div>
                <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] leading-snug">
                  {survivalGuide.transport.detail}
                </p>
              </div>

              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#222228] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA]">
                  <Plug
                    className={`w-3.5 h-3.5 shrink-0 ${
                      survivalGuide.plugFromSpain.requirement === 'no'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#E5484D] dark:text-[#F06469]'
                    }`}
                  />
                  <span>Enchufe (España)</span>
                </div>
                <div className="font-display font-bold text-[13px] text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                  {survivalGuide.plugFromSpain.headline}
                </div>
                <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] leading-snug">
                  {survivalGuide.plugFromSpain.detail}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* SMART COUNTRY CHECKLIST — PROGRESSIVE DISCLOSURE */}
      <CountryChecklistCard selectedCountry={selectedCountry} />

      {/* Days Horizontal Timeline Selector */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-bold text-[#18181B] dark:text-[#F4F4F5] flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
            <span>Días de tu viaje</span>
          </h2>
        </div>

        {/* Scrollable Day Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 -mx-1 px-1 no-scrollbar touch-pan-x">
          {activePlan?.days.map((d) => {
            const isSelected = d.id === day?.id;
            const stopsCount = d.stops.length;
            const isCompleted = stopsCount > 0 && d.stops.every((s) => s.isVisited);

            return (
              <button
                key={d.id}
                onClick={() => setSelectedDayId(d.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer border shrink-0 ${
                  isSelected
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5] shadow-xs'
                    : 'bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border-[#ECECF0] dark:border-[#2B2B33]'
                }`}
              >
                <span>
                  Día {d.dayNumber}: {d.destinationCity}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums ${
                    isSelected
                      ? 'bg-[#E5484D] text-white'
                      : isCompleted
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA]'
                  }`}
                >
                  {isCompleted ? '✓' : stopsCount}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => {
              const lastCity = day?.destinationCity || selectedCountry.capital;
              addDay(lastCity);
              showToast(`✓ Día añadido a tu viaje`);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] bg-white dark:bg-[#1A1A1E] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] border border-dashed border-[#D4D4DC] dark:border-[#3A3A44] hover:border-[#E5484D] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
            <span>Nuevo día</span>
          </button>
        </div>
      </section>

      {/* Main Day Workspace: Split (Map + Stops List) */}
      {day && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Interactive Map of the Day (5 cols on lg) */}
          <div className={`space-y-3 ${mapExpanded ? 'lg:col-span-12' : 'lg:col-span-5'}`}>
            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b overflow-hidden">
              {/* Map Header with City changer, Engine selector & expand toggle */}
              <div className="px-4 py-2.5 bg-[#FAFAFA] dark:bg-[#16161A] border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center text-[#E5484D] dark:text-[#F06469] shrink-0">
                    <MapPin className="w-3.5 h-3.5" />
                  </span>
                  <button
                    onClick={() => setIsCitySelectorOpen(true)}
                    className="font-bold text-xs text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] dark:hover:text-[#F06469] flex items-center gap-1 truncate cursor-pointer transition"
                    title="Cambiar la ciudad o destino de este día"
                  >
                    <span>{day.destinationCity}</span>
                    <ChevronDown className="w-3 h-3 text-[#63636B] dark:text-[#A1A1AA]" />
                  </button>
                  <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                    ({dayStopsWithPois.length})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {allowGoogleMaps && (
                    <div className="bg-[#EFEFF4] dark:bg-[#232329] rounded-lg p-0.5 flex items-center gap-0.5 select-none">
                      <button
                        type="button"
                        onClick={() => setMapEngine('google')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer leading-tight ${
                          mapEngine === 'google'
                            ? 'bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] shadow-xs'
                            : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                        }`}
                        title="Usar Google Maps (Modo Online)"
                      >
                        Google
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapEngine('osm')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer leading-tight ${
                          mapEngine === 'osm'
                            ? 'bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] shadow-xs'
                            : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                        }`}
                        title="Usar OpenStreetMap / MapLibre"
                      >
                        OSM
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => setMapExpanded(!mapExpanded)}
                    className="p-1.5 rounded-lg text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#EFEFF4] dark:hover:bg-[#232329] transition cursor-pointer"
                    title={mapExpanded ? 'Vista dividida' : 'Ampliar mapa'}
                  >
                    {mapExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Map Canvas */}
              <div className="relative">
                <TripInteractiveMap
                  center={{ lat: currentCityConfig.lat, lng: currentCityConfig.lng }}
                  zoom={currentCityConfig.zoom || 13}
                  isOnline={isOnline}
                  allowGoogleMaps={allowGoogleMaps}
                  mapEngine={mapEngine}
                  onMapEngineChange={setMapEngine}
                  dayNumber={day.dayNumber}
                  dayStops={dayStopsWithPois}
                  recommendedPois={cityRecommendedPois}
                  formatLocalPrice={(amt) =>
                    formatLocalAmount(amt, selectedCountry.currency.useThousandsInput)
                  }
                  onOpenPoiDetail={(poi) => setSelectedPoiDetail(poi)}
                  onAddPoiToDay={(poi) => {
                    addPoiToDay(activePlan.id, day.id, poi.id);
                    showToast(`✓ "${poi.nameEs}" añadido al Día ${day.dayNumber}`);
                  }}
                  onRemoveStop={(stopId) => {
                    removeStopFromDay(activePlan.id, day.id, stopId);
                    showToast('Parada retirada del día');
                  }}
                  className={mapExpanded ? 'h-[460px] sm:h-[580px]' : 'h-[300px] sm:h-[380px]'}
                />
              </div>
            </div>

            {/* Quick City Highlights Card */}
            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b p-3.5 text-xs text-[#63636B] dark:text-[#A1A1AA] flex items-start gap-3">
              <span className="w-9 h-9 rounded-full bg-[#F5F5F7] dark:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-center text-lg shrink-0">
                {currentCityConfig.icon}
              </span>
              <div className="min-w-0">
                <span className="font-bold font-display text-[#18181B] dark:text-[#F4F4F5] block text-xs">
                  {currentCityConfig.nameEs}
                </span>
                <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] line-clamp-2 mt-0.5 leading-relaxed">
                  {currentCityConfig.description}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => setIsAddPoiModalOpen(true)}
                    className="text-[11px] font-bold text-[#E5484D] dark:text-[#F06469] hover:text-[#D1383D] flex items-center gap-1 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ver imprescindibles de {day.destinationCity}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Stops of the Day List (7 cols on lg) */}
          <div className={`space-y-3 ${mapExpanded ? 'lg:col-span-12' : 'lg:col-span-7'}`}>
            {/* Day Header Card */}
            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base sm:text-lg font-bold text-[#18181B] dark:text-[#F4F4F5] font-display truncate">
                    {day.title}
                  </h2>
                  {activePlan.days.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDialog({
                          title: `Eliminar Día ${day.dayNumber}`,
                          message: `Se quitarán las paradas planificadas para ${day.destinationCity} en este día.`,
                          confirmLabel: 'Eliminar día',
                          tone: 'danger',
                          onConfirm: () => {
                            removeDay(day.id);
                            showToast('Día eliminado');
                          },
                        });
                      }}
                      className="text-[#71717A] dark:text-[#A1A1AA] hover:text-[#E5484D] p-1.5 transition cursor-pointer rounded-full hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] shrink-0"
                      title="Eliminar este día"
                      aria-label={`Eliminar Día ${day.dayNumber}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5 tabular-nums">
                  {dayStopsWithPois.length}{' '}
                  {dayStopsWithPois.length === 1 ? 'parada planificada' : 'paradas planificadas'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {day.stops.length >= 2 && (
                  <button
                    onClick={handleOptimizeRoute}
                    className="px-3.5 py-2 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#3A1B20] text-[#E5484D] dark:text-[#F06469] border border-[#FECDD3] dark:border-[#542228] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                    title="Ordenar paradas automáticamente para recorrerlas en el orden más corto"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Optimizar</span>
                  </button>
                )}

                {day.stops.length > 0 && (
                  <button
                    onClick={handleOpenGoogleMapsRoute}
                    className="px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                    title="Abrir la ruta de hoy en Google Maps"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                    <span>En Maps</span>
                  </button>
                )}
              </div>
            </div>

            {/* Stops List */}
            {day.stops.length === 0 ? (
              <div className="bg-white dark:bg-[#1A1A1E] border border-dashed border-[#D4D4DC] dark:border-[#3A3A44] rounded-2xl p-6 sm:p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center mx-auto text-2xl">
                  {currentCityConfig.icon}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5] font-display">
                    Aún no tienes paradas en {day.destinationCity}
                  </h3>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] max-w-sm mx-auto mt-1 leading-relaxed">
                    Crea tu día personalizado. Elige entre los monumentos y templos imprescindibles o añade tus propios planes (hotel, café, tren, etc.).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => setIsAddPoiModalOpen(true)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Elegir imprescindibles de {day.destinationCity}</span>
                  </button>

                  <button
                    onClick={() => setIsCustomStopModalOpen(true)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B] font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                    <span>Añadir parada personalizada</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {dayStopsWithPois.map((item) => {
                  const { stop, index, poi, title, vietnameseTitle, ticketVnd } = item;
                  const isCopied = copiedGrabId === stop.id;

                  return (
                    <div
                      key={stop.id}
                      className={`bg-white dark:bg-[#1A1A1E] border rounded-2xl p-4 shadow-card-2b transition-all ${
                        stop.isVisited
                          ? 'border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#16161A] opacity-75'
                          : 'border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#D4D4DC] dark:hover:border-[#3A3A44]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => toggleStopVisited(activePlan.id, day.id, stop.id)}
                          className="mt-0.5 text-[#71717A] hover:text-emerald-600 transition cursor-pointer shrink-0"
                          title={stop.isVisited ? 'Marcar como pendiente' : 'Marcar como visitado'}
                        >
                          {stop.isVisited ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-5 h-5 text-[#A1A1AA] hover:text-[#E5484D]" />
                          )}
                        </button>

                        <span
                          className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                            stop.isVisited
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                          }`}
                        >
                          {index}
                        </span>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <h4
                              className={`text-sm font-bold font-display text-[#18181B] dark:text-[#F4F4F5] ${
                                stop.isVisited ? 'line-through text-[#71717A] dark:text-[#71717A]' : ''
                              }`}
                            >
                              {title}
                            </h4>
                            {stop.timeSlot && (
                              <span className="text-[11px] text-[#E5484D] dark:text-[#F06469] font-semibold tabular-nums">
                                · {stop.timeSlot}
                              </span>
                            )}
                          </div>

                          {vietnameseTitle && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] italic">
                                {vietnameseTitle}
                              </span>
                              <button
                                onClick={() =>
                                  speakLocalLanguage(vietnameseTitle, selectedCountry.language.bcp47)
                                }
                                className="w-6 h-6 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                                title={`Escuchar pronunciación en ${selectedCountry.language.nameEs.toLowerCase()}`}
                              >
                                <Volume2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-[#63636B] dark:text-[#A1A1AA] flex-wrap">
                            {ticketVnd > 0 ? (
                              <span className="inline-flex items-center gap-2 flex-wrap">
                                <span className="text-[#18181B] dark:text-[#F4F4F5] flex items-center gap-1 font-semibold tabular-nums">
                                  <Ticket className="w-3 h-3 text-[#E5484D] dark:text-[#F06469]" />
                                  {formatLocalAmount(ticketVnd)}
                                  {!sameCurrency && ` (${formatLocalToHome(ticketVnd)})`}
                                </span>
                                <button
                                  type="button"
                                  disabled={Boolean(loggedTicketStopIds[stop.id])}
                                  onClick={() => {
                                    addTravelExpense(
                                      ticketVnd,
                                      'activity',
                                      `Entrada: ${title}`,
                                      selectedCountry.code
                                    );
                                    setLoggedTicketStopIds((prev) => ({ ...prev, [stop.id]: true }));
                                    showToast(`Gasto apuntado en Divisas: ${title}`);
                                  }}
                                  className={`text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                                    loggedTicketStopIds[stop.id]
                                      ? 'text-emerald-600 dark:text-emerald-400 cursor-default'
                                      : 'text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer'
                                  }`}
                                  title="Añadir este coste al registro de gastos en Divisas"
                                >
                                  {loggedTicketStopIds[stop.id] ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>Apuntado</span>
                                    </>
                                  ) : (
                                    <>
                                      <Receipt className="w-3 h-3" />
                                      <span>Apuntar gasto</span>
                                    </>
                                  )}
                                </button>
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Entrada libre
                              </span>
                            )}

                            {stop.notes && (
                              <span className="text-[#63636B] dark:text-[#A1A1AA] truncate max-w-xs">
                                · {stop.notes}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mt-2.5 pt-2.5 border-t border-[#F0F0F4] dark:border-[#25252C] flex-wrap">
                            <button
                              onClick={() => handleCopyGrabAddress(item)}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer active:scale-95 ${
                                isCopied
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                                  : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B]'
                              }`}
                              title={`Copiar dirección para ${rideAppLabel} / Taxi`}
                            >
                              {isCopied ? (
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3 text-[#63636B] dark:text-[#A1A1AA]" />
                              )}
                              <span>{isCopied ? '¡Copiado!' : `Copiar para ${rideAppLabel}`}</span>
                            </button>

                            {poi && (
                              <button
                                onClick={() => setSelectedPoiDetail(poi)}
                                className="px-3 py-1.5 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                              >
                                <Info className="w-3 h-3 text-[#63636B] dark:text-[#A1A1AA]" />
                                <span>Detalles y consejos</span>
                              </button>
                            )}

                            {poi && onStartFreeTour && (
                              <button
                                onClick={() => onStartFreeTour(poi)}
                                className="px-3 py-1.5 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#3A1B20] text-[#E5484D] dark:text-[#F06469] border border-[#FECDD3] dark:border-[#542228] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                                title="Escuchar audioguía completa de este lugar"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>Audioguía</span>
                              </button>
                            )}

                            <button
                              onClick={() => removeStopFromDay(activePlan.id, day.id, stop.id)}
                              className="ml-auto text-[#71717A] dark:text-[#A1A1AA] hover:text-[#E5484D] p-1.5 transition cursor-pointer rounded-full hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619]"
                              title="Eliminar parada de este día"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => setIsAddPoiModalOpen(true)}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir lugar recomendado</span>
                  </button>

                  <button
                    onClick={() => setIsCustomStopModalOpen(true)}
                    className="py-2.5 px-4 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                    <span>Parada propia</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODALS (2B LIGHT/DARK + PORTALIZED) ================= */}

      {/* 1. Modal: Add Recommended POI to Day */}
      {isAddPoiModalOpen &&
        day &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsAddPoiModalOpen(false)}
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Lugares imprescindibles de ${day.destinationCity}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wider text-[#E5484D] dark:text-[#F06469] font-semibold block">
                    Día {day.dayNumber} · Imprescindibles
                  </span>
                  <h3 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-base font-display truncate mt-0.5">
                    Lugares recomendados en {day.destinationCity}
                  </h3>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                    Toca en «+ Añadir» para incluirlo en tu jornada.
                  </p>
                </div>
                <button
                  onClick={() => setIsAddPoiModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5 bg-[#FAFAFA] dark:bg-[#111113]">
                {cityRecommendedPois.length === 0 ? (
                  <div className="text-center py-8 text-[#63636B] dark:text-[#A1A1AA] text-xs bg-white dark:bg-[#1A1A1E] rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] p-5">
                    No hay lugares catalogados para esta ciudad específica. Puedes añadir cualquier parada propia.
                  </div>
                ) : (
                  cityRecommendedPois.map((poi) => {
                    const alreadyInDay = day.stops.some((s) => s.poiId === poi.id);

                    return (
                      <div
                        key={poi.id}
                        className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] transition"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold font-display text-sm text-[#18181B] dark:text-[#F4F4F5] truncate">
                              {poi.nameEs}
                            </span>
                            <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] font-medium">
                              · {poi.category}
                            </span>
                          </div>
                          <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] block italic mt-0.5">
                            {poi.nameVi}
                          </span>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-[#63636B] dark:text-[#A1A1AA] flex-wrap">
                            <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                              {poi.ticketVnd > 0
                                ? `${formatLocalAmount(poi.ticketVnd)}${sameCurrency ? '' : ` (${formatLocalToHome(poi.ticketVnd)})`}`
                                : 'Gratis'}
                            </span>
                            <span>· {poi.openingHours}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {alreadyInDay ? (
                            <span className="px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                              ✓ Añadido
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                addPoiToDay(activePlan.id, day.id, poi.id);
                                showToast(`✓ "${poi.nameEs}" añadido al Día ${day.dayNumber}`);
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs flex items-center gap-1 transition cursor-pointer active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Añadir</span>
                            </button>
                          )}

                          <button
                            onClick={() => setSelectedPoiDetail(poi)}
                            className="w-8 h-8 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer"
                            title="Ver consejos y detalles"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 2. Modal: Add Custom Stop to Day */}
      {isCustomStopModalOpen &&
        day &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsCustomStopModalOpen(false)}
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Añadir parada propia al Día ${day.dayNumber}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#E5484D] dark:text-[#F06469] font-semibold block">
                    Día {day.dayNumber} · {day.destinationCity}
                  </span>
                  <h3 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-base font-display mt-0.5">
                    Añadir parada propia
                  </h3>
                </div>
                <button
                  onClick={() => setIsCustomStopModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCustomStop} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5 bg-[#FAFAFA] dark:bg-[#111113]">
                  <div>
                    <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] block mb-1.5">
                      Nombre del lugar o plan
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Café Giang, Hotel Metropole, Tren nocturno..."
                      value={customStopName}
                      onChange={(e) => setCustomStopName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#32323B] rounded-xl text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] focus:outline-none focus:border-[#E5484D]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] block mb-1.5">
                        Horario / Bloque
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Mañana 09:30"
                        value={customStopTimeSlot}
                        onChange={(e) => setCustomStopTimeSlot(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#32323B] rounded-xl text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] focus:outline-none focus:border-[#E5484D]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] block mb-1.5">
                        Coste ({selectedCountry.currency.code})
                      </label>
                      <input
                        type="number"
                        step={selectedCountry.currency.useThousandsInput ? '10000' : '1'}
                        placeholder="0"
                        value={customStopCostVnd || ''}
                        onChange={(e) => setCustomStopCostVnd(Number(e.target.value) || 0)}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#32323B] rounded-xl text-sm tabular-nums text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] focus:outline-none focus:border-[#E5484D]"
                      />
                      {customStopCostVnd > 0 && !sameCurrency && (
                        <span className="text-[11px] text-[#E5484D] dark:text-[#F06469] mt-1 block font-semibold tabular-nums">
                          ≈ {formatLocalToHome(customStopCostVnd)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] block mb-1.5">
                      Notas personales (reserva, vestimenta, tips)
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Ej: Llegar antes de las 17:00, llevar efectivo..."
                      value={customStopNotes}
                      onChange={(e) => setCustomStopNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#32323B] rounded-xl text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] focus:outline-none focus:border-[#E5484D]"
                    />
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCustomStopModalOpen(false)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs transition cursor-pointer active:scale-95"
                  >
                    Guardar parada
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* 3. Modal: Change City Destination for Day */}
      {isCitySelectorOpen &&
        day &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsCitySelectorOpen(false)}
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Destino para el Día ${day.dayNumber}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[86dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#E5484D] dark:text-[#F06469] font-semibold block">
                    Cambiar ciudad
                  </span>
                  <h3 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-base font-display mt-0.5">
                    Destino para el Día {day.dayNumber}
                  </h3>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                    Elige la ciudad en la que transcurre esta jornada.
                  </p>
                </div>
                <button
                  onClick={() => setIsCitySelectorOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2 bg-[#FAFAFA] dark:bg-[#111113]">
                {countryCitiesCatalog.map((city) => {
                  const isSelected = city.name.toLowerCase() === day.destinationCity.toLowerCase();
                  return (
                    <button
                      key={city.id}
                      onClick={() => handleChangeDayCity(city)}
                      className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFF1F2] dark:bg-[#2A1619] border-[#E5484D] text-[#18181B] dark:text-[#F4F4F5] font-bold'
                          : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] text-[#18181B] dark:text-[#F4F4F5]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] flex items-center justify-center text-lg shrink-0">
                          {city.icon}
                        </span>
                        <div>
                          <span className="font-bold font-display text-xs block text-[#18181B] dark:text-[#F4F4F5]">
                            {city.nameEs}
                          </span>
                          <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block">
                            {city.region}
                          </span>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="w-6 h-6 rounded-full bg-[#E5484D] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4. Modal: POI Detail Card & Advice */}
      {selectedPoiDetail &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setSelectedPoiDetail(null)}
            className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={selectedPoiDetail.nameEs}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="relative p-5 border-b border-[#ECECF0] dark:border-[#2B2B33] shrink-0">
                <button
                  onClick={() => setSelectedPoiDetail(null)}
                  aria-label="Cerrar"
                  className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-2 mb-1.5 pr-10 text-xs text-[#63636B] dark:text-[#A1A1AA]">
                  <span className="font-semibold text-[#E5484D] dark:text-[#F06469] uppercase tracking-wider text-[11px]">
                    {selectedPoiDetail.category}
                  </span>
                  <span>·</span>
                  <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                    ★ {selectedPoiDetail.rating}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-bold text-[#18181B] dark:text-[#F4F4F5] font-display pr-10">
                  {selectedPoiDetail.nameEs}
                </h3>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] italic">
                    {selectedPoiDetail.nameVi}
                  </span>
                  <button
                    onClick={() =>
                      speakLocalLanguage(selectedPoiDetail.nameVi, selectedCountry.language.bcp47)
                    }
                    className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white flex items-center justify-center transition cursor-pointer"
                    title="Escuchar pronunciación"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5 text-xs text-[#18181B] dark:text-[#F4F4F5] bg-[#FAFAFA] dark:bg-[#111113]">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white dark:bg-[#1A1A1E] p-3.5 rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33]">
                    <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block font-medium">
                      Entrada
                    </span>
                    <span className="font-bold text-[#E5484D] dark:text-[#F06469] text-sm font-display mt-0.5 block tabular-nums">
                      {selectedPoiDetail.ticketVnd > 0
                        ? formatLocalAmount(selectedPoiDetail.ticketVnd)
                        : 'Gratis'}
                    </span>
                    {selectedPoiDetail.ticketVnd > 0 && !sameCurrency && (
                      <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                        ≈ {formatLocalToHome(selectedPoiDetail.ticketVnd)}
                      </span>
                    )}
                  </div>

                  <div className="bg-white dark:bg-[#1A1A1E] p-3.5 rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33]">
                    <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block font-medium">
                      Horario
                    </span>
                    <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] text-xs mt-0.5 block">
                      {selectedPoiDetail.openingHours}
                    </span>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#1A1A1E] p-4 rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] space-y-2.5">
                  <div>
                    <span className="font-bold font-display text-[#18181B] dark:text-[#F4F4F5] block text-xs mb-1">
                      Consejos para la visita
                    </span>
                    <p className="text-[#52525B] dark:text-[#A1A1AA] leading-relaxed text-xs">
                      {selectedPoiDetail.travelerTips}
                    </p>
                  </div>

                  {selectedPoiDetail.scamAlert && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block">Alerta común:</span>
                        <span>{selectedPoiDetail.scamAlert}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-[#1A1A1E] p-4 rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33]">
                  <span className="font-bold font-display text-[#18181B] dark:text-[#F4F4F5] block text-xs mb-1">
                    Cómo llegar en taxi o {rideAppLabel}
                  </span>
                  <p className="text-[#52525B] dark:text-[#A1A1AA] text-xs leading-relaxed">
                    {selectedPoiDetail.howToGet}
                  </p>
                </div>
              </div>

              <div className="p-4 border-t border-[#ECECF0] dark:border-[#2B2B33] bg-white dark:bg-[#1A1A1E] flex items-center justify-between gap-2 shrink-0">
                <button
                  onClick={() => {
                    const text = `${selectedPoiDetail.nameVi}, ${selectedPoiDetail.city}`;
                    if (navigator.clipboard) navigator.clipboard.writeText(text);
                    showToast(`Copiado para ${rideAppLabel}: "${text}"`);
                  }}
                  className="px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                  <span>Copiar para {rideAppLabel}</span>
                </button>

                {day && (
                  <button
                    onClick={() => {
                      addPoiToDay(activePlan.id, day.id, selectedPoiDetail.id);
                      setSelectedPoiDetail(null);
                      showToast(`✓ "${selectedPoiDetail.nameEs}" añadido al Día ${day.dayNumber}`);
                    }}
                    className="px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Añadir al Día {day.dayNumber}</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 5. Modal: Trip Inspiration Templates */}
      {isInspirationModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsInspirationModalOpen(false)}
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Plantillas de ruta recomendadas"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#E5484D] dark:text-[#F06469] font-semibold block">
                    Inspiración de viaje
                  </span>
                  <h3 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-base font-display mt-0.5">
                    Plantillas de ruta recomendadas
                  </h3>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                    Carga una estructura clásica como nuevo plan sin borrar los anteriores.
                  </p>
                </div>
                <button
                  onClick={() => setIsInspirationModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 bg-[#FAFAFA] dark:bg-[#111113]">
                {inspirationTemplates.map((template) => (
                  <div
                    key={template.id}
                    className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-sm font-display">
                        {template.title}
                      </h4>
                      <span className="text-xs text-[#E5484D] dark:text-[#F06469] font-semibold shrink-0 tabular-nums">
                        {template.days.length} días
                      </span>
                    </div>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                      {template.description}
                    </p>
                    <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                      <strong className="text-[#18181B] dark:text-[#F4F4F5] font-semibold mr-1">
                        Ruta:
                      </strong>
                      <span>{template.destinations.join(' · ')}</span>
                    </div>

                    <div className="pt-2.5 border-t border-[#F0F0F4] dark:border-[#25252C] flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDialog({
                            title: `Cargar «${template.title}»`,
                            message:
                              'Se añadirá como un nuevo plan en tu lista sin borrar tus itinerarios anteriores.',
                            confirmLabel: 'Cargar plantilla',
                            tone: 'primary',
                            onConfirm: () => {
                              const newPlan = {
                                ...template,
                                id: `plan-template-${Date.now()}`,
                                title: `${template.title} (Copia)`,
                                createdAt: Date.now(),
                                updatedAt: Date.now(),
                              };
                              updatePlans([newPlan, ...plans]);
                              setActivePlanId(newPlan.id);
                              setIsInspirationModalOpen(false);
                              showToast(`Plantilla «${template.title}» cargada`);
                            },
                          });
                        }}
                        className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs transition cursor-pointer active:scale-95"
                      >
                        Cargar esta plantilla
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 6. Modal: Edit Trip Title */}
      {isEditTripTitleOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsEditTripTitleOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Nombre de tu viaje"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-3xl w-full max-w-sm max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
                <h3 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-base font-display">
                  Nombre de tu viaje
                </h3>
                <button
                  onClick={() => setIsEditTripTitleOpen(false)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 bg-[#FAFAFA] dark:bg-[#111113]">
                <input
                  type="text"
                  value={newTripTitleInput}
                  onChange={(e) => setNewTripTitleInput(e.target.value)}
                  placeholder={`Ej: ${selectedCountry.nameEs} 2026 con amigos`}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#32323B] rounded-xl text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] focus:outline-none focus:border-[#E5484D]"
                />
              </div>

              <div className="px-5 py-3.5 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditTripTitleOpen(false)}
                  className="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (newTripTitleInput.trim()) {
                      updatePlanTitle(newTripTitleInput.trim());
                      setIsEditTripTitleOpen(false);
                      showToast('Título actualizado');
                    }
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs transition cursor-pointer active:scale-95"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 7. Portalized Confirmation Dialog */}
      {confirmDialog &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setConfirmDialog(null)}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={confirmDialog.title}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-3xl w-full max-w-sm max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
                <h3 className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-base font-display">
                  {confirmDialog.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 bg-[#FAFAFA] dark:bg-[#111113] text-xs sm:text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                {confirmDialog.message}
              </div>

              <div className="px-5 py-3.5 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const action = confirmDialog.onConfirm;
                    setConfirmDialog(null);
                    action();
                  }}
                  className={`min-h-[38px] px-4 py-1.5 rounded-full text-white font-semibold text-xs transition cursor-pointer active:scale-95 ${
                    confirmDialog.tone === 'danger'
                      ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                      : 'bg-[#E5484D] hover:bg-[#D1383D]'
                  }`}
                >
                  {confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
