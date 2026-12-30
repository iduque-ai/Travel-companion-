import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Building2,
  Maximize2,
  Copy,
  Check,
  Trash2,
  MapPin,
  Search,
  Crosshair,
  ClipboardPaste,
  Navigation,
  Phone,
  Loader2,
  Plus,
  Edit3,
  ChevronDown,
  Star,
  ArrowLeft,
} from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { CountryProfile } from '../data/countries';
import {
  HotelCardData,
  getSavedHotels,
  saveHotelCard,
  setActiveHotelCard,
  deleteHotelCard,
  buildHotelBigScreenPayload,
} from '../utils/hotelStorage';
import { parseHotelPasteInput, buildHotelDirectionsUrl } from '../utils/hotelParser';
import { isGoogleMapsAllowedForCountry } from '../utils/countryUtils';
import { getSmartGeolocation } from '../utils/geolocation';
import { BigScreenPayload } from './BigScreenCardModal';

interface HotelSearchResult {
  id: string;
  name: string;
  address: string;
  localAddress?: string;
  city: string;
  phone?: string;
  lat?: number;
  lng?: number;
  rating?: number;
  mapsUrl?: string;
  typeLabel?: string;
}

interface HotelCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry: CountryProfile;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
}

type ModalMode = 'card' | 'search' | 'edit';

