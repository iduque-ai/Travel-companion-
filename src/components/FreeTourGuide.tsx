import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Compass,
  Headphones,
  Volume2,
  Play,
  Pause,
  Square,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  MapPin,
  Camera,
  AlertTriangle,
  Utensils,
  MessageSquare,
  Send,
  Bookmark,
  BookmarkCheck,
  Share2,
  Search,
  Navigation,
  Sparkle,
  Eye,
  Info,
  Layers,
  RefreshCw,
  Loader2,
  Map as MapIcon,
  ListMusic,
  Repeat,
  ArrowLeft,
} from 'lucide-react';
import { FreeTourData, PointOfInterest, TourChatMessage } from '../types';
import { CURATED_CLIENT_TOURS, findClientCuratedTour } from '../data/curatedTours';
import { EditorialBanner } from './EditorialBanner';
import { useCountryEditorialPhotos } from '../utils/editorialImages';
import {
  getSavedFreeTours,
  saveFreeTour,
  deleteSavedFreeTour,
} from '../utils/storage';
import {
  playNaturalSpeech,
  stopAllSpeech,
  pauseSpeech,
  resumeSpeech,
  setSpeechPlaybackRate,
  seekSpeech,
  subscribeSpeechState,
  speakLocalLanguage,
  GlobalSpeakingState,
} from '../utils/speechSynthesis';
import { CountryProfile } from '../data/countries';
import {
  dedupeLandmarkNames,
  findNearestCityInCountry,
  formatLocalCurrency,
} from '../utils/countryUtils';
import { AudioWaveIndicator } from './AudioWaveIndicator';
import { InteractiveOpenStreetMap } from './InteractiveOpenStreetMap';
import {
  getSmartGeolocation,
  createSimulatedResult,
  SmartGeoResult,
  SmartGeoError,
} from '../utils/geolocation';

interface FreeTourGuideProps {
  initialPoi?: PointOfInterest | null;
  onClearInitialPoi?: () => void;
  isOnline: boolean;
  selectedCountry: CountryProfile;
}

interface TourAudioTrack {
  index: number; // 0 = Intro, 1..N = Stop 1..N
  id: string;
  label: string;
  shortLabel: string;
  text: string;
  stopIndex: number | null; // null for Intro, 0..N-1 for stops
}

const POPULAR_CITIES = [
  {
    name: 'Hà Nội',
    center: { lat: 21.0285, lng: 105.8542 },
    samplePois: [
      'Templo de la Literatura (Văn Miếu - Quốc Tử Giám)',
      'Lago Hoàn Kiếm y Templo Ngọc Sơn',
      'Calle del Tren (Train Street)',
      'Catedral de San José',
      'Mausoleo de Hồ Chí Minh',
    ],
  },
  {
    name: 'Huế',
    center: { lat: 16.4637, lng: 107.5909 },
    samplePois: [
      'Ciudadela Imperial de Huế (Đại Nội)',
      'Pagoda Thiên Mụ',
      'Tumba Imperial de Khải Định',
    ],
  },
  {
    name: 'Hội An',
    center: { lat: 15.8801, lng: 108.3380 },
    samplePois: [
      'Puente Japonés Cubierto (Chùa Cầu)',
      'Casa Antigua Tan Ky',
      'Mercado de Farolillos',
    ],
  },
  {
    name: 'Đà Nẵng',
    center: { lat: 16.0544, lng: 108.2022 },
    samplePois: [
      'Puente del Dragón (Cầu Rồng)',
      'Montañas de Mármol (Ngũ Hành Sơn)',
      'Pagoda Linh Ứng (Son Tra)',
    ],
  },
  {
    name: 'Ninh Bình',
    center: { lat: 20.2506, lng: 105.9745 },
    samplePois: [
      'Complejo Paisajístico de Tràng An',
      'Cueva y Mirador de Hang Múa',
      'Tam Cốc - Bích Động',
    ],
  },
  {
    name: 'TP. Hồ Chí Minh',
    center: { lat: 10.7769, lng: 106.7009 },
    samplePois: [
      'Túneles de Củ Chi',
      'Mercado Bến Thành',
      'Basílica de Notre-Dame y Correos',
    ],
  },
  {
    name: 'Quảng Ninh / Hạ Long',
    center: { lat: 20.9101, lng: 107.1839 },
    samplePois: [
      'Bahía de Hạ Long (Vịnh Hạ Long)',
    ],
  },
];

