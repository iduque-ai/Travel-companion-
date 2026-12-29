import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  RestaurantItem,
  RestaurantMenuItem,
  RestaurantReviewPhoto,
  RestaurantMenuData,
  CurrencyCode,
  ExchangeRatesData,
} from '../types';
import { getCurrencyInfo, calculateForeignToVndRate } from '../utils/currencyUtils';
import {
  CURATED_RESTAURANT_MENUS,
  findCuratedMenuForRestaurant,
  generateSmartMenuForRestaurant,
} from '../data/restaurantMenus';
import { speakVietnameseNatural } from '../utils/speechSynthesis';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  X,
  UtensilsCrossed,
  Volume2,
  Eye,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  ShoppingBag,
  Plus,
  Minus,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageSquare,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  Share2,
  MapPin,
  FileText,
} from 'lucide-react';

interface RestaurantMenuModalProps {
  restaurant: RestaurantItem | null;
  onClose: () => void;
  eurRate?: number; // fallback: 1 EUR = X VND
  ratesData?: ExchangeRatesData;
  selectedCurrency?: CurrencyCode;
  initialTab?: 'dishes' | 'photos' | 'reviews' | 'tips';
  initialPhotoCategory?: 'all' | 'menu_board' | 'bill' | 'dish' | 'atmosphere';
}

type MenuCategoryFilter = 'all' | 'Platos Principales' | 'Entrantes & Frituras' | 'Bebidas & Cafés' | 'Postres & Extras';
type PhotoCategoryFilter = 'all' | 'menu_board' | 'bill' | 'dish' | 'atmosphere';

