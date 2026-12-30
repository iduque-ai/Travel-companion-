import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  useMap,
} from '@vis.gl/react-google-maps';
import { PointOfInterest } from '../types';
import { InteractiveOpenStreetMap } from './InteractiveOpenStreetMap';
import {
  Crosshair,
  MapPin,
  Plus,
  Minus,
  X,
  ArrowRight,
  Sparkles,
  Check,
} from 'lucide-react';

const GOOGLE_MAPS_API_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_MAPS_API_KEY) || '';

export interface TripMapStop {
  index: number;
  stopId: string;
  title: string;
  vietnameseTitle?: string;
  timeSlot?: string;
  ticketVnd?: number;
  isVisited: boolean;
  lat: number;
  lng: number;
  poi?: PointOfInterest;
}

interface ActivePlacePreview {
  poi?: PointOfInterest;
  stopId?: string;
  nameEs: string;
  nameVi: string;
  category: string;
  rating?: number;
  ticketVnd: number;
  openingHours?: string;
  isInDay: boolean;
  dayStopIndex?: number;
  lat: number;
  lng: number;
}

interface TripInteractiveMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  isOnline: boolean;
  allowGoogleMaps?: boolean;
  mapEngine?: 'google' | 'osm';
  onMapEngineChange?: (engine: 'google' | 'osm') => void;
  dayNumber?: number;
  dayStops: TripMapStop[];
  recommendedPois: PointOfInterest[];
  onOpenPoiDetail: (poi: PointOfInterest) => void;
  onAddPoiToDay?: (poi: PointOfInterest) => void;
  onRemoveStop?: (stopId: string) => void;
  className?: string;
  userLocation?: { lat: number; lng: number } | null;
  formatLocalPrice?: (amount: number) => string;
}

// Pegman SVG Icon (Official Google yellow silhouette)
const PegmanIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="4.5" r="2.5" />
    <path d="M15 8c0-.6-.4-1-1-1h-4c-.6 0-1 .4-1 1v4c0 .4.2.7.5.9L10 17v4c0 .6.4 1 1 1h.5c.6 0 1-.4 1-1v-4h.5v4c0 .6.4 1 1 1h.5c.6 0 1-.4 1-1v-4l.5-4.1c.3-.2.5-.5.5-.9V8z" />
  </svg>
);

// Google Maps Camera Controller
const GoogleMapCameraController: React.FC<{
  center: { lat: number; lng: number };
  zoom: number;
}> = ({ center, zoom }) => {
  const map = useMap();
  const prevCenterRef = useRef<{ lat: number; lng: number }>(center);
  const isFirstMountRef = useRef<boolean>(true);

  useEffect(() => {
    if (!map) return;
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      map.panTo(center);
      map.setZoom(zoom);
      return;
    }

    const latDiff = Math.abs(prevCenterRef.current.lat - center.lat);
    const lngDiff = Math.abs(prevCenterRef.current.lng - center.lng);

    if (latDiff > 0.05 || lngDiff > 0.05) {
      prevCenterRef.current = center;
      map.panTo(center);
      map.setZoom(zoom);
    }
  }, [map, center.lat, center.lng, zoom]);

  return null;
};

// Polyline for connecting day stops on Google Maps
const GoogleRoutePolyline: React.FC<{
  stops: TripMapStop[];
}> = ({ stops }) => {
  const map = useMap();
  const polylineRef = useRef<any>(null);

  useEffect(() => {
    if (!map) return;
    const gWindow = typeof window !== 'undefined' ? (window as any).google : undefined;
    if (!gWindow?.maps?.Polyline) return;

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const coordinates = stops.map((s) => ({ lat: s.lat, lng: s.lng }));

    if (coordinates.length >= 2) {
      polylineRef.current = new gWindow.maps.Polyline({
        path: coordinates,
        geodesic: true,
        strokeColor: '#E5484D',
        strokeOpacity: 0.9,
        strokeWeight: 3.5,
        icons: [
          {
            icon: {
              path: gWindow.maps.SymbolPath.FORWARD_CLOSED_ARROW,
              scale: 2.2,
              fillColor: '#FFFFFF',
              fillOpacity: 1,
              strokeWeight: 1.2,
              strokeColor: '#E5484D',
            },
            offset: '50%',
            repeat: '100px',
          },
        ],
      });
      polylineRef.current.setMap(map);
    }

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, stops]);

  return null;
};