export const FreeTourGuide: React.FC<FreeTourGuideProps> = ({
  initialPoi,
  onClearInitialPoi,
  isOnline,
  selectedCountry,
}) => {
  const guideName = selectedCountry.language.guideName || 'Guía local';
  const guideInitial = guideName.trim().charAt(0).toUpperCase() || 'G';
  const greeting = selectedCountry.language.greeting || 'Hola';
  const countryPhotos = useCountryEditorialPhotos(selectedCountry, isOnline);

  const activeCities = useMemo(() => {
    if (selectedCountry.isVietnamLegacy) return POPULAR_CITIES;
    return selectedCountry.cities.map((c) => ({
      name: c.name,
      center: { lat: c.lat, lng: c.lng },
      samplePois: c.sampleLandmarks,
    }));
  }, [selectedCountry]);

  // Input state
  const [placeQuery, setPlaceQuery] = useState<string>(initialPoi?.nameEs || '');
  const [selectedCity, setSelectedCity] = useState<string>(
    initialPoi?.city || activeCities[0]?.name || selectedCountry.capital
  );
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [showGpsHelper, setShowGpsHelper] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<SmartGeoError | null>(null);
  const [gpsDetails, setGpsDetails] = useState<SmartGeoResult | null>(null);

  // Active tour state — preserves the monument's authentic script and restores active session across tab switches
  const [activeTour, setActiveTour] = useState<FreeTourData | null>(() => {
    if (initialPoi && selectedCountry.isVietnamLegacy) {
      const match = findClientCuratedTour(initialPoi.nameEs, initialPoi.city);
      if (match) return JSON.parse(JSON.stringify(match));
    }
    try {
      const raw = sessionStorage.getItem(`active_audioguide_v1_${selectedCountry.code}`);
      if (raw) {
        return JSON.parse(raw) as FreeTourData;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  useEffect(() => {
    try {
      const key = `active_audioguide_v1_${selectedCountry.code}`;
      if (activeTour) {
        sessionStorage.setItem(key, JSON.stringify(activeTour));
      } else {
        sessionStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  }, [activeTour, selectedCountry.code]);
  const [isLoadingTour, setIsLoadingTour] = useState<boolean>(false);
  const [tourError, setTourError] = useState<string | null>(null);
  const [activeStopIndex, setActiveStopIndex] = useState<number>(0);
  const [activeTrackIndex, setActiveTrackIndex] = useState<number>(0); // 0 = Intro, 1..N = Stops
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [showRouteMap, setShowRouteMap] = useState<boolean>(true);

  // Saved tours
  const [savedTours, setSavedTours] = useState<FreeTourData[]>(getSavedFreeTours);
  const [showSavedList, setShowSavedList] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Audio Guide Speech Synthesis state via global reactive state
  const [speechState, setSpeechState] = useState<GlobalSpeakingState>({
    isSpeaking: false,
    isLoading: false,
    isPaused: false,
    speakingId: null,
    speakingText: null,
    lang: null,
    source: null,
    currentTime: 0,
    duration: 0,
    progress: 0,
  });
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const lastAudioClickTimeRef = useRef<number>(0);
  const autoAdvanceRef = useRef<boolean>(autoAdvance);
  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
  }, [autoAdvance]);

  useEffect(() => {
    return subscribeSpeechState((st) => {
      setSpeechState(st);
    });
  }, []);

  // Format seconds mm:ss
  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Interactive Guide Chat state
  const [chatMessages, setChatMessages] = useState<TourChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `¡${greeting}! Soy ${guideName}, tu guía local en ${selectedCountry.nameEs}. Elige un monumento para comenzar la audioguía y pregúntame cualquier duda en directo; también puedes escuchar mis respuestas en voz alta.`,
      timestamp: Date.now(),
    },
  ]);

  // Reset city and active tour when the user switches countries
  const prevCountryCodeRef = useRef<string>(selectedCountry.code);
  useEffect(() => {
    if (prevCountryCodeRef.current !== selectedCountry.code) {
      prevCountryCodeRef.current = selectedCountry.code;
      stopAllSpeech();
      setActiveTour(null);
      setPlaceQuery('');
      setTourError(null);
      setGpsNotice(null);
      setSelectedCity(activeCities[0]?.name || selectedCountry.capital);
      setChatMessages([
        {
          id: `welcome-${Date.now()}`,
          role: 'assistant',
          text: `¡${greeting}! Soy ${guideName}, tu guía local en ${selectedCountry.nameEs}. Elige un monumento para comenzar la audioguía y pregúntame cualquier duda en directo.`,
          timestamp: Date.now(),
        },
      ]);
    }
  }, [selectedCountry.code, selectedCountry.nameEs, selectedCountry.capital, activeCities, greeting, guideName]);
  const [chatInput, setChatInput] = useState<string>('');
  const [isSendingChat, setIsSendingChat] = useState<boolean>(false);
  const [autoSpeakChatReplies, setAutoSpeakChatReplies] = useState<boolean>(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Build ordered playlist of tracks for the active tour (0: Intro, 1..N: Stops)
  const tourTracks = useMemo<TourAudioTrack[]>(() => {
    if (!activeTour) return [];
    const list: TourAudioTrack[] = [
      {
        index: 0,
        id: `tour-main-${activeTour.placeName}`,
        label: `Introducción: ${activeTour.placeName}`,
        shortLabel: 'Introducción',
        text: activeTour.audioGuideScript,
        stopIndex: null,
      },
    ];
    activeTour.stops.forEach((stop, idx) => {
      list.push({
        index: idx + 1,
        id: `tour-stop-${stop.number}-${activeTour.placeName}`,
        label: `Parada ${stop.number}: ${stop.title}`,
        shortLabel: `Parada ${stop.number}`,
        text: `Parada ${stop.number}: ${stop.title}. Qué mirar con los ojos: ${stop.whatToLookAt}. Historia y secretos: ${stop.story}. ${
          stop.insiderTip ? `Consejo de guía local: ${stop.insiderTip}` : ''
        }`,
        stopIndex: idx,
      });
    });
    return list;
  }, [activeTour]);

  const tourTracksRef = useRef<TourAudioTrack[]>(tourTracks);
  useEffect(() => {
    tourTracksRef.current = tourTracks;
  }, [tourTracks]);

  // Stop any playing speech safely
  const stopAudio = useCallback(() => {
    const now = Date.now();
    if (now - lastAudioClickTimeRef.current < 150) return;
    lastAudioClickTimeRef.current = now;
    stopAllSpeech();
  }, []);

  // Play a specific track by index with automatic sequential queue support
  const playTrackByIndex = useCallback(
    (trackIdx: number, isAutoTriggered = false) => {
      const tracks = tourTracksRef.current;
      if (!tracks || trackIdx < 0 || trackIdx >= tracks.length) return;

      if (!isAutoTriggered) {
        const now = Date.now();
        if (now - lastAudioClickTimeRef.current < 200) return;
        lastAudioClickTimeRef.current = now;
      }

      const track = tracks[trackIdx];
      setActiveTrackIndex(trackIdx);
      if (track.stopIndex !== null) {
        setActiveStopIndex(track.stopIndex);
      }

      // Toggle pause/resume if this exact track is already active (and clicked manually)
      if (!isAutoTriggered && speechState.isSpeaking && speechState.speakingId === track.id) {
        if (speechState.isPaused) {
          resumeSpeech();
        } else {
          pauseSpeech();
        }
        return;
      }

      playNaturalSpeech({
        text: track.text,
        lang: 'es-ES',
        speed: playbackSpeed,
        id: track.id,
        onStart: () => {
          setActiveTrackIndex(trackIdx);
          if (track.stopIndex !== null) {
            setActiveStopIndex(track.stopIndex);
          }
        },
        onEnd: () => {
          // If auto-advance is enabled, automatically launch the next track in the monument tour
          const currentTracks = tourTracksRef.current;
          if (autoAdvanceRef.current && trackIdx + 1 < currentTracks.length) {
            const nextTrack = currentTracks[trackIdx + 1];
            showToast(`Reproduciendo siguiente: ${nextTrack.shortLabel}`);
            setTimeout(() => {
              playTrackByIndex(trackIdx + 1, true);
            }, 450);
          }
        },
      });
    },
    [playbackSpeed, showToast, speechState.isPaused, speechState.isSpeaking, speechState.speakingId]
  );

  // Play any standalone text (e.g. Guía Nguyễn chat messages)
  const playCustomAudio = useCallback(
    (text: string, customId: string) => {
      const now = Date.now();
      if (now - lastAudioClickTimeRef.current < 200) return;
      lastAudioClickTimeRef.current = now;

      if (speechState.isSpeaking && speechState.speakingId === customId) {
        if (speechState.isPaused) {
          resumeSpeech();
        } else {
          pauseSpeech();
        }
        return;
      }

      playNaturalSpeech({
        text,
        lang: 'es-ES',
        speed: playbackSpeed,
        id: customId,
      });
    },
    [playbackSpeed, speechState.isPaused, speechState.isSpeaking, speechState.speakingId]
  );

  const toggleSpeed = () => {
    const nextSpeed =
      playbackSpeed === 1.0 ? 1.2 : playbackSpeed === 1.2 ? 1.5 : playbackSpeed === 1.5 ? 0.9 : 1.0;
    setPlaybackSpeed(nextSpeed);
    setSpeechPlaybackRate(nextSpeed);
    showToast(`Velocidad de narración: ${nextSpeed}x`);
  };

  const handleSkipSeconds = (deltaSeconds: number) => {
    if (!speechState.isSpeaking && !speechState.isPaused) return;
    const target = Math.max(0, Math.min(speechState.duration || 120, speechState.currentTime + deltaSeconds));
    seekSpeech(target);
  };

  // Pronounce local term using high-definition natural engine
  const speakLocalTerm = (text: string) => {
    speakLocalLanguage(text, selectedCountry.language.bcp47, `tour-local-${text.slice(0, 20)}`);
  };

  // Helper to construct a contextual fallback tour client-side ONLY when offline and searching an unlisted monument
  const createClientFallbackTour = useCallback(
    (place: string, city: string): FreeTourData => {
      const cityMeta = activeCities.find((c) => c.name === city) || activeCities[0] || {
        name: selectedCountry.capital,
        center: { lat: 35.6762, lng: 139.6503 },
      };
      const baseLat = cityMeta.center.lat;
      const baseLng = cityMeta.center.lng;
      const matchingPoi = selectedCountry.starterPois.find(
        (p) => p.nameEs.toLowerCase() === place.toLowerCase()
      );
      const localPlaceName = matchingPoi?.nameVi || place;
      const sampleDish = selectedCountry.starterDishes[0];
      const streetPrice = selectedCountry.currency.streetPrices[0];

      return {
        placeName: place,
        cityName: city || selectedCountry.capital,
        vietnameseName: localPlaceName,
        centerLat: matchingPoi?.lat ?? baseLat,
        centerLng: matchingPoi?.lng ?? baseLng,
        tagline:
          matchingPoi?.description ||
          `Recorrido cultural, arquitectura local y memoria histórica de ${place} en ${city}, ${selectedCountry.nameEs}.`,
        durationMinutes: 35,
        audioGuideScript: `¡${greeting} y bienvenido a ${place}! Soy ${guideName} y te doy la bienvenida a uno de los rincones más emblemáticos de ${city}, en ${selectedCountry.nameEs}. ${
          matchingPoi?.description ? matchingPoi.description + ' ' : ''
        }A lo largo de este recorrido guiado exploraremos sus tres paradas principales: desde el acceso principal y su contexto histórico, hasta el corazón monumental y los detalles locales que suelen pasar desapercibidos.`,
        stops: [
          {
            number: 1,
            title: `Acceso principal y bienvenida a ${place}`,
            whatToLookAt: 'La fachada exterior, los materiales tradicionales de construcción y el entorno urbano que enmarca la llegada.',
            story: `${place} forma parte del paisaje cultural más reconocible de ${city}. Observarlo desde el acceso permite entender cómo convive la historia con la vida cotidiana de ${selectedCountry.nameEs}.`,
            insiderTip: matchingPoi?.travelerTips || 'Llega temprano por la mañana para disfrutar del espacio con calma y mejor luz.',
            lat: (matchingPoi?.lat ?? baseLat) + 0.0004,
            lng: (matchingPoi?.lng ?? baseLng) - 0.0004,
          },
          {
            number: 2,
            title: `Corazón monumental de ${place}`,
            whatToLookAt: 'Los detalles arquitectónicos centrales, inscripciones históricas y la perspectiva principal del conjunto.',
            story: `En el núcleo de ${place} se concentran las historias y tradiciones que han dado identidad a ${city} durante generaciones.`,
            insiderTip: 'Tómate unos minutos para observar cómo los habitantes locales recorren y viven este lugar.',
            lat: matchingPoi?.lat ?? baseLat,
            lng: matchingPoi?.lng ?? baseLng,
          },
          {
            number: 3,
            title: `Entorno cercano y cierre de la visita`,
            whatToLookAt: 'Las calles adyacentes, miradores o plazas tranquilas que rodean el recinto.',
            story: `Los alrededores de ${place} guardan pequeños comercios, cafeterías y rincones con encanto que completan la experiencia en ${city}.`,
            insiderTip: 'Aprovecha al salir para descubrir algún café o puesto tradicional en las calles paralelas.',
            lat: (matchingPoi?.lat ?? baseLat) - 0.0004,
            lng: (matchingPoi?.lng ?? baseLng) + 0.0004,
          },
        ],
        photoSpot: {
          location: `En diagonal frente a la vista principal de ${place}.`,
          bestLight: 'A primera hora de la mañana o durante la hora dorada vespertina.',
          instruction: 'Combina la arquitectura en primer plano con el ambiente callejero de fondo.',
        },
        culturalEtiquette: {
          dressCode: 'Ropa cómoda y respetuosa; cubre hombros o retira calzado si accedes a espacios sagrados.',
          whatNotToDo: 'Evita hablar en voz alta en zonas de recogimiento o fotografiar personas sin permiso.',
          scamWarning: 'Comprueba siempre los precios antes de comprar recuerdos o contratar servicios en los accesos.',
        },
        streetFoodReward: {
          dishNameVi: sampleDish?.nameVi || `Especialidad local de ${city}`,
          dishNameEs: sampleDish?.nameEs || `Bocado tradicional de ${selectedCountry.nameEs}`,
          whereToFind: `En los locales y mercados cercanos a ${place}.`,
          priceEstimate: streetPrice
            ? `${streetPrice.amount.toLocaleString('es-ES')} ${selectedCountry.currency.symbol}`
            : `Precio local en ${selectedCountry.currency.code}`,
        },
        suggestedQuestions: [
          `¿Cuál es la historia principal de ${place}?`,
          `¿Qué detalle curioso no debería perderme en ${place}?`,
          `¿Qué especialidad gastronómica de ${city} recomiendas probar cerca de aquí?`,
        ],
      };
    },
    [activeCities, selectedCountry, greeting, guideName]
  );

  // Main tour loader & generator — loads the unique deep script for each monument
  const handleGenerateTour = useCallback(
    async (customPlace?: string, customCity?: string) => {
      const targetPlace = (customPlace ?? placeQuery).trim();
      const targetCity = (customCity ?? selectedCity).trim();

      if (!targetPlace) {
        setTourError('Por favor selecciona o escribe el monumento que deseas escuchar.');
        return;
      }

      const INVALID_TEST_WORDS = [
        'test', 'prueba', 'asdf', '123', 'xxx', 'foo', 'bar', 'temp',
        'hola', 'abc', 'qwerty', 'testing', 'monumento', 'nada', 'none',
      ];
      if (targetPlace.length < 3 || INVALID_TEST_WORDS.includes(targetPlace.toLowerCase())) {
        setTourError(
          `No se encontró «${targetPlace}» como monumento o lugar real en ${selectedCountry.nameEs}. Elige uno sugerido o escribe un lugar real.`
        );
        setIsLoadingTour(false);
        return;
      }

      stopAudio();
      setIsLoadingTour(true);
      setTourError(null);

      // 1. Instant check against Vietnam's 21 verified curated tours when Vietnam is selected
      if (selectedCountry.isVietnamLegacy) {
        const curatedMatch = findClientCuratedTour(targetPlace, targetCity);
        if (curatedMatch) {
          const cleanCopy: FreeTourData = JSON.parse(JSON.stringify(curatedMatch));
          setActiveTour(cleanCopy);
          setActiveStopIndex(0);
          setActiveTrackIndex(0);
          setPlaceQuery(cleanCopy.placeName);
          setSelectedCity(cleanCopy.cityName);
          setChatMessages([
            {
              id: `welcome-${Date.now()}`,
              role: 'assistant',
              text: `¡${greeting}! Soy ${guideName}, tu guía local en ${cleanCopy.placeName}. Tienes lista la audioguía completa con ${cleanCopy.stops.length} paradas geolocalizadas. ¡Pregúntame cualquier curiosidad que veas a tu alrededor!`,
              timestamp: Date.now(),
            },
          ]);
          setIsLoadingTour(false);
          showToast(`Audioguía cargada: ${cleanCopy.placeName}`);
          return;
        }
      }

      // 2. Fetch from backend AI generator for any monument in any country
      if (isOnline) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 14000);

          const response = await fetch('/api/free-tour', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              placeName: targetPlace,
              cityName: targetCity,
              countryName: selectedCountry.nameEs,
              localLanguage: selectedCountry.language.nameEs,
              currencySymbol: selectedCountry.currency.symbol,
              guideName,
            }),
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          const data = await response.json();

          if (response.ok && data && data.success && data.tour) {
            setActiveTour(data.tour);
            setActiveStopIndex(0);
            setActiveTrackIndex(0);
            setChatMessages([
              {
                id: `welcome-${Date.now()}`,
                role: 'assistant',
                text: `¡${greeting}! Soy ${guideName}, tu guía local en ${data.tour.placeName}. Disfruta del recorrido paso a paso y pregúntame lo que necesites.`,
                timestamp: Date.now(),
              },
            ]);
            setIsLoadingTour(false);
            showToast(`Audioguía de ${data.tour.placeName} generada`);
            return;
          } else if (data && data.error) {
            setTourError(data.error);
            setIsLoadingTour(false);
            return;
          }
        } catch (err) {
          console.warn('Network tour fetch error:', err);
        }
      }

      // 3. Offline fallback for uncatalogued places
      const fallbackTour = createClientFallbackTour(targetPlace, targetCity);
      setActiveTour(fallbackTour);
      setActiveStopIndex(0);
      setActiveTrackIndex(0);
      setChatMessages([
        {
          id: `welcome-fb-${Date.now()}`,
          role: 'assistant',
          text: `¡${greeting}! Soy ${guideName}, tu guía local en ${fallbackTour.placeName}. He preparado esta audioguía lista para escuchar.`,
          timestamp: Date.now(),
        },
      ]);
      setIsLoadingTour(false);
      showToast(`Audioguía cargada para ${targetPlace}`);
    },
    [placeQuery, selectedCity, isOnline, stopAudio, showToast, selectedCountry, greeting, guideName, createClientFallbackTour]
  );

  // When opened with an initial POI from Map/Itinerary, immediately load its tour
  useEffect(() => {
    if (initialPoi) {
      setPlaceQuery(initialPoi.nameEs);
      setSelectedCity(initialPoi.city);
      handleGenerateTour(initialPoi.nameEs, initialPoi.city);
      if (onClearInitialPoi) {
        onClearInitialPoi();
      }
    }
  }, [initialPoi, handleGenerateTour, onClearInitialPoi]);

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  // Scroll chat messages container internally when new messages arrive
  useEffect(() => {
    if (chatContainerRef.current && chatMessages.length > 1) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // Smart GPS detection
  const handleDetectGps = async () => {
    setIsLocatingGps(true);
    setGpsNotice('Buscando satélites GPS y monumento más cercano...');
    setGpsError(null);
    setGpsDetails(null);

    const result = await getSmartGeolocation();
    setIsLocatingGps(false);

    if (result.success) {
      setGpsDetails(result.data);
      if (selectedCountry.isVietnamLegacy) {
        const { closestPoi, isInsideVietnam, distanceToVietnamKm, distanceToClosestPoiKm } = result.data;
        setPlaceQuery(closestPoi.nameEs);
        setSelectedCity(closestPoi.city);

        if (isInsideVietnam) {
          setGpsNotice(
            `Ubicación GPS en Vietnam: estás a ~${
              distanceToClosestPoiKm < 1
                ? Math.round(distanceToClosestPoiKm * 1000) + ' m'
                : distanceToClosestPoiKm + ' km'
            } de ${closestPoi.nameEs}.`
          );
        } else {
          setGpsNotice(
            `Señal GPS detectada a ~${distanceToVietnamKm.toLocaleString()} km de Vietnam. Te hemos situado en ${closestPoi.nameEs} (${closestPoi.city}) para explorar su audioguía.`
          );
          setShowGpsHelper(true);
        }
        handleGenerateTour(closestPoi.nameEs, closestPoi.city);
      } else {
        const nearest = findNearestCityInCountry(
          selectedCountry,
          result.data.coords.latitude,
          result.data.coords.longitude
        );
        const targetCity =
          selectedCountry.cities.find((c) => c.name === nearest.cityName) || selectedCountry.cities[0];
        const cityName = targetCity?.name || selectedCountry.capital;
        const firstPoi =
          selectedCountry.starterPois.find((p) => p.city === cityName)?.nameEs ||
          targetCity?.sampleLandmarks[0] ||
          `Centro Histórico de ${cityName}`;

        setPlaceQuery(firstPoi);
        setSelectedCity(cityName);

        if (nearest.isLikelyInsideCountry) {
          setGpsNotice(
            `Ubicación GPS en ${selectedCountry.nameEs}: estás cerca de ${firstPoi} (${cityName}).`
          );
        } else {
          setGpsNotice(
            `Señal GPS detectada a ~${Math.round(nearest.distanceKm).toLocaleString()} km de ${selectedCountry.nameEs}. Te hemos situado en ${firstPoi} (${cityName}) para explorar su audioguía.`
          );
          setShowGpsHelper(true);
        }
        handleGenerateTour(firstPoi, cityName);
      }
    } else {
      setGpsError(result.error);
      setGpsNotice(result.error.message);
      setShowGpsHelper(true);
    }
  };

  const handleSimulatePosition = (presetId: string) => {
    const sim = createSimulatedResult(presetId);
    setGpsDetails(sim);
    setGpsError(null);
    setShowGpsHelper(false);
    setPlaceQuery(sim.closestPoi.nameEs);
    setSelectedCity(sim.closestPoi.city);
    setGpsNotice(`Ubicación situada en ${sim.simulatedName}.`);
    handleGenerateTour(sim.closestPoi.nameEs, sim.closestPoi.city);
    showToast(`Posicionado en ${sim.simulatedName}`);
  };

  // Save / Bookmark Tour
  const handleToggleSaveTour = () => {
    if (!activeTour) return;
    const isAlreadySaved = savedTours.some(
      (t) => t.placeName.toLowerCase() === activeTour.placeName.toLowerCase()
    );

    if (isAlreadySaved) {
      const updated = deleteSavedFreeTour(activeTour.placeName);
      setSavedTours(updated);
      showToast('Tour eliminado de tus guardados offline.');
    } else {
      const updated = saveFreeTour(activeTour);
      setSavedTours(updated);
      showToast('Tour guardado para acceso 100% sin conexión.');
    }
  };

  const isCurrentTourSaved = activeTour
    ? savedTours.some((t) => t.placeName.toLowerCase() === activeTour.placeName.toLowerCase())
    : false;

  // Build map POIs and routePolyline from the active tour's stops
  const tourMapData = useMemo(() => {
    if (!activeTour) return null;
    const cityFallback =
      activeCities.find((c) => c.name === activeTour.cityName)?.center ||
      activeCities[0]?.center || {
        lat: 35.6762,
        lng: 139.6503,
      };
    const centerLat = activeTour.centerLat || cityFallback.lat;
    const centerLng = activeTour.centerLng || cityFallback.lng;

    const stopPois: PointOfInterest[] = activeTour.stops.map((s, idx) => {
      const lat = s.lat ?? centerLat + (idx - 1) * 0.00045;
      const lng = s.lng ?? centerLng + (idx - 1) * 0.00045;
      return {
        id: `tour-stop-poi-${s.number}`,
        regionId: 'tour-active',
        nameVi: `${s.number}. ${s.title}`,
        nameEs: `${s.number}. ${s.title}`,
        category: 'Monumento',
        city: activeTour.cityName,
        lat,
        lng,
        rating: 4.9,
        ticketVnd: 0,
        openingHours: 'Parada del recorrido',
        bestTime: s.whatToLookAt,
        description: s.story,
        travelerTips: s.insiderTip,
        howToGet: `Parada ${s.number} de ${activeTour.stops.length}`,
        grabFriendly: true,
        isIconic: idx === activeStopIndex,
      };
    });

    const routePolyline = stopPois.map((p, idx) => ({
      lat: p.lat,
      lng: p.lng,
      stopIndex: idx + 1,
      title: activeTour.stops[idx]?.title || p.nameEs,
    }));

    const selectedStopPoi = stopPois[activeStopIndex] || stopPois[0];

    return {
      center: { lat: centerLat, lng: centerLng },
      stopPois,
      routePolyline,
      selectedStopPoi,
    };
  }, [activeTour, activeStopIndex]);

  // Ask tour guide a question (Live Q&A + voice playback support)
  const handleSendChatMessage = async (presetQuestion?: string) => {
    const questionText = (presetQuestion || chatInput).trim();
    if (!questionText || !activeTour || isSendingChat) return;

    const userMsg: TourChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: questionText,
      timestamp: Date.now(),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    if (!presetQuestion) setChatInput('');
    setIsSendingChat(true);

    if (isOnline) {
      try {
        const res = await fetch('/api/tour-guide-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            placeName: activeTour.placeName,
            cityName: activeTour.cityName,
            countryName: selectedCountry.nameEs,
            guideName,
            question: questionText,
            chatHistory: chatMessages.slice(-4),
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.reply) {
            const msgId = `guide-${Date.now()}`;
            const guideMsg: TourChatMessage = {
              id: msgId,
              role: 'assistant',
              text: data.reply,
              timestamp: Date.now(),
            };
            setChatMessages((prev) => [...prev, guideMsg]);
            setIsSendingChat(false);
            if (autoSpeakChatReplies) {
              playNaturalSpeech({
                text: data.reply,
                lang: 'es-ES',
                speed: playbackSpeed,
                id: `chat-voice-${msgId}`,
              });
            }
            return;
          }
        }
      } catch (e) {
        console.warn('Tour guide online chat error:', e);
      }
    }

    // Smart monument-specific contextual reply if offline
    let localAnswer = `Sobre ${activeTour.placeName}: `;
    const qLower = questionText.toLowerCase();

    if (qLower.includes('comida') || qLower.includes('plato') || qLower.includes('comer') || qLower.includes('probar')) {
      const fallbackDishLocal = selectedCountry.isVietnamLegacy
        ? 'Phở o Bún Chả'
        : selectedCountry.starterDishes[0]?.nameVi || `especialidad típica de ${activeTour.cityName}`;
      const fallbackDishEs = selectedCountry.isVietnamLegacy
        ? 'especialidad local'
        : selectedCountry.starterDishes[0]?.nameEs || 'plato local recomendado';
      const fallbackPrice = selectedCountry.isVietnamLegacy
        ? '35.000 ₫ – 55.000 ₫'
        : formatLocalCurrency(
            selectedCountry.currency.streetPrices[1]?.amount ||
              selectedCountry.currency.streetPrices[0]?.amount ||
              15,
            selectedCountry
          );
      localAnswer += `Al terminar la visita te recomiendo pedir ${
        activeTour.streetFoodReward?.dishNameVi || fallbackDishLocal
      } (${activeTour.streetFoodReward?.dishNameEs || fallbackDishEs}). Lo encontrarás en: ${
        activeTour.streetFoodReward?.whereToFind || 'los puestos y restaurantes cercanos'
      }, con un precio orientativo de ${activeTour.streetFoodReward?.priceEstimate || fallbackPrice}.`;
    } else if (qLower.includes('foto') || qLower.includes('luz') || qLower.includes('hora')) {
      localAnswer += `El mejor punto fotográfico es ${activeTour.photoSpot.location}. La luz ideal se da en este horario: ${activeTour.photoSpot.bestLight}. Truco de encuadre: ${activeTour.photoSpot.instruction}`;
    } else if (qLower.includes('ropa') || qLower.includes('vestimenta') || qLower.includes('norma') || qLower.includes('timo')) {
      localAnswer += `Recuerda la etiqueta del lugar: ${activeTour.culturalEtiquette.dressCode}. Evita siempre: ${
        activeTour.culturalEtiquette.whatNotToDo
      }. ${activeTour.culturalEtiquette.scamWarning || ''}`;
    } else {
      const relevantStop = activeTour.stops[activeStopIndex] || activeTour.stops[0];
      localAnswer += `${relevantStop.story} Además, un detalle clave que pocos visitantes notan: ${relevantStop.insiderTip}`;
    }

    const msgId = `guide-offline-${Date.now()}`;
    const offlineGuideMsg: TourChatMessage = {
      id: msgId,
      role: 'assistant',
      text: localAnswer,
      timestamp: Date.now(),
    };
    setChatMessages((prev) => [...prev, offlineGuideMsg]);
    setIsSendingChat(false);
    if (autoSpeakChatReplies) {
      playNaturalSpeech({
        text: localAnswer,
        lang: 'es-ES',
        speed: playbackSpeed,
        id: `chat-voice-${msgId}`,
      });
    }
  };

  // Determine if any track from the current tour is currently active in speechSynthesis
  const currentActiveTrack = useMemo(() => {
    if (!activeTour || tourTracks.length === 0) return null;
    const playingMatch = tourTracks.find((t) => t.id === speechState.speakingId);
    if (playingMatch) return playingMatch;
    return tourTracks[activeTrackIndex] || tourTracks[0];
  }, [activeTour, tourTracks, speechState.speakingId, activeTrackIndex]);

  const isTourAudioActive = Boolean(
    currentActiveTrack &&
      speechState.speakingId === currentActiveTrack.id &&
      (speechState.isSpeaking || speechState.isLoading)
  );

  // Curated monuments for the currently selected city
  const cityCuratedMonuments = useMemo(() => {
    if (selectedCountry.isVietnamLegacy) {
      return CURATED_CLIENT_TOURS.filter(
        (t) =>
          t.cityName.toLowerCase().includes(selectedCity.toLowerCase()) ||
          selectedCity.toLowerCase().includes(t.cityName.toLowerCase())
      );
    }
    const cityObj = selectedCountry.cities.find((c) => c.name === selectedCity) || selectedCountry.cities[0];
    if (!cityObj) return [];
    const cityPois = selectedCountry.starterPois.filter((p) => p.city === cityObj.name);
    const uniqueNames = dedupeLandmarkNames(
      cityPois.map((p) => p.nameEs),
      cityObj.sampleLandmarks
    );
    return uniqueNames.map((name) => createClientFallbackTour(name, cityObj.name));
  }, [selectedCity, selectedCountry, createClientFallbackTour]);

  return (
    <div className="space-y-5 text-[#18181B] dark:text-[#F4F4F5]" id="free-tour-container">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          id="free-tour-toast"
          className="fixed bottom-20 md:bottom-16 right-4 sm:right-6 z-50 bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] px-4 py-2.5 rounded-full shadow-lg border border-black/10 dark:border-white/10 text-xs flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4 text-[#F06469] dark:text-[#E5484D] shrink-0" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Top Header & Contextual Explorer Bar */}
      <div className="space-y-4">
        {activeTour ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                setActiveTour(null);
              }}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] shadow-xs text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition cursor-pointer whitespace-nowrap self-start"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
              <span>Cambiar monumento ({selectedCity})</span>
            </button>

            <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
              <button
                type="button"
                id="btn-detect-gps"
                onClick={handleDetectGps}
                disabled={isLocatingGps}
                title="Detectar monumento más cercano mediante GPS"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Navigation
                  className={`w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] ${isLocatingGps ? 'animate-spin' : ''}`}
                />
                <span>{isLocatingGps ? 'Buscando...' : 'Cerca de mí'}</span>
              </button>

              <button
                type="button"
                id="btn-saved-tours-toggle"
                onClick={() => setShowSavedList(!showSavedList)}
                title="Ver audioguías descargadas para acceso sin conexión"
                className={`min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 border ${
                  showSavedList
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                }`}
              >
                <Bookmark
                  className={`w-3.5 h-3.5 ${
                    showSavedList ? 'text-[#F06469] dark:text-[#E5484D]' : 'text-[#E5484D] dark:text-[#F06469]'
                  }`}
                />
                <span className="tabular-nums">Guardados ({savedTours.length})</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Compact 1-Row Mobile Header (replaces tall photo banner below sm) */}
            <div className="sm:hidden flex items-center justify-between gap-2 pb-0.5">
              <div className="min-w-0">
                <h1 className="font-display font-bold text-[19px] text-[#18181B] dark:text-[#F4F4F5] leading-tight truncate">
                  Audioguía
                </h1>
                <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                  {selectedCity} · {selectedCountry.nameEs}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={isLocatingGps}
                  title="Detectar monumento más cercano mediante GPS"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323B] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Navigation
                    className={`w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] ${isLocatingGps ? 'animate-spin' : ''}`}
                  />
                  <span>{isLocatingGps ? '...' : 'Cerca'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSavedList(!showSavedList)}
                  title="Ver audioguías descargadas para acceso sin conexión"
                  aria-label={`Guardados (${savedTours.length})`}
                  className={`min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap border ${
                    showSavedList
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#32323B]'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      showSavedList ? 'text-[#F06469] dark:text-[#E5484D]' : 'text-[#E5484D] dark:text-[#F06469]'
                    }`}
                  />
                  <span className="tabular-nums">{savedTours.length}</span>
                </button>
              </div>
            </div>

            {/* Desktop/Tablet Editorial Banner */}
            <div className="hidden sm:block">
              <EditorialBanner
                imageSrc={countryPhotos.tour}
                imageAlt={`Patrimonio cultural y monumentos para explorar con audioguía en ${selectedCountry.nameEs}`}
                kicker={`Audioguías · ${selectedCity}`}
                title={<h1 className="font-display">Explora {selectedCountry.nameEs} a tu ritmo</h1>}
                subtitle="Guiones históricos paso a paso con paradas en el mapa, audio continuo y consejos de guía local"
                compact
                actions={
                  <>
                    <button
                      type="button"
                      id="btn-detect-gps"
                      onClick={handleDetectGps}
                      disabled={isLocatingGps}
                      title="Detectar monumento más cercano mediante GPS"
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] border border-[#E7E7EC] dark:border-[#32323B] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Navigation
                        className={`w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] ${isLocatingGps ? 'animate-spin' : ''}`}
                      />
                      <span>{isLocatingGps ? 'Buscando...' : 'Cerca de mí'}</span>
                    </button>

                    <button
                      type="button"
                      id="btn-saved-tours-toggle"
                      onClick={() => setShowSavedList(!showSavedList)}
                      title="Ver audioguías descargadas para acceso sin conexión"
                      className={`min-h-[40px] flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 border ${
                        showSavedList
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#32323B]'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          showSavedList ? 'text-[#F06469] dark:text-[#E5484D]' : 'text-[#E5484D] dark:text-[#F06469]'
                        }`}
                      />
                      <span className="tabular-nums">Guardados ({savedTours.length})</span>
                    </button>
                  </>
                }
              />
            </div>
          </>
        )}

        {/* Saved Offline Tours Drawer */}
        {showSavedList && (
          <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-4 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b space-y-2.5 animate-fade-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold font-display text-[#18181B] dark:text-[#F4F4F5]">
                Audioguías guardadas sin conexión ({savedTours.length})
              </span>
              <button
                type="button"
                onClick={() => setShowSavedList(false)}
                className="text-xs text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] font-medium cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            {savedTours.length === 0 ? (
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] py-2">
                Aún no has guardado ninguna audioguía. Pulsa «Guardar» dentro de cualquier monumento para tenerlo disponible sin internet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {savedTours.map((saved) => (
                  <div
                    key={saved.placeName}
                    className="flex items-center justify-between gap-2 bg-[#FAFAFA] dark:bg-[#232329] p-3 rounded-xl border border-[#ECECF0] dark:border-[#32323B] hover:border-[#E5484D]/50 transition"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        setActiveTour(saved);
                        setActiveStopIndex(0);
                        setActiveTrackIndex(0);
                        setPlaceQuery(saved.placeName);
                        setSelectedCity(saved.cityName);
                        setShowSavedList(false);
                        showToast(`Audioguía cargada: ${saved.placeName}`);
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-xs font-bold font-display text-[#18181B] dark:text-[#F4F4F5] truncate">
                        {saved.placeName}
                      </div>
                      <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                        {saved.cityName} · {saved.stops.length} paradas · {saved.durationMinutes} min
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = deleteSavedFreeTour(saved.placeName);
                        setSavedTours(updated);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#E5484D] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] transition cursor-pointer"
                      title="Eliminar de guardados"
                      aria-label={`Eliminar ${saved.placeName}`}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* City Tabs & Search (only shown when browsing catalog) */}
        {!activeTour && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {activeCities.map((cityObj) => {
                const isSelected = selectedCity === cityObj.name;
                return (
                  <button
                    key={cityObj.name}
                    type="button"
                    onClick={() => {
                      setSelectedCity(cityObj.name);
                    }}
                    className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 active:scale-95 border ${
                      isSelected
                        ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                        : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                    }`}
                  >
                    {cityObj.name}
                  </button>
                );
              })}
            </div>

            {/* Search bar & Load Button */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  id="input-tour-place"
                  type="text"
                  value={placeQuery}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && placeQuery.trim()) {
                      handleGenerateTour();
                    }
                  }}
                  placeholder={`Buscar monumento o templo en ${selectedCity}...`}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-full shadow-xs text-sm focus:outline-none focus:border-[#E5484D] text-[#18181B] dark:text-[#F4F4F5] transition-all placeholder:text-[#9CA3AF]"
                />
              </div>

              <button
                type="button"
                id="btn-start-tour"
                onClick={() => handleGenerateTour()}
                disabled={isLoadingTour || !placeQuery.trim()}
                className="min-h-[44px] px-4 sm:px-5 py-2.5 bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold rounded-full text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
              >
                {isLoadingTour ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span className="hidden sm:inline">Cargando...</span>
                  </>
                ) : (
                  <>
                    <Headphones className="w-4 h-4" />
                    <span className="sm:hidden">Cargar</span>
                    <span className="hidden sm:inline">Cargar audioguía</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {gpsNotice && (
          <div className="bg-[#FFF1F2] dark:bg-[#2A1619] text-[#18181B] dark:text-[#F4F4F5] px-4 py-3 rounded-2xl text-xs border border-[#FECDD3] dark:border-[#542228] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>{gpsNotice}</span>
            </div>
            {showGpsHelper && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSimulatePosition('hanoi-old-quarter')}
                  className="px-3 py-1 bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#E5484D] dark:text-[#F06469] rounded-full border border-[#FECDD3] dark:border-[#542228] text-[11px] font-semibold cursor-pointer"
                >
                  Simular Hanói
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulatePosition('hoian-ancient-town')}
                  className="px-3 py-1 bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#E5484D] dark:text-[#F06469] rounded-full border border-[#FECDD3] dark:border-[#542228] text-[11px] font-semibold cursor-pointer"
                >
                  Simular Hội An
                </button>
              </div>
            )}
          </div>
        )}

        {tourError && (
          <div className="bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 p-3.5 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0" />
            <span>{tourError}</span>
          </div>
        )}
      </div>

      {/* Zero-State Catalog Grid when no monument is selected yet */}
      {!activeTour && !isLoadingTour && (
        <section className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-[#F4F4F5]">
              Imprescindibles en {selectedCity}
            </h2>
            <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] tabular-nums shrink-0">
              {cityCuratedMonuments.length} disponibles
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {cityCuratedMonuments.map((tour) => (
              <button
                key={tour.placeName}
                type="button"
                onClick={() => {
                  setPlaceQuery(tour.placeName);
                  handleGenerateTour(tour.placeName, tour.cityName);
                }}
                className="text-left p-5 bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] transition-all duration-150 hover:-translate-y-0.5 group flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="text-xs text-[#63636B] dark:text-[#A1A1AA] flex items-center gap-1.5 tabular-nums">
                    <span className="text-[#E5484D] dark:text-[#F06469] font-semibold">
                      {tour.cityName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{tour.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span>{tour.stops.length} paradas</span>
                  </div>
                  <h4 className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] group-hover:text-[#E5484D] dark:group-hover:text-[#F06469] transition">
                    {tour.placeName}
                  </h4>
                  {tour.vietnameseName && (
                    <div className="text-xs italic text-[#63636B] dark:text-[#A1A1AA]">
                      {tour.vietnameseName}
                    </div>
                  )}
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] line-clamp-2 pt-1 leading-relaxed">
                    {tour.tagline}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#F0F0F4] dark:border-[#25252C] text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                  <span>Abrir audioguía</span>
                  <span className="w-8 h-8 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] group-hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] group-hover:text-white flex items-center justify-center transition">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Loading state indicator */}
      {isLoadingTour && (
        <div
          id="tour-loading-card"
          className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-8 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center mx-auto">
            <Compass className="w-6 h-6 animate-spin" />
          </div>
          <div className="space-y-2">
            <h3 className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5] font-display">
              Preparando audioguía de {placeQuery} en {selectedCity}...
            </h3>
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] max-w-md mx-auto">
              Cargando narrativa histórica, paradas geolocalizadas y consejos del guía local.
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE TOUR VIEW */}
      {activeTour && !isLoadingTour && (
        <div id="active-tour-view" className="space-y-5 animate-fade-in">
          {/* Unified Tour Card & Pro Audioguide Player Console */}
          <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-4 sm:p-6 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b space-y-4">
            {/* Top row: Clean Unboxed Metadata + Save/Share Actions */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                <span className="font-semibold text-[#E5484D] dark:text-[#F06469]">
                  {activeTour.cityName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeTour.durationMinutes} min</span>
                <span aria-hidden="true">·</span>
                <span>{activeTour.stops.length} paradas guiadas</span>
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowRouteMap((prev) => !prev)}
                  className={`min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0 border ${
                    showRouteMap
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#32323B]'
                  }`}
                >
                  <MapIcon
                    className={`w-3.5 h-3.5 ${
                      showRouteMap ? 'text-[#F06469] dark:text-[#E5484D]' : 'text-[#63636B] dark:text-[#A1A1AA]'
                    }`}
                  />
                  <span>{showRouteMap ? 'Ocultar mapa' : 'Ver mapa'}</span>
                </button>

                <button
                  type="button"
                  id="btn-save-tour-toggle"
                  onClick={handleToggleSaveTour}
                  className={`min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0 border ${
                    isCurrentTourSaved
                      ? 'bg-[#E5484D] text-white border-[#E5484D]'
                      : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#32323B]'
                  }`}
                  title={isCurrentTourSaved ? 'Tour guardado sin conexión' : 'Guardar tour'}
                >
                  {isCurrentTourSaved ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Guardado</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                      <span>Guardar</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  id="btn-copy-tour-text"
                  onClick={() => {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(
                        `Audioguía de ${activeTour.placeName} (${activeTour.cityName}):\n\n${activeTour.audioGuideScript}\n\nParadas:\n${activeTour.stops
                          .map((s) => `${s.number}. ${s.title}: ${s.story}`)
                          .join('\n')}`
                      );
                      showToast('Guía copiada al portapapeles');
                    }
                  }}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center p-2 bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] rounded-full border border-[#E7E7EC] dark:border-[#32323B] text-xs transition cursor-pointer active:scale-95"
                  title="Copiar guía completa"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Place Title & Subtitle */}
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-[#18181B] dark:text-[#F4F4F5] tracking-tight text-balance">
                {activeTour.placeName}
              </h2>
              {activeTour.vietnameseName &&
                activeTour.vietnameseName.trim().toLowerCase() !==
                  activeTour.placeName.trim().toLowerCase() && (
                  <div className="flex items-center gap-2 text-xs text-[#63636B] dark:text-[#A1A1AA] mt-1 flex-wrap">
                    <span className="italic font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {activeTour.vietnameseName}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakLocalTerm(activeTour.vietnameseName || '')}
                      title={`Escuchar pronunciación nativa en ${selectedCountry.language.nameEs.toLowerCase()}`}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white border border-[#FECDD3] dark:border-[#542228] text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Pronunciar en {selectedCountry.language.nameEs.toLowerCase()}</span>
                    </button>
                  </div>
                )}
              <p className="text-[#52525B] dark:text-[#A1A1AA] text-xs sm:text-sm mt-1.5 leading-relaxed">
                {activeTour.tagline}
              </p>
            </div>

            {/* AUDIO CONSOLE WITH INTERACTIVE PROGRESS BAR, +/-10s SEEK & AUTO-ADVANCE */}
            <div className="relative overflow-hidden bg-[#18181B] dark:bg-[#111113] border border-[#27272A] dark:border-[#2B2B33] text-white rounded-2xl p-5 sm:p-6 space-y-4">
              {/* Top Track Header & Auto-Advance Toggle */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 tabular-nums transition ${
                      isTourAudioActive && !speechState.isPaused
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-white/10 text-[#F4F4F5] border border-white/15'
                    }`}
                  >
                    {currentActiveTrack?.index === 0 ? 'In' : `#${currentActiveTrack?.index || 1}`}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#A1A1AA] font-medium tabular-nums">
                      Pista {(currentActiveTrack?.index ?? 0) + 1} de {tourTracks.length}
                    </div>
                    <div className="text-sm sm:text-base font-display font-bold text-white truncate">
                      {currentActiveTrack?.label || `Introducción: ${activeTour.placeName}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {speechState.isSpeaking && (
                    <AudioWaveIndicator
                      isPlaying={!speechState.isPaused}
                      size="sm"
                      colorClass="text-[#F06469]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !autoAdvance;
                      setAutoAdvance(nextVal);
                      showToast(
                        nextVal
                          ? 'Reproducción continua activada: avanzará sola por cada parada'
                          : 'Reproducción continua desactivada'
                      );
                    }}
                    title="Reproducir automáticamente la siguiente parada al terminar cada pista"
                    className={`min-h-[36px] px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0 ${
                      autoAdvance
                        ? 'bg-[#E5484D]/20 text-[#FCA5A5] border-[#E5484D]/40'
                        : 'bg-white/[0.06] text-[#A1A1AA] border-white/10 hover:text-white'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Auto-avance: {autoAdvance ? 'Sí' : 'No'}</span>
                  </button>
                </div>
              </div>

              {/* Interactive Timeline Scrubbing Bar */}
              <div className="space-y-1.5">
                <input
                  type="range"
                  aria-label="Barra de progreso de la audioguía"
                  min={0}
                  max={Math.max(1, speechState.duration || 60)}
                  step={0.5}
                  value={isTourAudioActive ? speechState.currentTime : 0}
                  disabled={!isTourAudioActive}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    seekSpeech(val);
                  }}
                  className="w-full h-1.5 bg-white/15 rounded-full appearance-none cursor-pointer accent-[#E5484D] disabled:opacity-45"
                />
                <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] tabular-nums">
                  <span>{isTourAudioActive ? formatTime(speechState.currentTime) : '0:00'}</span>
                  <span>
                    {isTourAudioActive && speechState.duration > 0
                      ? formatTime(speechState.duration)
                      : 'Listo para reproducir'}
                  </span>
                </div>
              </div>

              {/* Circular Transport Controls */}
              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => playTrackByIndex(Math.max(0, activeTrackIndex - 1))}
                    disabled={activeTrackIndex <= 0}
                    title="Pista anterior"
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white disabled:opacity-30 transition cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSkipSeconds(-10)}
                    disabled={!isTourAudioActive}
                    title="Retroceder 10 segundos"
                    className="h-10 px-3 flex items-center justify-center gap-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#E4E4E7] text-xs font-semibold tabular-nums disabled:opacity-30 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>10</span>
                  </button>

                  <button
                    type="button"
                    id="btn-toggle-audio-guide"
                    onClick={() => playTrackByIndex(activeTrackIndex)}
                    className={`min-h-[44px] px-5 py-2.5 rounded-full font-semibold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer whitespace-nowrap active:scale-95 ${
                      isTourAudioActive && !speechState.isPaused
                        ? 'bg-white text-[#18181B] hover:bg-[#F4F4F5]'
                        : 'bg-[#E5484D] hover:bg-[#D1383D] text-white'
                    }`}
                  >
                    {isTourAudioActive && speechState.isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Cargando voz...</span>
                      </>
                    ) : isTourAudioActive && !speechState.isPaused ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        <span>Pausar</span>
                      </>
                    ) : isTourAudioActive && speechState.isPaused ? (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Reanudar</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          {activeTrackIndex === 0
                            ? 'Escuchar guía completa'
                            : `Escuchar parada ${activeTrackIndex}`}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSkipSeconds(10)}
                    disabled={!isTourAudioActive}
                    title="Avanzar 10 segundos"
                    className="h-10 px-3 flex items-center justify-center gap-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#E4E4E7] text-xs font-semibold tabular-nums disabled:opacity-30 transition cursor-pointer"
                  >
                    <span>10</span>
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      playTrackByIndex(Math.min(tourTracks.length - 1, activeTrackIndex + 1))
                    }
                    disabled={activeTrackIndex >= tourTracks.length - 1}
                    title="Siguiente parada"
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white disabled:opacity-30 transition cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {isTourAudioActive && (
                    <button
                      type="button"
                      id="btn-stop-audio"
                      onClick={stopAudio}
                      className="h-10 px-3.5 rounded-full bg-white/[0.08] hover:bg-[#E5484D] text-[#E4E4E7] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      title="Detener narración"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Parar</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  id="btn-toggle-audio-speed"
                  onClick={toggleSpeed}
                  className="h-10 px-3.5 bg-white/[0.08] hover:bg-white/[0.16] text-white rounded-full text-xs font-bold tabular-nums transition border border-white/12 cursor-pointer"
                  title="Cambiar velocidad de narración"
                >
                  {playbackSpeed.toFixed(1)}x
                </button>
              </div>

              {/* Quick Chapter / Track Selector Strip */}
              <div className="pt-3 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <ListMusic className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0 mr-1" />
                {tourTracks.map((track) => {
                  const isSelected = activeTrackIndex === track.index;
                  const isCurrentlyPlaying =
                    speechState.speakingId === track.id && speechState.isSpeaking;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => playTrackByIndex(track.index)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer shrink-0 flex items-center gap-1.5 tabular-nums ${
                        isCurrentlyPlaying
                          ? 'bg-[#E5484D] text-white font-bold'
                          : isSelected
                          ? 'bg-white/20 text-white font-semibold'
                          : 'bg-white/[0.06] hover:bg-white/14 text-[#D4D4D8]'
                      }`}
                    >
                      <span>{track.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Introduction Narrative Text */}
            <div className="pt-2 text-[#52525B] dark:text-[#D4D4D8] text-sm leading-relaxed space-y-2">
              <div className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                Guion de introducción general
              </div>
              <p className="whitespace-pre-line">{activeTour.audioGuideScript}</p>
            </div>
          </div>

          {/* INTERACTIVE TOUR ROUTE MAP */}
          {showRouteMap && tourMapData && (
            <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-4 sm:p-5 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center text-[#E5484D] dark:text-[#F06469] shrink-0">
                    <MapIcon className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold font-display text-[#18181B] dark:text-[#F4F4F5]">
                      Mapa interactivo del recorrido ({activeTour.stops.length} paradas)
                    </h3>
                    <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                      Toca cualquier marcador numerado para saltar a esa parada y escuchar su historia
                    </p>
                  </div>
                </div>
                <span className="text-xs text-[#E5484D] dark:text-[#F06469] bg-[#FFF1F2] dark:bg-[#2A1619] px-3 py-1 rounded-full font-semibold tabular-nums">
                  Activa: Parada {activeStopIndex + 1} de {activeTour.stops.length}
                </span>
              </div>

              <div className="rounded-2xl overflow-hidden border border-[#ECECF0] dark:border-[#2B2B33]">
                <InteractiveOpenStreetMap
                  center={tourMapData.center}
                  zoom={16}
                  pois={tourMapData.stopPois}
                  selectedPoiId={tourMapData.selectedStopPoi?.id || null}
                  selectedLocationTarget={
                    tourMapData.selectedStopPoi
                      ? {
                          lat: tourMapData.selectedStopPoi.lat,
                          lng: tourMapData.selectedStopPoi.lng,
                        }
                      : null
                  }
                  routePolyline={tourMapData.routePolyline}
                  onSelectPoi={(poi) => {
                    const idx = tourMapData.stopPois.findIndex((p) => p.id === poi.id);
                    if (idx !== -1) {
                      setActiveStopIndex(idx);
                      setActiveTrackIndex(idx + 1);
                      const el = document.getElementById(`stop-card-${idx + 1}`);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                  }}
                  className="h-[260px] sm:h-[340px]"
                />
              </div>
            </div>
          )}

          {/* PARADAS DEL TOUR (Interactive Sequential Stops) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
                <h3 className="text-sm font-bold text-[#18181B] dark:text-[#F4F4F5] font-display">
                  Paradas del recorrido ({activeTour.stops.length})
                </h3>
              </div>
              <span className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                {autoAdvance ? 'Auto-avance activado entre paradas' : 'Selecciona una parada para escuchar'}
              </span>
            </div>

            <div className="space-y-3">
              {activeTour.stops.map((stop, idx) => {
                const isSelected = activeStopIndex === idx;
                const trackIdx = idx + 1;
                const stopPlayId = `tour-stop-${stop.number}-${activeTour.placeName}`;
                const isThisStopLoading =
                  speechState.isLoading && speechState.speakingId === stopPlayId;
                const isThisStopPlaying =
                  speechState.isSpeaking &&
                  speechState.speakingId === stopPlayId &&
                  !speechState.isPaused;
                const isThisStopPaused =
                  speechState.isSpeaking &&
                  speechState.speakingId === stopPlayId &&
                  speechState.isPaused;

                return (
                  <div
                    key={stop.number}
                    id={`stop-card-${stop.number}`}
                    onClick={() => {
                      setActiveStopIndex(idx);
                      setActiveTrackIndex(trackIdx);
                    }}
                    className={`rounded-2xl p-5 border shadow-card-2b transition-all cursor-pointer ${
                      isThisStopPlaying || isSelected
                        ? 'bg-[#FFF9F9] dark:bg-[#221719] border-[#E5484D]'
                        : 'bg-white dark:bg-[#1A1A1E] hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] border-[#ECECF0] dark:border-[#2B2B33]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums transition ${
                            isThisStopPlaying || isSelected
                              ? 'bg-[#E5484D] text-white'
                              : 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                          }`}
                        >
                          {stop.number}
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5] font-display leading-snug">
                            {stop.title}
                          </h4>
                          {stop.lat && stop.lng && (
                            <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                              Parada {stop.number} en el mapa del recinto
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playTrackByIndex(trackIdx);
                          }}
                          className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 whitespace-nowrap ${
                            isThisStopLoading
                              ? 'bg-[#18181B] text-white'
                              : isThisStopPlaying
                              ? 'bg-[#E5484D] text-white'
                              : isThisStopPaused
                              ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border border-[#E5484D]'
                              : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E5484D] text-[#18181B] dark:text-[#F4F4F5] hover:text-white border border-[#E7E7EC] dark:border-[#32323B]'
                          }`}
                          title={
                            isThisStopPlaying
                              ? 'Pausar narración'
                              : isThisStopPaused
                              ? 'Reanudar narración'
                              : 'Escuchar narración de esta parada'
                          }
                        >
                          {isThisStopLoading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Cargando...</span>
                            </>
                          ) : isThisStopPlaying ? (
                            <>
                              <Pause className="w-3.5 h-3.5 fill-current" />
                              <span>Pausar</span>
                            </>
                          ) : isThisStopPaused ? (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Reanudar</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Escuchar parada</span>
                            </>
                          )}
                        </button>

                        {(isThisStopPlaying || isThisStopPaused) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              stopAudio();
                            }}
                            className="min-h-[38px] flex items-center gap-1 px-3 py-1.5 bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] rounded-full text-xs font-semibold transition cursor-pointer active:scale-95"
                            title="Parar audio de la parada"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            <span>Parar</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-[#F0F0F4] dark:border-[#25252C] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div>
                        <div className="font-bold text-[#E5484D] dark:text-[#F06469] flex items-center gap-1.5 mb-1">
                          <Eye className="w-3.5 h-3.5" />
                          <span>Qué buscar</span>
                        </div>
                        <p className="text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                          {stop.whatToLookAt}
                        </p>
                      </div>

                      <div className="md:col-span-2 md:border-l md:border-[#F0F0F4] dark:md:border-[#25252C] md:pl-4">
                        <div className="font-bold text-[#18181B] dark:text-[#F4F4F5] flex items-center gap-1.5 mb-1">
                          <Sparkle className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                          <span>Historia y simbolismo</span>
                        </div>
                        <p className="text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                          {stop.story}
                        </p>
                      </div>
                    </div>

                    {stop.insiderTip && (
                      <div className="mt-3 pt-3 border-t border-[#F0F0F4] dark:border-[#25252C] text-xs leading-relaxed">
                        <span className="text-[#E5484D] dark:text-[#F06469] font-semibold mr-1.5">
                          Consejo de guía:
                        </span>
                        <span className="text-[#52525B] dark:text-[#A1A1AA]">{stop.insiderTip}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* PHOTO SPOT & CULTURAL ETIQUETTE */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-5 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2 text-[#18181B] dark:text-[#F4F4F5] font-bold text-sm font-display">
                  <Camera className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
                  <span>Rincón fotográfico</span>
                </div>
                <span className="text-[11px] text-[#E5484D] dark:text-[#F06469] font-semibold shrink-0">
                  {activeTour.photoSpot?.bestLight || 'Hora dorada'}
                </span>
              </div>
              <div className="text-xs text-[#52525B] dark:text-[#A1A1AA] space-y-1.5 pt-1 leading-relaxed">
                <div>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Dónde pararse: </strong>
                  <span>{activeTour.photoSpot?.location || 'Frente a la puerta principal.'}</span>
                </div>
                <div>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Encuadre perfecto: </strong>
                  <span>
                    {activeTour.photoSpot?.instruction || 'Enfoca los aleros con luz diagonal.'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-5 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b space-y-2.5">
              <div className="flex items-center gap-2 text-[#18181B] dark:text-[#F4F4F5] font-bold text-sm font-display">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center text-[#E5484D] dark:text-[#F06469] shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </span>
                <span>Etiqueta cultural y qué evitar</span>
              </div>
              <div className="text-xs text-[#52525B] dark:text-[#A1A1AA] space-y-1.5 pt-1 leading-relaxed">
                <div>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Vestimenta: </strong>
                  <span>
                    {activeTour.culturalEtiquette?.dressCode || 'Hombros y rodillas cubiertos.'}
                  </span>
                </div>
                <div>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Evitar: </strong>
                  <span>
                    {activeTour.culturalEtiquette?.whatNotToDo ||
                      'No tocar altares sagrados ni hablar en tono alto.'}
                  </span>
                </div>
                {activeTour.culturalEtiquette?.scamWarning && (
                  <div className="text-rose-900 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 mt-1.5">
                    <strong className="font-semibold">Consejo práctico: </strong>
                    <span>{activeTour.culturalEtiquette.scamWarning}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* STREET FOOD REWARD */}
          {activeTour.streetFoodReward && (
            <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-5 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
                  <Utensils className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-[#E5484D] dark:text-[#F06469]">
                    La recompensa gastronómica al salir
                  </div>
                  <h4 className="text-sm font-bold text-[#18181B] dark:text-[#F4F4F5] font-display mt-0.5">
                    {activeTour.streetFoodReward.dishNameVi} ({activeTour.streetFoodReward.dishNameEs})
                  </h4>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                    {activeTour.streetFoodReward.whereToFind}
                  </p>
                </div>
              </div>
              <div className="bg-[#FAFAFA] dark:bg-[#232329] px-3.5 py-2 rounded-full border border-[#ECECF0] dark:border-[#32323B] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] self-stretch sm:self-auto text-center shrink-0 tabular-nums">
                Precio justo: {activeTour.streetFoodReward.priceEstimate}
              </div>
            </div>
          )}

          {/* INTERACTIVE GUIDE CHAT WITH VOICE PLAYBACK */}
          <div
            id="guide-chat-card"
            className="bg-white dark:bg-[#1A1A1E] rounded-3xl p-5 sm:p-6 border border-[#ECECF0] dark:border-[#2B2B33] shadow-card-2b space-y-4 overflow-hidden relative"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap pb-3.5 border-b border-[#F0F0F4] dark:border-[#25252C]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#E5484D] text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
                  {guideInitial}
                </div>
                <div>
                  <h4 className="font-display text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    Pregunta a tu guía {guideName}
                  </h4>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                    Resuelve cualquier duda sobre el lugar y escucha las respuestas en voz alta
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !autoSpeakChatReplies;
                  setAutoSpeakChatReplies(next);
                  showToast(
                    next
                      ? `Lectura automática de respuestas de ${guideName} activada`
                      : 'Lectura automática de respuestas desactivada'
                  );
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                  autoSpeakChatReplies
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E8E8EE] dark:hover:bg-[#2D2D35] text-[#63636B] dark:text-[#A1A1AA] border-[#E7E7EC] dark:border-[#32323B]'
                }`}
              >
                <Volume2
                  className={`w-3.5 h-3.5 ${
                    autoSpeakChatReplies
                      ? 'text-[#F06469] dark:text-[#E5484D]'
                      : 'text-[#E5484D] dark:text-[#F06469]'
                  }`}
                />
                <span>{autoSpeakChatReplies ? 'Voz automática: Sí' : 'Voz automática: No'}</span>
              </button>
            </div>

            {activeTour.suggestedQuestions && activeTour.suggestedQuestions.length > 0 && (
              <div>
                <div className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] mb-2">
                  Preguntas sugeridas sobre {activeTour.placeName}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeTour.suggestedQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendChatMessage(q)}
                      disabled={isSendingChat}
                      className="min-h-[36px] px-3.5 py-1.5 bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#18181B] dark:text-[#F4F4F5] rounded-full text-xs font-medium border border-[#E7E7EC] dark:border-[#32323B] hover:border-[#FECDD3] dark:hover:border-[#542228] transition text-left cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={chatContainerRef} className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {chatMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const msgVoiceId = `chat-voice-${msg.id}`;
                const isSpeakingThisMsg =
                  speechState.speakingId === msgVoiceId && speechState.isSpeaking && !speechState.isPaused;
                const isPausedThisMsg =
                  speechState.speakingId === msgVoiceId && speechState.isSpeaking && speechState.isPaused;
                const isLoadingThisMsg =
                  speechState.speakingId === msgVoiceId && speechState.isLoading;

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-7 h-7 rounded-full bg-[#E5484D] text-white flex items-center justify-center font-display font-bold text-[11px] shrink-0 mt-0.5">
                        {guideInitial}
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed space-y-2.5 ${
                        isUser
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] rounded-tr-sm'
                          : 'bg-[#FAFAFA] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] rounded-tl-sm border border-[#ECECF0] dark:border-[#32323B]'
                      }`}
                    >
                      <p>{msg.text}</p>
                      {!isUser && (
                        <div className="pt-2 border-t border-[#ECECF0] dark:border-[#32323B] flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => playCustomAudio(msg.text, msgVoiceId)}
                            className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                              isSpeakingThisMsg
                                ? 'bg-[#E5484D] text-white'
                                : isPausedThisMsg
                                ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469]'
                                : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323B]'
                            }`}
                          >
                            {isLoadingThisMsg ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>Cargando voz...</span>
                              </>
                            ) : isSpeakingThisMsg ? (
                              <>
                                <Pause className="w-3 h-3 fill-current" />
                                <span>Pausar voz</span>
                              </>
                            ) : isPausedThisMsg ? (
                              <>
                                <Play className="w-3 h-3 fill-current" />
                                <span>Reanudar voz</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3 text-[#E5484D] dark:text-[#F06469]" />
                                <span>Escuchar respuesta</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {isSendingChat && (
                <div className="flex items-center gap-2 text-xs text-[#63636B] dark:text-[#A1A1AA] py-1">
                  <div className="w-6 h-6 rounded-full bg-[#E5484D] text-white flex items-center justify-center text-[10px] font-bold">
                    {guideInitial}
                  </div>
                  <span>{guideName} está preparando tu respuesta...</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-[#F0F0F4] dark:border-[#25252C]">
              <input
                id="input-tour-chat"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSendChatMessage();
                  }
                }}
                placeholder={`Escribe una pregunta para ${guideName}...`}
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#FAFAFA] dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323B] rounded-full text-xs sm:text-sm focus:outline-none focus:border-[#E5484D] focus:bg-white dark:focus:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#9CA3AF] transition"
              />
              <button
                type="button"
                id="btn-send-tour-chat"
                onClick={() => handleSendChatMessage()}
                disabled={!chatInput.trim() || isSendingChat}
                className="min-h-[44px] px-4 py-2 bg-[#E5484D] hover:bg-[#D1383D] text-white rounded-full text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-45 cursor-pointer shrink-0 active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Preguntar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
