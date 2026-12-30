/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Header } from './components/Header';
import { CurrencyConverter } from './components/CurrencyConverter';
import { VietnameseTranslator } from './components/VietnameseTranslator';
import { RestaurantFinder } from './components/RestaurantFinder';
import { TripPlanner } from './components/TripPlanner';
import { FreeTourGuide } from './components/FreeTourGuide';
import { FloatingAudioMiniPlayer } from './components/FloatingAudioMiniPlayer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PermissionsModal } from './components/PermissionsModal';
import { EmergencyModal } from './components/EmergencyModal';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import { ExchangeRatesData, ActiveTabType, PointOfInterest, CurrencyCode } from './types';
import { getSavedRates, saveRates } from './utils/storage';
import { fetchLiveExchangeRates } from './utils/currencyApi';
import { useItineraryState } from './utils/useItineraryState';
import { VIETNAM_SIMULATION_PRESETS } from './utils/geolocation';
import { getCurrencyInfo } from './utils/currencyUtils';
import { Wifi, WifiOff, X } from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import { BigScreenCardModal, BigScreenPayload } from './components/BigScreenCardModal';
import { HotelCardModal } from './components/HotelCardModal';
import { CountrySelectorModal } from './components/CountrySelectorModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { CameraTranslateModal } from './components/CameraTranslateModal';
import { OfflinePackModal } from './components/OfflinePackModal';
import { CountryProfile } from './data/countries';
import {
  calculateHomeToLocalRate,
  formatLocalCurrency,
  getCountryByCode,
  getSavedCountryCode,
  saveCountryCode,
} from './utils/countryUtils';

