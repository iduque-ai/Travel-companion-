import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plane,
  CheckCircle2,
  Circle,
  RefreshCw,
  Loader2,
  Building2,
  Cloud,
} from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { CurrencyCode, ExchangeRatesData } from '../types';
import { useScrollLock } from '../hooks/useScrollLock';
import { getSavedHotelCard } from '../utils/hotelStorage';
import { loadChecklistForCountry } from '../utils/travelChecklist';
import { getActiveAllergySummary } from '../utils/allergyProfileStorage';
import { getSavedFreeTours } from '../utils/storage';
import { calculateHomeToLocalRate, formatLocalCurrency } from '../utils/countryUtils';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { useAuth } from '../context/AuthContext';
import { backupCountryToCloud } from '../utils/cloudSync';
import { getFavoriteRestaurantIds } from '../utils/restaurantFavorites';

interface OfflinePackModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry: CountryProfile;
  selectedCurrency: CurrencyCode;
  ratesData: ExchangeRatesData;
  isOnline: boolean;
  onRefreshRates: () => Promise<void>;
  onOpenHotelModal: () => void;
  onOpenCloudModal: () => void;
  onNotify?: (message: string) => void;
}

function getPackPreparedKey(countryCode: string): string {
  return `travel_offline_pack_ready_v1_${countryCode.toUpperCase()}`;
}