export const HotelCardModal: React.FC<HotelCardModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  onOpenBigScreen,
}) => {
  useScrollLock(isOpen);

  const countryCities = selectedCountry.cities.map((c) => c.name);
  const defaultCity = countryCities[0] || selectedCountry.capital;
  const allowGoogleMaps = isGoogleMapsAllowedForCountry(selectedCountry);
  const rideApp = selectedCountry.language.rideAppName || 'Taxi';

  // Stored hotels list & active selection
  const [savedHotels, setSavedHotels] = useState<HotelCardData[]>([]);
  const [activeHotelId, setActiveHotelId] = useState<string | null>(null);
  const [mode, setMode] = useState<ModalMode>('search');

  // Search mode state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<HotelSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Quick capture states (GPS & Paste)
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [isParsingPaste, setIsParsingPaste] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);

  // Edit / manual form state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [localAddress, setLocalAddress] = useState('');
  const [city, setCity] = useState(defaultCity);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [mapsUrl, setMapsUrl] = useState<string | undefined>(undefined);
  const [rating, setRating] = useState<number | undefined>(undefined);

  const [copied, setCopied] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeHotel =
    savedHotels.find((h) => h.id === activeHotelId) || savedHotels[0] || null;

  // Hydrate when opening or changing country
  useEffect(() => {
    if (!isOpen) return;
    const store = getSavedHotels(selectedCountry.code);
    setSavedHotels(store.hotels);
    setActiveHotelId(store.activeId);
    setMode(store.hotels.length > 0 ? 'card' : 'search');
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
    setSearchError(null);
    setGpsStatus(null);
    setIsPasteOpen(false);
    setPasteInput('');
    setIsManualOpen(false);
    setCopied(false);
  }, [isOpen, selectedCountry.code]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Debounced live hotel search
  useEffect(() => {
    if (!isOpen || mode !== 'search') return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const resp = await fetch('/api/hotels/search', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: trimmed,
            countryCode: selectedCountry.code,
            countryName: selectedCountry.nameEs,
            localLangCode: selectedCountry.language.bcp47,
            lat: selectedCountry.cities[0]?.lat,
            lng: selectedCountry.cities[0]?.lng,
          }),
        });
        if (!resp.ok) throw new Error('search_failed');
        const data = await resp.json();
        setSearchResults(Array.isArray(data.results) ? data.results : []);
        setHasSearched(true);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSearchError('No pudimos buscar ahora. Puedes pegarlo o escribirlo a mano.');
        }
      } finally {
        setIsSearching(false);
      }
    }, 340);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, isOpen, mode, selectedCountry]);

  if (!isOpen || typeof document === 'undefined') return null;

  const refreshStore = (preferredId?: string) => {
    const store = getSavedHotels(selectedCountry.code);
    setSavedHotels(store.hotels);
    setActiveHotelId(preferredId || store.activeId);
  };

  const populateForm = (data: Partial<HotelCardData>) => {
    setEditingId(data.id);
    setName(data.name || '');
    setAddress(data.address || '');
    setLocalAddress(data.localAddress || '');
    setCity(data.city || defaultCity);
    setPhone(data.phone || '');
    setNotes(data.notes || '');
    setLat(data.lat);
    setLng(data.lng);
    setMapsUrl(data.mapsUrl);
    setRating(data.rating);
  };

  const handleSelectSearchResult = (item: HotelSearchResult) => {
    const saved = saveHotelCard(
      {
        name: item.name,
        address: item.address || item.city || selectedCountry.nameEs,
        localAddress: item.localAddress,
        city: item.city || defaultCity,
        phone: item.phone,
        lat: item.lat,
        lng: item.lng,
        mapsUrl: item.mapsUrl,
        rating: item.rating,
      },
      selectedCountry.code
    );
    refreshStore(saved.id);
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
    setMode('card');
  };

  const handleUseCurrentLocation = async () => {
    setIsLocatingGps(true);
    setGpsStatus('Detectando tu ubicación...');
    setSearchError(null);
    try {
      const geo = await getSmartGeolocation({
        timeoutMs: 9000,
        allowNetworkFallback: false,
      });

      if (!geo.success) {
        setGpsStatus(geo.error.userTip || 'Activa el permiso de ubicación en tu navegador para detectar tu hotel.');
        setIsLocatingGps(false);
        return;
      }

      const { latitude: curLat, longitude: curLng } = geo.data.coords;

      setGpsStatus('Buscando alojamiento en tu posición...');
      const resp = await fetch('/api/hotels/reverse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: curLat,
          lng: curLng,
          countryCode: selectedCountry.code,
          countryName: selectedCountry.nameEs,
          localLangCode: selectedCountry.language.bcp47,
        }),
      });
      const data = await resp.json();
      if (data?.success && data?.hotel) {
        populateForm({
          name: data.hotel.name,
          address: data.hotel.address,
          city: data.hotel.city || defaultCity,
          phone: data.hotel.phone,
          lat: data.hotel.lat,
          lng: data.hotel.lng,
          mapsUrl: data.hotel.mapsUrl,
          rating: data.hotel.rating,
        });
        setGpsStatus(null);
        setMode('edit');
      } else {
        setGpsStatus('No pudimos resolver la dirección exacta. Prueba a buscar el nombre.');
      }
    } catch {
      setGpsStatus('No pudimos acceder al GPS. Busca tu hotel arriba o pega la dirección.');
    } finally {
      setIsLocatingGps(false);
    }
  };

  const handleSmartPasteSubmit = async () => {
    const trimmed = pasteInput.trim();
    if (!trimmed) return;
    setIsParsingPaste(true);
    setSearchError(null);

    const parsed = parseHotelPasteInput(trimmed, defaultCity);

    // If we only got a name / Google Maps short link without full street address, enrich via search API
    if ((parsed.searchQueryHint || parsed.name) && !parsed.address) {
      try {
        const resp = await fetch('/api/hotels/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: parsed.searchQueryHint || parsed.name,
            countryCode: selectedCountry.code,
            countryName: selectedCountry.nameEs,
            localLangCode: selectedCountry.language.bcp47,
            lat: parsed.lat,
            lng: parsed.lng,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          const best: HotelSearchResult | undefined = data?.results?.[0];
          if (best) {
            populateForm({
              name: best.name || parsed.name || '',
              address: best.address || '',
              localAddress: best.localAddress,
              city: best.city || parsed.city || defaultCity,
              phone: parsed.phone || best.phone || '',
              notes: parsed.notes || '',
              lat: parsed.lat ?? best.lat,
              lng: parsed.lng ?? best.lng,
              mapsUrl: parsed.mapsUrl || best.mapsUrl,
              rating: best.rating,
            });
            setIsParsingPaste(false);
            setIsPasteOpen(false);
            setPasteInput('');
            setMode('edit');
            return;
          }
        }
      } catch {
        // continue with local parsed fields
      }
    }

    populateForm({
      name: parsed.name || '',
      address: parsed.address || (parsed.lat && parsed.lng ? `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}` : ''),
      city: parsed.city || defaultCity,
      phone: parsed.phone || '',
      notes: parsed.notes || '',
      lat: parsed.lat,
      lng: parsed.lng,
      mapsUrl: parsed.mapsUrl,
    });
    setIsParsingPaste(false);
    setIsPasteOpen(false);
    setPasteInput('');
    setMode('edit');
  };

  const handleSaveForm = (e: React.FormEvent, openBigScreenAfter = false) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) return;
    const saved = saveHotelCard(
      {
        id: editingId,
        name,
        address,
        localAddress,
        city,
        phone,
        notes,
        lat,
        lng,
        mapsUrl,
        rating,
      },
      selectedCountry.code
    );
    refreshStore(saved.id);
    setMode('card');
    if (openBigScreenAfter && onOpenBigScreen) {
      onClose();
      onOpenBigScreen(buildHotelBigScreenPayload(saved, selectedCountry));
    }
  };

  const handleCopyHotel = (hotel: HotelCardData) => {
    const text = hotel.localAddress
      ? `${hotel.name}\n${hotel.localAddress}`
      : `${hotel.name}, ${hotel.address}${hotel.city && !hotel.address.toLowerCase().includes(hotel.city.toLowerCase()) ? `, ${hotel.city}` : ''}`;
    const markCopied = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(markCopied).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } catch {
          // ignore
        }
        document.body.removeChild(ta);
        markCopied();
      });
    } else {
      markCopied();
    }
  };

  const handleSelectActiveHotel = (id: string) => {
    setActiveHotelCard(id, selectedCountry.code);
    refreshStore(id);
    setMode('card');
  };

  const handleDeleteActive = () => {
    if (!activeHotel?.id) return;
    deleteHotelCard(activeHotel.id, selectedCountry.code);
    const store = getSavedHotels(selectedCountry.code);
    setSavedHotels(store.hotels);
    setActiveHotelId(store.activeId);
    setMode(store.hotels.length > 0 ? 'card' : 'search');
  };

  const openAddAnother = () => {
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
    setSearchError(null);
    setGpsStatus(null);
    setIsPasteOpen(false);
    setIsManualOpen(false);
    setMode('search');
    setTimeout(() => searchInputRef.current?.focus(), 60);
  };

  const openEditCurrent = () => {
    if (!activeHotel) return;
    populateForm(activeHotel);
    setMode('edit');
  };

  const canSaveForm = name.trim().length > 0 && address.trim().length > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 animate-fade-overlay"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Mi hotel en ${selectedCountry.nameEs}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="bg-white dark:bg-[#1A1A1E] border-b border-[#ECECF0] dark:border-[#2B2B33] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {(mode === 'edit' || (mode === 'search' && savedHotels.length > 0)) ? (
              <button
                type="button"
                onClick={() => setMode(savedHotels.length > 0 ? 'card' : 'search')}
                className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] flex items-center justify-center text-[#18181B] dark:text-[#F4F4F5] cursor-pointer shrink-0 transition-colors"
                aria-label="Volver"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <span className="w-9 h-9 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
              </span>
            )}
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base sm:text-lg leading-tight text-[#18181B] dark:text-[#F4F4F5] truncate">
                {mode === 'edit'
                  ? editingId
                    ? 'Editar alojamiento'
                    : 'Confirmar alojamiento'
                  : mode === 'search' && savedHotels.length > 0
                  ? 'Añadir otro alojamiento'
                  : `Mi hotel en ${selectedCountry.nameEs}`}
              </h3>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5 truncate">
                {mode === 'card'
                  ? `Guardado offline · Listo para taxi y ${rideApp}`
                  : 'Busca por nombre, usa tu GPS o pega tu reserva'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-full bg-[#F3F3F5] dark:bg-[#232329] flex items-center justify-center text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer shrink-0 transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          {/* MODE A: WALLET CARD VIEW (SAVED HOTEL) */}
          {mode === 'card' && activeHotel && (
            <>
              {/* Multi-Hotel Switcher Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {savedHotels.map((h) => {
                  const isSelected = h.id === activeHotel.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => h.id && handleSelectActiveHotel(h.id)}
                      className={`min-h-[34px] max-w-[200px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap truncate shrink-0 ${
                        isSelected
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-[#F5F5F7] dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border-transparent hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      {h.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={openAddAnother}
                  className="min-h-[34px] px-3 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#D4D4DC] dark:hover:border-[#3A3A44] text-xs font-semibold text-[#E5484D] dark:text-[#F06469] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Otro</span>
                </button>
              </div>

              {/* Clean Wallet Hotel Card */}
              <div className="rounded-2xl bg-[#FAFAFC] dark:bg-[#222228] border border-[#ECECF0] dark:border-[#2E2E36] p-4 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display font-bold text-lg text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                      {activeHotel.name}
                    </h4>
                    {typeof activeHotel.rating === 'number' && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#18181B] dark:text-[#F4F4F5] shrink-0 pt-0.5 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-[#E5484D] fill-[#E5484D]" />
                        {activeHotel.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#52525B] dark:text-[#D4D4D8] leading-relaxed">
                    {activeHotel.address}
                    {activeHotel.city && !activeHotel.address.toLowerCase().includes(activeHotel.city.toLowerCase())
                      ? `, ${activeHotel.city}`
                      : ''}
                  </p>
                </div>

                {activeHotel.localAddress && activeHotel.localAddress !== activeHotel.address && (
                  <div className="rounded-xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] px-3 py-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#71717A] dark:text-[#8E8E98]">
                      Dirección en {selectedCountry.language.nameEs.toLowerCase()} (para taxistas)
                    </span>
                    <span className="block text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5] mt-0.5 break-words">
                      {activeHotel.localAddress}
                    </span>
                  </div>
                )}

                {(activeHotel.phone || activeHotel.notes) && (
                  <div className="pt-1 border-t border-[#ECECF0] dark:border-[#2E2E36] flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#63636B] dark:text-[#A1A1AA]">
                    {activeHotel.phone && (
                      <span className="tabular-nums font-medium text-[#18181B] dark:text-[#F4F4F5]">
                        Tel: {activeHotel.phone}
                      </span>
                    )}
                    {activeHotel.notes && <span>{activeHotel.notes}</span>}
                  </div>
                )}
              </div>

              {/* Dominant Primary CTA */}
              {onOpenBigScreen && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBigScreen(buildHotelBigScreenPayload(activeHotel, selectedCountry));
                  }}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#E5484D] hover:bg-[#D1383D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99]"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>Mostrar al taxista en grande</span>
                </button>
              )}

              {/* Quick 1-Tap Actions */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <a
                  href={buildHotelDirectionsUrl(activeHotel, allowGoogleMaps)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                  <span>Cómo llegar</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleCopyHotel(activeHotel)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                      <span>Copiar ({rideApp})</span>
                    </>
                  )}
                </button>

                {activeHotel.phone && (
                  <a
                    href={`tel:${activeHotel.phone.replace(/[^\d+]/g, '')}`}
                    className="col-span-2 sm:col-span-1 min-h-[44px] px-3 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                    <span>Llamar</span>
                  </a>
                )}
              </div>

              {/* Quiet Secondary Controls */}
              <div className="pt-2 border-t border-[#F0F0F4] dark:border-[#25252C] flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={openEditCurrent}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] transition-colors cursor-pointer py-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar habitación o notas</span>
                </button>

                <button
                  type="button"
                  onClick={handleDeleteActive}
                  className="inline-flex items-center gap-1 font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer py-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar</span>
                </button>
              </div>
            </>
          )}

          {/* MODE B: SMART SEARCH & 1-TAP CAPTURE */}
          {mode === 'search' && (
            <>
              {/* Hero Live Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Busca tu hotel en ${selectedCountry.nameEs}...`}
                  aria-label={`Buscar hotel en ${selectedCountry.nameEs}`}
                  className="w-full min-h-[48px] pl-10 pr-10 rounded-2xl border border-[#E5E5EA] dark:border-[#32323B] bg-[#FAFAFC] dark:bg-[#232329] text-sm font-medium text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] dark:placeholder:text-[#8E8E98] focus:outline-none focus:border-[#E5484D] focus:bg-white dark:focus:bg-[#1E1E24] transition-colors"
                />
                {isSearching ? (
                  <Loader2 className="w-4 h-4 text-[#E5484D] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
                ) : searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                      setHasSearched(false);
                    }}
                    className="p-1 text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : null}
              </div>

              {/* Live Search Results */}
              {searchResults.length > 0 && (
                <div className="rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] divide-y divide-[#F0F0F4] dark:divide-[#25252C] overflow-hidden bg-white dark:bg-[#1E1E24]">
                  {searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSearchResult(item)}
                      className="w-full px-3.5 py-3 text-left hover:bg-[#FAFAFC] dark:hover:bg-[#25252D] transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0 mt-0.5">
                        <MapPin className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13.5px] text-[#18181B] dark:text-[#F4F4F5] truncate">
                            {item.name}
                          </span>
                          {typeof item.rating === 'number' && (
                            <span className="text-[11px] font-semibold text-[#63636B] dark:text-[#A1A1AA] inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                              <Star className="w-3 h-3 text-[#E5484D] fill-[#E5484D]" />
                              {item.rating.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] line-clamp-2 mt-0.5">
                          {item.address}
                        </p>
                        {item.localAddress && (
                          <p className="text-[11px] text-[#E5484D] dark:text-[#F06469] font-medium mt-0.5 truncate">
                            Incluye dirección en {selectedCountry.language.nameEs.toLowerCase()}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {hasSearched && !isSearching && searchResults.length === 0 && !searchError && (
                <div className="rounded-2xl bg-[#FAFAFC] dark:bg-[#222228] border border-[#ECECF0] dark:border-[#2B2B33] p-4 text-center space-y-2">
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                    No encontramos «{searchQuery}» en {selectedCountry.nameEs}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      populateForm({ name: searchQuery.trim(), city: defaultCity });
                      setMode('edit');
                    }}
                    className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer"
                  >
                    Añadir «{searchQuery.trim()}» manualmente
                  </button>
                </div>
              )}

              {searchError && (
                <p className="text-xs text-amber-700 dark:text-amber-400 px-1">{searchError}</p>
              )}

              {/* Two Smart 1-Tap Shortcuts (shown when not browsing results) */}
              {searchResults.length === 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={isLocatingGps}
                    className="min-h-[68px] p-3 rounded-2xl bg-[#FAFAFC] dark:bg-[#222228] hover:bg-[#F3F3F7] dark:hover:bg-[#292931] border border-[#ECECF0] dark:border-[#2B2B33] text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span className="w-7 h-7 rounded-lg bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center">
                      {isLocatingGps ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Crosshair className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        Estoy aquí ahora
                      </div>
                      <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                        Detectar con GPS
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPasteOpen((v) => !v)}
                    aria-expanded={isPasteOpen}
                    className={`min-h-[68px] p-3 rounded-2xl border text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer ${
                      isPasteOpen
                        ? 'bg-[#FFF7F7] dark:bg-[#241618] border-[#FECDD3] dark:border-[#542228]'
                        : 'bg-[#FAFAFC] dark:bg-[#222228] hover:bg-[#F3F3F7] dark:hover:bg-[#292931] border-[#ECECF0] dark:border-[#2B2B33]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center">
                      <ClipboardPaste className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        Pegar reserva o Maps
                      </div>
                      <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                        Booking, Airbnb o link
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {gpsStatus && (
                <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] px-1">{gpsStatus}</p>
              )}

              {/* Expandable Smart Paste Box */}
              {isPasteOpen && (
                <div className="rounded-2xl bg-[#FAFAFC] dark:bg-[#222228] border border-[#ECECF0] dark:border-[#2B2B33] p-3.5 space-y-2.5">
                  <textarea
                    rows={3}
                    value={pasteInput}
                    onChange={(e) => setPasteInput(e.target.value)}
                    placeholder="Pega aquí un enlace de Google Maps o el bloque de dirección de tu confirmación de Booking / Airbnb..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#32323B] bg-white dark:bg-[#1A1A1E] text-xs text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D] resize-none"
                  />
                  <button
                    type="button"
                    disabled={!pasteInput.trim() || isParsingPaste}
                    onClick={handleSmartPasteSubmit}
                    className="w-full min-h-[40px] px-4 rounded-xl bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#E5484D] dark:hover:bg-[#E5484D] disabled:opacity-45 text-white dark:text-[#111113] dark:hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isParsingPaste ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>{isParsingPaste ? 'Detectando datos...' : 'Extraer datos automáticamente'}</span>
                  </button>
                </div>
              )}

              {/* Quiet Manual Entry Disclosure (Progressive Disclosure) */}
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    populateForm({ city: defaultCity });
                    setIsManualOpen(true);
                    setMode('edit');
                  }}
                  className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] transition-colors cursor-pointer inline-flex items-center gap-1 py-1"
                >
                  <span>¿Sin conexión? Escribir dirección a mano</span>
                  <ChevronDown className={`w-3.5 h-3.5 ${isManualOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </>
          )}

          {/* MODE C: CLEAN CONFIRM / EDIT FORM */}
          {mode === 'edit' && (
            <form onSubmit={(e) => handleSaveForm(e, false)} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="hotel-name" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                  Nombre del alojamiento *
                </label>
                <input
                  id="hotel-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={`Ej. Hotel Central ${defaultCity}`}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="hotel-address" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                  Dirección exacta *
                </label>
                <textarea
                  id="hotel-address"
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={`Calle, número y barrio en ${defaultCity}`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label htmlFor="hotel-city" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                    Ciudad
                  </label>
                  <input
                    id="hotel-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={defaultCity}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="hotel-phone" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                    Teléfono (opcional)
                  </label>
                  <input
                    id="hotel-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+81 ..."
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm tabular-nums text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="hotel-notes" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                  Habitación, código puerta o referencia (opcional)
                </label>
                <input
                  id="hotel-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Hab. 804 · Código portal 1234 · Junto a salida Este"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D]"
                />
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  disabled={!canSaveForm}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-45 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  Guardar alojamiento
                </button>
                {onOpenBigScreen && (
                  <button
                    type="button"
                    disabled={!canSaveForm}
                    onClick={(e) => handleSaveForm(e, true)}
                    className="w-full min-h-[42px] px-4 rounded-2xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] disabled:opacity-45 text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                    <span>Guardar y mostrar al taxista</span>
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
