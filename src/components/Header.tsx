import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  RefreshCw,
  SlidersHorizontal,
  X,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  Wifi,
  WifiOff,
  Menu,
  Sun,
  Moon,
  Monitor,
  Building2,
  Maximize2,
  Globe2,
} from 'lucide-react';
import { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';
import { BigScreenPayload } from './BigScreenCardModal';
import { CountryProfile } from '../data/countries';
import { calculateHomeToLocalRate } from '../utils/countryUtils';
import {
  HotelCardData,
  getSavedHotelCard,
  subscribeHotelCard,
  buildHotelBigScreenPayload,
} from '../utils/hotelStorage';
import { ExchangeRatesData, ActiveTabType, CurrencyCode } from '../types';
import { CURRENCIES, getCurrencyInfo } from '../utils/currencyUtils';
import {
  PermissionStatusType,
  subscribePermissions,
  queryBrowserPermissions,
} from '../utils/permissions';
import {
  SpeechSettings,
  getSavedSpeechSettings,
  subscribeSpeechSettings,
} from '../utils/speechSynthesis';
import { useScrollLock } from '../hooks/useScrollLock';
import { CustomRateModal } from './CustomRateModal';

interface HeaderProps {
  activeTab: ActiveTabType;
  setActiveTab: (tab: ActiveTabType) => void;
  ratesData: ExchangeRatesData;
  isOnline: boolean;
  isRefreshing: boolean;
  onRefreshRates: () => void;
  onSaveCustomRates?: (newRates: ExchangeRatesData) => void;
  onOpenConversationMode?: () => void;
  onToggleOnlineMode?: () => void;
  onOpenPermissionsModal?: () => void;
  onOpenEmergencyModal?: () => void;
  onOpenVoiceSettings?: () => void;
  destinationTime?: string;
  spainTime?: string;
  selectedCurrency: CurrencyCode;
  onSelectCurrency: (currency: CurrencyCode) => void;
  selectedCountry: CountryProfile;
  onOpenCountryModal: () => void;
  themeMode: ThemeMode;
  isDark: boolean;
  onSetThemeMode: (mode: ThemeMode) => void;
  onToggleDarkMode: () => void;
  onOpenHotelModal?: () => void;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
}

const NAV_ITEMS: {
  id: ActiveTabType;
  shortLabel: string;
}[] = [
  { id: 'converter', shortLabel: 'Divisas' },
  { id: 'translator', shortLabel: 'Traductor' },
  { id: 'restaurants', shortLabel: 'Comer' },
  { id: 'trip', shortLabel: 'Mi viaje' },
  { id: 'freetour', shortLabel: 'Audioguía' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  ratesData,
  isOnline,
  isRefreshing,
  onRefreshRates,
  onSaveCustomRates,
  onToggleOnlineMode,
  onOpenPermissionsModal,
  onOpenEmergencyModal,
  onOpenVoiceSettings,
  destinationTime,
  spainTime,
  selectedCurrency,
  onSelectCurrency,
  selectedCountry,
  onOpenCountryModal,
  themeMode,
  isDark,
  onSetThemeMode,
  onToggleDarkMode,
  onOpenHotelModal,
  onOpenBigScreen,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCustomRateModalOpen, setIsCustomRateModalOpen] = useState(false);
  const [savedHotel, setSavedHotel] = useState<HotelCardData | null>(() =>
    getSavedHotelCard(selectedCountry.code)
  );
  useScrollLock(isDrawerOpen);
  const [geoStatus, setGeoStatus] = useState<PermissionStatusType>('unknown');
  const [micStatus, setMicStatus] = useState<PermissionStatusType>('unknown');
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>(() =>
    getSavedSpeechSettings()
  );

  useEffect(() => {
    setSavedHotel(getSavedHotelCard(selectedCountry.code));
    return subscribeHotelCard((h) => setSavedHotel(h), selectedCountry.code);
  }, [selectedCountry.code]);

  useEffect(() => {
    return subscribeSpeechSettings((s) => setSpeechSettings(s));
  }, []);

  useEffect(() => {
    const unsub = subscribePermissions((state) => {
      setGeoStatus(state.geolocation);
      setMicStatus(state.microphone);
    });
    return unsub;
  }, []);

  useEffect(() => {
    queryBrowserPermissions();
    if (isDrawerOpen) {
      queryBrowserPermissions();
    }
  }, [isDrawerOpen]);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  const currInfo = getCurrencyInfo(selectedCurrency);
  const localCurrency = selectedCountry.currency;
  const selectedToLocal = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    localCurrency.code,
    localCurrency.fallbackRatePerUsd
  );
  const secondaryRefCode = selectedCurrency !== 'USD' ? 'USD' : 'EUR';
  const secondaryToLocal = calculateHomeToLocalRate(
    ratesData.rates,
    secondaryRefCode,
    localCurrency.code,
    localCurrency.fallbackRatePerUsd
  );

  const formatRatePreview = (rate: number) => {
    if (rate >= 50) return `${Math.round(rate).toLocaleString('es-ES')} ${localCurrency.symbol}`;
    return `${rate.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${localCurrency.symbol}`;
  };

  const activeNavLabel =
    NAV_ITEMS.find(
      (item) =>
        item.id === activeTab ||
        (item.id === 'trip' && (activeTab === 'itinerary' || activeTab === 'maps'))
    )?.shortLabel || selectedCountry.nameEs;

  return (
    <>
      <header className="bg-[#F6F7F4]/92 dark:bg-[#091411]/92 text-[#10231F] dark:text-[#ECF4F1] border-b border-[#DFE5E1] dark:border-[#223933] sticky top-0 z-40 backdrop-blur-md transition-colors">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Desktop 3-Zone Top Bar */}
          <div className="hidden md:flex items-center justify-between gap-6 h-16">
            {/* Zone 1: Single-line Destination Country Switcher */}
            <button
              id="btn-open-country-selector"
              type="button"
              onClick={onOpenCountryModal}
              aria-label={`País actual: ${selectedCountry.nameEs}. Pulsar para cambiar país`}
              className="group min-h-[40px] pl-2.5 pr-3 py-1.5 rounded-xl bg-white dark:bg-[#10201C] hover:bg-[#E9F3EF] dark:hover:bg-[#17302A] border border-[#DFE5E1] dark:border-[#223933] hover:border-[#0E5E4D]/50 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(16,35,31,0.04)]"
            >
              <span className="text-lg leading-none select-none" aria-hidden="true">
                {selectedCountry.flag}
              </span>
              <span className="font-serif font-extrabold text-[17px] tracking-[-0.025em] text-[#10231F] dark:text-[#ECF4F1] group-hover:text-[#0E5E4D] dark:group-hover:text-[#5CE1B8] leading-none">
                {selectedCountry.nameEs}
              </span>
              <ChevronDown className="w-4 h-4 text-[#4C615B] dark:text-[#9BB2AA] group-hover:text-[#0E5E4D] dark:group-hover:text-[#5CE1B8] shrink-0" />
            </button>

            {/* Zone 2: 5 Clean Single-Line Nav Links */}
            <nav className="flex items-center h-full gap-1.5" aria-label="Secciones principales">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  activeTab === item.id ||
                  (item.id === 'trip' && (activeTab === 'itinerary' || activeTab === 'maps'));
                return (
                  <button
                    key={item.id}
                    id={`tab-${item.id}`}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative h-full px-3.5 text-sm transition-colors cursor-pointer flex items-center whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'font-semibold text-[#10231F] dark:text-[#ECF4F1]'
                        : 'font-medium text-[#4C615B] dark:text-[#9BB2AA] hover:text-[#10231F] dark:hover:text-[#ECF4F1]'
                    }`}
                  >
                    <span>{item.shortLabel}</span>
                    {isActive && (
                      <span
                        className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-t-full bg-[#0E5E4D] dark:bg-[#5CE1B8]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Quick Night Mode + PWA Install + Settings */}
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
                title={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#10201C] hover:bg-[#E9F3EF] dark:hover:bg-[#17302A] text-[#10231F] dark:text-[#E9C985] border border-[#DFE5E1] dark:border-[#223933] transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-[#4C615B]" />}
              </button>
              <button
                id="btn-open-desktop-drawer"
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                aria-label="Abrir ajustes y emergencias"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white dark:bg-[#10201C] hover:bg-[#E9F3EF] dark:hover:bg-[#17302A] text-[#10231F] dark:text-[#ECF4F1] border border-[#DFE5E1] dark:border-[#223933] hover:border-[#0E5E4D]/40 shadow-[0_1px_2px_rgba(16,35,31,0.04)] transition-colors cursor-pointer inline-flex items-center gap-2 text-[13px] font-semibold whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#0E5E4D] dark:text-[#5CE1B8]" />
                <span>Ajustes</span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Top App Bar (54px) */}
          <div className="md:hidden h-[54px] flex items-center justify-between gap-2">
            <button
              id="btn-open-country-selector-mobile"
              type="button"
              onClick={onOpenCountryModal}
              aria-label={`Cambiar país (${selectedCountry.nameEs})`}
              className="min-h-[38px] max-w-[54vw] pl-2 pr-2.5 py-1 rounded-xl bg-white dark:bg-[#10201C] border border-[#DFE5E1] dark:border-[#223933] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span className="text-base leading-none shrink-0" aria-hidden="true">
                {selectedCountry.flag}
              </span>
              <span className="font-serif font-extrabold text-[15px] tracking-[-0.02em] text-[#10231F] dark:text-[#ECF4F1] truncate">
                {selectedCountry.nameEs}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#4C615B] dark:text-[#9BB2AA] shrink-0" />
            </button>

            <span className="text-[13px] font-semibold text-[#4C615B] dark:text-[#9BB2AA] truncate">
              {activeNavLabel}
            </span>

            <div className="flex items-center shrink-0 -mr-2">
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#4C615B] dark:text-[#E9C985] hover:text-[#0E5E4D] transition-colors cursor-pointer shrink-0"
                aria-label={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
                title={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
              >
                {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
              </button>
              <button
                id="btn-open-mobile-drawer"
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#10231F] dark:text-[#ECF4F1] hover:text-[#0E5E4D] transition-colors cursor-pointer shrink-0"
                aria-label="Abrir ajustes y emergencias"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Portalized Slide-Out Settings & Utility Drawer */}
      {isDrawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex justify-end">
            <div
              className="fixed inset-0 bg-[#0B1714]/55 backdrop-blur-xs animate-fade-overlay"
              onClick={() => setIsDrawerOpen(false)}
              aria-hidden="true"
            />

            <aside
              id="lateral-drawer"
              className="relative w-80 max-w-[88vw] bg-white border-l border-[#D7DFDA] text-[#11221E] flex flex-col h-[100dvh] shadow-2xl z-10 animate-slide-drawer overflow-hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Ajustes de viaje"
            >
              {/* Drawer Header */}
              <div className="bg-[#11221E] px-5 py-4 flex items-center justify-between gap-3 shrink-0 text-white">
                <div>
                  <h3 className="font-serif font-bold text-lg text-white leading-tight">
                    Ajustes de viaje
                  </h3>
                  <p className="text-xs text-[#CBE4DB]/80 mt-0.5">
                    Destino, divisa, voz y emergencias
                  </p>
                </div>

                <button
                  id="btn-close-drawer"
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                  aria-label="Cerrar ajustes"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#E3E8E5] dark:divide-[#223933]">
                {/* Destination Country Switcher Row */}
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenCountryModal();
                  }}
                  className="w-full min-h-[60px] px-5 py-4 text-left hover:bg-[#F4F6F3] dark:hover:bg-[#162924] transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#E9F3EF] dark:bg-[#142D26] flex items-center justify-center text-lg shrink-0">
                      {selectedCountry.flag}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#10231F] dark:text-[#ECF4F1] truncate">
                        Destino: {selectedCountry.nameEs}
                      </div>
                      <div className="text-[11px] text-[#4C615B] dark:text-[#9BB2AA] truncate">
                        {localCurrency.code} ({localCurrency.symbol}) · {selectedCountry.language.nameEs}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E5E4D] dark:text-[#5CE1B8] whitespace-nowrap shrink-0">
                    <Globe2 className="w-3.5 h-3.5" />
                    <span>Cambiar</span>
                  </span>
                </button>

                {/* PWA Install Prompt */}
                <PWAInstallButton
                  variant="drawer"
                  onAfterAction={() => setIsDrawerOpen(false)}
                />

                {/* Night Mode / Theme Selector */}
                <div className="px-5 py-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#4E635D] dark:text-[#9BB2AA]">
                      Apariencia
                    </span>
                    <span className="text-xs font-medium text-[#0E5E4D] dark:text-[#5CE1B8]">
                      {themeMode === 'dark' ? 'Noche' : themeMode === 'auto' ? 'Auto' : 'Día'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-[#E9ECE8] dark:bg-[#162924] p-1 rounded-xl">
                    {[
                      { id: 'light' as ThemeMode, label: 'Día', Icon: Sun },
                      { id: 'dark' as ThemeMode, label: 'Noche', Icon: Moon },
                      { id: 'auto' as ThemeMode, label: 'Auto', Icon: Monitor },
                    ].map(({ id, label, Icon }) => {
                      const active = themeMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSetThemeMode(id)}
                          className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-[#0E5E4D] text-[#10231F] dark:text-white shadow-2xs'
                              : 'text-[#4C615B] dark:text-[#9BB2AA] hover:text-[#10231F] dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Emergency 24h Shortcut */}
                {onOpenEmergencyModal && (
                  <div className="p-4 bg-[#FDF2F2]/70 dark:bg-[#241215]">
                    <button
                      id="btn-open-emergency-drawer"
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        onOpenEmergencyModal();
                      }}
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-white dark:bg-[#1A1012] hover:bg-[#FDF2F2] dark:hover:bg-[#2B1417] border border-[#F5C6C8] dark:border-[#5B2328] text-[#C2272D] dark:text-[#FCA5A5] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[#FDF2F2] dark:bg-[#3A181D] border border-[#F5C6C8] dark:border-[#5B2328] flex items-center justify-center shrink-0">
                          <ShieldAlert className="w-4 h-4 text-[#C2272D] dark:text-[#FCA5A5]" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#991B1B] dark:text-[#FECACA]">
                            Emergencias en {selectedCountry.nameEs}
                          </div>
                          <div className="text-[11px] text-[#7F1D1D]/80 dark:text-[#FCA5A5]/80 truncate">
                            Ambulancia {selectedCountry.emergency.ambulance} · Policía {selectedCountry.emergency.police}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#C2272D] dark:text-[#FCA5A5] shrink-0" />
                    </button>
                  </div>
                )}

                {/* Take Me to My Hotel Taxi Shortcut */}
                {onOpenHotelModal && (
                  <div className="px-5 py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#4E635D] dark:text-[#9BB2AA]">
                        Llévame a mi hotel ({selectedCountry.language.rideAppName})
                      </span>
                      {savedHotel && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsDrawerOpen(false);
                            onOpenHotelModal();
                          }}
                          className="text-xs font-semibold text-[#0E5E4D] dark:text-[#5CE1B8] hover:underline cursor-pointer"
                        >
                          Editar
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        if (savedHotel && onOpenBigScreen) {
                          onOpenBigScreen(buildHotelBigScreenPayload(savedHotel, selectedCountry));
                        } else {
                          onOpenHotelModal();
                        }
                      }}
                      className="w-full min-h-[50px] px-3.5 py-2.5 rounded-xl bg-[#F4F6F3] dark:bg-[#162924] hover:bg-[#E9F3EF] dark:hover:bg-[#1C352E] border border-[#D7DFDA] dark:border-[#223933] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[#E9F3EF] dark:bg-[#0E5E4D]/35 text-[#0E5E4D] dark:text-[#5CE1B8] flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#10231F] dark:text-[#ECF4F1] truncate">
                            {savedHotel ? savedHotel.name : 'Guardar dirección de mi hotel'}
                          </div>
                          <div className="text-[11px] text-[#4C615B] dark:text-[#9BB2AA] truncate">
                            {savedHotel
                              ? `${savedHotel.address}${savedHotel.city ? `, ${savedHotel.city}` : ''}`
                              : `Para enseñársela en grande en ${selectedCountry.nameEs}`}
                          </div>
                        </div>
                      </div>
                      {savedHotel ? (
                        <Maximize2 className="w-4 h-4 text-[#0E5E4D] dark:text-[#5CE1B8] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#4E635D] shrink-0" />
                      )}
                    </button>
                  </div>
                )}

                {/* Connection Mode Toggle */}
                {onToggleOnlineMode && (
                  <button
                    type="button"
                    onClick={onToggleOnlineMode}
                    className="w-full min-h-[56px] px-5 py-4 text-left hover:bg-[#F4F6F3] transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          isOnline
                            ? 'bg-[#EAF5F1] text-[#0F6251]'
                            : 'bg-[#11221E] text-[#7BE3C0]'
                        }`}
                      >
                        {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#11221E]">
                          {isOnline ? 'Modo con conexión' : 'Modo sin conexión (Offline)'}
                        </div>
                        <div className="text-xs text-[#4E635D] mt-0.5">
                          {isOnline
                            ? 'Pulsa para ahorrar datos móviles'
                            : 'Usando catálogo y tasas guardadas'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#0F6251] whitespace-nowrap shrink-0">
                      Cambiar
                    </span>
                  </button>
                )}

                {/* Local Clocks */}
                {(destinationTime || spainTime) && (
                  <div className="px-5 py-4 space-y-2">
                    <div className="text-xs font-semibold text-[#4E635D]">Hora local</div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs text-[#4E635D] block truncate">
                          {selectedCountry.nameEs} ({selectedCountry.utcOffsetLabel})
                        </span>
                        <span className="text-xl font-bold text-[#11221E] font-mono tabular-nums">
                          {destinationTime || '--:--'}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-[#4E635D] block">España</span>
                        <span className="text-xl font-bold text-[#11221E] font-mono tabular-nums">
                          {spainTime || '--:--'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Reference Currency */}
                <div className="px-5 py-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="drawer-currency-select"
                      className="text-xs font-semibold text-[#4E635D]"
                    >
                      Tu divisa de referencia
                    </label>
                    <span className="text-xs font-mono font-semibold text-[#0F6251]">
                      {currInfo.code} ({currInfo.symbol})
                    </span>
                  </div>

                  <div className="relative">
                    <select
                      id="drawer-currency-select"
                      value={selectedCurrency}
                      onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
                      className="w-full min-h-[44px] bg-[#F4F6F3] text-[#11221E] border border-[#D7DFDA] hover:border-[#0F6251] rounded-xl px-3.5 py-2.5 pr-9 text-xs font-medium focus:outline-none focus:border-[#0F6251] cursor-pointer transition-colors appearance-none"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-white text-[#11221E]">
                          {c.flag} {c.code} ({c.symbol}) {c.name}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#4E635D]">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Exchange Rate Controls */}
                <div className="px-5 py-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#4E635D]">Tipo de cambio</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={onRefreshRates}
                        disabled={isRefreshing || !isOnline}
                        className="text-[#0F6251] hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                        <span>Actualizar</span>
                      </button>
                      {onSaveCustomRates && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsDrawerOpen(false);
                            setIsCustomRateModalOpen(true);
                          }}
                          className="text-[#11221E] hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Ajustar</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between font-mono tabular-nums">
                    <div>
                      <div className="text-sm font-bold text-[#11221E]">1 {currInfo.code}</div>
                      <div className="text-xs text-[#0F6251] font-semibold">
                        {formatRatePreview(selectedToLocal)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[#4E635D]">1 {secondaryRefCode}</div>
                      <div className="text-xs text-[#4E635D]">
                        {formatRatePreview(secondaryToLocal)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Voice & Pronunciation */}
                {onOpenVoiceSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenVoiceSettings();
                    }}
                    className="w-full min-h-[56px] px-5 py-4 text-left hover:bg-[#F4F6F3] transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#11221E]">
                        Voz y pronunciación
                      </div>
                      <div className="text-xs text-[#4E635D] mt-0.5">
                        Voz {speechSettings.gender === 'female' ? 'femenina' : 'masculina'} · velocidad{' '}
                        {speechSettings.speedPreset === 'slow'
                          ? 'lenta'
                          : speechSettings.speedPreset === 'fast'
                          ? 'rápida'
                          : 'normal'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#4E635D] group-hover:text-[#0F6251] shrink-0" />
                  </button>
                )}

                {/* Device Permissions */}
                {onOpenPermissionsModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenPermissionsModal();
                    }}
                    className="w-full min-h-[56px] px-5 py-4 text-left hover:bg-[#F4F6F3] transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#11221E]">
                        Permisos del dispositivo
                      </div>
                      <div className="text-xs text-[#4E635D] mt-0.5">
                        Ubicación:{' '}
                        {geoStatus === 'granted' ? 'activa' : geoStatus === 'denied' ? 'bloqueada' : 'pendiente'}
                        {' · '}
                        Micrófono:{' '}
                        {micStatus === 'granted' ? 'activo' : micStatus === 'denied' ? 'bloqueado' : 'pendiente'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#4E635D] group-hover:text-[#0F6251] shrink-0" />
                  </button>
                )}
              </div>
            </aside>
          </div>,
          document.body
        )}

      {onSaveCustomRates && (
        <CustomRateModal
          isOpen={isCustomRateModalOpen}
          onClose={() => setIsCustomRateModalOpen(false)}
          ratesData={ratesData}
          onSaveCustomRates={onSaveCustomRates}
          onRefreshRates={onRefreshRates}
          activeCurrency={selectedCurrency}
          selectedCountry={selectedCountry}
        />
      )}
    </>
  );
};