export default function App() {
  const { themeMode, isDark, setThemeMode, toggleDarkMode } = useTheme();
  const [selectedCountry, setSelectedCountry] = useState<CountryProfile>(() =>
    getCountryByCode(getSavedCountryCode())
  );
  const [isCountryModalOpen, setIsCountryModalOpen] = useState<boolean>(false);
  const [bigScreenPayload, setBigScreenPayload] = useState<BigScreenPayload | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTabType>('converter');
  const [translatorSubTab, setTranslatorSubTab] = useState<'conversation' | 'phrases' | 'food' | 'allergy' | undefined>(undefined);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem('vietnam_travel_preferred_currency');
      if (saved) return saved as CurrencyCode;
    } catch {
      // fallback
    }
    return 'EUR';
  });
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    try {
      const override = localStorage.getItem('vietnam_travel_online_manual_override');
      if (override === 'offline') return false;
      if (override === 'online') return true;
    } catch {
      // fallback
    }
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });
  const [ratesData, setRatesData] = useState<ExchangeRatesData>(getSavedRates);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [offlineToast, setOfflineToast] = useState<string | null>(null);
  const [isMapsQuotaExceeded, setIsMapsQuotaExceeded] = useState<boolean>(false);
  const [freeTourTargetPoi, setFreeTourTargetPoi] = useState<PointOfInterest | null>(null);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState<boolean>(false);
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState<boolean>(false);
  const [isVoiceSettingsOpen, setIsVoiceSettingsOpen] = useState<boolean>(false);
  const [isHotelModalOpen, setIsHotelModalOpen] = useState<boolean>(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState<boolean>(false);
  const [cloudInitialSection, setCloudInitialSection] = useState<'backup' | 'shared'>('backup');
  const [isCameraModalOpen, setIsCameraModalOpen] = useState<boolean>(false);
  const [isOfflinePackOpen, setIsOfflinePackOpen] = useState<boolean>(false);

  const showToastNotice = useCallback((message: string) => {
    setOfflineToast(message);
    setTimeout(() => setOfflineToast(null), 3400);
  }, []);

  const handleOpenCloudModal = useCallback((section: 'backup' | 'shared' = 'backup') => {
    setCloudInitialSection(section);
    setIsCloudModalOpen(true);
  }, []);

  // Centralized shared itinerary state for Maps & Planner scoped to selectedCountry
  const itineraryState = useItineraryState(selectedCountry);
  const [, setTargetMapRegionId] = useState<string>('reg-hanoi-north');

  const handleSelectCountry = useCallback((country: CountryProfile) => {
    setSelectedCountry(country);
    saveCountryCode(country.code);
    setOfflineToast(`Destino cambiado a ${country.flag} ${country.nameEs}`);
    setTimeout(() => setOfflineToast(null), 3200);
  }, []);

  const handleTabChange = useCallback((tab: ActiveTabType) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleStartFreeTour = useCallback((poi?: PointOfInterest | null) => {
    if (poi) {
      setFreeTourTargetPoi(poi);
    }
    handleTabChange('freetour');
  }, [handleTabChange]);

  useEffect(() => {
    const handleQuota = () => setIsMapsQuotaExceeded(true);
    const handlePwaOfflineReady = () => {
      try {
        if (sessionStorage.getItem('pwa_offline_toast_shown')) return;
        sessionStorage.setItem('pwa_offline_toast_shown', '1');
      } catch {
        // ignore
      }
      setOfflineToast('App guardada en caché: ya funciona incluso en modo avión.');
      setTimeout(() => setOfflineToast(null), 4000);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    window.addEventListener('pwa-offline-ready', handlePwaOfflineReady);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuota);
      window.removeEventListener('pwa-offline-ready', handlePwaOfflineReady);
    };
  }, []);

  // Check URL parameters/hash on load (e.g. #conversation or ?mode=conversation)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (hash.includes('conversation') || params.get('mode') === 'conversation') {
        setActiveTab('translator');
        setTranslatorSubTab('conversation');
      }
    }
  }, []);

  const handleOpenConversationMode = useCallback(() => {
    setActiveTab('translator');
    setTranslatorSubTab('conversation');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#conversation');
    }
  }, []);

  // Fetch exchange rates from live providers with fallback and user feedback
  const refreshRates = useCallback(async (force = false, showFeedbackToast = false) => {
    if (!navigator.onLine && !force) {
      if (showFeedbackToast) {
        setOfflineToast('Sin conexión a internet. Manteniendo última tasa guardada.');
        setTimeout(() => setOfflineToast(null), 3500);
      }
      return;
    }

    setIsRefreshing(true);
    try {
      const freshData = await fetchLiveExchangeRates();
      if (freshData && freshData.rates) {
        setRatesData(freshData);
        saveRates(freshData);
        if (showFeedbackToast) {
          const homeCurr = getCurrencyInfo(selectedCurrency);
          const rate = calculateHomeToLocalRate(
            freshData.rates,
            selectedCurrency,
            selectedCountry.currency.code,
            selectedCountry.currency.fallbackRatePerUsd
          );
          setOfflineToast(
            `¡Tasa actualizada en directo! 1 ${homeCurr.symbol} ≈ ${formatLocalCurrency(rate, selectedCountry)}`
          );
          setTimeout(() => setOfflineToast(null), 3500);
        }
      } else if (showFeedbackToast) {
        setOfflineToast('No se pudo conectar a los servidores de divisas. Manteniendo última tasa guardada.');
        setTimeout(() => setOfflineToast(null), 3500);
      }
    } catch (err) {
      console.warn('Could not refresh exchange rates:', err);
      if (showFeedbackToast) {
        setOfflineToast('Error de red al actualizar tasa. Se mantiene la última guardada.');
        setTimeout(() => setOfflineToast(null), 3500);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedCurrency, selectedCountry]);

  const handleUpdateCustomRates = useCallback((newRates: ExchangeRatesData) => {
    setRatesData(newRates);
    saveRates(newRates);
    const homeCurr = getCurrencyInfo(selectedCurrency);
    const rate = calculateHomeToLocalRate(
      newRates.rates,
      selectedCurrency,
      selectedCountry.currency.code,
      selectedCountry.currency.fallbackRatePerUsd
    );
    setOfflineToast(
      `Tasa personalizada guardada: 1 ${homeCurr.symbol} = ${formatLocalCurrency(rate, selectedCountry)}`
    );
    setTimeout(() => setOfflineToast(null), 3500);
  }, [selectedCurrency, selectedCountry]);

  const handleSelectCurrency = useCallback((currency: CurrencyCode) => {
    setSelectedCurrency(currency);
    try {
      localStorage.setItem('vietnam_travel_preferred_currency', currency);
    } catch {
      // ignore
    }
    const curr = getCurrencyInfo(currency);
    setOfflineToast(`Divisa de referencia: ${curr.flag} ${curr.name} (${curr.code})`);
    setTimeout(() => setOfflineToast(null), 3500);
  }, []);

  // Manual Online / Offline Mode Toggle
  const handleToggleOnlineMode = useCallback(() => {
    setIsOnline((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('vietnam_travel_online_manual_override', next ? 'online' : 'offline');
      } catch {
        // ignore
      }
      setOfflineToast(
        next
          ? 'Modo Online activado: Búsqueda completa de restaurantes en tiempo real e IA activa.'
          : 'Modo Offline activado: Funcionando 100% sin datos con catálogo y mapas guardados.'
      );
      setTimeout(() => setOfflineToast(null), 3500);
      if (next) {
        refreshRates(false, true);
      }
      return next;
    });
  }, [refreshRates]);

  // Monitor online / offline state from browser network events
  useEffect(() => {
    const handleOnline = () => {
      try {
        const override = localStorage.getItem('vietnam_travel_online_manual_override');
        if (override === 'offline') return;
      } catch {
        // ignore
      }
      setIsOnline(true);
      setOfflineToast('Conexión reestablecida. Actualizando tasas online...');
      setTimeout(() => setOfflineToast(null), 3500);
      refreshRates(false, true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setOfflineToast('Modo sin conexión activado. La app sigue 100% funcional con tasas y mapas en caché.');
      setTimeout(() => setOfflineToast(null), 4000);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshRates]);

  // Initial mount: load cached rates immediately, then automatically update from network upon entering
  useEffect(() => {
    const current = getSavedRates();
    setRatesData(current);

    if (navigator.onLine) {
      refreshRates(false, false);
    }
  }, [refreshRates]);

  // Destination local time & Spain local time helper (Europe/Madrid)
  const [destinationTime, setDestinationTime] = useState<string>('');
  const [spainTime, setSpainTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      try {
        const destFormatter = new Intl.DateTimeFormat('es-ES', {
          timeZone: selectedCountry.timeZone || 'UTC',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        setDestinationTime(destFormatter.format(now));
      } catch {
        const fallbackFormatter = new Intl.DateTimeFormat('es-ES', {
          timeZone: 'UTC',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        setDestinationTime(fallbackFormatter.format(now));
      }
      const esFormatter = new Intl.DateTimeFormat('es-ES', {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      setSpainTime(esFormatter.format(now));
    };

    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, [selectedCountry.timeZone]);

  return (
    <div className="min-h-[100dvh] bg-[#FAFAFA] dark:bg-[#111113] text-[#18181B] dark:text-[#F4F4F5] flex flex-col font-sans overflow-x-hidden w-full max-w-full selection:bg-[#E5484D] selection:text-white transition-colors duration-200">
      {/* Quota Exceeded Sticky Banner */}
      {isMapsQuotaExceeded && (
        <div className="bg-[#FFF1F2] dark:bg-[#2A1619] border-b border-[#FECDD3] dark:border-[#542228] text-[#9F1239] dark:text-[#FCA5A5] px-4 py-2 text-xs md:text-sm text-center sticky top-0 z-50">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Header with Navigation, Country Switcher & Settings Drawer */}
      <Header
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        ratesData={ratesData}
        isOnline={isOnline}
        isRefreshing={isRefreshing}
        onRefreshRates={() => refreshRates(true, true)}
        onSaveCustomRates={handleUpdateCustomRates}
        onOpenConversationMode={handleOpenConversationMode}
        onToggleOnlineMode={handleToggleOnlineMode}
        onOpenPermissionsModal={() => setIsPermissionsModalOpen(true)}
        onOpenEmergencyModal={() => setIsEmergencyModalOpen(true)}
        onOpenVoiceSettings={() => setIsVoiceSettingsOpen(true)}
        destinationTime={destinationTime}
        spainTime={spainTime}
        selectedCurrency={selectedCurrency}
        onSelectCurrency={handleSelectCurrency}
        selectedCountry={selectedCountry}
        onOpenCountryModal={() => setIsCountryModalOpen(true)}
        themeMode={themeMode}
        isDark={isDark}
        onSetThemeMode={setThemeMode}
        onToggleDarkMode={toggleDarkMode}
        onOpenHotelModal={() => setIsHotelModalOpen(true)}
        onOpenBigScreen={setBigScreenPayload}
        onOpenCloudModal={handleOpenCloudModal}
        onOpenOfflinePackModal={() => setIsOfflinePackOpen(true)}
      />

      {/* Contextual Offline Strip (Only rendered when actually offline) */}
      {!isOnline && (
        <div className="bg-[#FFF1F2] dark:bg-[#241618] border-b border-[#FECDD3] dark:border-[#4B2126] text-[#18181B] dark:text-[#F4F4F5] px-4 py-2 text-xs">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-medium">
              <WifiOff className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>Modo sin conexión activo · Tasas, frases y guías guardadas listas</span>
            </span>
            <button
              type="button"
              onClick={handleToggleOnlineMode}
              className="text-[#E5484D] dark:text-[#F06469] font-semibold hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Activar online
            </button>
          </div>
        </div>
      )}

      {/* Country Destination Atlas Selector Modal */}
      <CountrySelectorModal
        isOpen={isCountryModalOpen}
        onClose={() => setIsCountryModalOpen(false)}
        selectedCountry={selectedCountry}
        onSelectCountry={handleSelectCountry}
      />

      {/* Unified Voice & Pronunciation Modal */}
      <VoiceSettingsModal
        isOpen={isVoiceSettingsOpen}
        onClose={() => setIsVoiceSettingsOpen(false)}
        isOnline={isOnline}
        selectedCountry={selectedCountry}
      />

      {/* Permissions Modal */}
      <PermissionsModal
        isOpen={isPermissionsModalOpen}
        onClose={() => setIsPermissionsModalOpen(false)}
        selectedCountry={selectedCountry}
        onSelectSimulationPreset={(presetId) => {
          const vnPreset = VIETNAM_SIMULATION_PRESETS.find((p) => p.id === presetId);
          if (vnPreset) {
            setTargetMapRegionId(vnPreset.regionId);
            setOfflineToast(`Posición simulada activada: ${vnPreset.name}`);
            setTimeout(() => setOfflineToast(null), 3500);
            return;
          }
          const cityPreset = selectedCountry.cities.find((c) => c.id === presetId);
          if (cityPreset) {
            setOfflineToast(`Posición simulada activada: ${cityPreset.name}, ${selectedCountry.nameEs}`);
            setTimeout(() => setOfflineToast(null), 3500);
          }
        }}
      />

      {/* Emergency & Consular Assistance Modal */}
      <EmergencyModal
        isOpen={isEmergencyModalOpen}
        onClose={() => setIsEmergencyModalOpen(false)}
        destinationTime={destinationTime}
        spainTime={spainTime}
        selectedCountry={selectedCountry}
      />

      {/* Floating Notification Toast */}
      {offlineToast && (
        <div className="fixed bottom-20 md:bottom-16 right-4 z-50 max-w-sm bg-[#18181B] dark:bg-[#27272E] text-white pl-4 pr-2.5 py-2.5 rounded-2xl shadow-lg border border-white/10 text-xs flex items-center gap-2.5 animate-fade-in">
          {isOnline ? (
            <Wifi className="w-4 h-4 text-[#F06469] shrink-0" />
          ) : (
            <WifiOff className="w-4 h-4 text-[#A1A1AA] shrink-0" />
          )}
          <span className="font-medium leading-snug">{offlineToast}</span>
          <button
            type="button"
            onClick={() => setOfflineToast(null)}
            className="w-6 h-6 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Full-Screen High-Contrast Show-to-Local Card Modal */}
      <BigScreenCardModal
        payload={bigScreenPayload}
        onClose={() => setBigScreenPayload(null)}
        selectedCountry={selectedCountry}
      />

      {/* Take Me to My Hotel Taxi Card Modal */}
      <HotelCardModal
        isOpen={isHotelModalOpen}
        onClose={() => setIsHotelModalOpen(false)}
        onOpenBigScreen={setBigScreenPayload}
        selectedCountry={selectedCountry}
      />

      {/* Cloud Backup & Shared Group Trips Modal */}
      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        selectedCountry={selectedCountry}
        selectedCurrency={selectedCurrency}
        ratesData={ratesData}
        initialSection={cloudInitialSection}
        onNotify={showToastNotice}
      />

      {/* Quick Camera Translator & Price Converter Modal */}
      <CameraTranslateModal
        isOpen={isCameraModalOpen}
        onClose={() => setIsCameraModalOpen(false)}
        selectedCountry={selectedCountry}
        selectedCurrency={selectedCurrency}
        ratesData={ratesData}
        isOnline={isOnline}
        onNotify={showToastNotice}
      />

      {/* 1-Tap Offline Readiness Pack Modal */}
      <OfflinePackModal
        isOpen={isOfflinePackOpen}
        onClose={() => setIsOfflinePackOpen(false)}
        selectedCountry={selectedCountry}
        selectedCurrency={selectedCurrency}
        ratesData={ratesData}
        isOnline={isOnline}
        onRefreshRates={() => refreshRates(true, false)}
        onOpenHotelModal={() => setIsHotelModalOpen(true)}
        onOpenCloudModal={() => handleOpenCloudModal('backup')}
        onNotify={showToastNotice}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 sm:pt-6 min-w-0 overflow-x-hidden pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:pb-12">
        {activeTab === 'converter' && (
          <CurrencyConverter
            ratesData={ratesData}
            isOnline={isOnline}
            onRefreshRates={() => refreshRates(true, true)}
            onSaveCustomRates={handleUpdateCustomRates}
            isRefreshing={isRefreshing}
            selectedCurrency={selectedCurrency}
            onSelectCurrency={handleSelectCurrency}
            selectedCountry={selectedCountry}
            onOpenCountryModal={() => setIsCountryModalOpen(true)}
            onOpenBigScreen={setBigScreenPayload}
            onOpenCameraModal={() => setIsCameraModalOpen(true)}
          />
        )}

        {activeTab === 'translator' && (
          <VietnameseTranslator
            isOnline={isOnline}
            initialSubTab={translatorSubTab}
            selectedCountry={selectedCountry}
            onOpenVoiceSettings={() => setIsVoiceSettingsOpen(true)}
            onOpenBigScreen={setBigScreenPayload}
            onOpenCameraModal={() => setIsCameraModalOpen(true)}
          />
        )}

        {activeTab === 'restaurants' && (
          <RestaurantFinder
            ratesData={ratesData}
            isOnline={isOnline}
            itineraryState={itineraryState}
            onNavigateToItinerary={() => setActiveTab('trip')}
            onToggleOnlineMode={handleToggleOnlineMode}
            onOpenPermissionsModal={() => setIsPermissionsModalOpen(true)}
            onNavigateToAllergies={() => {
              setTranslatorSubTab('allergy');
              setActiveTab('translator');
            }}
            selectedCurrency={selectedCurrency}
            selectedCountry={selectedCountry}
          />
        )}

        {(activeTab === 'trip' || activeTab === 'itinerary' || activeTab === 'maps') && (
          <TripPlanner
            ratesData={ratesData}
            isOnline={isOnline}
            itineraryState={itineraryState}
            selectedCurrency={selectedCurrency}
            selectedCountry={selectedCountry}
            onStartFreeTour={handleStartFreeTour}
            onOpenPermissionsModal={() => setIsPermissionsModalOpen(true)}
            onOpenHotelModal={() => setIsHotelModalOpen(true)}
            onOpenBigScreen={setBigScreenPayload}
            onOpenCloudModal={handleOpenCloudModal}
            onOpenOfflinePackModal={() => setIsOfflinePackOpen(true)}
          />
        )}

        {activeTab === 'freetour' && (
          <FreeTourGuide
            initialPoi={freeTourTargetPoi}
            onClearInitialPoi={() => setFreeTourTargetPoi(null)}
            isOnline={isOnline}
            selectedCountry={selectedCountry}
          />
        )}
      </main>

      {/* Global Floating Audio Mini-Player (visible across tabs while Audioguía plays) */}
      <FloatingAudioMiniPlayer
        activeTab={activeTab}
        onOpenAudioGuide={() => handleTabChange('freetour')}
      />

      {/* Fixed Bottom Navigation for Mobile Devices */}
      <MobileBottomNav activeTab={activeTab} setActiveTab={handleTabChange} />
    </div>
  );
}