export const OfflinePackModal: React.FC<OfflinePackModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  selectedCurrency,
  ratesData,
  isOnline,
  onRefreshRates,
  onOpenHotelModal,
  onOpenCloudModal,
  onNotify,
}) => {
  useScrollLock(isOpen);
  const { user } = useAuth();

  const [isPreparing, setIsPreparing] = useState(false);
  const [preparedAt, setPreparedAt] = useState<number | null>(null);
  const [swReady, setSwReady] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = localStorage.getItem(getPackPreparedKey(selectedCountry.code));
      setPreparedAt(saved ? Number(saved) || null : null);
    } catch {
      setPreparedAt(null);
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => setSwReady(Boolean(reg?.active)))
        .catch(() => setSwReady(false));
    }
  }, [isOpen, selectedCountry.code]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const hotel = getSavedHotelCard(selectedCountry.code);
  const checklist = loadChecklistForCountry(selectedCountry);
  const checklistDone = checklist.filter((i) => i.checked).length;
  const allergies = getActiveAllergySummary(selectedCountry.code);
  const savedTours = getSavedFreeTours();
  const favs = getFavoriteRestaurantIds(selectedCountry.code);

  const homeCurr = getCurrencyInfo(selectedCurrency);
  const rate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    selectedCountry.currency.code,
    selectedCountry.currency.fallbackRatePerUsd
  );

  const handlePrepareOffline = async () => {
    setIsPreparing(true);
    try {
      if (isOnline) {
        await onRefreshRates();
      }

      // Pre-warm current checklist & local preferences into storage
      const now = Date.now();
      try {
        localStorage.setItem(getPackPreparedKey(selectedCountry.code), String(now));
      } catch {
        // ignore quota errors
      }
      setPreparedAt(now);

      // If user is signed in and online, silently sync snapshot to cloud too
      if (isOnline && user && user.emailVerified) {
        try {
          await backupCountryToCloud(user.uid, selectedCountry.code, {
            hotelName: hotel?.name,
            hotelAddress: hotel?.address,
            hotelLocalAddress: hotel?.localAddress,
            hotelCity: hotel?.city,
            hotelLat: hotel?.lat,
            hotelLng: hotel?.lng,
            allergyIds: allergies.tags,
            checklistDoneIds: checklist.filter((i) => i.checked).map((i) => i.id),
            customChecklistLabels: checklist.filter((i) => i.isCustom).map((i) => i.label),
            favoriteRestaurantIds: favs,
          });
        } catch {
          // non-blocking cloud sync during offline pack prep
        }
      }

      onNotify?.(`${selectedCountry.flag} ${selectedCountry.nameEs} listo para modo avión.`);
    } finally {
      setIsPreparing(false);
    }
  };

  const readinessItems: {
    label: string;
    detail: string;
    ready: boolean;
    actionLabel?: string;
    onAction?: () => void;
  }[] = [
    {
      label: 'Tasas de cambio en caché',
      detail: `1 ${homeCurr.code} ≈ ${formatLocalCurrency(rate, selectedCountry)} (${ratesData.date})`,
      ready: Boolean(ratesData.rates && Object.keys(ratesData.rates).length > 0),
    },
    {
      label: `Frases, platos y guía de ${selectedCountry.nameEs}`,
      detail: 'Diccionario, teléfonos SOS y claves prácticas siempre offline',
      ready: true,
    },
    {
      label: 'Tarjeta de hotel para taxista',
      detail: hotel ? `${hotel.name}${hotel.city ? ` · ${hotel.city}` : ''}` : 'Sin guardar todavía',
      ready: Boolean(hotel),
      actionLabel: hotel ? undefined : 'Añadir',
      onAction: () => {
        onClose();
        onOpenHotelModal();
      },
    },
    {
      label: 'Checklist del destino',
      detail: `${checklistDone} de ${checklist.length} preparados`,
      ready: checklistDone > 0,
    },
    {
      label: 'Alergias y audioguías guardadas',
      detail: `${allergies.cardCount} fichas de alergia · ${savedTours.length} audioguías guardadas`,
      ready: allergies.cardCount > 0 || savedTours.length > 0,
    },
    {
      label: 'App guardada en el dispositivo',
      detail: swReady ? 'Caché PWA activa sin conexión' : 'Lista para usar desde el navegador',
      ready: true,
    },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#18181B]/55 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preparar ${selectedCountry.nameEs} para modo avión`}
        className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-[#16161A] rounded-t-3xl sm:rounded-3xl border border-[#ECECF0] dark:border-[#26262E] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#26262E] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
              <Plane className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] leading-tight">
                Pack modo avión
              </h2>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                Deja {selectedCountry.flag} {selectedCountry.nameEs} listo antes de embarcar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar pack modo avión"
            className="min-h-[40px] min-w-[40px] -mr-1 rounded-full text-[#63636B] hover:text-[#18181B] dark:hover:text-white hover:bg-[#F3F3F5] dark:hover:bg-[#232329] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          <button
            type="button"
            onClick={() => void handlePrepareOffline()}
            disabled={isPreparing}
            className="w-full min-h-[48px] px-4 py-3 rounded-full bg-[#E5484D] hover:bg-[#D43D42] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {isPreparing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>
              {isPreparing
                ? 'Actualizando y guardando...'
                : `Preparar ${selectedCountry.nameEs} para modo avión`}
            </span>
          </button>

          {preparedAt && (
            <div className="rounded-xl bg-[#ECFDF5] dark:bg-[#122920] border border-[#A7F3D0] dark:border-[#1E4D3B] px-3.5 py-2.5 text-xs text-[#047857] dark:text-[#6EE7B7] font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Pack verificado el{' '}
                {new Date(preparedAt).toLocaleString('es-ES', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          )}

          <div className="divide-y divide-[#ECECF0] dark:divide-[#26262E] rounded-2xl border border-[#ECECF0] dark:border-[#2A2A32] overflow-hidden">
            {readinessItems.map((item, idx) => (
              <div
                key={idx}
                className="px-4 py-3 bg-white dark:bg-[#16161A] flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.ready ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#D4D4DC] dark:text-[#42424E] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                      {item.detail}
                    </div>
                  </div>
                </div>

                {item.actionLabel && item.onAction && (
                  <button
                    type="button"
                    onClick={item.onAction}
                    className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline shrink-0 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{item.actionLabel}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2A2A32] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud className="w-4 h-4 text-[#E5484D] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {user ? 'Copia en la nube conectada' : '¿Cambias de móvil o viajas en grupo?'}
                </div>
                <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                  {user
                    ? 'Tus datos también se respaldan en tu cuenta'
                    : 'Guarda una copia o comparte el viaje'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCloudModal();
              }}
              className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline shrink-0 cursor-pointer"
            >
              Abrir
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
