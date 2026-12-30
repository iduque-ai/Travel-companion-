import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Volume2,
  MapPin,
  ExternalLink,
  Plus,
  Minus,
  Camera,
  Sparkles,
  Loader2,
  Check,
  UtensilsCrossed,
  Image as ImageIcon,
  MessageSquare,
  Maximize2,
  Globe,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  RestaurantItem,
  RestaurantMenuData,
  RestaurantMenuItem,
  RestaurantReviewPhoto,
  ExchangeRatesData,
  CurrencyCode,
} from '../types';
import { findCuratedMenuForRestaurant } from '../data/restaurantMenus';
import { CountryProfile } from '../data/countries';
import {
  calculateHomeToLocalRate,
  formatLocalCurrency,
  getCountryByCode,
} from '../utils/countryUtils';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  buildWaiterOrderSummary,
  mergeMenuItems,
  normalizeExtractedMenuItems,
} from '../utils/restaurantMenuUtils';

interface RestaurantMenuModalProps {
  restaurant: RestaurantItem;
  onClose: () => void;
  ratesData: ExchangeRatesData;
  selectedCurrency?: CurrencyCode;
  selectedCountry?: CountryProfile;
  initialTab?: 'dishes' | 'photos' | 'reviews' | 'tips';
  initialPhotoCategory?: 'all' | 'menu_board' | 'bill' | 'dish' | 'atmosphere';
}

type ModalTab = 'menu' | 'photos';

/**
 * Downscales an uploaded image file to max 1400px JPEG on the client so OCR uploads
 * stay fast, crisp, and well under payload limits on mobile connections.
 */
