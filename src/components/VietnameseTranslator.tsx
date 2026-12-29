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
import { EditorialBanner } from './EditorialBanner';
import { EDITORIAL_IMAGES } from '../utils/editorialImages';
import { BigScreenPayload } from './BigScreenCardModal';

interface VietnameseTranslatorProps {
  isOnline: boolean;
  selectedCountry: CountryProfile;
  initialSubTab?: 'conversation' | 'phrases' | 'food' | 'allergy';
  onOpenVoiceSettings?: () => void;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
}

export const VietnameseTranslator: React.FC<VietnameseTranslatorProps> = ({
  isOnline,
  selectedCountry,
  initialSubTab,
  onOpenVoiceSettings,
  onOpenBigScreen,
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

  const countryPhrases = useMemo(
    () => (selectedCountry.isVietnamLegacy ? TRAVEL_PHRASES : selectedCountry.starterPhrases),
    [selectedCountry]
  );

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
            !selectedCountry.isVietnamLegacy ||
            (selectedCategory === 'frecuentes' ? p.priority : p.category === selectedCategory);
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
    navigator.clipboard.writeText(text);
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

  const headerSubtitle =
    subTab === 'conversation'
      ? isOnline
        ? 'Habla o escribe para traducir al instante con pronunciación guiada'
        : 'Sin conexión · Usa los atajos rápidos o el diccionario local'
      : subTab === 'phrases'
      ? `Pronunciación fonética y audio sin conexión · ${filteredPhrases.length} ${filteredPhrases.length === 1 ? 'frase' : 'frases'}`
      : subTab === 'food'
      ? `Ingredientes, pronunciación y cómo pedir · ${filteredDishes.length} ${filteredDishes.length === 1 ? 'plato' : 'platos'}`
      : 'Fichas claras a pantalla completa para mostrar en restaurantes';

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* UNIFIED EDITORIAL HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#0E5E4D]">
            {selectedCountry.flag} {selectedCountry.nameEs} · {selectedCountry.language.nameEs}
          </p>
          <h1 className="font-serif font-semibold text-2xl sm:text-3xl text-[#10231F] tracking-[-0.02em] text-balance mt-0.5">
            Traductor y frases
          </h1>
          <p className="text-sm text-[#4C615B] mt-1">
            {headerSubtitle}
          </p>
        </div>

        {onOpenVoiceSettings && (
          <button
            type="button"
            onClick={onOpenVoiceSettings}
            className="min-h-[40px] px-4 py-2 rounded-full card-editorial hover:bg-[#E9F3EF] text-[#10231F] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shrink-0 whitespace-nowrap"
            title="Ajustar velocidad y tipo de voz"
          >
            <Sliders className="w-3.5 h-3.5 text-[#0E5E4D]" />
            <span>
              Voz {speechSettings.gender === 'female' ? 'femenina' : 'masculina'} · {speedLabel}
            </span>
          </button>
        )}
      </div>

      {/* 4-TAB SEGMENTED CONTROL */}
      <div className="w-full">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-[#E9ECE8] p-1 rounded-xl">
          <button
            id="subtab-conversation"
            type="button"
            onClick={() => setSubTab('conversation')}
            className={`min-h-[44px] py-2 px-3 rounded-lg text-[13px] font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              subTab === 'conversation'
                ? 'bg-white text-[#10231F] font-semibold shadow-2xs'
                : 'text-[#4C615B] hover:text-[#10231F]'
            }`}
            title="Traducción bidireccional y diálogo en vivo"
          >
            <Languages className={`w-4 h-4 shrink-0 ${subTab === 'conversation' ? 'text-[#0E5E4D]' : 'text-[#5A6E67]'}`} />
            <span>En vivo</span>
          </button>

          <button
            id="subtab-phrases"
            type="button"
            onClick={() => setSubTab('phrases')}
            className={`min-h-[44px] py-2 px-3 rounded-lg text-[13px] font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              subTab === 'phrases'
                ? 'bg-white text-[#10231F] font-semibold shadow-2xs'
                : 'text-[#4C615B] hover:text-[#10231F]'
            }`}
            title="Frases útiles y pronunciación offline"
          >
            <BookOpen className={`w-4 h-4 shrink-0 ${subTab === 'phrases' ? 'text-[#0E5E4D]' : 'text-[#5A6E67]'}`} />
            <span>Frases</span>
          </button>

          <button
            id="subtab-food"
            type="button"
            onClick={() => setSubTab('food')}
            className={`min-h-[44px] py-2 px-3 rounded-lg text-[13px] font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              subTab === 'food'
                ? 'bg-white text-[#10231F] font-semibold shadow-2xs'
                : 'text-[#4C615B] hover:text-[#10231F]'
            }`}
            title="Platos típicos e ingredientes"
          >
            <UtensilsCrossed className={`w-4 h-4 shrink-0 ${subTab === 'food' ? 'text-[#0E5E4D]' : 'text-[#5A6E67]'}`} />
            <span>Platos</span>
          </button>

          <button
            id="subtab-allergy"
            type="button"
            onClick={() => setSubTab('allergy')}
            className={`min-h-[44px] py-2 px-3 rounded-lg text-[13px] font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              subTab === 'allergy'
                ? 'bg-white text-[#10231F] font-semibold shadow-2xs'
                : 'text-[#4C615B] hover:text-[#10231F]'
            }`}
            title="Tarjetas médicas y alergias"
          >
            <ShieldAlert className={`w-4 h-4 shrink-0 ${subTab === 'allergy' ? 'text-[#C2272D]' : 'text-[#5A6E67]'}`} />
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

      {/* 1. GUÍA & DICCIONARIO TAB */}
      {subTab === 'phrases' && (
        <div className="space-y-4 w-full min-w-0">
          {/* Clean Search & Category Filter Toolbar */}
          <div className="space-y-3">
            <div className="relative w-full min-w-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#4E635D]" />
              <input
                type="text"
                placeholder="Buscar frase (cuenta, cuánto vale, gracias, baño...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-[#D7DFDA] bg-white text-sm text-[#11221E] placeholder:text-[#6B7E78] focus:outline-none focus:ring-2 focus:ring-[#0F6251]/20 focus:border-[#0F6251] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] cursor-pointer"
                  aria-label="Borrar búsqueda"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar w-full max-w-full overscroll-x-contain touch-pan-x">
              {[
                { id: 'frecuentes', label: 'Más usadas' },
                { id: 'compras', label: 'Compras' },
                { id: 'comida', label: 'Comida' },
                { id: 'transporte', label: 'Transporte' },
                { id: 'cortesia', label: 'Cortesía' },
                { id: 'emergencias', label: 'Emergencias' },
                { id: 'numeros', label: 'Números' },
                ...(customCards.length > 0
                  ? [{ id: 'guardadas', label: `Guardadas (${customCards.length})` }]
                  : []),
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[38px] px-3.5 py-2 rounded-full whitespace-nowrap text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                    selectedCategory === cat.id
                      ? 'bg-[#11221E] text-white border-[#11221E]'
                      : 'bg-white hover:bg-[#E8ECE9] text-[#4E635D] hover:text-[#11221E] border-[#D7DFDA]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Search Result Bar */}
          {searchQuery.trim() && (
            <div className="flex items-center justify-between text-xs text-[#4E635D] px-1">
              <span>
                {filteredPhrases.length} {filteredPhrases.length === 1 ? 'resultado' : 'resultados'} para{' '}
                <strong className="text-[#11221E] font-semibold">«{searchQuery}»</strong>
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#0F6251] hover:underline font-semibold cursor-pointer"
              >
                Limpiar
              </button>
            </div>
          )}

          {/* Phrases list */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 w-full min-w-0">
            {filteredPhrases.map((phrase) => {
              const isSaved = customCards.some(
                (c) =>
                  c.vi.trim().toLowerCase() === phrase.vietnamese.trim().toLowerCase() ||
                  c.es.trim().toLowerCase() === phrase.spanish.trim().toLowerCase()
              );
              const isPlayingThis = speakingState.isSpeaking && speakingState.speakingId === `phrase-${phrase.id}`;

              return (
                <div
                  key={phrase.id}
                  className={`rounded-2xl p-4 sm:p-5 border transition-colors flex flex-col justify-between min-w-0 break-words ${
                    phrase.isCustom
                      ? 'bg-[#EAF5F1]/45 border-[#CBE4DB] hover:border-[#0F6251]'
                      : 'bg-white border-[#D7DFDA] hover:border-[#0F6251]/55'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0F6251]">
                        {phrase.isCustom
                          ? 'Guardada'
                          : phrase.priority
                          ? `${phrase.category} · Esencial`
                          : phrase.category}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleToggleFavoritePhrase(phrase)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isSaved
                            ? 'bg-[#EAF5F1] text-[#0F6251]'
                            : 'text-[#6B7E78] hover:text-[#0F6251] hover:bg-[#F4F6F3]'
                        }`}
                        title={isSaved ? 'Guardada en tus atajos' : 'Guardar en tus atajos'}
                        aria-label={isSaved ? 'Quitar de guardadas' : 'Guardar frase'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#0F6251] text-[#0F6251]' : ''}`} />
                      </button>
                    </div>

                    <h4 className="font-serif font-bold text-[17px] sm:text-lg text-[#10231F] leading-snug break-words">
                      {phrase.spanish}
                    </h4>

                    <div className="pt-1 space-y-1.5">
                      <div className="text-[19px] sm:text-xl font-bold text-[#0E5E4D] font-sans tracking-[-0.01em] break-words">
                        {phrase.vietnamese}
                      </div>
                      <div className="text-[13px] text-[#4C615B] font-mono break-words">
                        <span className="text-[#5E726B] font-sans mr-1">Fonética:</span>
                        <strong className="text-[#10231F] font-semibold">{phrase.phonetic}</strong>
                      </div>
                    </div>

                    {phrase.toneTip && (
                      <p className="text-[13px] text-[#4C615B] leading-relaxed pt-1">
                        {phrase.toneTip}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3.5 mt-3.5 border-t border-[#E3E8E5] flex-wrap">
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
                      className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF5F1] hover:bg-[#DCEEE8] text-[#0F6251] border border-[#CBE4DB] text-xs font-semibold transition-colors cursor-pointer active:scale-95 whitespace-nowrap"
                      title="Mostrar esta frase a pantalla completa con alto contraste"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#0F6251]" />
                      <span>Mostrar grande</span>
                    </button>

                    <div className="flex items-center gap-2 ml-auto">
                      {phrase.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(phrase.id)}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B7E78] hover:text-[#C2272D] transition-colors cursor-pointer hover:bg-[#FDF2F2]"
                          title="Eliminar frase guardada"
                          aria-label="Eliminar frase guardada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSpeak(phrase.vietnamese, `phrase-${phrase.id}`)}
                        className={`min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border whitespace-nowrap ${
                          isPlayingThis
                            ? 'bg-[#0F6251] text-white border-[#0F6251]'
                            : 'bg-[#11221E] hover:bg-[#0F6251] text-white border-[#11221E] hover:border-[#0F6251]'
                        }`}
                        title="Reproducir pronunciación en vietnamita"
                      >
                        <AudioWaveIndicator
                          isPlaying={isPlayingThis}
                          size="sm"
                          colorClass="text-white"
                        />
                        <span>{isPlayingThis ? 'Hablando' : 'Escuchar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(phrase.vietnamese, phrase.id)}
                        className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] active:scale-95 text-[#11221E] border border-[#D7DFDA] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        title="Copiar texto en vietnamita"
                      >
                        {copiedId === phrase.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#0F6251] stroke-[2.5]" />
                            <span className="text-[#0F6251]">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#4E635D]" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredPhrases.length === 0 && (
            <div className="text-center py-10 px-4 bg-white rounded-2xl border border-[#D7DFDA] text-[#4E635D] text-sm space-y-3">
              <p className="font-semibold text-[#11221E]">
                No hay frases que coincidan con «{searchQuery}».
              </p>
              <p className="text-xs text-[#4E635D] max-w-md mx-auto">
                Escribe la frase en el traductor en vivo para obtener traducción y voz al instante.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#11221E] border border-[#D7DFDA] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Limpiar búsqueda
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('conversation')}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white text-xs font-semibold transition-colors cursor-pointer"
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
          <EditorialBanner
            imageSrc={EDITORIAL_IMAGES.streetFood}
            imageAlt={`Gastronomía típica de ${selectedCountry.nameEs}`}
            kicker={`Guía culinaria · ${selectedCountry.nameEs}`}
            title={<h2>Descifra la carta en {selectedCountry.nameEs}</h2>}
            subtitle="Ingredientes clave, pronunciación al pedir y consejos locales"
            compact
          />

          {/* Clean Search Bar */}
          <div className="relative w-full min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#4E635D]" />
            <input
              type="text"
              placeholder={`Buscar plato o ingrediente de ${selectedCountry.nameEs}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-[#D7DFDA] bg-white text-sm text-[#11221E] placeholder:text-[#6B7E78] focus:outline-none focus:ring-2 focus:ring-[#0F6251]/20 focus:border-[#0F6251] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#4E635D] hover:text-[#11221E] hover:bg-[#F4F6F3] cursor-pointer"
                aria-label="Borrar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 w-full min-w-0">
            {filteredDishes.map((dish) => {
              const isPlayingDish = speakingState.isSpeaking && speakingState.speakingId === `dish-${dish.id}`;
              return (
                <div
                  key={dish.id}
                  className="card-editorial rounded-2xl p-4 sm:p-5 hover:border-[#0E5E4D]/55 transition-colors flex flex-col justify-between min-w-0 break-words"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[#0E5E4D]">
                          {dish.category} · {dish.region}
                        </div>
                        <h3 className="text-xl font-bold text-[#10231F] mt-0.5 font-serif">
                          {dish.nameVi}
                        </h3>
                        <p className="text-[13px] font-medium text-[#4C615B] mt-0.5">
                          {dish.nameEs}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSpeak(dish.nameVi, `dish-${dish.id}`)}
                        className={`w-11 h-11 rounded-full border transition-colors cursor-pointer shrink-0 active:scale-95 flex items-center justify-center ${
                          isPlayingDish
                            ? 'bg-[#0E5E4D] text-white border-[#0E5E4D]'
                            : 'bg-[#E9F3EF] hover:bg-[#0E5E4D] border-[#CBE0D7] text-[#0E5E4D] hover:text-white'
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

                    <div className="text-[13px] text-[#4C615B] font-mono">
                      <span className="text-[#5E726B] font-sans">Pronunciación: </span>
                      <strong className="text-[#10231F] font-semibold">{dish.phonetic}</strong>
                    </div>

                    <p className="text-[13px] sm:text-sm text-[#4C615B] leading-relaxed">
                      {dish.description}
                    </p>

                    <div className="text-[13px] text-[#4C615B]">
                      <strong className="text-[#10231F] font-semibold">Ingredientes: </strong>
                      <span>{dish.ingredients.join(' · ')}</span>
                    </div>

                    <div className="pt-3 border-t border-[#E6EBE7] space-y-1">
                      <div className="font-semibold text-[#0E5E4D] text-xs">
                        Cómo pedirlo
                      </div>
                      <p className="text-[13px] text-[#10231F] leading-relaxed">{dish.howToOrderTip}</p>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-[#E6EBE7] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="text-xs text-[#4C615B] flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="w-3.5 h-3.5 text-[#0E5E4D] shrink-0" />
                      <span>{dish.dietaryNotes}</span>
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
                        className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#E9F3EF] hover:bg-[#DCEEE8] text-[#0E5E4D] border border-[#CBE0D7] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        title="Enseñar el plato en pantalla grande al camarero"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Pedir en grande</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filteredDishes.length === 0 && (
            <div className="text-center py-10 bg-white rounded-2xl border border-[#D7DFDA] text-[#4E635D] text-sm">
              No se encontraron platos con «{searchQuery}» en {selectedCountry.nameEs}. Prueba buscando por ingrediente o categoría.
            </div>
          )}
        </div>
      )}

      {/* 3. DIETARY / ALLERGY CARD GENERATOR */}
      {subTab === 'allergy' && (
        <AllergyCardsSection isOnline={isOnline} />
      )}
    </div>
  );
};