// Compact Micro Controls for Google Maps
const GoogleMapMicroControls: React.FC<{
  userLocation?: { lat: number; lng: number } | null;
}> = ({ userLocation }) => {
  const map = useMap();
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [isStreetViewActive, setIsStreetViewActive] = useState<boolean>(false);

  useEffect(() => {
    if (!map) return;
    const panorama = map.getStreetView();
    if (!panorama) return;

    const listener = panorama.addListener('visible_changed', () => {
      setIsStreetViewActive(Boolean(panorama.getVisible()));
    });

    return () => {
      listener?.remove();
    };
  }, [map]);

  const handleSetMapType = (type: 'roadmap' | 'hybrid') => {
    setMapType(type);
    if (map) {
      map.setMapTypeId(type);
    }
  };

  const handleToggleStreetView = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!map) return;
    const panorama = map.getStreetView();
    if (!panorama) return;

    if (panorama.getVisible()) {
      panorama.setVisible(false);
    } else {
      const center = map.getCenter();
      if (center) {
        panorama.setPosition({ lat: center.lat(), lng: center.lng() });
        panorama.setPov({ heading: 165, pitch: 0 });
        panorama.setVisible(true);
      }
    }
  };

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!map) return;
    const current = map.getZoom() ?? 14;
    map.setZoom(current + 1);
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!map) return;
    const current = map.getZoom() ?? 14;
    map.setZoom(current - 1);
  };

  const handleRecenter = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (map && userLocation) {
      map.panTo(userLocation);
      map.setZoom(15);
    }
  };

  return (
    <>
      {/* Micro Map / Satellite Toggle (Top-Right) */}
      <div className="absolute top-2.5 right-2.5 z-10 select-none">
        <div className="bg-white/95 dark:bg-[#1A1A1E]/95 backdrop-blur-md rounded-xl p-0.5 border border-[#ECECF0] dark:border-[#2B2B33] shadow-sm flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => handleSetMapType('roadmap')}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold leading-tight transition cursor-pointer ${
              mapType === 'roadmap'
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title="Mapa callejero estándar"
          >
            Mapa
          </button>
          <button
            type="button"
            onClick={() => handleSetMapType('hybrid')}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold leading-tight transition cursor-pointer ${
              mapType === 'hybrid'
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title="Vista satélite"
          >
            Satélite
          </button>
        </div>
      </div>

      {/* Micro Action Buttons: Pegman, Location, Zoom (Bottom-Right) */}
      <div className="absolute bottom-3 right-2.5 z-10 flex flex-col items-center gap-1.5 select-none">
        {/* Street View Pegman Button */}
        <button
          type="button"
          onClick={handleToggleStreetView}
          className={`w-7 h-7 rounded-lg border shadow-sm flex items-center justify-center transition cursor-pointer active:scale-95 ${
            isStreetViewActive
              ? 'bg-[#E5484D] border-[#E5484D] text-white ring-2 ring-[#E5484D]/30'
              : 'bg-white/95 dark:bg-[#1A1A1E]/95 hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5]'
          }`}
          title={isStreetViewActive ? 'Salir de Street View' : 'Ver vista a pie de calle (Street View)'}
        >
          <PegmanIcon className="w-3.5 h-3.5" />
        </button>

        {/* GPS Recenter */}
        {userLocation && (
          <button
            type="button"
            onClick={handleRecenter}
            className="w-7 h-7 rounded-lg bg-white/95 dark:bg-[#1A1A1E]/95 hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] text-[#E5484D] dark:text-[#F06469] shadow-sm flex items-center justify-center transition cursor-pointer active:scale-95"
            title="Centrar en mi ubicación GPS"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Micro Zoom Controls */}
        <div className="bg-white/95 dark:bg-[#1A1A1E]/95 backdrop-blur-md rounded-lg border border-[#ECECF0] dark:border-[#2B2B33] shadow-sm flex flex-col overflow-hidden">
          <button
            type="button"
            onClick={handleZoomIn}
            className="w-7 h-7 hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer active:scale-95 border-b border-[#ECECF0] dark:border-[#2B2B33]"
            title="Acercar mapa"
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="w-7 h-7 hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer active:scale-95"
            title="Alejar mapa"
          >
            <Minus className="w-3 h-3" />
          </button>
        </div>
      </div>
    </>
  );
};

export const TripInteractiveMap: React.FC<TripInteractiveMapProps> = ({
  center,
  zoom = 13,
  isOnline,
  allowGoogleMaps = true,
  mapEngine: controlledMapEngine,
  dayNumber = 1,
  dayStops,
  recommendedPois,
  onOpenPoiDetail,
  onAddPoiToDay,
  onRemoveStop,
  className = 'h-[300px] sm:h-[380px]',
  userLocation,
  formatLocalPrice,
}) => {
  const [internalMapEngine, setInternalMapEngine] = useState<'google' | 'osm'>(() => {
    return isOnline && allowGoogleMaps && GOOGLE_MAPS_API_KEY ? 'google' : 'osm';
  });

  const activeEngine = allowGoogleMaps ? (controlledMapEngine || internalMapEngine) : 'osm';

  // Selected place for inline bottom preview card (does not open full modal automatically)
  const [activePlace, setActivePlace] = useState<ActivePlacePreview | null>(null);

  // Auto-sync engine with online state
  useEffect(() => {
    if (!controlledMapEngine) {
      if (isOnline && allowGoogleMaps && GOOGLE_MAPS_API_KEY) {
        setInternalMapEngine('google');
      } else {
        setInternalMapEngine('osm');
      }
    }
  }, [isOnline, allowGoogleMaps, controlledMapEngine]);

  // Polyline coordinates for OpenStreetMap fallback
  const osmRouteCoordinates = useMemo(() => {
    return dayStops.map((s) => ({
      lat: s.lat,
      lng: s.lng,
      label: `${s.index}. ${s.title}`,
    }));
  }, [dayStops]);

  // Recommended POIs that are not yet added to current day
  const unaddedRecommendedPois = useMemo(() => {
    const stopPoiIds = new Set(dayStops.map((s) => s.poi?.id).filter(Boolean));
    return recommendedPois.filter((p) => !stopPoiIds.has(p.id));
  }, [recommendedPois, dayStops]);

  // If offline, prohibited territory, or OSM selected, render InteractiveOpenStreetMap
  if (!isOnline || !allowGoogleMaps || activeEngine === 'osm' || !GOOGLE_MAPS_API_KEY) {
    return (
      <div className="relative w-full h-full">
        <InteractiveOpenStreetMap
          center={center}
          zoom={zoom}
          pois={recommendedPois}
          onSelectPoi={(poi) => {
            const stopMatch = dayStops.find((s) => s.poi?.id === poi.id);
            setActivePlace({
              poi,
              stopId: stopMatch?.stopId,
              nameEs: poi.nameEs,
              nameVi: poi.nameVi,
              category: poi.category,
              rating: poi.rating,
              ticketVnd: poi.ticketVnd,
              openingHours: poi.openingHours,
              isInDay: Boolean(stopMatch),
              dayStopIndex: stopMatch?.index,
              lat: poi.lat,
              lng: poi.lng,
            });
          }}
          className={className}
          routeCoordinates={osmRouteCoordinates}
          userLocation={userLocation}
        />

        {/* Inline Bottom Preview Sheet in OSM */}
        {activePlace && (
          <div className="absolute bottom-2.5 left-2.5 right-12 sm:right-auto sm:max-w-xs z-30 animate-fade-in">
            <div className="bg-white/95 dark:bg-[#1A1A1E]/95 backdrop-blur-md border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-3 shadow-lg space-y-2 text-xs text-[#18181B] dark:text-[#F4F4F5]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] font-semibold uppercase tracking-wide">
                      {activePlace.category}
                    </span>
                    {activePlace.isInDay && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-semibold tabular-nums">
                        Parada #{activePlace.dayStopIndex}
                      </span>
                    )}
                  </div>
                  <h4 className="font-display font-bold text-xs text-[#18181B] dark:text-[#F4F4F5] mt-1 truncate">
                    {activePlace.nameEs}
                  </h4>
                  {activePlace.nameVi && (
                    <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block truncate">
                      {activePlace.nameVi}
                    </span>
                  )}
                </div>

                <button
                  onClick={() => setActivePlace(null)}
                  className="w-6 h-6 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                {activePlace.isInDay ? (
                  <span className="flex-1 py-1.5 px-2 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-[11px] font-semibold text-center">
                    ✓ En tu ruta
                  </span>
                ) : (
                  <button
                    onClick={() => {
                      if (activePlace.poi && onAddPoiToDay) {
                        onAddPoiToDay(activePlace.poi);
                        setActivePlace(null);
                      }
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Añadir al Día {dayNumber}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    if (activePlace.poi) {
                      onOpenPoiDetail(activePlace.poi);
                    }
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                >
                  <span>Ficha</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Google Maps (Online default)
  return (
    <div className={`relative w-full overflow-hidden bg-[#F3F3F5] dark:bg-[#1A1A1E] ${className}`}>
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={['marker']} language="es">
        <Map
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={center}
          defaultZoom={zoom}
          gestureHandling="greedy"
          disableDefaultUI={true}
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={false}
          zoomControl={false}
          style={{ width: '100%', height: '100%' }}
          onClick={() => setActivePlace(null)}
        >
          {/* Camera Controller */}
          <GoogleMapCameraController center={center} zoom={zoom} />

          {/* Route Polyline connecting day stops */}
          <GoogleRoutePolyline stops={dayStops} />

          {/* Compact Micro Controls (Map/Sat, Pegman Street View, Zoom & GPS) */}
          <GoogleMapMicroControls userLocation={userLocation} />

          {/* 1. Sleek Numbered Circular Badges for Day Stops (Without diamond/rombo) */}
          {dayStops.map((stop) => (
            <AdvancedMarker
              key={stop.stopId}
              position={{ lat: stop.lat, lng: stop.lng }}
              onClick={(e) => {
                if (e && e.domEvent && typeof e.domEvent.stopPropagation === 'function') {
                  e.domEvent.stopPropagation();
                }
                setActivePlace({
                  poi: stop.poi,
                  stopId: stop.stopId,
                  nameEs: stop.title,
                  nameVi: stop.vietnameseTitle || '',
                  category: stop.poi?.category || 'Parada',
                  rating: stop.poi?.rating,
                  ticketVnd: stop.ticketVnd || 0,
                  openingHours: stop.poi?.openingHours,
                  isInDay: true,
                  dayStopIndex: stop.index,
                  lat: stop.lat,
                  lng: stop.lng,
                });
              }}
              title={`${stop.index}. ${stop.title}`}
            >
              <div className="cursor-pointer transition-transform hover:scale-115 active:scale-95">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] tabular-nums shadow-md border-2 ${
                    stop.isVisited
                      ? 'bg-[#18181B] text-white border-white'
                      : 'bg-[#E5484D] text-white border-white ring-2 ring-[#E5484D]/35'
                  }`}
                >
                  {stop.isVisited ? '✓' : stop.index}
                </div>
              </div>
            </AdvancedMarker>
          ))}

          {/* 2. Micro Markers for Recommended POIs in the City (Unadded) */}
          {unaddedRecommendedPois.map((poi) => (
            <AdvancedMarker
              key={poi.id}
              position={{ lat: poi.lat, lng: poi.lng }}
              onClick={(e) => {
                if (e && e.domEvent && typeof e.domEvent.stopPropagation === 'function') {
                  e.domEvent.stopPropagation();
                }
                setActivePlace({
                  poi,
                  nameEs: poi.nameEs,
                  nameVi: poi.nameVi,
                  category: poi.category,
                  rating: poi.rating,
                  ticketVnd: poi.ticketVnd,
                  openingHours: poi.openingHours,
                  isInDay: false,
                  lat: poi.lat,
                  lng: poi.lng,
                });
              }}
              title={poi.nameEs}
            >
              <div className="flex items-center justify-center w-5 h-5 rounded-full bg-[#18181B]/90 text-white border border-white/80 shadow-sm hover:scale-115 transition cursor-pointer">
                <MapPin className="w-3 h-3" />
              </div>
            </AdvancedMarker>
          ))}

          {/* 3. User Location GPS Marker */}
          {userLocation && (
            <AdvancedMarker position={userLocation}>
              <div className="relative flex items-center justify-center">
                <div className="w-3.5 h-3.5 rounded-full bg-[#E5484D] border-2 border-white shadow-md" />
                <div className="absolute w-7 h-7 rounded-full bg-[#E5484D]/25 border border-[#E5484D]/45 pointer-events-none" />
              </div>
            </AdvancedMarker>
          )}
        </Map>
      </APIProvider>

      {/* Inline Bottom Preview Sheet (Does not block full screen or open large modal automatically) */}
      {activePlace && (
        <div className="absolute bottom-2.5 left-2.5 right-12 sm:right-auto sm:max-w-xs z-20 animate-fade-in">
          <div className="bg-white/95 dark:bg-[#1A1A1E]/95 backdrop-blur-md border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-3 shadow-lg space-y-2 text-xs text-[#18181B] dark:text-[#F4F4F5]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] font-semibold uppercase tracking-wide">
                    {activePlace.category}
                  </span>
                  {activePlace.rating && (
                    <span className="text-[10px] text-[#63636B] dark:text-[#A1A1AA] font-semibold tabular-nums">★ {activePlace.rating}</span>
                  )}
                  {activePlace.isInDay && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-semibold tabular-nums">
                      Parada #{activePlace.dayStopIndex}
                    </span>
                  )}
                </div>
                <h4 className="font-display font-bold text-xs text-[#18181B] dark:text-[#F4F4F5] mt-1 truncate">
                  {activePlace.nameEs}
                </h4>
                {activePlace.nameVi && (
                  <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block truncate">
                    {activePlace.nameVi}
                  </span>
                )}
              </div>

              <button
                onClick={() => setActivePlace(null)}
                className="w-6 h-6 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer shrink-0"
                title="Cerrar vista previa"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[#63636B] dark:text-[#A1A1AA] pt-1.5 border-t border-[#F0F0F4] dark:border-[#25252C]">
              <span className="tabular-nums font-medium">
                {activePlace.ticketVnd > 0
                  ? formatLocalPrice
                    ? formatLocalPrice(activePlace.ticketVnd)
                    : `${(activePlace.ticketVnd / 1000).toLocaleString('es-ES')}k ₫`
                  : 'Entrada gratis'}
              </span>
              {activePlace.openingHours && (
                <span className="truncate">{activePlace.openingHours}</span>
              )}
            </div>

            {/* Quick Action Buttons */}
            <div className="flex items-center gap-1.5 pt-0.5">
              {activePlace.isInDay ? (
                <button
                  onClick={() => {
                    if (activePlace.stopId && onRemoveStop) {
                      onRemoveStop(activePlace.stopId);
                      setActivePlace(null);
                    }
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] dark:hover:text-[#F06469] text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <span>✓ En ruta (Quitar)</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    if (activePlace.poi && onAddPoiToDay) {
                      onAddPoiToDay(activePlace.poi);
                      setActivePlace(null);
                    }
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                >
                  <Plus className="w-3 h-3" />
                  <span>Añadir al Día {dayNumber}</span>
                </button>
              )}

              {activePlace.poi && (
                <button
                  onClick={() => {
                    if (activePlace.poi) {
                      onOpenPoiDetail(activePlace.poi);
                    }
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer active:scale-95"
                  title="Abrir ficha completa con recomendaciones, horarios y Grab"
                >
                  <span>Ficha</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