async function compressImageFileToDataUrl(file: File, maxDim = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && file.size < 900_000) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(maxDim / width, maxDim / height, 1);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const RestaurantMenuModal: React.FC<RestaurantMenuModalProps> = ({
  restaurant,
  onClose,
  ratesData,
  selectedCurrency = 'EUR',
  selectedCountry,
  initialTab = 'dishes',
}) => {
  const country = selectedCountry || getCountryByCode('VN');
  const homeCurrencyInfo = getCurrencyInfo(selectedCurrency);
  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    country.currency.code,
    country.currency.fallbackRatePerUsd
  );

  // Check if this specific restaurant exists in the curated Vietnam database
  const curatedMenu = useMemo(() => {
    if (!country.isVietnamLegacy) return null;
    const match = findCuratedMenuForRestaurant(restaurant);
    if (match && match.items.length > 0) {
      return {
        ...match,
        menuStatus: 'curated' as const,
      };
    }
    return null;
  }, [country.isVietnamLegacy, restaurant]);

  const [menuData, setMenuData] = useState<RestaurantMenuData>(() => {
    if (curatedMenu) return curatedMenu;
    return {
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantNameVi: restaurant.nameVi,
      currencyBase: country.currency.code,
      items: [],
      photos: [],
      recentReviews: [],
      googleRating: restaurant.rating,
      googleReviewsCount: restaurant.reviewsCount,
      websiteUri: restaurant.websiteUri,
      summaryEs: restaurant.description || '',
      menuStatus: undefined,
      source: 'google_places_live',
    };
  });

  const [activeTab, setActiveTab] = useState<ModalTab>(
    initialTab === 'photos' || initialTab === 'reviews' ? 'photos' : 'menu'
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | RestaurantMenuItem['category']>('all');
  const [isLoadingMenu, setIsLoadingMenu] = useState<boolean>(!curatedMenu);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Order / Waiter card state
  const [orderQuantities, setOrderQuantities] = useState<Record<string, number>>({});
  const [singleWaiterDish, setSingleWaiterDish] = useState<RestaurantMenuItem | null>(null);
  const [showFullOrderWaiterModal, setShowFullOrderWaiterModal] = useState<boolean>(false);

  // Photo OCR & Lightbox state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isScanningUpload, setIsScanningUpload] = useState<boolean>(false);
  const [scanningPhotoId, setScanningPhotoId] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<RestaurantReviewPhoto | null>(null);

  useScrollLock(true);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxPhoto) {
        setLightboxPhoto(null);
      } else if (singleWaiterDish) {
        setSingleWaiterDish(null);
      } else if (showFullOrderWaiterModal) {
        setShowFullOrderWaiterModal(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto, singleWaiterDish, showFullOrderWaiterModal, onClose]);

  const fetchLiveMenu = async (forceRefresh = false) => {
    setIsLoadingMenu(true);
    setLoadError(null);
    try {
      const resp = await fetch('/api/restaurants/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          placeId: restaurant.id.startsWith('gplace-') ? restaurant.id : undefined,
          name: restaurant.name,
          address: restaurant.address,
          city: restaurant.city,
          countryCode: country.code,
          countryName: country.nameEs,
          currencyCode: country.currency.code,
          currencySymbol: country.currency.symbol,
          localLanguageName: country.language.nameEs,
          forceRefresh,
        }),
      });
      const json = await resp.json();
      if (resp.ok && json.success && json.data) {
        const live = json.data as RestaurantMenuData;
        const normalizedLiveItems = normalizeExtractedMenuItems(
          (live.items || []).map((it) => ({
            id: it.id,
            nameLocal: it.nameVi,
            nameEs: it.nameEs,
            description: it.description,
            priceLocal: it.priceVnd,
            category: it.category,
            dietary: it.dietary,
            isSignature: it.isSignature,
          })),
          country.currency.code,
          'live'
        );

        setMenuData((prev) => {
          const finalItems =
            normalizedLiveItems.length > 0
              ? mergeMenuItems(prev.menuStatus === 'from_photo' ? prev.items : [], normalizedLiveItems)
              : prev.items;
          return {
            ...prev,
            restaurantName: live.restaurantName || prev.restaurantName,
            items: finalItems,
            photos: live.photos && live.photos.length > 0 ? live.photos : prev.photos,
            recentReviews:
              live.recentReviews && live.recentReviews.length > 0
                ? live.recentReviews
                : prev.recentReviews,
            googleRating: live.googleRating ?? prev.googleRating,
            googleReviewsCount: live.googleReviewsCount ?? prev.googleReviewsCount,
            websiteUri: live.websiteUri || prev.websiteUri,
            summaryEs: live.summaryEs || prev.summaryEs,
            sources: live.sources && live.sources.length > 0 ? live.sources : prev.sources,
            menuStatus:
              prev.menuStatus === 'from_photo'
                ? 'from_photo'
                : normalizedLiveItems.length > 0
                ? live.menuStatus || 'verified_online'
                : prev.items.length > 0
                ? prev.menuStatus || 'curated'
                : 'not_found',
            source: live.source || prev.source,
          };
        });
      } else {
        setLoadError('No se pudo consultar la carta en este momento.');
      }
    } catch {
      setLoadError('Sin conexión para cargar la carta en vivo.');
    } finally {
      setIsLoadingMenu(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (active) {
      fetchLiveMenu(false);
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id, country.code]);

  // Scan user-uploaded menu photo (camera or gallery)
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsScanningUpload(true);
    setScanNotice(null);
    setActiveTab('menu');

    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const resp = await fetch('/api/restaurants/scan-menu-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          restaurantName: restaurant.name,
          countryName: country.nameEs,
          currencyCode: country.currency.code,
          localLanguageName: country.language.nameEs,
        }),
      });
      const json = await resp.json();
      if (resp.ok && json.success && json.data) {
        const rawItems = Array.isArray(json.data.items)
          ? json.data.items
          : Array.isArray(json.data.extractedDishes)
          ? json.data.extractedDishes
          : [];
        const scannedItems = normalizeExtractedMenuItems(rawItems, country.currency.code, 'ocr');

        if (scannedItems.length > 0) {
          setMenuData((prev) => ({
            ...prev,
            items: mergeMenuItems(prev.items, scannedItems),
            menuStatus: 'from_photo',
            photos: [
              {
                id: `user-menu-${Date.now()}`,
                url: dataUrl,
                width: 1200,
                height: 900,
                caption: 'Foto de la carta escaneada por ti',
                category: 'menu_board',
                authorName: 'Tu cámara',
                relativeTime: 'Ahora',
                isLegibleMenu: true,
                isAiScanned: true,
              },
              ...prev.photos,
            ],
          }));
          setCategoryFilter('all');
          setScanNotice({
            type: 'success',
            text: `Listo: ${scannedItems.length} platos extraídos y traducidos de tu foto.`,
          });
        } else {
          setScanNotice({
            type: 'info',
            text: 'No se detectó texto legible de carta en esa foto. Prueba con una foto más nítida y centrada.',
          });
        }
      } else {
        setScanNotice({
          type: 'error',
          text: json.error || 'No se pudo analizar la foto de la carta.',
        });
      }
    } catch {
      setScanNotice({
        type: 'error',
        text: 'Error de conexión al escanear la foto.',
      });
    } finally {
      setIsScanningUpload(false);
    }
  };

  // Scan an existing Google Maps photo from the gallery and promote dishes straight to Carta
  const handleScanExistingPhoto = async (photo: RestaurantReviewPhoto) => {
    setScanningPhotoId(photo.id);
    setScanNotice(null);
    try {
      const resp = await fetch('/api/restaurants/scan-menu-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: photo.url,
          photoRef: photo.photoReference,
          restaurantName: restaurant.name,
          countryName: country.nameEs,
          currencyCode: country.currency.code,
          localLanguageName: country.language.nameEs,
        }),
      });
      const json = await resp.json();
      if (resp.ok && json.success && json.data) {
        const rawItems = Array.isArray(json.data.items)
          ? json.data.items
          : Array.isArray(json.data.extractedDishes)
          ? json.data.extractedDishes
          : [];
        const scannedItems = normalizeExtractedMenuItems(rawItems, country.currency.code, 'ocr-map');

        if (scannedItems.length > 0) {
          setMenuData((prev) => ({
            ...prev,
            items: mergeMenuItems(prev.items, scannedItems),
            menuStatus: 'from_photo',
            photos: prev.photos.map((p) =>
              p.id === photo.id ? { ...p, isAiScanned: true, isLegibleMenu: true } : p
            ),
          }));
          setCategoryFilter('all');
          setActiveTab('menu');
          setScanNotice({
            type: 'success',
            text: `Hemos extraído ${scannedItems.length} platos de la foto y los hemos añadido a la carta.`,
          });
        } else {
          setScanNotice({
            type: 'info',
            text: 'Esta foto no contiene una carta legible. Prueba con otra o sube una foto directa.',
          });
        }
      }
    } catch {
      setScanNotice({
        type: 'error',
        text: 'No se pudo analizar esta foto ahora mismo.',
      });
    } finally {
      setScanningPhotoId(null);
    }
  };

  const formatLocal = (amount: number) => formatLocalCurrency(amount, country);

  const formatHome = (localAmount: number) => {
    if (!localAmount || localAmount <= 0 || !homeToLocalRate) return '';
    const converted = localAmount / homeToLocalRate;
    return `~${converted.toFixed(2).replace('.', ',')} ${homeCurrencyInfo.symbol}`;
  };

  const availableCategories = useMemo(() => {
    const set = new Set<RestaurantMenuItem['category']>();
    menuData.items.forEach((it) => set.add(it.category));
    return Array.from(set);
  }, [menuData.items]);

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return menuData.items;
    return menuData.items.filter((it) => it.category === categoryFilter);
  }, [menuData.items, categoryFilter]);

  const orderSummary = useMemo(
    () => buildWaiterOrderSummary(menuData.items, orderQuantities),
    [menuData.items, orderQuantities]
  );

  const updateQty = (id: string, delta: number) => {
    setOrderQuantities((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${restaurant.name} ${restaurant.address || restaurant.city || country.nameEs}`.trim()
  )}`;

  const statusText = useMemo(() => {
    switch (menuData.menuStatus) {
      case 'from_photo':
        return 'Carta extraída y traducida desde foto';
      case 'verified_online':
        return 'Carta extraída de web oficial y fuentes online';
      case 'from_reviews':
        return 'Platos y precios extraídos de reseñas reales de comensales';
      case 'curated':
        return 'Carta de referencia verificada';
      default:
        return '';
    }
  }, [menuData.menuStatus]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-xs animate-fade-overlay"
      onClick={onClose}
    >
      {/* Hidden Camera / File Input for Instant Menu OCR */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileSelected}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Carta de ${restaurant.name}`}
        className="relative w-full max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col bg-[#FAFAFA] dark:bg-[#111113] text-[#18181B] dark:text-[#F4F4F5] rounded-t-3xl sm:rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] shadow-2xl overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Header */}
        <div className="bg-white dark:bg-[#1A1A1E] px-4 py-4 sm:px-6 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#18181B] dark:text-[#F4F4F5] leading-tight truncate">
                {restaurant.name}
              </h2>
              <button
                type="button"
                onClick={() =>
                  speakLocalLanguage(restaurant.nameVi || restaurant.name, country.language.bcp47)
                }
                className="w-8 h-8 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#FFF1F2] hover:text-[#E5484D] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                title="Escuchar pronunciación del local"
                aria-label={`Pronunciar ${restaurant.name}`}
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-1 flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                <span className="text-[#E5484D] dark:text-[#F06469]">★</span> {(menuData.googleRating || restaurant.rating).toFixed(1)}
              </span>
              <span className="tabular-nums">
                ({(menuData.googleReviewsCount || restaurant.reviewsCount).toLocaleString('es-ES')})
              </span>
              <span>·</span>
              <span className="truncate">{restaurant.district || restaurant.city}</span>
              {menuData.websiteUri && (
                <>
                  <span>·</span>
                  <a
                    href={menuData.websiteUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#E5484D] dark:text-[#F06469] hover:underline"
                  >
                    <Globe className="w-3 h-3" />
                    <span>Web</span>
                  </a>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Abrir en Google Maps"
            >
              <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
              <span className="hidden sm:inline">Maps</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Cerrar carta"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2 Focused Tabs */}
        <div className="bg-white dark:bg-[#1A1A1E] px-4 sm:px-6 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`min-h-[44px] px-3.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'menu'
                  ? 'border-[#E5484D] dark:border-[#F06469] text-[#18181B] dark:text-[#F4F4F5]'
                  : 'border-transparent text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" />
              <span>Carta</span>
              {menuData.items.length > 0 && (
                <span className="text-xs opacity-70 tabular-nums">({menuData.items.length})</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('photos')}
              className={`min-h-[44px] px-3.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'photos'
                  ? 'border-[#E5484D] dark:border-[#F06469] text-[#18181B] dark:text-[#F4F4F5]'
                  : 'border-transparent text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>Fotos y opiniones</span>
              {(menuData.photos.length > 0 || (menuData.recentReviews?.length || 0) > 0) && (
                <span className="text-xs opacity-70 tabular-nums">({menuData.photos.length})</span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isScanningUpload}
            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
            title="Haz o sube una foto de la carta física para traducirla y ver precios"
          >
            {isScanningUpload ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            <span>{isScanningUpload ? 'Leyendo...' : 'Escanear carta'}</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {/* Scan Feedback Banner */}
          {scanNotice && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
                scanNotice.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : scanNotice.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50'
                  : 'bg-white dark:bg-[#1A1A1E] text-[#52525B] dark:text-[#A1A1AA] border-[#ECECF0] dark:border-[#2B2B33]'
              }`}
            >
              <span>{scanNotice.text}</span>
              <button
                type="button"
                onClick={() => setScanNotice(null)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: CARTA */}
          {activeTab === 'menu' && (
            <div className="space-y-4">
              {/* Summary & Source Provenance */}
              {(menuData.summaryEs || statusText) && !isLoadingMenu && (
                <div className="space-y-1">
                  {menuData.summaryEs && (
                    <p className="text-sm text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed">
                      {menuData.summaryEs}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-[#63636B] dark:text-[#A1A1AA]">
                    <span>{statusText}</span>
                    {menuData.sources && menuData.sources.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        {menuData.sources.slice(0, 2).map((src, idx) => (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#E5484D] dark:text-[#F06469] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="max-w-[240px] truncate">{src.title || 'Fuente'}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Category filter only when helpful (6+ items across 2+ categories) */}
              {!isLoadingMenu && menuData.items.length >= 6 && availableCategories.length >= 2 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      categoryFilter === 'all'
                        ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                        : 'bg-white dark:bg-[#1A1A1E] text-[#63636B] dark:text-[#A1A1AA] border border-[#ECECF0] dark:border-[#2B2B33]'
                    }`}
                  >
                    Todos ({menuData.items.length})
                  </button>
                  {availableCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                          : 'bg-white dark:bg-[#1A1A1E] text-[#63636B] dark:text-[#A1A1AA] border border-[#ECECF0] dark:border-[#2B2B33]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {/* Loading Skeleton */}
              {isLoadingMenu && menuData.items.length === 0 ? (
                <div className="space-y-3 py-2">
                  <div className="flex items-center gap-2.5 text-xs font-medium text-[#E5484D] dark:text-[#F06469]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Buscando la carta real y precios de {restaurant.name}...</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-28 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] animate-pulse p-4 space-y-2.5"
                      >
                        <div className="h-4 w-2/3 rounded bg-[#ECECF0] dark:bg-[#27272F]" />
                        <div className="h-3 w-1/2 rounded bg-[#F3F3F5] dark:bg-[#232329]" />
                        <div className="h-3 w-5/6 rounded bg-[#F3F3F5] dark:bg-[#232329]" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : filteredItems.length === 0 ? (
                /* Honest Empty State */
                <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-6 text-center space-y-4">
                  <div className="w-11 h-11 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center mx-auto">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="font-display font-bold text-base text-[#18181B] dark:text-[#F4F4F5]">
                      {loadError || 'No encontramos la carta publicada online'}
                    </h3>
                    <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                      Si estás en el restaurante o tienes una captura de su carta, súbela y la traducimos al instante con precios en {homeCurrencyInfo.code}.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isScanningUpload}
                      className="min-h-[42px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Subir foto de la carta</span>
                    </button>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-4 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-2 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Ver en Google Maps</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => fetchLiveMenu(true)}
                      className="min-h-[42px] px-3.5 py-2 rounded-full text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reintentar</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Clean Dishes Grid */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredItems.map((dish) => {
                    const qty = orderQuantities[dish.id] || 0;
                    const hasPrice = dish.priceVnd > 0;
                    const homePrice = hasPrice && selectedCurrency !== country.currency.code ? formatHome(dish.priceVnd) : '';

                    return (
                      <div
                        key={dish.id}
                        className={`p-4 rounded-2xl bg-white dark:bg-[#1A1A1E] border transition-colors flex flex-col justify-between gap-3 ${
                          qty > 0
                            ? 'border-[#E5484D] dark:border-[#F06469] ring-1 ring-[#E5484D]/20 dark:ring-[#F06469]/25'
                            : 'border-[#ECECF0] dark:border-[#2B2B33]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-semibold text-sm sm:text-base text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                                {dish.nameVi}
                              </h3>
                              {dish.nameEs && dish.nameEs.toLowerCase() !== dish.nameVi.toLowerCase() && (
                                <p className="text-xs font-medium text-[#E5484D] dark:text-[#F06469] mt-0.5">
                                  {dish.nameEs}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => speakLocalLanguage(dish.nameVi, country.language.bcp47)}
                              className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#E5484D] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                              title={`Pronunciar ${dish.nameVi}`}
                              aria-label={`Pronunciar ${dish.nameVi}`}
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>

                          {dish.description && (
                            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                              {dish.description}
                            </p>
                          )}

                          {(dish.isSignature || (dish.dietary && dish.dietary.length > 0)) && (
                            <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] font-medium pt-0.5">
                              {[
                                dish.isSignature ? 'Destacado' : null,
                                ...(dish.dietary || []),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-[#F0F0F4] dark:border-[#25252C] flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            {hasPrice ? (
                              <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="font-bold text-sm text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                                  {formatLocal(dish.priceVnd)}
                                </span>
                                {homePrice && (
                                  <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                                    {homePrice}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
                                Precio en local
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSingleWaiterDish(dish)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                              title="Mostrar en pantalla grande al camarero"
                            >
                              <Maximize2 className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                              <span>Mostrar</span>
                            </button>

                            <div className="flex items-center rounded-lg border border-[#E7E7EC] dark:border-[#2B2B33] bg-[#F5F5F7] dark:bg-[#232329]">
                              {qty > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateQty(dish.id, -1)}
                                    className="w-8 h-8 flex items-center justify-center text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                                    aria-label="Quitar uno"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="px-1.5 text-xs font-bold text-[#E5484D] dark:text-[#F06469] tabular-nums">
                                    {qty}
                                  </span>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => updateQty(dish.id, 1)}
                                className={`w-8 h-8 flex items-center justify-center rounded-r-lg transition-colors cursor-pointer ${
                                  qty > 0
                                    ? 'bg-[#E5484D] text-white hover:bg-[#D1383D]'
                                    : 'rounded-lg text-[#E5484D] dark:text-[#F06469] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619]'
                                }`}
                                aria-label="Añadir al pedido"
                                title="Añadir a mi pedido para el camarero"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FOTOS Y OPINIONES */}
          {activeTab === 'photos' && (
            <div className="space-y-6">
              {/* Real Google Maps Photos */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#63636B] dark:text-[#A1A1AA]">
                    Fotos reales del local
                  </h3>
                  {menuData.photos.length > 0 && (
                    <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                      Si ves una foto de la carta, pulsa "Leer carta"
                    </span>
                  )}
                </div>

                {menuData.photos.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] text-center space-y-2">
                    <p className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                      {isLoadingMenu
                        ? 'Cargando fotos de Google Maps...'
                        : 'No hay fotos disponibles aquí. Puedes verlas directamente en Google Maps.'}
                    </p>
                    {!isLoadingMenu && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir en Google Maps</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {menuData.photos.map((photo) => {
                      const isScanning = scanningPhotoId === photo.id;
                      return (
                        <div
                          key={photo.id}
                          className="rounded-2xl overflow-hidden bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
                            className="relative aspect-4/3 w-full bg-[#F3F3F5] dark:bg-[#232329] overflow-hidden cursor-pointer group"
                          >
                            <img
                              src={photo.url}
                              alt={photo.caption}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>
                          <div className="p-2.5 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                              {photo.authorName || 'Google Maps'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleScanExistingPhoto(photo)}
                              disabled={isScanning}
                              className="px-2 py-1 rounded-lg bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                              title="Extraer platos y precios si esta foto muestra la carta"
                            >
                              {isScanning ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : photo.isAiScanned ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Sparkles className="w-3 h-3" />
                              )}
                              <span>{isScanning ? 'Leyendo' : 'Leer carta'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Reviews */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#63636B] dark:text-[#A1A1AA] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Opiniones recientes</span>
                  </h3>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Ver todas</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {menuData.recentReviews && menuData.recentReviews.length > 0 ? (
                  <div className="space-y-2.5">
                    {menuData.recentReviews.slice(0, 5).map((rev, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                            {rev.authorName}
                          </span>
                          <span className="text-[#63636B] dark:text-[#A1A1AA] shrink-0 tabular-nums">
                            <span className="text-[#E5484D] dark:text-[#F06469] font-semibold mr-1.5">
                              ★ {rev.rating}
                            </span>
                            {rev.relativeTime}
                          </span>
                        </div>
                        <p className="text-xs text-[#52525B] dark:text-[#D4D4D8] leading-relaxed">
                          "{rev.text}"
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-4">
                    {isLoadingMenu
                      ? 'Cargando reseñas...'
                      : 'No hay reseñas cargadas para este local.'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Slim Sticky Order Bar (only when user picks 1+ dishes) */}
        {orderSummary.totalItems > 0 && (
          <div className="px-4 py-3 sm:px-6 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                {orderSummary.totalItems} {orderSummary.totalItems === 1 ? 'plato seleccionado' : 'platos seleccionados'}
              </div>
              {orderSummary.totalLocal > 0 && (
                <div className="flex items-baseline gap-1.5">
                  <span className="font-bold text-sm text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                    {formatLocal(orderSummary.totalLocal)}
                  </span>
                  {selectedCurrency !== country.currency.code && (
                    <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                      ({formatHome(orderSummary.totalLocal)})
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOrderQuantities({})}
                className="w-10 h-10 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-center cursor-pointer"
                title="Limpiar selección"
                aria-label="Limpiar selección"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowFullOrderWaiterModal(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Mostrar al camarero</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Waiter Card: Single Dish */}
      {singleWaiterDish && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setSingleWaiterDish(null);
          }}
        >
          <div
            className="bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] rounded-3xl max-w-md w-full p-6 sm:p-8 text-center space-y-5 shadow-2xl border border-[#ECECF0] dark:border-[#2B2B33]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs font-semibold uppercase tracking-widest text-[#E5484D] dark:text-[#F06469]">
              Para mostrar al camarero
            </div>
            <div className="text-3xl sm:text-4xl font-display font-bold leading-tight break-words">
              {singleWaiterDish.nameVi}
            </div>
            <div className="text-sm font-medium text-[#63636B] dark:text-[#A1A1AA]">
              {singleWaiterDish.nameEs}
            </div>
            {singleWaiterDish.priceVnd > 0 && (
              <div className="font-bold text-lg text-[#E5484D] dark:text-[#F06469] tabular-nums">
                {formatLocal(singleWaiterDish.priceVnd)}
              </div>
            )}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => speakLocalLanguage(singleWaiterDish.nameVi, country.language.bcp47)}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>Escuchar</span>
              </button>
              <button
                type="button"
                onClick={() => setSingleWaiterDish(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-sm font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Waiter Card: Full Selected Order */}
      {showFullOrderWaiterModal && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setShowFullOrderWaiterModal(false);
          }}
        >
          <div
            className="bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] rounded-3xl max-w-lg w-full max-h-[85dvh] flex flex-col shadow-2xl border border-[#ECECF0] dark:border-[#2B2B33] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#E5484D] dark:text-[#F06469]">
                Mi pedido ({orderSummary.totalItems})
              </span>
              <button
                type="button"
                onClick={() => setShowFullOrderWaiterModal(false)}
                className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] flex items-center justify-center cursor-pointer"
                aria-label="Cerrar pedido"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {orderSummary.lines.map((line) => (
                <div
                  key={line.id}
                  className="flex items-start justify-between gap-3 pb-3 border-b border-[#F0F0F4] dark:border-[#25252C] last:border-0"
                >
                  <div className="min-w-0">
                    <div className="text-xl sm:text-2xl font-display font-bold leading-snug">
                      {line.quantity}× {line.nameLocal}
                    </div>
                    <div className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                      {line.nameEs}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      speakLocalLanguage(`${line.quantity} ${line.nameLocal}`, country.language.bcp47)
                    }
                    className="w-10 h-10 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label={`Pronunciar ${line.nameLocal}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="px-6 py-4 border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-between gap-3">
              {orderSummary.totalLocal > 0 ? (
                <div className="font-bold text-base text-[#E5484D] dark:text-[#F06469] tabular-nums">
                  {formatLocal(orderSummary.totalLocal)}
                  {orderSummary.hasMissingPrices ? '+' : ''}
                </div>
              ) : (
                <span className="text-xs text-[#63636B] dark:text-[#A1A1AA]">Enseña esta pantalla al personal</span>
              )}
              <button
                type="button"
                onClick={() => setShowFullOrderWaiterModal(false)}
                className="min-h-[42px] px-5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-xs font-semibold cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightweight Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[120] bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxPhoto(null);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            aria-label="Cerrar foto"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto.url}
            alt={lightboxPhoto.caption}
            className="max-w-full max-h-[78dvh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="mt-4 flex items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs text-white/75">{lightboxPhoto.caption}</span>
            <button
              type="button"
              onClick={() => {
                const target = lightboxPhoto;
                setLightboxPhoto(null);
                handleScanExistingPhoto(target);
              }}
              className="min-h-[38px] px-3.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Leer carta de esta foto</span>
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
