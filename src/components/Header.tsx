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
  Settings,
  Sun,
  Moon,
  Monitor,
  Building2,
  Maximize2,
  Cloud,
  Plane,
} from 'lucide-react';
import { ThemeMode } from '../hooks/useTheme';
import { useAuth } from '../context/AuthContext';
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
  onOpenCloudModal?: (section?: 'backup' | 'shared') => void;
  onOpenOfflinePackModal?: () => void;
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
  onOpenCloudModal,
  onOpenOfflinePackModal,
}) => {
  const { user } = useAuth();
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

  const isSameAsSpain =
    selectedCountry.code === 'ES' ||
    (Boolean(destinationTime) && destinationTime === spainTime);

  return (
    <>
      <header className="bg-[#FAFAFA]/92 dark:bg-[#111113]/92 text-[#18181B] dark:text-[#F4F4F5] border-b border-[#ECECF0] dark:border-[#26262E] sticky top-0 z-40 backdrop-blur-md transition-colors">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8">
          {/* Desktop 3-Zone Top Bar */}
          <div className="hidden md:flex items-center justify-between gap-4 h-16">
            {/* Zone 1: Destination Country Switcher + Live Dual-Flag Clocks */}
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                id="btn-open-country-selector"
                type="button"
                onClick={onOpenCountryModal}
                aria-label={`País actual: ${selectedCountry.nameEs}. Pulsar para cambiar país`}
                className="group min-h-[40px] pl-3 pr-3.5 py-1.5 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] border border-[#E7E7EC] dark:border-[#2B2B33] transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-[0_1px_3px_rgba(24,24,27,0.05)]"
              >
                <span className="text-lg leading-none select-none" aria-hidden="true">
                  {selectedCountry.flag}
                </span>
                <span className="font-display font-bold text-[15px] tracking-[-0.015em] text-[#18181B] dark:text-[#F4F4F5] leading-none">
                  {selectedCountry.nameEs}
                </span>
                <ChevronDown className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA] group-hover:text-[#18181B] dark:group-hover:text-white shrink-0" />
              </button>

              {destinationTime && (
                <div
                  className="hidden lg:inline-flex items-center gap-2 text-xs tabular-nums text-[#63636B] dark:text-[#A1A1AA] whitespace-nowrap select-none"
                  aria-label={
                    isSameAsSpain
                      ? `Hora en ${selectedCountry.nameEs}: ${destinationTime}`
                      : `Hora en ${selectedCountry.nameEs}: ${destinationTime}. Hora en España: ${spainTime || ''}`
                  }
                >
                  <span className="inline-flex items-center gap-1 font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    <span className="text-sm leading-none" aria-hidden="true">
                      {selectedCountry.flag}
                    </span>
                    <span>{destinationTime}</span>
                  </span>
                  {!isSameAsSpain && spainTime && (
                    <>
                      <span className="text-[#D4D4DC] dark:text-[#3A3A44]" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#63636B] dark:text-[#A1A1AA]">
                        <span className="text-sm leading-none" aria-hidden="true">
                          🇪🇸
                        </span>
                        <span>{spainTime}</span>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Zone 2: 5 Clean Single-Line Nav Links */}
            <nav className="flex items-center h-full gap-1" aria-label="Secciones principales">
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
                    className={`relative h-full px-3 text-sm transition-colors cursor-pointer flex items-center whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'font-semibold text-[#18181B] dark:text-[#F4F4F5]'
                        : 'font-medium text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    <span>{item.shortLabel}</span>
                    {isActive && (
                      <span
                        className="absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-t-full bg-[#E5484D] dark:bg-[#F06469]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: SOS + Night Mode + PWA Install + Settings */}
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton variant="compact" />
              {onOpenEmergencyModal && (
                <button
                  id="btn-open-emergency-desktop"
                  type="button"
                  onClick={onOpenEmergencyModal}
                  aria-label={`Abrir emergencias SOS en ${selectedCountry.nameEs}`}
                  title={`Teléfonos de emergencia en ${selectedCountry.nameEs}`}
                  className="min-h-[38px] px-3 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#361B20] text-[#E5484D] dark:text-[#F06469] border border-[#FECDD3] dark:border-[#542228] transition-colors cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0"
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>SOS</span>
                </button>
              )}
              {onOpenCloudModal && (
                <button
                  id="btn-open-cloud-desktop"
                  type="button"
                  onClick={() => onOpenCloudModal('backup')}
                  aria-label="Nube y viajes compartidos"
                  title={user ? `Conectado como ${user.displayName || user.email}` : 'Nube y viajes compartidos'}
                  className="min-h-[38px] min-w-[38px] rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#2B2B33] transition-colors cursor-pointer inline-flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(24,24,27,0.04)]"
                >
                  <Cloud className={`w-4 h-4 ${user ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#63636B] dark:text-[#A1A1AA]'}`} />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
                title={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
                className="min-h-[38px] min-w-[38px] rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#FBBF24] border border-[#E7E7EC] dark:border-[#2B2B33] transition-colors cursor-pointer inline-flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(24,24,27,0.04)]"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-[#63636B]" />}
              </button>
              <button
                id="btn-open-desktop-drawer"
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                aria-label="Abrir ajustes"
                className="min-h-[38px] px-3.5 py-2 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#2B2B33] shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition-colors cursor-pointer inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                <span>Ajustes</span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Top App Bar (52px) */}
          <div className="md:hidden h-[52px] flex items-center justify-between gap-1.5">
            {/* Left: Destination Picker */}
            <button
              id="btn-open-country-selector-mobile"
              type="button"
              onClick={onOpenCountryModal}
              aria-label={`Cambiar país (${selectedCountry.nameEs})`}
              className="min-h-[40px] min-w-0 max-w-[36vw] pl-0.5 pr-1 py-1 rounded-xl hover:bg-[#F3F3F5] dark:hover:bg-[#232329] transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="text-[17px] leading-none shrink-0" aria-hidden="true">
                {selectedCountry.flag}
              </span>
              <span className="font-display font-bold text-[15px] tracking-[-0.02em] text-[#18181B] dark:text-[#F4F4F5] truncate">
                {selectedCountry.nameEs}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA] shrink-0" />
            </button>

            {/* Center: Live Dual-Flag Clocks */}
            {destinationTime && (
              <div
                className="inline-flex items-center gap-1.5 text-[11.5px] tabular-nums whitespace-nowrap shrink-0 select-none"
                aria-label={
                  isSameAsSpain
                    ? `Hora en ${selectedCountry.nameEs}: ${destinationTime}`
                    : `Hora en ${selectedCountry.nameEs}: ${destinationTime}. Hora en España: ${spainTime || ''}`
                }
              >
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  <span className="text-[13px] leading-none" aria-hidden="true">
                    {selectedCountry.flag}
                  </span>
                  <span>{destinationTime}</span>
                </span>
                {!isSameAsSpain && spainTime && (
                  <>
                    <span className="text-[#D4D4DC] dark:text-[#3A3A44]" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-medium text-[#63636B] dark:text-[#A1A1AA]">
                      <span className="text-[13px] leading-none" aria-hidden="true">
                        🇪🇸
                      </span>
                      <span>{spainTime}</span>
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Right: SOS + Night Mode + Settings */}
            <div className="flex items-center gap-0.5 shrink-0 -mr-1">
              {onOpenEmergencyModal && (
                <button
                  id="btn-open-emergency-mobile"
                  type="button"
                  onClick={onOpenEmergencyModal}
                  className="h-8 px-2 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] border border-[#FECDD3] dark:border-[#542228] text-[#E5484D] dark:text-[#F06469] text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 active:scale-95 mr-0.5"
                  aria-label={`Abrir emergencias SOS en ${selectedCountry.nameEs}`}
                  title="Emergencias SOS"
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>SOS</span>
                </button>
              )}
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="min-h-[40px] w-8 flex items-center justify-center text-[#63636B] dark:text-[#FBBF24] hover:text-[#18181B] transition-colors cursor-pointer shrink-0"
                aria-label={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
                title={isDark ? 'Cambiar a modo día' : 'Activar modo noche'}
              >
                {isDark ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
              </button>
              <button
                id="btn-open-mobile-drawer"
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="min-h-[40px] w-8 flex items-center justify-center text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] transition-colors cursor-pointer shrink-0"
                aria-label="Abrir ajustes"
              >
                <Settings className="w-[18px] h-[18px]" />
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
              className="fixed inset-0 bg-[#18181B]/45 backdrop-blur-xs animate-fade-overlay"
              onClick={() => setIsDrawerOpen(false)}
              aria-hidden="true"
            />

            <aside
              id="lateral-drawer"
              className="relative w-80 max-w-[88vw] bg-white dark:bg-[#16161A] border-l border-[#ECECF0] dark:border-[#26262E] text-[#18181B] dark:text-[#F4F4F5] flex flex-col h-[100dvh] shadow-2xl z-10 animate-slide-drawer overflow-hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Ajustes de viaje"
            >
              {/* Clean 2B Light/Graphite Drawer Header */}
              <div className="bg-[#FAFAFA] dark:bg-[#1A1A1E] border-b border-[#ECECF0] dark:border-[#26262E] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                <div>
                  <h3 className="font-display font-bold text-lg text-[#18181B] dark:text-[#F4F4F5] leading-tight">
                    Ajustes de viaje
                  </h3>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                    Apariencia, divisa, voz y emergencias
                  </p>
                </div>

                <button
                  id="btn-close-drawer"
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-full text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-white hover:bg-[#ECECF0] dark:hover:bg-[#26262E] transition-colors cursor-pointer flex items-center justify-center shrink-0"
                  aria-label="Cerrar ajustes"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#ECECF0] dark:divide-[#26262E]">
                {/* PWA Install Prompt */}
                <PWAInstallButton
                  variant="drawer"
                  onAfterAction={() => setIsDrawerOpen(false)}
                />

                {/* Night Mode / Theme Selector */}
                <div className="px-5 py-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                      Apariencia
                    </span>
                    <span className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                      {themeMode === 'dark' ? 'Noche' : themeMode === 'auto' ? 'Auto' : 'Día'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-[#F3F3F5] dark:bg-[#232329] p-1 rounded-xl">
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
                              ? 'bg-white dark:bg-[#18181B] text-[#18181B] dark:text-white shadow-xs'
                              : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cloud Sync & Shared Trips + Offline Readiness Pack */}
                {(onOpenCloudModal || onOpenOfflinePackModal) && (
                  <div className="p-4 space-y-2.5">
                    {onOpenCloudModal && (
                      <button
                        id="btn-open-cloud-drawer"
                        type="button"
                        onClick={() => {
                          setIsDrawerOpen(false);
                          onOpenCloudModal('backup');
                        }}
                        className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#232329] hover:bg-[#F3F3F5] dark:hover:bg-[#2B2B33] border border-[#E7E7EC] dark:border-[#2E2E37] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-[#FFF1F2] dark:bg-[#2F1A1D] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
                            <Cloud className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5] truncate">
                              {user ? user.displayName || 'Cuenta sincronizada' : 'Nube y viajes en grupo'}
                            </div>
                            <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                              {user ? 'Copia personal y gastos compartidos' : 'Inicia sesión con Google para respaldar'}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA] shrink-0" />
                      </button>
                    )}

                    {onOpenOfflinePackModal && (
                      <button
                        id="btn-open-offline-pack-drawer"
                        type="button"
                        onClick={() => {
                          setIsDrawerOpen(false);
                          onOpenOfflinePackModal();
                        }}
                        className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#232329] hover:bg-[#F3F3F5] dark:hover:bg-[#2B2B33] border border-[#E7E7EC] dark:border-[#2E2E37] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#2A2A32] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center shrink-0">
                            <Plane className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5] truncate">
                              Preparar para modo avión
                            </div>
                            <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                              Tasas, hotel, frases y guía de {selectedCountry.nameEs}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA] shrink-0" />
                      </button>
                    )}
                  </div>
                )}

                {/* Emergency 24h Shortcut */}
                {onOpenEmergencyModal && (
                  <div className="p-4">
                    <button
                      id="btn-open-emergency-drawer"
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        onOpenEmergencyModal();
                      }}
                      className="w-full min-h-[50px] px-3.5 py-3 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#351B1F] border border-[#FECDD3] dark:border-[#542228] text-[#BE123C] dark:text-[#FCA5A5] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-white dark:bg-[#3E1C21] border border-[#FECDD3] dark:border-[#542228] flex items-center justify-center shrink-0">
                          <ShieldAlert className="w-4 h-4 text-[#E5484D] dark:text-[#FCA5A5]" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#9F1239] dark:text-[#FECACA]">
                            Emergencias en {selectedCountry.nameEs}
                          </div>
                          <div className="text-[11px] text-[#9F1239]/80 dark:text-[#FCA5A5]/80 truncate">
                            Ambulancia {selectedCountry.emergency.ambulance} · Policía {selectedCountry.emergency.police}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#E5484D] dark:text-[#FCA5A5] shrink-0" />
                    </button>
                  </div>
                )}

                {/* Take Me to My Hotel Taxi Shortcut */}
                {onOpenHotelModal && (
                  <div className="px-5 py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                        Llévame a mi hotel ({selectedCountry.language.rideAppName})
                      </span>
                      {savedHotel && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsDrawerOpen(false);
                            onOpenHotelModal();
                          }}
                          className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer"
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
                      className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#232329] hover:bg-[#F3F3F5] dark:hover:bg-[#2B2B33] border border-[#E7E7EC] dark:border-[#2E2E37] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[#FFF1F2] dark:bg-[#2F1A1D] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5] truncate">
                            {savedHotel ? savedHotel.name : 'Dirección de mi hotel'}
                          </div>
                          <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                            {savedHotel
                              ? `${savedHotel.address}${savedHotel.city ? `, ${savedHotel.city}` : ''}`
                              : 'Para enseñar al taxista'}
                          </div>
                        </div>
                      </div>
                      {savedHotel ? (
                        <Maximize2 className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA] shrink-0" />
                      )}
                    </button>
                  </div>
                )}

                {/* Consolidated Reference Currency & Exchange Rate */}
                <div className="px-5 py-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="drawer-currency-select"
                      className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]"
                    >
                      Divisa y cambio
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={onRefreshRates}
                        disabled={isRefreshing || !isOnline}
                        className="text-[#E5484D] dark:text-[#F06469] hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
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
                          className="text-[#18181B] dark:text-[#F4F4F5] hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Ajustar</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="relative">
                    <select
                      id="drawer-currency-select"
                      value={selectedCurrency}
                      onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
                      className="w-full min-h-[44px] bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#2E2E37] hover:border-[#D4D4DC] rounded-xl px-3.5 py-2 pr-9 text-xs font-medium focus:outline-none focus:border-[#E5484D] cursor-pointer transition-colors appearance-none"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5]">
                          {c.flag} {c.code} ({c.symbol}) {c.name}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#63636B] dark:text-[#A1A1AA]">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums pt-0.5">
                    <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      1 {currInfo.code} = <span className="text-[#E5484D] dark:text-[#F06469]">{formatRatePreview(selectedToLocal)}</span>
                    </span>
                    <span className="text-[#63636B] dark:text-[#A1A1AA]">
                      1 {secondaryRefCode} ≈ {formatRatePreview(secondaryToLocal)}
                    </span>
                  </div>
                </div>

                {/* Connection Mode Toggle */}
                {onToggleOnlineMode && (
                  <button
                    type="button"
                    onClick={onToggleOnlineMode}
                    className="w-full min-h-[56px] px-5 py-3.5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#232329] transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          isOnline
                            ? 'bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5]'
                            : 'bg-[#18181B] text-white'
                        }`}
                      >
                        {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {isOnline ? 'Modo con conexión' : 'Modo sin conexión'}
                        </div>
                        <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                          {isOnline
                            ? 'Pulsa para ahorrar datos'
                            : 'Usando catálogo y tasas guardadas'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] whitespace-nowrap shrink-0">
                      Cambiar
                    </span>
                  </button>
                )}

                {/* Voice & Pronunciation */}
                {onOpenVoiceSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenVoiceSettings();
                    }}
                    className="w-full min-h-[56px] px-5 py-3.5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#232329] transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        Voz y pronunciación
                      </div>
                      <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                        Voz {speechSettings.gender === 'female' ? 'femenina' : 'masculina'} · velocidad{' '}
                        {speechSettings.speedPreset === 'slow'
                          ? 'lenta'
                          : speechSettings.speedPreset === 'fast'
                          ? 'rápida'
                          : 'normal'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA] group-hover:text-[#18181B] dark:group-hover:text-white shrink-0" />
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
                    className="w-full min-h-[56px] px-5 py-3.5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#232329] transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        Permisos del dispositivo
                      </div>
                      <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                        Ubicación:{' '}
                        {geoStatus === 'granted' ? 'activa' : geoStatus === 'denied' ? 'bloqueada' : 'pendiente'}
                        {' · '}
                        Micrófono:{' '}
                        {micStatus === 'granted' ? 'activo' : micStatus === 'denied' ? 'bloqueado' : 'pendiente'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA] group-hover:text-[#18181B] dark:group-hover:text-white shrink-0" />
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
