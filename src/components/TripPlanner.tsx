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
import { EDITORIAL_IMAGES } from '../utils/editorialImages';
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

  useEffect(() => {
    setMapEngine(isOnline && allowGoogleMaps ? 'google' : 'osm');
  }, [isOnline, allowGoogleMaps]);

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
    <div className="space-y-4 pb-12 animate-fade-in text-[#11221E]">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 max-w-sm bg-[#11221E] text-white px-4 py-2.5 rounded-full shadow-lg border border-white/10 text-xs flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#7BE3C0] shrink-0" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* SCENIC EDITORIAL JOURNEY COVER */}
      <EditorialBanner
        imageSrc={EDITORIAL_IMAGES.ninhBinhKarsts}
        imageAlt={`Paisaje editorial de viaje para planificar tu ruta en ${selectedCountry.nameEs}`}
        kicker={`Itinerario personal · ${selectedCountry.flag} ${selectedCountry.nameEs}`}
        title={
          <div className="flex items-center gap-2">
            <h1 className="truncate">{activePlan?.title || `Mi viaje por ${selectedCountry.nameEs}`}</h1>
            <button
              type="button"
              onClick={() => {
                setNewTripTitleInput(activePlan?.title || `Mi viaje por ${selectedCountry.nameEs}`);
                setIsEditTripTitleOpen(true);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 transition cursor-pointer shrink-0"
              title="Editar nombre del viaje"
              aria-label="Editar nombre del viaje"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>
        }
        subtitle={`Ruta diaria por ${selectedCountry.nameEs}, mapa interactivo de paradas y presupuesto de entradas`}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportTripToText}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-white/14 hover:bg-white/24 backdrop-blur-sm border border-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Copiar resumen del viaje en texto para notas o WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5 text-[#E9C985]" />
              <span>Compartir</span>
            </button>

            <button
              type="button"
              onClick={() => setIsInspirationModalOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-white/14 hover:bg-white/24 backdrop-blur-sm border border-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Ver sugerencias de rutas clásicas"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E9C985]" />
              <span>Plantillas</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmDialog({
                  title: 'Crear nuevo viaje',
                  message: 'Se abrirá un plan en blanco desde cero. Podrás volver a tus rutas anteriores cuando quieras.',
                  confirmLabel: 'Crear viaje',
                  tone: 'primary',
                  onConfirm: () => {
                    createNewPersonalPlan(`Mi ruta por ${selectedCountry.nameEs}`);
                    showToast('Nuevo viaje en blanco creado');
                  },
                });
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white hover:bg-[#E9F3EF] text-[#10231F] font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-xs"
              title="Comenzar una nueva ruta"
            >
              <Plus className="w-3.5 h-3.5 text-[#0E5E4D]" />
              <span>Nuevo viaje</span>
            </button>
          </>
        }
        footer={
          <div className="grid grid-cols-3 divide-x divide-white/15">
            <div className="pr-3 sm:pr-5">
              <span className="text-[11px] font-medium text-white/70 block">Duración</span>
              <span className="text-base sm:text-lg font-bold text-white font-mono tabular-nums">
                {tripStats.totalDays} {tripStats.totalDays === 1 ? 'día' : 'días'}
              </span>
            </div>

            <div className="px-3 sm:px-5">
              <span className="text-[11px] font-medium text-white/70 block">Visitadas</span>
              <span className="text-base sm:text-lg font-bold text-[#7BE3C0] font-mono tabular-nums">
                {tripStats.visitedStops} / {tripStats.totalStops}
              </span>
            </div>

            <div className="pl-3 sm:pl-5">
              <span className="text-[11px] font-medium text-white/70 block">Entradas</span>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-base sm:text-lg font-bold text-[#E9C985] font-mono tabular-nums">
                  {formatLocalAmount(tripStats.totalTicketsVnd, selectedCountry.currency.useThousandsInput)}
                </span>
                {!sameCurrency && (
                  <span className="text-[11px] text-white/75 font-mono tabular-nums">
                    ≈ {formatLocalToHome(tripStats.totalTicketsVnd)}
                  </span>
                )}
              </div>
            </div>
          </div>
        }
      />

      {/* COMPACT "TAKE ME TO MY HOTEL" TAXI / GRAB CARD */}
      {onOpenHotelModal && (
        <section
          aria-label="Tarjeta de mi hotel para taxistas"
          className="card-editorial rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#E9F3EF] text-[#0E5E4D] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <Building2 className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0E5E4D]">
                Mi hotel en {selectedCountry.nameEs} · Tarjeta taxi y {rideAppLabel}
              </div>
              {savedHotel ? (
                <>
                  <div className="text-[15px] font-bold text-[#10231F] truncate">
                    {savedHotel.name}
                  </div>
                  <div className="text-xs text-[#4C615B] truncate">
                    {savedHotel.address}
                    {savedHotel.city ? `, ${savedHotel.city}` : ''}
                    {savedHotel.phone ? ` · ${savedHotel.phone}` : ''}
                  </div>
                </>
              ) : (
                <p className="text-[13px] text-[#4C615B] mt-0.5">
                  Guarda tu alojamiento para enseñárselo en pantalla grande y en {selectedCountry.language.nameEs.toLowerCase()} a cualquier taxista.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {savedHotel ? (
              <>
                {onOpenBigScreen && (
                  <button
                    type="button"
                    onClick={() => onOpenBigScreen(buildHotelBigScreenPayload(savedHotel, selectedCountry))}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0E5E4D] hover:bg-[#0B4D3F] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Mostrar al taxista</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const txt = `${savedHotel.name}, ${savedHotel.address}${savedHotel.city ? `, ${savedHotel.city}` : ''}`;
                    navigator.clipboard?.writeText(txt);
                    setCopiedHotelGrab(true);
                    showToast(`Dirección del hotel copiada para ${rideAppLabel}`);
                    setTimeout(() => setCopiedHotelGrab(false), 2000);
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#F4F6F3] hover:bg-[#E9ECE8] text-[#10231F] border border-[#D7DFDA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedHotelGrab ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0E5E4D]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{rideAppLabel}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenHotelModal}
                  className="min-h-[42px] px-3 rounded-xl bg-white hover:bg-[#F4F6F3] text-[#4C615B] border border-[#D7DFDA] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Editar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenHotelModal}
                className="min-h-[42px] px-4 rounded-xl bg-[#0E5E4D] hover:bg-[#0B4D3F] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir mi hotel</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Days Horizontal Timeline Selector */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-serif font-bold text-[#11221E] flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#0F6251]" />
            <span>Días de tu viaje</span>
          </h2>
        </div>

        {/* Scrollable Day Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
          {activePlan?.days.map((d) => {
            const isSelected = d.id === day?.id;
            const stopsCount = d.stops.length;
            const isCompleted = stopsCount > 0 && d.stops.every((s) => s.isVisited);

            return (
              <button
                key={d.id}
                onClick={() => setSelectedDayId(d.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer border shrink-0 ${
                  isSelected
                    ? 'bg-[#11221E] text-white border-[#11221E]'
                    : 'bg-white text-[#11221E] hover:bg-[#E8F1EE] border-[#D7DFDA]'
                }`}
              >
                <span>Día {d.dayNumber}: {d.destinationCity}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold tabular-nums ${
                    isSelected
                      ? 'bg-[#0F6251] text-[#7BE3C0]'
                      : isCompleted
                      ? 'bg-[#E8F1EE] text-[#0F6251]'
                      : 'bg-[#F4F6F3] text-[#4E635D]'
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
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#4E635D] hover:text-[#11221E] bg-white hover:bg-[#E8F1EE] border border-dashed border-[#B7C4BC] hover:border-[#0F6251] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#0F6251]" />
            <span>Nuevo día</span>
          </button>
        </div>
      </section>

      {/* Main Day Workspace: Split (Map + Stops List) */}
      {day && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Interactive Map of the Day (5 cols on lg) */}
          <div className={`space-y-2.5 ${mapExpanded ? 'lg:col-span-12' : 'lg:col-span-5'}`}>
            <div className="bg-white border border-[#D7DFDA] rounded-2xl overflow-hidden">
              {/* Map Header with City changer, Engine selector & expand toggle */}
              <div className="px-4 py-2.5 bg-[#F4F6F3] border-b border-[#D7DFDA] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-[#EAF5F1] border border-[#CBE4DB] flex items-center justify-center text-[#0F6251] shrink-0">
                    <MapPin className="w-3.5 h-3.5" />
                  </span>
                  <button
                    onClick={() => setIsCitySelectorOpen(true)}
                    className="font-bold text-xs text-[#11221E] hover:text-[#0F6251] flex items-center gap-1 truncate cursor-pointer transition"
                    title="Cambiar la ciudad o destino de este día"
                  >
                    <span>{day.destinationCity}</span>
                    <ChevronDown className="w-3 h-3 text-[#4E635D]" />
                  </button>
                  <span className="text-[10px] text-[#4E635D] font-mono tabular-nums">
                    ({dayStopsWithPois.length})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Map Engine Selector (Google vs OSM) */}
                  {allowGoogleMaps && (
                    <div className="bg-[#E8EEEA] rounded-lg p-0.5 flex items-center gap-0.5 select-none border border-[#D7DFDA]">
                      <button
                        type="button"
                        onClick={() => setMapEngine('google')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer leading-tight ${
                          mapEngine === 'google'
                            ? 'bg-[#11221E] text-white'
                            : 'text-[#4E635D] hover:text-[#11221E]'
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
                            ? 'bg-[#11221E] text-white'
                            : 'text-[#4E635D] hover:text-[#11221E]'
                        }`}
                        title="Usar OpenStreetMap / MapLibre"
                      >
                        OSM
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => setMapExpanded(!mapExpanded)}
                    className="p-1.5 rounded-lg text-[#4E635D] hover:text-[#11221E] hover:bg-[#E8EEEA] transition cursor-pointer"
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
            <div className="bg-white border border-[#D7DFDA] rounded-2xl p-3.5 text-xs text-[#4E635D] flex items-start gap-3">
              <span className="w-9 h-9 rounded-full bg-[#EAF5F1] border border-[#CBE4DB] flex items-center justify-center text-lg shrink-0">
                {currentCityConfig.icon}
              </span>
              <div className="min-w-0">
                <span className="font-bold text-[#11221E] block text-xs">
                  {currentCityConfig.nameEs}
                </span>
                <p className="text-[11px] text-[#4E635D] line-clamp-2 mt-0.5 leading-relaxed">
                  {currentCityConfig.description}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => setIsAddPoiModalOpen(true)}
                    className="text-[11px] font-bold text-[#0F6251] hover:text-[#11221E] flex items-center gap-1 transition cursor-pointer"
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
            <div className="bg-white border border-[#D7DFDA] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-[#0F6251] uppercase tracking-[0.12em] font-mono">
                    Día {day.dayNumber} · {day.destinationCity}
                  </span>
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
                      className="text-[#4E635D] hover:text-[#C2272D] p-1.5 transition cursor-pointer rounded-full hover:bg-[#FDF2F2]"
                      title="Eliminar este día"
                      aria-label={`Eliminar Día ${day.dayNumber}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#11221E] font-serif mt-0.5">
                  {day.title}
                </h2>
              </div>

              {/* Day Quick Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {day.stops.length >= 2 && (
                  <button
                    onClick={handleOptimizeRoute}
                    className="px-3 py-1.5 rounded-xl bg-[#EAF5F1] hover:bg-[#DCF0E8] text-[#0F6251] border border-[#CBE4DB] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                    title="Ordenar paradas automáticamente para recorrerlas en el orden más corto"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#0F6251]" />
                    <span>Optimizar</span>
                  </button>
                )}

                {day.stops.length > 0 && (
                  <button
                    onClick={handleOpenGoogleMapsRoute}
                    className="px-3 py-1.5 rounded-xl bg-[#F4F6F3] hover:bg-[#E8EEEA] text-[#11221E] border border-[#D7DFDA] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                    title="Abrir la ruta de hoy en Google Maps"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#0F6251]" />
                    <span>En Maps</span>
                  </button>
                )}
              </div>
            </div>

            {/* Stops List */}
            {day.stops.length === 0 ? (
              /* Empty State for Day: Welcoming and simple */
              <div className="bg-white border border-dashed border-[#CBE4DB] rounded-2xl p-6 sm:p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#EAF5F1] border border-[#CBE4DB] flex items-center justify-center mx-auto text-2xl">
                  {currentCityConfig.icon}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#11221E] font-serif">
                    Aún no tienes paradas en {day.destinationCity}
                  </h3>
                  <p className="text-xs text-[#4E635D] max-w-sm mx-auto mt-1 leading-relaxed">
                    Crea tu día personalizado. Elige entre los monumentos y templos imprescindibles o añade tus propios planes (hotel, café, tren, etc.).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => setIsAddPoiModalOpen(true)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Elegir imprescindibles de {day.destinationCity}</span>
                  </button>

                  <button
                    onClick={() => setIsCustomStopModalOpen(true)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#F4F6F3] hover:bg-[#E8EEEA] text-[#11221E] border border-[#D7DFDA] font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#4E635D]" />
                    <span>Añadir parada personalizada</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Populated Stops List */
              <div className="space-y-2.5">
                {dayStopsWithPois.map((item) => {
                  const { stop, index, poi, title, vietnameseTitle, ticketVnd } = item;
                  const isCopied = copiedGrabId === stop.id;

                  return (
                    <div
                      key={stop.id}
                      className={`bg-white border rounded-2xl p-4 transition-all ${
                        stop.isVisited
                          ? 'border-[#E3E8E5] bg-[#F4F6F3]/80 opacity-75'
                          : 'border-[#D7DFDA] hover:border-[#0F6251]/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Checkbox & Order Index */}
                        <button
                          onClick={() => toggleStopVisited(activePlan.id, day.id, stop.id)}
                          className="mt-0.5 text-[#4E635D] hover:text-[#0F6251] transition cursor-pointer shrink-0"
                          title={stop.isVisited ? 'Marcar como pendiente' : 'Marcar como visitado'}
                        >
                          {stop.isVisited ? (
                            <CheckCircle2 className="w-5 h-5 text-[#0F6251]" />
                          ) : (
                            <Circle className="w-5 h-5 text-[#9AA9A4] hover:text-[#0F6251]" />
                          )}
                        </button>

                        {/* Order badge */}
                        <span
                          className={`w-6 h-6 rounded-full font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                            stop.isVisited
                              ? 'bg-[#EAF5F1] text-[#0F6251] border border-[#CBE4DB]'
                              : 'bg-[#11221E] text-white'
                          }`}
                        >
                          {index}
                        </span>

                        {/* Title and details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <h4
                              className={`text-sm font-bold text-[#11221E] ${
                                stop.isVisited ? 'line-through text-[#6B7E78]' : ''
                              }`}
                            >
                              {title}
                            </h4>
                            {stop.timeSlot && (
                              <span className="text-[11px] text-[#0F6251] font-mono font-semibold tabular-nums">
                                · {stop.timeSlot}
                              </span>
                            )}
                          </div>

                          {/* Local Name + Speaker button */}
                          {vietnameseTitle && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-xs text-[#4E635D] font-serif italic">
                                {vietnameseTitle}
                              </span>
                              <button
                                onClick={() =>
                                  speakLocalLanguage(vietnameseTitle, selectedCountry.language.bcp47)
                                }
                                className="w-6 h-6 rounded-full bg-[#EAF5F1] hover:bg-[#0F6251] text-[#0F6251] hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                                title={`Escuchar pronunciación en ${selectedCountry.language.nameEs.toLowerCase()}`}
                              >
                                <Volume2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          {/* Ticket Price & Notes */}
                          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-[#4E635D] flex-wrap">
                            {ticketVnd > 0 ? (
                              <span className="font-mono text-[#11221E] flex items-center gap-1 font-semibold tabular-nums">
                                <Ticket className="w-3 h-3 text-[#0F6251]" />
                                {formatLocalAmount(ticketVnd)}
                                {!sameCurrency && ` (${formatLocalToHome(ticketVnd)})`}
                              </span>
                            ) : (
                              <span className="text-[#0F6251] font-semibold">Entrada libre</span>
                            )}

                            {stop.notes && (
                              <span className="text-[#4E635D] truncate max-w-xs">
                                • {stop.notes}
                              </span>
                            )}
                          </div>

                          {/* Quick action buttons on stop */}
                          <div className="flex items-center gap-2 mt-2.5 pt-2.5 border-t border-[#E3E8E5] flex-wrap">
                            {/* Copy Ride/Taxi */}
                            <button
                              onClick={() => handleCopyGrabAddress(item)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer active:scale-95 ${
                                isCopied
                                  ? 'bg-[#EAF5F1] text-[#0F6251] border border-[#CBE4DB]'
                                  : 'bg-[#F4F6F3] hover:bg-[#E8EEEA] text-[#11221E] border border-[#D7DFDA]'
                              }`}
                              title={`Copiar dirección para ${rideAppLabel} / Taxi`}
                            >
                              {isCopied ? <Check className="w-3 h-3 text-[#0F6251]" /> : <Copy className="w-3 h-3 text-[#0F6251]" />}
                              <span>{isCopied ? '¡Copiado!' : `Copiar para ${rideAppLabel}`}</span>
                            </button>

                            {/* View details */}
                            {poi && (
                              <button
                                onClick={() => setSelectedPoiDetail(poi)}
                                className="px-2.5 py-1 rounded-lg bg-[#F4F6F3] hover:bg-[#E8EEEA] text-[#11221E] border border-[#D7DFDA] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                              >
                                <Info className="w-3 h-3 text-[#0F6251]" />
                                <span>Detalles y Consejos</span>
                              </button>
                            )}

                            {/* Audio guide */}
                            {poi && onStartFreeTour && (
                              <button
                                onClick={() => onStartFreeTour(poi)}
                                className="px-2.5 py-1 rounded-lg bg-[#EAF5F1] hover:bg-[#DCF0E8] text-[#0F6251] border border-[#CBE4DB] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                                title="Escuchar audioguía completa de este lugar"
                              >
                                <Sparkles className="w-3 h-3 text-[#0F6251]" />
                                <span>Audioguía</span>
                              </button>
                            )}

                            {/* Delete */}
                            <button
                              onClick={() => removeStopFromDay(activePlan.id, day.id, stop.id)}
                              className="ml-auto text-[#4E635D] hover:text-[#C2272D] p-1.5 transition cursor-pointer rounded-lg hover:bg-[#FDF2F2]"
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

                {/* Add More Stops Buttons Row */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => setIsAddPoiModalOpen(true)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#0F6251] hover:bg-[#0B4D3F] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir lugar recomendado</span>
                  </button>

                  <button
                    onClick={() => setIsCustomStopModalOpen(true)}
                    className="py-2.5 px-3.5 rounded-xl bg-white hover:bg-[#F4F6F3] border border-[#D7DFDA] text-[#11221E] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#4E635D]" />
                    <span>Parada propia</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODALS (PORTALIZED + MOBILE DVH SCROLL) ================= */}

      {/* 1. Modal: Add Recommended POI to Day */}
      {isAddPoiModalOpen &&
        day &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsAddPoiModalOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Lugares imprescindibles de ${day.destinationCity}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-xl max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              {/* Luminous Modal Header */}
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7BE3C0] font-semibold block">
                    Día {day.dayNumber} · Imprescindibles
                  </span>
                  <h3 className="font-bold text-white text-base font-serif truncate mt-0.5">
                    Lugares recomendados en {day.destinationCity}
                  </h3>
                  <p className="text-xs text-[#CBE4DB]/80 mt-0.5">
                    Toca en «+ Añadir» para incluirlo en tu jornada.
                  </p>
                </div>
                <button
                  onClick={() => setIsAddPoiModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body: List of POIs */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5 bg-[#F4F6F3]">
                {cityRecommendedPois.length === 0 ? (
                  <div className="text-center py-8 text-[#4E635D] text-xs bg-white rounded-2xl border border-[#D7DFDA] p-5">
                    No hay lugares catalogados para esta ciudad específica. Puedes añadir cualquier parada propia.
                  </div>
                ) : (
                  cityRecommendedPois.map((poi) => {
                    const alreadyInDay = day.stops.some((s) => s.poiId === poi.id);

                    return (
                      <div
                        key={poi.id}
                        className="bg-white border border-[#D7DFDA] rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#0F6251]/50 transition"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-[#11221E] truncate">
                              {poi.nameEs}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#EAF5F1] text-[#0F6251] border border-[#CBE4DB] font-semibold">
                              {poi.category}
                            </span>
                          </div>
                          <span className="text-xs text-[#4E635D] block font-serif italic mt-0.5">
                            {poi.nameVi}
                          </span>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-[#4E635D] flex-wrap">
                            <span className="font-mono font-semibold text-[#11221E] tabular-nums">
                              {poi.ticketVnd > 0
                                ? `${formatLocalAmount(poi.ticketVnd)}${sameCurrency ? '' : ` (${formatLocalToHome(poi.ticketVnd)})`}`
                                : 'Gratis'}
                            </span>
                            <span>• Horario: {poi.openingHours}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {alreadyInDay ? (
                            <span className="px-3 py-1.5 rounded-xl bg-[#EAF5F1] text-[#0F6251] border border-[#CBE4DB] text-xs font-semibold">
                              ✓ Añadido
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                addPoiToDay(activePlan.id, day.id, poi.id);
                                showToast(`✓ "${poi.nameEs}" añadido al Día ${day.dayNumber}`);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs flex items-center gap-1 transition cursor-pointer active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Añadir</span>
                            </button>
                          )}

                          <button
                            onClick={() => setSelectedPoiDetail(poi)}
                            className="w-8 h-8 rounded-full bg-[#F4F6F3] hover:bg-[#EAF5F1] text-[#4E635D] hover:text-[#0F6251] border border-[#D7DFDA] flex items-center justify-center transition cursor-pointer"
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
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Añadir parada propia al Día ${day.dayNumber}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-md max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7BE3C0] font-semibold block">
                    Día {day.dayNumber} · {day.destinationCity}
                  </span>
                  <h3 className="font-bold text-white text-base font-serif mt-0.5">
                    Añadir parada propia
                  </h3>
                </div>
                <button
                  onClick={() => setIsCustomStopModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCustomStop} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5 bg-[#F4F6F3]">
                  <div>
                    <label className="text-xs font-semibold text-[#11221E] block mb-1">
                      Nombre del lugar o plan
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Café Giang (Huevo), Hotel Metropole, Tren nocturno..."
                      value={customStopName}
                      onChange={(e) => setCustomStopName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#D7DFDA] rounded-xl text-xs text-[#11221E] placeholder-[#7B8E88] focus:outline-none focus:border-[#0F6251]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-[#11221E] block mb-1">
                        Horario / Bloque
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Mañana 09:30 o Noche"
                        value={customStopTimeSlot}
                        onChange={(e) => setCustomStopTimeSlot(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-[#D7DFDA] rounded-xl text-xs text-[#11221E] placeholder-[#7B8E88] focus:outline-none focus:border-[#0F6251]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#11221E] block mb-1">
                        Coste estimado ({selectedCountry.currency.code})
                      </label>
                      <input
                        type="number"
                        step={selectedCountry.currency.useThousandsInput ? '10000' : '1'}
                        placeholder="0"
                        value={customStopCostVnd || ''}
                        onChange={(e) => setCustomStopCostVnd(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-white border border-[#D7DFDA] rounded-xl text-xs font-mono text-[#11221E] placeholder-[#7B8E88] focus:outline-none focus:border-[#0F6251]"
                      />
                      {customStopCostVnd > 0 && !sameCurrency && (
                        <span className="text-[10px] text-[#0F6251] font-mono mt-0.5 block font-semibold">
                          ≈ {formatLocalToHome(customStopCostVnd)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#11221E] block mb-1">
                      Notas personales (reserva, vestimenta, tips)
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Ej: Código de vestimenta con hombros cubiertos, llegar antes de las 17:00..."
                      value={customStopNotes}
                      onChange={(e) => setCustomStopNotes(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#D7DFDA] rounded-xl text-xs text-[#11221E] placeholder-[#7B8E88] focus:outline-none focus:border-[#0F6251]"
                    />
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-white border-t border-[#D7DFDA] flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCustomStopModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs transition cursor-pointer active:scale-95"
                  >
                    Guardar Parada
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
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Destino para el Día ${day.dayNumber}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-md max-h-[86dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7BE3C0] font-semibold block">
                    Cambiar ciudad
                  </span>
                  <h3 className="font-bold text-white text-base font-serif mt-0.5">
                    Destino para el Día {day.dayNumber}
                  </h3>
                  <p className="text-xs text-[#CBE4DB]/80 mt-0.5">
                    Elige la ciudad en la que transcurre esta jornada.
                  </p>
                </div>
                <button
                  onClick={() => setIsCitySelectorOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2 bg-[#F4F6F3]">
                {countryCitiesCatalog.map((city) => {
                  const isSelected = city.name.toLowerCase() === day.destinationCity.toLowerCase();
                  return (
                    <button
                      key={city.id}
                      onClick={() => handleChangeDayCity(city)}
                      className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#EAF5F1] border-[#0F6251] text-[#11221E] font-bold'
                          : 'bg-white border-[#D7DFDA] hover:border-[#0F6251]/50 text-[#11221E]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-full bg-[#F4F6F3] border border-[#D7DFDA] flex items-center justify-center text-lg shrink-0">
                          {city.icon}
                        </span>
                        <div>
                          <span className="font-bold text-xs block text-[#11221E]">{city.nameEs}</span>
                          <span className="text-[10px] text-[#4E635D] block">{city.region}</span>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="w-6 h-6 rounded-full bg-[#0F6251] text-white flex items-center justify-center shrink-0">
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
            className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={selectedPoiDetail.nameEs}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-lg max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              {/* Luminous Header */}
              <div className="bg-[#11221E] relative p-5 shrink-0 text-white">
                <button
                  onClick={() => setSelectedPoiDetail(null)}
                  aria-label="Cerrar"
                  className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-2 mb-1.5 pr-10">
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-[#7BE3C0] border border-[#7BE3C0]/25 font-mono font-bold uppercase tracking-wider">
                    {selectedPoiDetail.category}
                  </span>
                  <span className="text-xs font-mono font-semibold text-[#CBE4DB]">
                    ★ {selectedPoiDetail.rating}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-bold text-white font-serif pr-10">
                  {selectedPoiDetail.nameEs}
                </h3>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-xs text-[#CBE4DB]/85 font-serif italic">
                    {selectedPoiDetail.nameVi}
                  </span>
                  <button
                    onClick={() =>
                      speakLocalLanguage(selectedPoiDetail.nameVi, selectedCountry.language.bcp47)
                    }
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-[#0F6251] text-[#7BE3C0] hover:text-white flex items-center justify-center transition cursor-pointer"
                    title="Escuchar pronunciación"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5 text-xs text-[#11221E] bg-[#F4F6F3]">
                {/* Practical details grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white p-3 rounded-2xl border border-[#D7DFDA]">
                    <span className="text-[10px] text-[#4E635D] block font-semibold uppercase tracking-wider">
                      Entrada
                    </span>
                    <span className="font-bold text-[#0F6251] text-sm font-mono mt-0.5 block tabular-nums">
                      {selectedPoiDetail.ticketVnd > 0
                        ? formatLocalAmount(selectedPoiDetail.ticketVnd)
                        : 'Gratis'}
                    </span>
                    {selectedPoiDetail.ticketVnd > 0 && !sameCurrency && (
                      <span className="text-[10px] text-[#4E635D] font-mono tabular-nums">
                        ≈ {formatLocalToHome(selectedPoiDetail.ticketVnd)}
                      </span>
                    )}
                  </div>

                  <div className="bg-white p-3 rounded-2xl border border-[#D7DFDA]">
                    <span className="text-[10px] text-[#4E635D] block font-semibold uppercase tracking-wider">
                      ⏰ Horario
                    </span>
                    <span className="font-semibold text-[#11221E] text-xs mt-0.5 block">
                      {selectedPoiDetail.openingHours}
                    </span>
                  </div>
                </div>

                {/* Tips & Recommendations */}
                <div className="bg-white p-3.5 rounded-2xl border border-[#D7DFDA] space-y-2.5">
                  <div>
                    <span className="font-bold text-[#11221E] block text-xs mb-1">
                      Consejos para la visita
                    </span>
                    <p className="text-[#4E635D] leading-relaxed text-xs">
                      {selectedPoiDetail.travelerTips}
                    </p>
                  </div>

                  {selectedPoiDetail.scamAlert && (
                    <div className="p-2.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C8] text-[#7F1D1D] text-[11px] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#C2272D] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block text-[#991B1B]">Alerta común:</span>
                        <span>{selectedPoiDetail.scamAlert}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* How to get there */}
                <div className="bg-white p-3.5 rounded-2xl border border-[#D7DFDA]">
                  <span className="font-bold text-[#11221E] block text-xs mb-1">
                    Cómo llegar en taxi o {rideAppLabel}
                  </span>
                  <p className="text-[#4E635D] text-xs leading-relaxed">
                    {selectedPoiDetail.howToGet}
                  </p>
                </div>
              </div>

              {/* Footer with action button */}
              <div className="p-4 border-t border-[#D7DFDA] bg-white flex items-center justify-between gap-2 shrink-0">
                <button
                  onClick={() => {
                    const text = `${selectedPoiDetail.nameVi}, ${selectedPoiDetail.city}`;
                    if (navigator.clipboard) navigator.clipboard.writeText(text);
                    showToast(`Copiado para ${rideAppLabel}: "${text}"`);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#F4F6F3] hover:bg-[#E8EEEA] text-[#11221E] border border-[#D7DFDA] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#0F6251]" />
                  <span>Copiar para {rideAppLabel}</span>
                </button>

                {day && (
                  <button
                    onClick={() => {
                      addPoiToDay(activePlan.id, day.id, selectedPoiDetail.id);
                      setSelectedPoiDetail(null);
                      showToast(`✓ "${selectedPoiDetail.nameEs}" añadido al Día ${day.dayNumber}`);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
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

      {/* 5. Modal: Trip Inspiration Templates (Optional) */}
      {isInspirationModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setIsInspirationModalOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Plantillas de ruta recomendadas"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-lg max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7BE3C0] font-semibold block">
                    Inspiración de viaje
                  </span>
                  <h3 className="font-bold text-white text-base font-serif mt-0.5">
                    Plantillas de ruta recomendadas
                  </h3>
                  <p className="text-xs text-[#CBE4DB]/80 mt-0.5">
                    Carga una estructura clásica como nuevo plan sin borrar los anteriores.
                  </p>
                </div>
                <button
                  onClick={() => setIsInspirationModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 bg-[#F4F6F3]">
                {inspirationTemplates.map((template) => (
                  <div
                    key={template.id}
                    className="bg-white border border-[#D7DFDA] rounded-2xl p-4 space-y-2.5 hover:border-[#0F6251]/50 transition"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="font-bold text-[#11221E] text-sm font-serif">
                        {template.title}
                      </h4>
                      <span className="text-[11px] text-[#0F6251] font-mono font-semibold shrink-0 tabular-nums">
                        {template.days.length} días
                      </span>
                    </div>
                    <p className="text-xs text-[#4E635D] leading-relaxed">
                      {template.description}
                    </p>
                    <div className="text-[11px] text-[#4E635D]">
                      <strong className="text-[#11221E] font-semibold mr-1">Ruta:</strong>
                      <span>{template.destinations.join(' · ')}</span>
                    </div>

                    <div className="pt-2.5 border-t border-[#E3E8E5] flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDialog({
                            title: `Cargar «${template.title}»`,
                            message: 'Se añadirá como un nuevo plan en tu lista sin borrar tus itinerarios anteriores.',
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
                        className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs transition cursor-pointer active:scale-95"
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
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Nombre de tu viaje"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-sm max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <h3 className="font-bold text-white text-base font-serif">
                  Nombre de tu viaje
                </h3>
                <button
                  onClick={() => setIsEditTripTitleOpen(false)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 bg-[#F4F6F3]">
                <input
                  type="text"
                  value={newTripTitleInput}
                  onChange={(e) => setNewTripTitleInput(e.target.value)}
                  placeholder={`Ej: ${selectedCountry.nameEs} 2026 con amigos`}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#D7DFDA] rounded-xl text-sm text-[#11221E] placeholder-[#7B8E88] focus:outline-none focus:border-[#0F6251]"
                />
              </div>

              <div className="px-5 py-3.5 bg-white border-t border-[#D7DFDA] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditTripTitleOpen(false)}
                  className="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] transition cursor-pointer"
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
                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs transition cursor-pointer active:scale-95"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 7. Portalized Confirmation Dialog (replaces browser window.confirm) */}
      {confirmDialog &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setConfirmDialog(null)}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#0B1714]/65 backdrop-blur-sm animate-fade-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={confirmDialog.title}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#D7DFDA] rounded-[22px] w-full max-w-sm max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-fade-in"
            >
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <h3 className="font-bold text-white text-base font-serif">
                  {confirmDialog.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 bg-[#F4F6F3] text-xs sm:text-sm text-[#4E635D] leading-relaxed">
                {confirmDialog.message}
              </div>

              <div className="px-5 py-3.5 bg-white border-t border-[#D7DFDA] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] transition cursor-pointer"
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
                      ? 'bg-[#C2272D] hover:bg-[#991B1B]'
                      : 'bg-[#0F6251] hover:bg-[#0B4D3F]'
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