export const RestaurantMenuModal: React.FC<RestaurantMenuModalProps> = ({
  restaurant,
  onClose,
  eurRate,
  ratesData,
  selectedCurrency = 'EUR',
  initialTab = 'dishes',
  initialPhotoCategory = 'all',
}) => {
  useScrollLock(Boolean(restaurant));

  if (!restaurant) return null;

  const currInfo = getCurrencyInfo(selectedCurrency);
  const foreignToVndRate = ratesData
    ? calculateForeignToVndRate(ratesData.rates, selectedCurrency)
    : (eurRate || 27000);

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<'dishes' | 'photos' | 'reviews' | 'tips'>(initialTab);

  // Menu Category Filter
  const [categoryFilter, setCategoryFilter] = useState<MenuCategoryFilter>('all');

  // Photo Category Filter
  const [photoCategory, setPhotoCategory] = useState<PhotoCategoryFilter>(initialPhotoCategory);

  // Scanning & AI OCR state
  const [isScanningPhotoId, setIsScanningPhotoId] = useState<string | null>(null);
  const [isSearchingReviewPhotos, setIsSearchingReviewPhotos] = useState<boolean>(false);
  const [highContrastMode, setHighContrastMode] = useState<boolean>(false);
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [customPhotoInput, setCustomPhotoInput] = useState<string>('');

  // Order Cart state (dishId -> quantity)
  const [orderQuantities, setOrderQuantities] = useState<Record<string, number>>({});

  // Fullscreen Photo Lightbox State
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [panPosition, setPanPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // "Show to Waiter" Modal state for large text display
  const [waiterDish, setWaiterDish] = useState<RestaurantMenuItem | null>(null);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);

  // Live Menu Data & Loading state
  const [menuData, setMenuData] = useState<RestaurantMenuData>(() => {
    return (
      findCuratedMenuForRestaurant(restaurant) ||
      CURATED_RESTAURANT_MENUS[restaurant.id] ||
      generateSmartMenuForRestaurant(restaurant)
    );
  });
  const [isLoadingLivePhotos, setIsLoadingLivePhotos] = useState<boolean>(false);
  const [livePhotosLoaded, setLivePhotosLoaded] = useState<boolean>(false);

  // Convert VND to selected currency
  const formatVndToEur = useCallback((vnd: number) => {
    if (!foreignToVndRate || foreignToVndRate <= 0) return '';
    const val = vnd / foreignToVndRate;
    if (selectedCurrency === 'JPY') {
      return `${Math.round(val).toLocaleString('es-ES')} ¥`;
    }
    const formatted = val.toFixed(2).replace('.', ',');
    return `${formatted} ${currInfo.symbol}`;
  }, [foreignToVndRate, selectedCurrency, currInfo]);

  // Fetch live Google Place photos and reviews for any restaurant
  useEffect(() => {
    let isCancelled = false;
    const initialMenu =
      findCuratedMenuForRestaurant(restaurant) ||
      CURATED_RESTAURANT_MENUS[restaurant.id] ||
      generateSmartMenuForRestaurant(restaurant);
    setMenuData(initialMenu);

    const fetchLiveMenuAndPhotos = async () => {
      setIsLoadingLivePhotos(true);
      try {
        const response = await fetch('/api/restaurants/menu', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            restaurantId: restaurant.id,
            name: restaurant.name,
            address: restaurant.address,
            city: restaurant.city,
            placeId: restaurant.source === 'google_live' ? restaurant.id : undefined,
          }),
        });

        if (!response.ok) throw new Error('Failed to load live menu details');
        const json = await response.json();

        if (json.success && json.data && !isCancelled) {
          const liveData = json.data;

          setMenuData((prev) => {
            const incomingLivePhotos: RestaurantReviewPhoto[] = Array.isArray(liveData.photos) ? liveData.photos : [];
            const hasRealGooglePhotos = incomingLivePhotos.some((p) => p.url?.includes('/api/restaurants/photo'));

            // Keep verified legible menu boards & customer receipts from prev, and if real Google Maps
            // photos exist for this restaurant, prioritize them for dish & atmosphere shots
            const basePhotos = hasRealGooglePhotos
              ? (prev.photos || []).filter((p) => p.category === 'menu_board' || p.category === 'bill' || p.isLegibleMenu)
              : (prev.photos || []);

            const mergedPhotos = [
              ...basePhotos,
              ...incomingLivePhotos,
            ];

            // Deduplicate photos by ID or URL
            const seen = new Set<string>();
            const distinctPhotos: RestaurantReviewPhoto[] = [];
            for (const p of mergedPhotos) {
              if (p.url && !seen.has(p.url)) {
                seen.add(p.url);
                distinctPhotos.push(p);
              }
            }

            return {
              ...prev,
              photos: distinctPhotos.length > 0 ? distinctPhotos : prev.photos,
              recentReviews: (liveData.recentReviews && liveData.recentReviews.length > 0)
                ? liveData.recentReviews
                : prev.recentReviews,
              googleRating: liveData.googleRating || prev.googleRating,
              googleReviewsCount: liveData.googleReviewsCount || prev.googleReviewsCount,
              source: hasRealGooglePhotos ? 'google_places_live' : (liveData.source || prev.source),
            };
          });
          setLivePhotosLoaded(true);
        }
      } catch (err) {
        console.warn('Could not load live Google review photos:', err);
      } finally {
        if (!isCancelled) {
          setIsLoadingLivePhotos(false);
        }
      }
    };

    fetchLiveMenuAndPhotos();

    return () => {
      isCancelled = true;
    };
  }, [restaurant]);

  // Voice synthesis for Vietnamese dish pronunciation
  const speakVietnamese = (text: string) => {
    speakVietnameseNatural(text, `menu-${text.slice(0, 20)}`);
  };

  // Filtered dishes
  const filteredDishes = useMemo(() => {
    if (categoryFilter === 'all') return menuData.items;
    return menuData.items.filter((item) => item.category === categoryFilter);
  }, [menuData.items, categoryFilter]);

  // Filtered Photos
  const filteredPhotos = useMemo(() => {
    if (photoCategory === 'all') return menuData.photos;
    return menuData.photos.filter((p) => p.category === photoCategory);
  }, [menuData.photos, photoCategory]);

  // Order Calculations
  const orderSummary = useMemo(() => {
    let totalVnd = 0;
    let totalItems = 0;
    const selectedList: { item: RestaurantMenuItem; qty: number }[] = [];

    menuData.items.forEach((item) => {
      const qty = orderQuantities[item.id] || 0;
      if (qty > 0) {
        totalVnd += item.priceVnd * qty;
        totalItems += qty;
        selectedList.push({ item, qty });
      }
    });

    // Bill suggestions
    let billSuggestion = '';
    if (totalVnd > 0) {
      const thousands = Math.round(totalVnd / 1000);
      if (thousands <= 50) {
        billSuggestion = 'Prepara 1 billete de 50k o 2 de 20k';
      } else if (thousands <= 100) {
        billSuggestion = 'Prepara 1 billete de 100k';
      } else if (thousands <= 200) {
        billSuggestion = 'Prepara 1 o 2 billetes de 100k o 1 de 200k';
      } else {
        billSuggestion = `Aprox. ${(Math.ceil(totalVnd / 100000) * 100).toLocaleString()}k en billetes grandes`;
      }
    }

    return { totalVnd, totalItems, selectedList, billSuggestion };
  }, [menuData.items, orderQuantities]);

  const updateQuantity = (dishId: string, delta: number) => {
    setOrderQuantities((prev) => {
      const current = prev[dishId] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  };

  const copyOrderTextToClipboard = () => {
    if (orderSummary.selectedList.length === 0) return;
    const lines = [
      `Xin chào! Làm ơn cho tôi gọi món tại ${restaurant.name}:`,
      ...orderSummary.selectedList.map(
        (s) => `• ${s.qty}x ${s.item.nameVi} (${(s.item.priceVnd / 1000).toLocaleString()}k ₫)`
      ),
      `Tổng tiền: ${(orderSummary.totalVnd / 1000).toLocaleString()}k ₫ (${formatVndToEur(orderSummary.totalVnd)})`,
      'Cảm ơn bạn rất nhiều!',
    ].join('\n');

    navigator.clipboard?.writeText(lines);
    setCopiedNotification('¡Pedido copiado al portapapeles!');
    setTimeout(() => setCopiedNotification(null), 3000);
  };

  // AI OCR Scanner for any individual photo
  const handleScanPhoto = async (photo: RestaurantReviewPhoto) => {
    setIsScanningPhotoId(photo.id);
    try {
      const resp = await fetch('/api/restaurants/scan-menu-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: photo.url,
          photoRef: photo.photoReference,
          restaurantName: restaurant.name,
        }),
      });
      const resJson = await resp.json();
      if (resJson.success && resJson.data) {
        const { extractedDishes, extractedMenuText, isLegibleMenu, menuTitle, category } = resJson.data;
        setMenuData((prev) => ({
          ...prev,
          photos: prev.photos.map((p) => {
            if (p.id === photo.id) {
              return {
                ...p,
                category: category || p.category,
                isLegibleMenu: Boolean(isLegibleMenu || (extractedDishes && extractedDishes.length > 0)),
                extractedDishes: extractedDishes && extractedDishes.length > 0 ? extractedDishes : p.extractedDishes,
                extractedMenuText: extractedMenuText || p.extractedMenuText,
                caption: p.caption.includes('Carta') || p.caption.includes('Menú') ? p.caption : `📋 ${menuTitle || 'Carta escaneada'} (Precios detectados)`,
                isAiScanned: true,
              };
            }
            return p;
          }),
        }));
        setCopiedNotification(`¡${(extractedDishes || []).length} platos con precios detectados en la foto!`);
        setTimeout(() => setCopiedNotification(null), 3500);
      }
    } catch (err) {
      console.warn('Scan menu photo failed:', err);
      setCopiedNotification('No se pudo escanear la foto en este momento.');
      setTimeout(() => setCopiedNotification(null), 3000);
    } finally {
      setIsScanningPhotoId(null);
    }
  };

  // Live search for more menu photos with prices from reviews
  const handleFetchMoreMenuPhotos = async () => {
    setIsSearchingReviewPhotos(true);
    try {
      const resp = await fetch('/api/restaurants/menu-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          name: restaurant.name,
          address: restaurant.address,
          city: restaurant.city,
          placeId: restaurant.source === 'google_live' ? restaurant.id : undefined,
        }),
      });
      const resJson = await resp.json();
      if (resJson.success && Array.isArray(resJson.photos) && resJson.photos.length > 0) {
        setMenuData((prev) => {
          const seen = new Set(prev.photos.map((p) => p.url));
          const newPhotos = resJson.photos.filter((p: RestaurantReviewPhoto) => !seen.has(p.url));
          return {
            ...prev,
            photos: [...newPhotos, ...prev.photos],
          };
        });
        setCopiedNotification(`¡${resJson.photos.length} fotos de reseñas encontradas!`);
        setTimeout(() => setCopiedNotification(null), 3500);
      } else {
        setCopiedNotification('No se encontraron fotos adicionales en Google Reviews.');
        setTimeout(() => setCopiedNotification(null), 3000);
      }
    } catch (err) {
      console.warn('Fetch review menu photos error:', err);
    } finally {
      setIsSearchingReviewPhotos(false);
    }
  };

  // Upload or analyze user provided menu photo
  const handleAnalyzeCustomPhoto = async (photoPayload: string) => {
    if (!photoPayload.trim()) return;
    setIsScanningPhotoId('custom-upload');
    try {
      const isBase64 = photoPayload.startsWith('data:');
      const resp = await fetch('/api/restaurants/scan-menu-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: isBase64 ? undefined : photoPayload.trim(),
          imageBase64: isBase64 ? photoPayload.trim() : undefined,
          restaurantName: restaurant.name,
        }),
      });
      const resJson = await resp.json();
      if (resJson.success && resJson.data) {
        const { extractedDishes, extractedMenuText, menuTitle } = resJson.data;
        const newPhoto: RestaurantReviewPhoto = {
          id: `custom-photo-${Date.now()}`,
          url: photoPayload.trim(),
          width: 1200,
          height: 1400,
          caption: `📋 ${menuTitle || 'Carta con precios analizada'}`,
          category: 'menu_board',
          isLegibleMenu: true,
          authorName: 'Foto aportada por viajero',
          relativeTime: 'Ahora mismo',
          reviewSnippet: 'Carta con precios extraída en tiempo real con IA.',
          extractedDishes: extractedDishes || [],
          extractedMenuText: extractedMenuText || '',
          isAiScanned: true,
        };
        setMenuData((prev) => ({
          ...prev,
          photos: [newPhoto, ...prev.photos],
        }));
        setShowUploadModal(false);
        setCustomPhotoInput('');
        setActiveTab('photos');
        setPhotoCategory('menu_board');
        setCopiedNotification(`¡Carta analizada! ${(extractedDishes || []).length} platos con precios extraídos.`);
        setTimeout(() => setCopiedNotification(null), 3500);
      }
    } catch (err) {
      console.warn('Custom photo scan error:', err);
    } finally {
      setIsScanningPhotoId(null);
    }
  };

  const menuPhotosCount = useMemo(() => {
    return menuData.photos.filter((p) => p.category === 'menu_board' || p.category === 'bill' || p.isLegibleMenu).length;
  }, [menuData.photos]);

  const billPhotosCount = useMemo(() => {
    return menuData.photos.filter((p) => p.category === 'bill').length;
  }, [menuData.photos]);

  // Keyboard navigation for photo lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedPhotoIndex === null) return;
      if (e.key === 'Escape') {
        setSelectedPhotoIndex(null);
        setZoomLevel(1);
        setPanPosition({ x: 0, y: 0 });
      } else if (e.key === 'ArrowRight') {
        setSelectedPhotoIndex((prev) => (prev !== null && prev < menuData.photos.length - 1 ? prev + 1 : 0));
        setZoomLevel(1);
        setPanPosition({ x: 0, y: 0 });
      } else if (e.key === 'ArrowLeft') {
        setSelectedPhotoIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : menuData.photos.length - 1));
        setZoomLevel(1);
        setPanPosition({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPhotoIndex, menuData.photos.length]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-[#0B1714]/80 backdrop-blur-md overflow-hidden animate-fade-overlay"
      onClick={onClose}
    >
      {/* Modal Container */}
      <div
        className="relative w-full max-w-4xl max-h-[90dvh] flex flex-col bg-[#11221E] border border-white/15 rounded-[22px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.75)] overflow-hidden text-white animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Banner */}
        <div className="bg-[#11221E] relative px-4 py-4 sm:px-6 sm:py-5 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className="px-2.5 py-0.5 rounded-lg bg-white/10 text-[#7BE3C0] text-[10px] font-semibold tracking-wider uppercase flex items-center gap-1.5 border border-white/15 font-mono">
                <UtensilsCrossed className="w-3 h-3 text-[#5EEAD4]" />
                Carta & Menú
              </span>
              {restaurant.michelinGuide && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[#C2272D]/25 text-[#FCA5A5] text-[10px] font-semibold border border-[#C2272D]/40 font-mono uppercase tracking-wider">
                  Michelin {restaurant.michelinGuide}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-lg bg-white/8 text-white/90 text-[10px] font-semibold flex items-center gap-1 border border-white/10 font-mono tabular-nums">
                <span className="text-[#5EEAD4]">★</span> {(menuData.googleRating || restaurant.rating).toFixed(1)} ({(menuData.googleReviewsCount || restaurant.reviewsCount).toLocaleString('es-ES')})
              </span>
              {menuPhotosCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('photos');
                    setPhotoCategory('menu_board');
                  }}
                  className="px-2.5 py-0.5 rounded-lg bg-[#0F6251] hover:bg-[#137A65] text-white font-semibold text-[10px] flex items-center gap-1 cursor-pointer transition-colors font-mono uppercase tracking-wider border border-[#5EEAD4]/30"
                  title="Ver fotos reales de la carta con precios de las reseñas"
                >
                  <span>{menuPhotosCount} cartas con precios</span>
                </button>
              )}
              {menuData.source === 'google_places_live' && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[#0F6251]/40 text-[#7BE3C0] text-[10px] font-semibold flex items-center gap-1 border border-[#5EEAD4]/30 font-mono uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 text-[#5EEAD4]" />
                  Google Maps en vivo
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight flex items-center gap-2 truncate">
              {restaurant.name}
            </h2>
            <p className="text-xs sm:text-sm text-white/70 truncate mt-0.5">
              <span className="text-[#7BE3C0] font-serif italic">{restaurant.nameVi}</span> · {restaurant.district}, {restaurant.city}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name} ${restaurant.address || restaurant.city || 'Vietnam'}`.trim())}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              title={`Ver ${restaurant.name} en Google Maps`}
            >
              <MapPin className="w-3.5 h-3.5 text-[#FCA5A5]" />
              <span className="hidden sm:inline">Ver en Maps</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer border border-white/15 flex items-center justify-center shrink-0"
              aria-label="Cerrar carta"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center px-4 sm:px-6 bg-[#0D1A17] border-b border-white/10 overflow-x-auto no-scrollbar shrink-0 gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('dishes')}
            className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'dishes'
                ? 'text-[#7BE3C0] border-[#5EEAD4] bg-[#5EEAD4]/8'
                : 'text-white/60 border-transparent hover:text-white'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Platos & Precios ({menuData.items.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('photos')}
            className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'photos'
                ? 'text-[#7BE3C0] border-[#5EEAD4] bg-[#5EEAD4]/8'
                : 'text-white/60 border-transparent hover:text-white'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Fotos & Carta ({menuData.photos.length})</span>
            {isLoadingLivePhotos && (
              <span className="w-2 h-2 rounded-full bg-[#5EEAD4] ml-0.5" />
            )}
          </button>

          {menuData.recentReviews && menuData.recentReviews.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'reviews'
                  ? 'text-[#7BE3C0] border-[#5EEAD4] bg-[#5EEAD4]/8'
                  : 'text-white/60 border-transparent hover:text-white'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Opiniones ({menuData.recentReviews.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('tips')}
            className={`py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'tips'
                ? 'text-[#7BE3C0] border-[#5EEAD4] bg-[#5EEAD4]/8'
                : 'text-white/60 border-transparent hover:text-white'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Cómo pedir</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {/* TAB 1: Platos & Precios */}
          {activeTab === 'dishes' && (
            <div className="space-y-4">
              {/* Category Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'Platos Principales', label: 'Platos Principales' },
                    { id: 'Entrantes & Frituras', label: 'Entrantes & Frituras' },
                    { id: 'Bebidas & Cafés', label: 'Bebidas & Cafés' },
                    { id: 'Postres & Extras', label: 'Postres & Extras' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      categoryFilter === cat.id
                        ? 'bg-[#0F6251] text-white font-semibold border border-[#5EEAD4]/40'
                        : 'bg-white/8 text-white/75 hover:bg-white/15 border border-white/10'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Quick Access Banner to Official Menu Board & Receipt */}
              <div className="p-3.5 bg-[#162C27] border border-white/12 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-2.5 text-xs text-white/85">
                  <Sparkles className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    Carta de <strong className="text-white">{restaurant.name}</strong>. Pulsa <strong className="text-[#7BE3C0]">"Mostrar"</strong> para enseñar el plato en vietnamita al camarero o el altavoz para escucharlo.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const boardIdx = menuData.photos.findIndex((p) => p.category === 'menu_board');
                      if (boardIdx !== -1) {
                        setSelectedPhotoIndex(boardIdx);
                        setZoomLevel(1);
                        setPanPosition({ x: 0, y: 0 });
                      } else {
                        setActiveTab('photos');
                        setPhotoCategory('menu_board');
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#0F6251] hover:bg-[#137A65] text-white border border-[#5EEAD4]/30 text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Ver tablero Bảng Giá</span>
                  </button>
                  {billPhotosCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const billIdx = menuData.photos.findIndex((p) => p.category === 'bill');
                        if (billIdx !== -1) {
                          setSelectedPhotoIndex(billIdx);
                          setZoomLevel(1);
                          setPanPosition({ x: 0, y: 0 });
                        } else {
                          setActiveTab('photos');
                          setPhotoCategory('bill');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#7BE3C0] border border-white/15 text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>Ver cuenta real</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Dishes Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredDishes.map((dish) => {
                  const qty = orderQuantities[dish.id] || 0;
                  return (
                    <div
                      key={dish.id}
                      className={`p-4 rounded-2xl border transition-colors flex flex-col justify-between ${
                        qty > 0
                          ? 'bg-[#16362F] border-[#5EEAD4]/55 ring-1 ring-[#5EEAD4]/30'
                          : 'bg-[#162C27] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        {/* Title & Signature Tag */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-base text-[#7BE3C0] leading-snug">
                                {dish.nameVi}
                              </h3>
                              {dish.isSignature && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-[#0F6251] text-white border border-[#5EEAD4]/30">
                                  Especialidad
                                </span>
                              )}
                            </div>
                            <h4 className="text-xs font-semibold text-white mt-0.5">
                              {dish.nameEs}
                            </h4>
                          </div>

                          {/* Circular Audio Orb */}
                          <button
                            type="button"
                            onClick={() => speakVietnamese(dish.nameVi)}
                            className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#0F6251] text-[#7BE3C0] hover:text-white border border-white/15 transition-colors cursor-pointer shrink-0 flex items-center justify-center"
                            title="Escuchar pronunciación nativa en vietnamita"
                            aria-label={`Pronunciar ${dish.nameVi}`}
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Phonetics Guide */}
                        {dish.phonetic && (
                          <p className="text-[11px] text-white/60 italic mt-1 font-mono">
                            "{dish.phonetic}"
                          </p>
                        )}

                        {/* Description */}
                        <p className="text-xs text-white/80 mt-2 leading-relaxed">
                          {dish.description}
                        </p>

                        {/* Dietary Tags */}
                        {dish.dietary && dish.dietary.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2.5">
                            {dish.dietary.map((tag, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 text-[10px] rounded-md bg-white/8 text-white/75 border border-white/10"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Card Bottom: Price, Show to Waiter, and Order Quantity */}
                      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <div className="text-base font-bold text-white font-mono tabular-nums">
                            {(dish.priceVnd / 1000).toLocaleString('es-ES')}k ₫
                          </div>
                          <div className="text-[11px] text-white/60 font-medium tabular-nums">
                            {formatVndToEur(dish.priceVnd)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setWaiterDish(dish)}
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer border border-white/15"
                            title="Mostrar tarjeta con texto grande al camarero"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#5EEAD4]" />
                            <span>Mostrar</span>
                          </button>

                          {/* Counter (+ / -) */}
                          <div className="flex items-center bg-[#0D1A17] rounded-lg p-0.5 border border-white/15">
                            {qty > 0 && (
                              <button
                                type="button"
                                onClick={() => updateQuantity(dish.id, -1)}
                                className="p-1.5 rounded text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                aria-label="Restar ración"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {qty > 0 && (
                              <span className="px-2 text-xs font-bold text-[#7BE3C0] font-mono tabular-nums">
                                {qty}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => updateQuantity(dish.id, 1)}
                              className={`p-1.5 rounded text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                qty > 0
                                  ? 'bg-[#0F6251] text-white hover:bg-[#137A65]'
                                  : 'text-white/85 hover:bg-white/10'
                              }`}
                              aria-label="Añadir a mi pedido"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              {qty === 0 && <span className="text-[11px] pr-1">Pedir</span>}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: FOTOS DE REVIEWS & CARTA */}
          {activeTab === 'photos' && (
            <div className="space-y-4">
              {/* Review Photos Action Bar */}
              <div className="p-3.5 bg-[#162C27] border border-white/12 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-white/10 text-[#7BE3C0] flex items-center justify-center shrink-0 border border-white/15">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-white flex items-center gap-2 flex-wrap">
                      <span>Tableros de precios (Bảng Giá) y fotos reales</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0F6251]/50 text-[#7BE3C0] font-mono text-[10px] font-semibold border border-[#5EEAD4]/30">
                        {menuPhotosCount} con precios
                      </span>
                    </h3>
                    <p className="text-[11px] text-white/65 mt-0.5">
                      Cartas en alta definición, tickets de caja (hóa đơn) y fotos de comensales.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={handleFetchMoreMenuPhotos}
                    disabled={isSearchingReviewPhotos}
                    className="px-3 py-1.5 rounded-xl bg-[#0F6251] hover:bg-[#137A65] text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 border border-[#5EEAD4]/30"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${isSearchingReviewPhotos ? 'animate-spin' : ''}`} />
                    <span>{isSearchingReviewPhotos ? 'Buscando en Maps...' : 'Más fotos en Maps'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowUploadModal(true)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-white/15"
                    title="Analizar mi propia foto de la carta o recibo"
                  >
                    <span>Analizar mi foto</span>
                  </button>
                </div>
              </div>

              {/* Photo Filter Bar */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
                  {(
                    [
                      { id: 'all', label: `Todas (${menuData.photos.length})` },
                      { id: 'menu_board', label: `Cartas con precios (${menuData.photos.filter(p => p.category === 'menu_board').length})` },
                      { id: 'bill', label: `Cuentas (${billPhotosCount})` },
                      { id: 'dish', label: `Platos (${menuData.photos.filter(p => p.category === 'dish').length})` },
                      { id: 'atmosphere', label: `Local (${menuData.photos.filter(p => p.category === 'atmosphere').length})` },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPhotoCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        photoCategory === cat.id
                          ? 'bg-[#0F6251] text-white font-semibold border border-[#5EEAD4]/40'
                          : 'bg-white/8 text-white/75 hover:bg-white/15 border border-white/10'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <span className="text-xs text-white/60 flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  Toca una imagen para ampliar
                </span>
              </div>

              {/* Photos Grid */}
              {filteredPhotos.length === 0 ? (
                <div className="p-8 text-center text-white/65 bg-[#0D1A17] rounded-2xl border border-white/10 space-y-2.5">
                  <p className="text-sm">No hay fotos en esta categoría.</p>
                  <button
                    type="button"
                    onClick={() => setPhotoCategory('all')}
                    className="px-3.5 py-2 rounded-xl bg-[#0F6251] hover:bg-[#137A65] text-white text-xs font-semibold cursor-pointer"
                  >
                    Ver todas las fotos ({menuData.photos.length})
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {filteredPhotos.map((photo, index) => {
                    const originalIndex = menuData.photos.findIndex((p) => p.id === photo.id);
                    const isScanning = isScanningPhotoId === photo.id;
                    const hasExtractedDishes = Array.isArray(photo.extractedDishes) && photo.extractedDishes.length > 0;
                    const isSvgDocument = photo.url.startsWith('data:image/svg+xml');
                    const isLiveGooglePhoto = photo.url.includes('/api/restaurants/photo');

                    return (
                      <div
                        key={photo.id}
                        className="group relative bg-[#162C27] rounded-2xl overflow-hidden border border-white/12 hover:border-[#5EEAD4]/50 transition-colors flex flex-col justify-between"
                      >
                        {/* Image Box */}
                        <div
                          onClick={() => {
                            setSelectedPhotoIndex(originalIndex !== -1 ? originalIndex : index);
                            setZoomLevel(1);
                            setPanPosition({ x: 0, y: 0 });
                          }}
                          className="relative aspect-4/3 w-full bg-[#0D1A17] overflow-hidden cursor-pointer flex items-center justify-center"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption}
                            loading="lazy"
                            className={`w-full h-full transition duration-300 ${
                              isSvgDocument
                                ? 'object-contain p-1.5 group-hover:scale-102'
                                : 'object-cover group-hover:scale-105'
                            }`}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src =
                                'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=800&q=80';
                            }}
                          />

                          {/* Badges on top */}
                          <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
                            {photo.category === 'bill' && (
                              <span className="px-2 py-0.5 rounded bg-[#1E5B70] text-white font-semibold text-[10px] flex items-center gap-1 font-mono uppercase tracking-wider">
                                Cuenta / Hóa Đơn
                              </span>
                            )}
                            {(photo.category === 'menu_board' || photo.isLegibleMenu) && photo.category !== 'bill' && (
                              <span className="px-2 py-0.5 rounded bg-[#0F6251] text-white font-semibold text-[10px] flex items-center gap-1 font-mono uppercase tracking-wider">
                                <Check className="w-3 h-3" />
                                Carta Bảng Giá
                              </span>
                            )}
                            {isLiveGooglePhoto && (
                              <span className="px-2 py-0.5 rounded bg-[#11221E]/90 text-[#7BE3C0] border border-[#5EEAD4]/40 font-semibold text-[10px] font-mono">
                                Google Maps
                              </span>
                            )}
                            {photo.isAiScanned && (
                              <span className="px-2 py-0.5 rounded bg-[#5EEAD4] text-[#11221E] font-bold text-[10px] font-mono">
                                OCR
                              </span>
                            )}
                          </div>

                          {/* Hover Zoom Hint Overlay */}
                          <div className="absolute inset-0 bg-[#0B1714]/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                            <div className="px-3 py-1.5 rounded-lg bg-[#11221E]/95 text-[#7BE3C0] font-semibold text-xs flex items-center gap-1.5 border border-[#5EEAD4]/40 shadow-lg">
                              <ZoomIn className="w-4 h-4" />
                              <span>Ampliar con lupa</span>
                            </div>
                          </div>
                        </div>

                        {/* Caption & Author Info */}
                        <div className="p-3 bg-[#11221E] border-t border-white/10 space-y-2">
                          <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                            {photo.caption}
                          </p>
                          <div className="flex items-center justify-between text-[11px] text-white/60">
                            <span className="truncate max-w-[140px]">
                              {photo.authorName ? `Foto: ${photo.authorName}` : 'Comensal verificado'}
                            </span>
                            {photo.relativeTime && (
                              <span className="shrink-0 text-white/45">{photo.relativeTime}</span>
                            )}
                          </div>
                          {photo.reviewSnippet && (
                            <p className="text-[11px] text-[#7BE3C0]/85 italic line-clamp-2">
                              "{photo.reviewSnippet}"
                            </p>
                          )}

                          {/* Extracted Legible Dishes from Photo */}
                          {hasExtractedDishes ? (
                            <div className="pt-2 border-t border-white/10 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#7BE3C0]">
                                <div className="flex items-center gap-1">
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Precios extraídos ({photo.extractedDishes!.length})</span>
                                </div>
                                <span className="text-[10px] text-white/50 font-normal">Pulsa para pedir</span>
                              </div>
                              <div className="space-y-1 max-h-36 overflow-y-auto no-scrollbar">
                                {photo.extractedDishes!.map((dish, dIdx) => (
                                  <div
                                    key={dIdx}
                                    className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-[#0D1A17] border border-white/10 text-[11px]"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-white truncate flex items-center gap-1">
                                        <span>{dish.nameVi}</span>
                                        <button
                                          type="button"
                                          onClick={() => speakVietnamese(dish.nameVi)}
                                          className="text-white/50 hover:text-[#7BE3C0] cursor-pointer"
                                          title={`Pronunciar ${dish.nameVi}`}
                                        >
                                          <Volume2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                      {dish.nameEs && (
                                        <div className="text-[10px] text-white/55 truncate">{dish.nameEs}</div>
                                      )}
                                    </div>
                                    <div className="text-right shrink-0 flex items-center gap-1">
                                      <span className="font-mono font-bold text-[#7BE3C0] tabular-nums">
                                        {(dish.priceVnd / 1000).toLocaleString('es-ES')}k ₫
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const matched = menuData.items.find((it) => it.nameVi.toLowerCase() === dish.nameVi.toLowerCase());
                                          if (matched) {
                                            updateQuantity(matched.id, 1);
                                          } else {
                                            setWaiterDish({
                                              id: `photo-dish-${dIdx}`,
                                              nameVi: dish.nameVi,
                                              nameEs: dish.nameEs || dish.nameVi,
                                              description: dish.notes || dish.nameEs || dish.nameVi,
                                              priceVnd: dish.priceVnd,
                                              category: 'Platos Principales',
                                            });
                                          }
                                        }}
                                        className="px-1.5 py-0.5 rounded bg-[#0F6251] hover:bg-[#137A65] text-white font-semibold text-[10px] cursor-pointer"
                                        title="Añadir al pedido o mostrar al camarero"
                                      >
                                        + Pedir
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="pt-2 border-t border-white/10">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleScanPhoto(photo);
                                }}
                                disabled={isScanning}
                                className="w-full py-1.5 px-2 rounded-lg bg-white/8 hover:bg-[#0F6251] text-[#7BE3C0] hover:text-white border border-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Sparkles className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                                <span>{isScanning ? 'Escaneando precios...' : 'Escanear precios (OCR)'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: RESEÑAS DE LA CARTA */}
          {activeTab === 'reviews' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-[#0D1A17] border border-white/10 rounded-xl flex items-center justify-between flex-wrap gap-2 text-xs text-white/80">
                <div className="flex items-center gap-2">
                  <span className="text-[#5EEAD4] font-bold text-sm tabular-nums">
                    ★ {(menuData.googleRating || restaurant.rating).toFixed(1)}
                  </span>
                  <span>
                    Basado en <strong>{(menuData.googleReviewsCount || restaurant.reviewsCount).toLocaleString('es-ES')}</strong> reseñas verificadas.
                  </span>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name} ${restaurant.address || restaurant.city || 'Vietnam'}`.trim())}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#7BE3C0] hover:text-white font-semibold underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ver todas las reseñas</span>
                </a>
              </div>

              {menuData.recentReviews && menuData.recentReviews.length > 0 ? (
                menuData.recentReviews.map((rev, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-[#162C27] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#0F6251] text-white font-bold text-xs flex items-center justify-center border border-[#5EEAD4]/30">
                          {rev.authorName.charAt(0).toUpperCase()}
                        </div>
                        <span className="font-semibold text-sm text-white">{rev.authorName}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[#5EEAD4] font-bold text-xs">
                          {'★'.repeat(Math.round(rev.rating || 5))}
                        </span>
                        <span className="text-[11px] text-white/50 ml-1">{rev.relativeTime}</span>
                      </div>
                    </div>
                    <p className="text-xs text-white/80 leading-relaxed">
                      "{rev.text}"
                    </p>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-white/60 bg-[#162C27] rounded-2xl border border-white/10">
                  <p className="text-xs">Cargando reseñas en vivo...</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CONSEJOS PARA PEDIR & TRUCOS */}
          {activeTab === 'tips' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#162C27] border border-[#5EEAD4]/25 space-y-3">
                <h3 className="font-semibold text-sm text-[#7BE3C0] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#5EEAD4]" />
                  Consejos locales para comer en {restaurant.name}
                </h3>
                <ul className="space-y-2.5 text-xs text-white/85">
                  {menuData.tipsForOrdering?.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-[#5EEAD4] font-bold shrink-0">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                  <li className="flex items-start gap-2">
                    <span className="text-[#5EEAD4] font-bold shrink-0">•</span>
                    <span>
                      <strong>Para pedir la cuenta:</strong> Llama amablemente al camarero diciendo <em className="text-[#7BE3C0] font-mono">"Em ơi, tính tiền!"</em> (Em oy, tin tien!).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[#5EEAD4] font-bold shrink-0">•</span>
                    <span>
                      <strong>Servilletas húmedas (Khăn lạnh):</strong> En muchos restaurantes tradicionales te pondrán una toallita envasada. Si la abres, suelen cobrar entre 2.000 ₫ y 5.000 ₫ (0,10 €) al final en la cuenta.
                    </span>
                  </li>
                </ul>
              </div>

              {/* Quick Vietnamese phrases for ordering */}
              <div className="p-4 rounded-2xl bg-[#162C27] border border-white/10 space-y-3">
                <h3 className="font-semibold text-sm text-white">
                  Frases exprés para pedir comida
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-[#0D1A17] border border-white/10">
                    <div className="font-bold text-[#7BE3C0]">Không cay, cảm ơn!</div>
                    <div className="text-white/60 text-[11px] mt-0.5">Khom kai, cam on! (¡Sin picante, gracias!)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D1A17] border border-white/10">
                    <div className="font-bold text-[#7BE3C0]">Cho tôi một phần này</div>
                    <div className="text-white/60 text-[11px] mt-0.5">Cho toy mot fan nay (Póngame una ración de esto)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D1A17] border border-white/10">
                    <div className="font-bold text-[#7BE3C0]">Cho tôi thêm nước đá</div>
                    <div className="text-white/60 text-[11px] mt-0.5">Cho toy them noo-ok da (Póngame más hielo)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D1A17] border border-white/10">
                    <div className="font-bold text-[#7BE3C0]">Có thanh toán thẻ không?</div>
                    <div className="text-white/60 text-[11px] mt-0.5">Co tan toan te khom? (¿Aceptan pago con tarjeta?)</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Order Bar / Bottom Action */}
        {orderSummary.totalItems > 0 && (
          <div className="p-3.5 sm:p-4 bg-[#0D1A17] border-t border-[#5EEAD4]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#0F6251] text-white border border-[#5EEAD4]/40 flex items-center justify-center font-bold text-sm shrink-0">
                {orderSummary.totalItems}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-white/65 font-medium">Total estimado:</span>
                  <span className="text-base font-bold text-[#7BE3C0] font-mono tabular-nums">
                    {(orderSummary.totalVnd / 1000).toLocaleString('es-ES')}k ₫
                  </span>
                  <span className="text-xs text-white/80 font-semibold tabular-nums">
                    ({formatVndToEur(orderSummary.totalVnd)})
                  </span>
                </div>
                <div className="text-[11px] text-white/60">
                  {orderSummary.billSuggestion}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={copyOrderTextToClipboard}
                className="px-3.5 py-2 rounded-xl bg-[#0F6251] hover:bg-[#137A65] text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 border border-[#5EEAD4]/30"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedNotification || 'Copiar pedido'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOrderQuantities({})}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/75 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                title="Limpiar pedido"
              >
                Limpiar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* FULLSCREEN PHOTO LIGHTBOX WITH ZOOM & PAN */}
      {selectedPhotoIndex !== null && menuData.photos[selectedPhotoIndex] && (
        <div
          className="fixed inset-0 z-[110] bg-[#0B1714]/95 backdrop-blur-lg flex flex-col justify-between p-2 sm:p-4 select-none animate-fade-in"
          onClick={() => {
            setSelectedPhotoIndex(null);
            setZoomLevel(1);
            setPanPosition({ x: 0, y: 0 });
          }}
        >
          {/* Lightbox Top Bar */}
          <div
            className="flex items-center justify-between gap-2 px-3 py-2 bg-[#11221E]/95 rounded-xl border border-white/15 z-10 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0 pr-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#0F6251] text-[#7BE3C0] font-bold text-[11px] tabular-nums">
                  {selectedPhotoIndex + 1} / {menuData.photos.length}
                </span>
                <span className="text-xs text-white font-semibold truncate">
                  {menuData.photos[selectedPhotoIndex].caption}
                </span>
              </div>
              <p className="text-[11px] text-white/60 truncate mt-0.5">
                {menuData.photos[selectedPhotoIndex].authorName || 'Reseña de Google Maps'} · {menuData.photos[selectedPhotoIndex].relativeTime || 'Reciente'}
              </p>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setHighContrastMode((m) => !m)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
                  highContrastMode
                    ? 'bg-[#0F6251] text-white border border-[#5EEAD4]/40'
                    : 'bg-white/10 hover:bg-white/20 text-white/80'
                }`}
                title="Modo Lupa de Alto Contraste"
              >
                <span>{highContrastMode ? 'Lupa ON' : 'Lupa'}</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(3.5, z + 0.5))}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Acercar"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomLevel((z) => Math.max(1, z - 0.5));
                  if (zoomLevel <= 1.5) setPanPosition({ x: 0, y: 0 });
                }}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Alejar"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomLevel(1);
                  setPanPosition({ x: 0, y: 0 });
                }}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Restablecer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedPhotoIndex(null);
                  setZoomLevel(1);
                  setPanPosition({ x: 0, y: 0 });
                }}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#C2272D] text-white transition-colors cursor-pointer ml-1 flex items-center justify-center"
                title="Cerrar visor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Lightbox Center Image with Drag & Zoom */}
          <div
            className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden my-2 cursor-grab active:cursor-grabbing"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => {
              if (zoomLevel > 1) {
                setIsDragging(true);
                dragStartRef.current = { x: e.clientX - panPosition.x, y: e.clientY - panPosition.y };
              }
            }}
            onMouseMove={(e) => {
              if (isDragging && zoomLevel > 1) {
                setPanPosition({
                  x: e.clientX - dragStartRef.current.x,
                  y: e.clientY - dragStartRef.current.y,
                });
              }
            }}
            onMouseUp={() => setIsDragging(false)}
            onMouseLeave={() => setIsDragging(false)}
            onTouchStart={(e) => {
              if (zoomLevel > 1 && e.touches[0]) {
                setIsDragging(true);
                dragStartRef.current = {
                  x: e.touches[0].clientX - panPosition.x,
                  y: e.touches[0].clientY - panPosition.y,
                };
              }
            }}
            onTouchMove={(e) => {
              if (isDragging && zoomLevel > 1 && e.touches[0]) {
                setPanPosition({
                  x: e.touches[0].clientX - dragStartRef.current.x,
                  y: e.touches[0].clientY - dragStartRef.current.y,
                });
              }
            }}
            onTouchEnd={() => setIsDragging(false)}
          >
            <img
              src={menuData.photos[selectedPhotoIndex].url}
              alt={menuData.photos[selectedPhotoIndex].caption}
              className="max-h-[78dvh] max-w-[92vw] object-contain rounded-lg shadow-2xl transition-transform duration-150 ease-out"
              style={{
                transform: `scale(${zoomLevel}) translate(${panPosition.x / zoomLevel}px, ${panPosition.y / zoomLevel}px)`,
                filter: highContrastMode ? 'contrast(1.45) brightness(1.15) saturate(1.1)' : 'none',
              }}
              draggable={false}
            />

            {/* Left Nav Button */}
            {menuData.photos.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex((prev) =>
                    prev !== null && prev > 0 ? prev - 1 : menuData.photos.length - 1
                  );
                  setZoomLevel(1);
                  setPanPosition({ x: 0, y: 0 });
                }}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#11221E]/85 hover:bg-[#0F6251] text-white transition-colors cursor-pointer border border-white/20 flex items-center justify-center shadow-xl"
                aria-label="Foto anterior"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* Right Nav Button */}
            {menuData.photos.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex((prev) =>
                    prev !== null && prev < menuData.photos.length - 1 ? prev + 1 : 0
                  );
                  setZoomLevel(1);
                  setPanPosition({ x: 0, y: 0 });
                }}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#11221E]/85 hover:bg-[#0F6251] text-white transition-colors cursor-pointer border border-white/20 flex items-center justify-center shadow-xl"
                aria-label="Foto siguiente"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Lightbox Bottom Info Bar */}
          <div
            className="px-4 py-2.5 bg-[#11221E]/95 rounded-xl border border-white/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-white/80 z-10 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <span>
                Zoom: <strong className="text-[#7BE3C0] tabular-nums">{Math.round(zoomLevel * 100)}%</strong>
                {zoomLevel > 1 && ' (Arrastra para mover)'}
              </span>
              {selectedPhotoIndex !== null && menuData.photos[selectedPhotoIndex]?.extractedDishes && (
                <span className="text-[#7BE3C0] font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Precios transcritos legibles
                </span>
              )}
              {selectedPhotoIndex !== null && !menuData.photos[selectedPhotoIndex]?.extractedDishes && (
                <button
                  type="button"
                  onClick={() => handleScanPhoto(menuData.photos[selectedPhotoIndex])}
                  disabled={isScanningPhotoId === menuData.photos[selectedPhotoIndex].id}
                  className="px-2.5 py-1 rounded-lg bg-[#0F6251] hover:bg-[#137A65] text-white font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isScanningPhotoId === menuData.photos[selectedPhotoIndex].id ? 'animate-spin' : ''}`} />
                  <span>{isScanningPhotoId === menuData.photos[selectedPhotoIndex].id ? 'Escaneando...' : 'Escanear precios (OCR)'}</span>
                </button>
              )}
            </div>

            {selectedPhotoIndex !== null && menuData.photos[selectedPhotoIndex]?.extractedDishes && (
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full no-scrollbar">
                {menuData.photos[selectedPhotoIndex].extractedDishes!.map((dish, dIdx) => (
                  <button
                    key={dIdx}
                    type="button"
                    onClick={() => setWaiterDish({
                      id: `lightbox-dish-${dIdx}`,
                      nameVi: dish.nameVi,
                      nameEs: dish.nameEs || dish.nameVi,
                      description: dish.notes || dish.nameEs || dish.nameVi,
                      priceVnd: dish.priceVnd,
                      category: 'Platos Principales',
                    })}
                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-[#0F6251] text-white border border-white/15 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1"
                  >
                    <span>{dish.nameVi}</span>
                    <span className="font-mono text-[#7BE3C0] font-bold">
                      {(dish.priceVnd / 1000).toLocaleString('es-ES')}k
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* UPLOAD / PASTE MENU PHOTO MODAL */}
      {showUploadModal && (
        <div
          className="fixed inset-0 z-[120] bg-[#0B1714]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-overlay"
          onClick={() => setShowUploadModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[88dvh] flex flex-col bg-[#11221E] border border-white/15 rounded-[22px] shadow-2xl overflow-hidden text-white animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <h3 className="font-serif font-bold text-base text-white">
                Analizar foto de carta o recibo
              </h3>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              <p className="text-xs text-white/75 leading-relaxed">
                Sube una foto de la carta o pega el enlace de una foto de Google Maps para extraer los platos y precios automáticamente.
              </p>

              <div className="p-3.5 bg-[#0D1A17] rounded-xl border border-white/10 space-y-2">
                <label className="text-[11px] font-semibold text-[#7BE3C0] block">
                  Opción 1: Subir imagen de galería o cámara
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const base64 = ev.target?.result as string;
                        if (base64) {
                          handleAnalyzeCustomPhoto(base64);
                        }
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  className="w-full text-xs text-white/75 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0F6251] file:text-white hover:file:bg-[#137A65] cursor-pointer"
                />
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-white/10"></div>
                <span className="shrink mx-2 text-[10px] text-white/45 uppercase font-mono">o también</span>
                <div className="flex-grow border-t border-white/10"></div>
              </div>

              <div className="p-3.5 bg-[#0D1A17] rounded-xl border border-white/10 space-y-2">
                <label className="text-[11px] font-semibold text-[#7BE3C0] block">
                  Opción 2: Pegar enlace URL de una foto
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://...foto-menu.jpg"
                    value={customPhotoInput}
                    onChange={(e) => setCustomPhotoInput(e.target.value)}
                    className="flex-1 bg-[#162C27] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#5EEAD4]"
                  />
                  <button
                    type="button"
                    onClick={() => handleAnalyzeCustomPhoto(customPhotoInput)}
                    disabled={!customPhotoInput.trim() || isScanningPhotoId === 'custom-upload'}
                    className="px-3.5 py-2 rounded-xl bg-[#0F6251] hover:bg-[#137A65] text-white font-semibold text-xs cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
                  >
                    {isScanningPhotoId === 'custom-upload' ? 'Escaneando...' : 'Escanear'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* "SHOW TO WAITER" LARGE SCREEN MODAL */}
      {waiterDish && (
        <div
          className="fixed inset-0 z-[120] bg-[#0B1714]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-overlay"
          onClick={() => setWaiterDish(null)}
        >
          <div
            className="bg-[#11221E] w-full max-w-lg max-h-[88dvh] flex flex-col border border-[#7BE3C0]/40 rounded-[22px] shadow-2xl overflow-hidden text-center animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-white/10 shrink-0">
              <span className="px-2.5 py-1 rounded-lg bg-[#0F6251] text-[#7BE3C0] font-semibold text-xs uppercase tracking-wider">
                Mostrar al camarero
              </span>
              <button
                type="button"
                onClick={() => setWaiterDish(null)}
                className="w-9 h-9 rounded-full text-white/80 hover:text-white bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Cerrar tarjeta"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
              <p className="text-xs text-white/65">
                Enseña esta pantalla al camarero o cocinero del local:
              </p>

              <div className="p-5 rounded-2xl bg-[#0D1A17] border border-[#5EEAD4]/35 space-y-2">
                <div className="text-xl sm:text-2xl font-bold text-[#7BE3C0] leading-tight">
                  LÀM ƠN CHO TÔI:
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-white tracking-wide">
                  {waiterDish.nameVi}
                </div>
                <div className="text-sm font-semibold text-white/75 font-mono pt-1 tabular-nums">
                  {(waiterDish.priceVnd / 1000).toLocaleString('es-ES')}k ₫ ({formatVndToEur(waiterDish.priceVnd)})
                </div>
              </div>

              <p className="text-xs text-white/70 italic">
                En español: "{waiterDish.nameEs}"
              </p>

              <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => speakVietnamese(waiterDish.nameVi)}
                  className="px-4 py-2.5 rounded-full bg-[#0F6251] hover:bg-[#137A65] text-white font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer border border-[#5EEAD4]/35"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Reproducir audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateQuantity(waiterDish.id, 1);
                    setWaiterDish(null);
                  }}
                  className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-white/15"
                >
                  <Plus className="w-4 h-4" />
                  <span>Añadir al pedido</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
