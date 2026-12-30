import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  UtensilsCrossed,
  AlertCircle,
  Check,
  Copy,
  BookOpen,
  ShieldAlert,
  Languages,
  Star,
  Trash2,
  X,
  Sliders,
  Maximize2,
  ChevronDown,
  Camera,
} from 'lucide-react';
import { PhraseItem } from '../types';
import { TRAVEL_PHRASES } from '../data/phrases';
import { VIETNAMESE_DISHES } from '../data/dishes';
import { CountryProfile } from '../data/countries';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import {
  getDefaultTranslatorSubTab,
  getSavedCustomCards,
  saveCustomCard,
  deleteSavedCustomCard,
  CustomTranslationCard,
  subscribeSpeechState,
  stopAllSpeech,
  getSavedSpeechSettings,
  subscribeSpeechSettings,
  SpeechSettings,
} from '../utils/storage';
import { AllergyCardsSection } from './AllergyCardsSection';
import { ConversationMode, ConversationTargetPhrase } from './ConversationMode';
import { AudioWaveIndicator } from './AudioWaveIndicator';
import { BigScreenPayload } from './BigScreenCardModal';
import {
  getTimeGreetingForCountry,
  getCountryContextualPhrases,
} from '../utils/travelIntelligence';

const PHRASE_CATEGORY_LABELS: Record<string, string> = {
  cortesia: 'Cortesía',
  compras: 'Compras',
  comida: 'Comida',
  transporte: 'Transporte',
  emergencias: 'Emergencias',
  numeros: 'Números',
};

interface VietnameseTranslatorProps {
  isOnline: boolean;
  selectedCountry: CountryProfile;
  initialSubTab?: 'conversation' | 'phrases' | 'food' | 'allergy';
  onOpenVoiceSettings?: () => void;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
  onOpenCameraModal?: () => void;
}

export const VietnameseTranslator: React.FC<VietnameseTranslatorProps> = ({
  isOnline,
  selectedCountry,
  initialSubTab,
  onOpenVoiceSettings,
  onOpenBigScreen,
  onOpenCameraModal,
}) => {
  const [subTab, setSubTab] = useState<'conversation' | 'phrases' | 'food' | 'allergy'>(() => {
    if (initialSubTab) return initialSubTab;
    if (typeof window !== 'undefined') {
      if (window.location.hash.includes('conversation') || window.location.search.includes('conversation')) {
        return 'conversation';
      }
    }
    const saved = getDefaultTranslatorSubTab();
    if (saved === 'conversation' || saved === 'phrases' || saved === 'food' || saved === 'allergy') {
      return saved as any;
    }
    return 'conversation';
  });

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('frecuentes');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customCards, setCustomCards] = useState<CustomTranslationCard[]>(() => getSavedCustomCards());
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>(() => getSavedSpeechSettings());
  const [targetConversationPhrase, setTargetConversationPhrase] = useState<ConversationTargetPhrase | null>(null);
  const [speakingState, setSpeakingState] = useState<{
    isSpeaking: boolean;
    speakingId: string | null;
  }>({ isSpeaking: false, speakingId: null });
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [expandedDishIds, setExpandedDishIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setExpandedRowIds({});
    setExpandedDishIds({});
    setSelectedCategory('frecuentes');
  }, [selectedCountry.code]);

  const togglePhraseRow = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleDishRow = (id: string) => {
    setExpandedDishIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Subscribe to speech state changes
  useEffect(() => {
    const unsub = subscribeSpeechState((state) => {
      setSpeakingState({
        isSpeaking: state.isSpeaking,
        speakingId: state.speakingId,
      });
    });
    return unsub;
  }, []);

  // Subscribe to speech settings changes
  useEffect(() => {
    const unsub = subscribeSpeechSettings((s) => {
      setSpeechSettings(s);
    });
    return unsub;
  }, []);

  // Reload custom cards when switching tabs or when window focuses
  useEffect(() => {
    const handleFocus = () => {
      setCustomCards(getSavedCustomCards());
      setSpeechSettings(getSavedSpeechSettings());
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);

  const handleDeleteCustom = (id: string) => {
    const updated = deleteSavedCustomCard(id);
    setCustomCards(updated);
  };

  const handleToggleFavoritePhrase = (phrase: PhraseItem) => {
    const existing = customCards.find(
      (c) =>
        c.vi.trim().toLowerCase() === phrase.vietnamese.trim().toLowerCase() ||
        c.es.trim().toLowerCase() === phrase.spanish.trim().toLowerCase()
    );

    if (existing) {
      const updated = deleteSavedCustomCard(existing.id);
      setCustomCards(updated);
    } else {
      const catMap: Record<string, 'precios' | 'comida' | 'transporte' | 'cortesia' | 'emergencia'> = {
        compras: 'precios',
        comida: 'comida',
        transporte: 'transporte',
        cortesia: 'cortesia',
        emergencias: 'emergencia',
        numeros: 'precios',
      };
      const newCard: CustomTranslationCard = {
        id: `custom-fav-${phrase.id || Date.now()}`,
        label: phrase.spanish,
        category: catMap[phrase.category] || 'cortesia',
        en: phrase.spanish,
        es: phrase.spanish,
        vi: phrase.vietnamese,
        phonetic: phrase.phonetic || '',
        tip: phrase.toneTip || 'Guardada desde el Diccionario',
        createdAt: Date.now(),
      };
      const updated = saveCustomCard(newCard);
      setCustomCards(updated);
    }
  };

  const handleSendToConversation = (phrase: {
    spanish: string;
    vietnamese: string;
    phonetic?: string;
    toneTip?: string;
  }) => {
    setTargetConversationPhrase({
      es: phrase.spanish,
      vi: phrase.vietnamese,
      phonetic: phrase.phonetic,
      tip: phrase.toneTip,
    });
    setSubTab('conversation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const countryPhrases = useMemo(() => {
    const base = selectedCountry.isVietnamLegacy ? TRAVEL_PHRASES : selectedCountry.starterPhrases;
    const contextual = getCountryContextualPhrases(selectedCountry.code);
    if (contextual.length === 0) return base;
    const existingLower = new Set(base.map((p) => p.spanish.toLowerCase()));
    const extra = contextual.filter((p) => !existingLower.has(p.spanish.toLowerCase()));
    return [...extra, ...base];
  }, [selectedCountry]);

  const timeGreeting = useMemo(
    () => getTimeGreetingForCountry(selectedCountry),
    [selectedCountry]
  );

  const availableCategories = useMemo(() => {
    const present = new Set<string>(countryPhrases.map((p) => p.category));
    const ordered: { id: string; label: string }[] = [
      { id: 'frecuentes', label: selectedCountry.isVietnamLegacy ? 'Más usadas' : 'Todas' },
      { id: 'compras', label: 'Compras' },
      { id: 'comida', label: 'Comida' },
      { id: 'transporte', label: 'Transporte' },
      { id: 'cortesia', label: 'Cortesía' },
      { id: 'emergencias', label: 'Emergencias' },
      { id: 'numeros', label: 'Números' },
    ];
    const filtered = ordered.filter(
      (cat) => cat.id === 'frecuentes' || present.has(cat.id)
    );
    if (customCards.length > 0) {
      filtered.push({ id: 'guardadas', label: `Guardadas (${customCards.length})` });
    }
    return filtered;
  }, [countryPhrases, customCards.length, selectedCountry.isVietnamLegacy]);

  const countryDishes = useMemo(
    () => (selectedCountry.isVietnamLegacy ? VIETNAMESE_DISHES : selectedCountry.starterDishes),
    [selectedCountry]
  );

  // Filter phrases with custom cards sorted first
  const filteredPhrases = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const isSearching = Boolean(q);

    const catMap: Record<string, string> = {
      precios: 'compras',
      comida: 'comida',
      transporte: 'transporte',
      cortesia: 'cortesia',
      emergencia: 'emergencias',
    };

    const matchedCustomCards: (PhraseItem & { isCustom?: boolean })[] = selectedCountry.isVietnamLegacy
      ? customCards
          .filter((c) => {
            const targetCat = catMap[c.category] || 'cortesia';
            const matchesCat = isSearching || selectedCategory === 'guardadas' || selectedCategory === 'frecuentes' || targetCat === selectedCategory;
            const matchesQuery =
              !q ||
              c.es.toLowerCase().includes(q) ||
              c.vi.toLowerCase().includes(q) ||
              c.phonetic.toLowerCase().includes(q) ||
              (c.tip && c.tip.toLowerCase().includes(q));
            return matchesCat && matchesQuery;
          })
          .map((c) => ({
            id: c.id,
            category: (catMap[c.category] as any) || 'cortesia',
            spanish: c.es,
            vietnamese: c.vi,
            phonetic: c.phonetic,
            toneTip: c.tip || 'Tarjeta guardada en tus frases',
            priority: true,
            isCustom: true,
          }))
      : [];

    const matchedStaticPhrases = (selectedCategory === 'guardadas' && !isSearching)
      ? []
      : countryPhrases.filter((p) => {
          const matchesCat =
            isSearching ||
            (selectedCategory === 'frecuentes'
              ? selectedCountry.isVietnamLegacy
                ? p.priority
                : true
              : p.category === selectedCategory);
          const matchesQuery =
            !q ||
            p.spanish.toLowerCase().includes(q) ||
            p.vietnamese.toLowerCase().includes(q) ||
            p.phonetic.toLowerCase().includes(q) ||
            (p.toneTip && p.toneTip.toLowerCase().includes(q));
          return matchesCat && matchesQuery;
        });

    return [...matchedCustomCards, ...matchedStaticPhrases];
  }, [searchQuery, selectedCategory, customCards, countryPhrases, selectedCountry.isVietnamLegacy]);

  // Filter dishes
  const filteredDishes = useMemo(() => {
    return countryDishes.filter((d) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        !q ||
        d.nameVi.toLowerCase().includes(q) ||
        d.nameEs.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.ingredients.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, countryDishes]);

  const handleCopy = (text: string, id: string) => {
    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // Ignore clipboard fallback errors in restricted contexts
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSpeak = (text: string, id?: string) => {
    const playId = id || `phrase-${text.slice(0, 25)}`;
    if (speakingState.isSpeaking && speakingState.speakingId === playId) {
      stopAllSpeech();
      return;
    }
    speakLocalLanguage(text, selectedCountry.language.bcp47, playId);
  };

  const speedLabel =
    speechSettings.speedPreset === 'slow'
      ? '0.8x'
      : speechSettings.speedPreset === 'fast'
      ? '1.1x'
      : '0.95x';

  return (
    <div className="space-y-3.5 sm:space-y-4 w-full min-w-0">
      {/* COMPACT 1-ROW HEADER */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-baseline gap-2.5">
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#18181B] dark:text-[#F4F4F5] tracking-tight truncate">
            Traductor
          </h1>
          <span className="hidden sm:inline text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] truncate">
            {subTab === 'phrases'
              ? `${filteredPhrases.length} ${filteredPhrases.length === 1 ? 'frase' : 'frases'} sin conexión`
              : subTab === 'food'
              ? `${filteredDishes.length} platos típicos`
              : subTab === 'allergy'
              ? 'Tarjetas médicas para restaurantes'
              : selectedCountry.nameEs}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenCameraModal && (
            <button
              id="btn-open-camera-translator"
              type="button"
              onClick={onOpenCameraModal}
              className="min-h-[36px] px-3 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] hover:bg-[#FFE4E6] dark:hover:bg-[#381B1F] text-[#E5484D] dark:text-[#F06469] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              title="Traducir foto de cartel, carta o etiqueta"
              aria-label="Traducir foto con la cámara"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>Foto</span>
            </button>
          )}
          {onOpenVoiceSettings && (
            <button
              type="button"
              onClick={onOpenVoiceSettings}
              className="w-9 h-9 sm:w-auto sm:min-h-[36px] sm:px-3 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#2B2B33] hover:bg-[#F5F5F7] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-[0_1px_2px_rgba(24,24,27,0.04)]"
              title={`Voz ${speechSettings.gender === 'female' ? 'femenina' : 'masculina'} · ${speedLabel}`}
              aria-label={`Ajustes de voz (${speechSettings.gender === 'female' ? 'femenina' : 'masculina'}, ${speedLabel})`}
            >
              <Sliders className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#E5484D] dark:text-[#F06469]" />
              <span className="hidden sm:inline">Voz · {speedLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* SINGLE-ROW 4-TAB SEGMENTED CONTROL */}
      <div className="w-full">
        <div className="grid grid-cols-4 gap-1 bg-[#EFEFF2] dark:bg-[#1A1A1E] p-1 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33]">
          <button
            id="subtab-conversation"
            type="button"
            onClick={() => setSubTab('conversation')}
            className={`min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'conversation'
                ? 'bg-white dark:bg-[#26262E] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title="Traducción bidireccional y diálogo en vivo"
          >
            <Languages className={`hidden sm:inline-block w-3.5 h-3.5 shrink-0 ${subTab === 'conversation' ? 'text-[#E5484D] dark:text-[#F06469]' : 'text-[#71717A]'}`} />
            <span>En vivo</span>
          </button>

          <button
            id="subtab-phrases"
            type="button"
            onClick={() => setSubTab('phrases')}
            className={`min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'phrases'
                ? 'bg-white dark:bg-[#26262E] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title="Frases útiles y pronunciación offline"
          >
            <BookOpen className={`hidden sm:inline-block w-3.5 h-3.5 shrink-0 ${subTab === 'phrases' ? 'text-[#E5484D] dark:text-[#F06469]' : 'text-[#71717A]'}`} />
            <span>Frases</span>
          </button>

          <button
            id="subtab-food"
            type="button"
            onClick={() => setSubTab('food')}
            className={`min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'food'
                ? 'bg-white dark:bg-[#26262E] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title="Platos típicos e ingredientes"
          >
            <UtensilsCrossed className={`hidden sm:inline-block w-3.5 h-3.5 shrink-0 ${subTab === 'food' ? 'text-[#E5484D] dark:text-[#F06469]' : 'text-[#71717A]'}`} />
            <span>Platos</span>
          </button>

          <button
            id="subtab-allergy"
            type="button"
            onClick={() => setSubTab('allergy')}
            className={`min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'allergy'
                ? 'bg-white dark:bg-[#26262E] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title="Tarjetas médicas y alergias"
          >
            <ShieldAlert className={`hidden sm:inline-block w-3.5 h-3.5 shrink-0 ${subTab === 'allergy' ? 'text-[#E5484D] dark:text-[#F06469]' : 'text-[#71717A]'}`} />
            <span>Alergias</span>
          </button>
        </div>
      </div>

      {/* 0. TRADUCTOR EN VIVO (CONVERSATION MODE) */}
      {subTab === 'conversation' && (
        <ConversationMode
          isOnline={isOnline}
          selectedCountry={selectedCountry}
          targetPhrase={targetConversationPhrase}
          onClearTargetPhrase={() => setTargetConversationPhrase(null)}
          onNavigateTab={(tab) => setSubTab(tab)}
          onOpenVoiceSettings={onOpenVoiceSettings}
          onOpenBigScreen={onOpenBigScreen}
        />
      )}

      {/* 1. GUÍA & DICCIONARIO TAB (LIGHTWEIGHT EXPANDABLE LIST) */}
      {subTab === 'phrases' && (
        <div className="space-y-3 w-full min-w-0">
          {/* Compact Search & Smart Category Chips */}
          <div className="space-y-2.5">
            <div className="relative w-full min-w-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
              <input
                type="text"
                placeholder="Buscar frase (cuenta, precio, gracias, baño...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[42px] pl-10 pr-10 py-2 rounded-full border border-[#E7E7EC] dark:border-[#2B2B33] bg-white dark:bg-[#1A1A1E] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D] dark:focus:border-[#F06469] shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] cursor-pointer"
                  aria-label="Borrar búsqueda"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar w-full max-w-full overscroll-x-contain touch-pan-x">
              {availableCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-full whitespace-nowrap text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                    selectedCategory === cat.id
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F5F5F7] dark:hover:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Slim Time-of-Day Greeting Bar */}
          {timeGreeting && !searchQuery.trim() && (selectedCategory === 'frecuentes' || selectedCategory === 'cortesia') && (
            <div className="bg-[#FFF7F7] dark:bg-[#221618] border border-[#FECDD3] dark:border-[#542228] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#63636B] dark:text-[#A1A1AA] truncate">
                  {timeGreeting.momentLabel} · {timeGreeting.spanish}
                </div>
                <div className="flex items-baseline gap-x-2 flex-wrap">
                  <span className="font-display font-bold text-[15.5px] text-[#E5484D] dark:text-[#F06469] leading-snug">
                    {timeGreeting.local}
                  </span>
                  <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                    {timeGreeting.phonetic}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                <button
                  type="button"
                  onClick={() => handleSpeak(timeGreeting.local, `greeting-${selectedCountry.code}`)}
                  className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    speakingState.isSpeaking && speakingState.speakingId === `greeting-${selectedCountry.code}`
                      ? 'bg-[#E5484D] text-white'
                      : 'bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#E5484D] text-white dark:text-[#111113] dark:hover:text-white'
                  }`}
                  title="Escuchar saludo"
                  aria-label={`Escuchar saludo ${timeGreeting.local}`}
                >
                  <AudioWaveIndicator
                    isPlaying={speakingState.isSpeaking && speakingState.speakingId === `greeting-${selectedCountry.code}`}
                    size="sm"
                    colorClass="text-current"
                  />
                </button>
                {onOpenBigScreen && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBigScreen({
                        kind: 'phrase',
                        kicker: timeGreeting.momentLabel,
                        primaryText: timeGreeting.local,
                        secondaryText: timeGreeting.spanish,
                        phonetic: timeGreeting.phonetic,
                        speakText: timeGreeting.local,
                      })
                    }
                    className="w-9 h-9 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#FECDD3] dark:border-[#542228] hover:bg-[#FFE4E6] text-[#E5484D] dark:text-[#F06469] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title="Mostrar saludo en grande"
                    aria-label="Mostrar saludo en grande"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Search Result Bar */}
          {searchQuery.trim() && (
            <div className="flex items-center justify-between text-xs text-[#63636B] dark:text-[#A1A1AA] px-1">
              <span>
                {filteredPhrases.length} {filteredPhrases.length === 1 ? 'resultado' : 'resultados'} para{' '}
                <strong className="text-[#18181B] dark:text-[#F4F4F5] font-semibold">«{searchQuery}»</strong>
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#E5484D] dark:text-[#F06469] hover:underline font-semibold cursor-pointer"
              >
                Limpiar
              </button>
            </div>
          )}

          {/* Scannable Expandable Phrase List */}
          {filteredPhrases.length > 0 && (
            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl divide-y divide-[#F0F0F4] dark:divide-[#25252C] overflow-hidden shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-none">
              {filteredPhrases.map((phrase) => {
                const isSaved = customCards.some(
                  (c) =>
                    c.vi.trim().toLowerCase() === phrase.vietnamese.trim().toLowerCase() ||
                    c.es.trim().toLowerCase() === phrase.spanish.trim().toLowerCase()
                );
                const isPlayingThis =
                  speakingState.isSpeaking && speakingState.speakingId === `phrase-${phrase.id}`;
                const isExpanded = Boolean(expandedRowIds[phrase.id]);

                return (
                  <div
                    key={phrase.id}
                    className={`transition-colors ${
                      phrase.isCustom ? 'bg-[#FFFDFD] dark:bg-[#201618]' : ''
                    } ${isExpanded ? 'bg-[#FAFAFB] dark:bg-[#16161A]' : ''}`}
                  >
                    {/* Compact Scannable Row (~78px) */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => togglePhraseRow(phrase.id)}
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-0 text-left cursor-pointer group focus:outline-none"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13.5px] font-semibold text-[#18181B] dark:text-[#F4F4F5] leading-snug truncate">
                            {phrase.spanish}
                          </span>
                          {isSaved && (
                            <Star className="w-3 h-3 shrink-0 text-[#E5484D] dark:text-[#F06469] fill-current" />
                          )}
                        </div>
                        <div className="text-[16px] sm:text-[17px] font-bold text-[#E5484D] dark:text-[#F06469] leading-snug mt-0.5 break-words">
                          {phrase.vietnamese}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-[#63636B] dark:text-[#A1A1AA]">
                          <span className="truncate">{phrase.phonetic}</span>
                          <ChevronDown
                            aria-hidden="true"
                            className={`w-3.5 h-3.5 shrink-0 text-[#8E8E98] transition-transform duration-150 ${
                              isExpanded ? 'rotate-180 text-[#E5484D]' : 'group-hover:text-[#18181B]'
                            }`}
                          />
                        </div>
                      </button>

                      {/* 1-Tap Fixed-Size Circular Audio Button (0 layout shift) */}
                      <button
                        type="button"
                        onClick={() => handleSpeak(phrase.vietnamese, `phrase-${phrase.id}`)}
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95 ${
                          isPlayingThis
                            ? 'bg-[#E5484D] text-white'
                            : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E5484D] text-[#18181B] dark:text-[#F4F4F5] hover:text-white'
                        }`}
                        title={
                          isPlayingThis
                            ? 'Detener audio'
                            : `Escuchar «${phrase.spanish}»`
                        }
                        aria-label={
                          isPlayingThis
                            ? `Detener pronunciación de ${phrase.spanish}`
                            : `Escuchar pronunciación de ${phrase.spanish}`
                        }
                      >
                        <AudioWaveIndicator
                          isPlaying={isPlayingThis}
                          size="sm"
                          colorClass="text-current"
                        />
                      </button>
                    </div>

                    {/* Smooth Expanded Action & Note Drawer */}
                    {isExpanded && (
                      <div className="px-4 pb-3.5 pt-0.5 space-y-2.5 animate-fade-in">
                        {phrase.toneTip && (
                          <p className="text-[12.5px] text-[#52525B] dark:text-[#C8C8D0] leading-relaxed bg-white dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2B2B33] rounded-xl px-3 py-2">
                            {phrase.toneTip}
                          </p>
                        )}

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenBigScreen) {
                                onOpenBigScreen({
                                  kind: 'phrase',
                                  kicker: `En ${selectedCountry.language.nameEs.toLowerCase()}`,
                                  primaryText: phrase.vietnamese,
                                  secondaryText: phrase.spanish,
                                  phonetic: phrase.phonetic,
                                  note: phrase.toneTip,
                                  speakText: phrase.vietnamese,
                                });
                              } else {
                                handleSendToConversation(phrase);
                              }
                            }}
                            className="min-h-[36px] px-3 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] text-white dark:text-[#111113] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                            <span>En grande</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(phrase.vietnamese, phrase.id)}
                            className="min-h-[36px] min-w-[88px] px-3 rounded-full bg-white dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323C] hover:bg-[#F3F3F5] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === phrase.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400 stroke-[2.5]" />
                                <span className="text-emerald-700 dark:text-emerald-400">Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 shrink-0 text-[#63636B] dark:text-[#A1A1AA]" />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleFavoritePhrase(phrase)}
                            className={`min-h-[36px] px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              isSaved
                                ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border-[#FECDD3] dark:border-[#542228]'
                                : 'bg-white dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border-[#E7E7EC] dark:border-[#32323C] hover:text-[#18181B]'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 shrink-0 ${isSaved ? 'fill-current' : ''}`} />
                            <span>{isSaved ? 'Guardada' : 'Guardar'}</span>
                          </button>

                          {phrase.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustom(phrase.id)}
                              className="min-h-[36px] px-2.5 rounded-full text-xs font-semibold text-[#8E8E98] hover:text-[#E5484D] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] inline-flex items-center gap-1 transition-colors cursor-pointer"
                              aria-label="Eliminar frase guardada"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <span className="ml-auto text-[11px] font-medium text-[#8E8E98] dark:text-[#71717A] hidden sm:inline">
                            {PHRASE_CATEGORY_LABELS[phrase.category] || phrase.category}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {filteredPhrases.length === 0 && (
            <div className="text-center py-10 px-4 bg-white dark:bg-[#1A1A1E] rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] text-sm space-y-3">
              <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                No hay frases que coincidan con «{searchQuery}».
              </p>
              <p className="text-xs max-w-md mx-auto">
                Escribe la frase en el traductor en vivo para obtener traducción y voz al instante.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Limpiar búsqueda
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('conversation')}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Ir a En vivo
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. FOOD MENU DECODER TAB */}
      {subTab === 'food' && (
        <div className="space-y-4">
          {/* Clean Search Bar */}
          <div className="relative w-full min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
            <input
              type="text"
              placeholder={`Buscar plato o ingrediente de ${selectedCountry.nameEs}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-full border border-[#E7E7EC] dark:border-[#2B2B33] bg-white dark:bg-[#1A1A1E] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D] dark:focus:border-[#F06469] shadow-[0_1px_3px_rgba(24,24,27,0.04)] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] cursor-pointer"
                aria-label="Borrar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {filteredDishes.length > 0 && (
            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl divide-y divide-[#F0F0F4] dark:divide-[#25252C] shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-none overflow-hidden">
              {filteredDishes.map((dish) => {
                const isPlayingDish = speakingState.isSpeaking && speakingState.speakingId === `dish-${dish.id}`;
                const isExpanded = Boolean(expandedDishIds[dish.id]);
                return (
                  <div key={dish.id} className="min-w-0">
                    {/* Compact Scannable Dish Row */}
                    <div className="flex items-center gap-3 px-4 py-3 hover:bg-[#FAFAFC] dark:hover:bg-[#202026] transition-colors">
                      <button
                        type="button"
                        onClick={() => toggleDishRow(dish.id)}
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-0 text-left cursor-pointer py-0.5 focus:outline-none"
                      >
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-[16px] font-bold font-display text-[#E5484D] dark:text-[#F06469] leading-snug break-words">
                            {dish.nameVi}
                          </span>
                          <span className="text-[13px] font-semibold text-[#18181B] dark:text-[#F4F4F5] leading-snug break-words">
                            {dish.nameEs}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                          <span className="truncate">
                            /{dish.phonetic}/ · {dish.category}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                              isExpanded ? 'rotate-180 text-[#E5484D] dark:text-[#F06469]' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {/* Fixed-size circular audio button (0px layout shift) */}
                      <button
                        type="button"
                        onClick={() => handleSpeak(dish.nameVi, `dish-${dish.id}`)}
                        className={`w-10 h-10 rounded-full transition-colors cursor-pointer shrink-0 active:scale-95 flex items-center justify-center ${
                          isPlayingDish
                            ? 'bg-[#E5484D] text-white'
                            : 'bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white'
                        }`}
                        title="Escuchar pronunciación del plato"
                        aria-label={`Escuchar ${dish.nameVi}`}
                      >
                        <AudioWaveIndicator
                          isPlaying={isPlayingDish}
                          size="md"
                          colorClass={isPlayingDish ? 'text-white' : 'text-current'}
                        />
                      </button>
                    </div>

                    {/* Expanded Dish Details Drawer */}
                    {isExpanded && (
                      <div className="px-4 pb-3.5 pt-2.5 bg-[#FAFAFC] dark:bg-[#16161A] border-t border-[#F0F0F4] dark:border-[#25252C] space-y-2.5">
                        <p className="text-[13px] text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed">
                          {dish.description}
                        </p>

                        <div className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                          <strong className="text-[#18181B] dark:text-[#F4F4F5] font-semibold">Ingredientes: </strong>
                          <span>{dish.ingredients.join(' · ')}</span>
                        </div>

                        <div className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed">
                          <strong className="text-[#E5484D] dark:text-[#F06469] font-semibold">Cómo pedirlo: </strong>
                          <span>{dish.howToOrderTip}</span>
                        </div>

                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-[#63636B] dark:text-[#A1A1AA] flex items-center gap-1.5 min-w-0">
                            <AlertCircle className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0" />
                            <span>
                              {dish.dietaryNotes} · {dish.region}
                            </span>
                          </div>

                          {onOpenBigScreen && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenBigScreen({
                                  kind: 'dish',
                                  kicker: 'Para mostrar al camarero',
                                  primaryText: selectedCountry.isVietnamLegacy
                                    ? `Cho tôi 1 ${dish.nameVi}`
                                    : dish.nameVi,
                                  secondaryText: `${dish.nameEs} (1 ración, por favor)`,
                                  phonetic: dish.phonetic,
                                  note: dish.howToOrderTip,
                                  speakText: selectedCountry.isVietnamLegacy
                                    ? `Cho tôi một ${dish.nameVi}, cảm ơn`
                                    : dish.nameVi,
                                })
                              }
                              className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white border border-[#FECDD3] dark:border-[#542228] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              title="Enseñar el plato en pantalla grande al camarero"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                              <span>Pedir en grande</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {filteredDishes.length === 0 && (
            <div className="text-center py-10 bg-white dark:bg-[#1A1A1E] rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] text-sm">
              No se encontraron platos con «{searchQuery}» en {selectedCountry.nameEs}. Prueba buscando por ingrediente o categoría.
            </div>
          )}
        </div>
      )}

      {/* 3. DIETARY / ALLERGY CARD GENERATOR */}
      {subTab === 'allergy' && (
        <AllergyCardsSection isOnline={isOnline} selectedCountry={selectedCountry} />
      )}
    </div>
  );
};
