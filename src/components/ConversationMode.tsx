import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  ExternalLink,
  Copy,
  Check,
  ArrowLeftRight,
  Maximize2,
  X,
  Bookmark,
  BookmarkCheck,
  WifiOff,
  BookOpen,
  UtensilsCrossed,
  ShieldAlert,
  Send,
  Volume2,
  VolumeX,
  Clock,
} from 'lucide-react';
import {
  speakVietnamese,
  speakSpanish,
  speakEnglish,
  openGoogleTranslate,
  CustomTranslationCard,
  getSavedCustomCards,
  saveCustomCard,
  deleteSavedCustomCard,
  subscribeSpeechState,
  stopAllSpeech,
} from '../utils/storage';
import { TRAVEL_PHRASES } from '../data/phrases';
import { CountryProfile } from '../data/countries';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { requestMicrophonePermission } from '../utils/permissions';
import { AudioWaveIndicator } from './AudioWaveIndicator';
import { BigScreenPayload } from './BigScreenCardModal';

export interface ConversationTargetPhrase {
  es: string;
  vi: string;
  phonetic?: string;
  tip?: string;
}

interface ConversationModeProps {
  isOnline: boolean;
  selectedCountry: CountryProfile;
  targetPhrase?: ConversationTargetPhrase | null;
  onClearTargetPhrase?: () => void;
  onNavigateTab?: (tab: 'phrases' | 'food' | 'allergy') => void;
  onOpenVoiceSettings?: () => void;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
}

interface HistoryEntry {
  id: string;
  direction: 'traveler-to-vi' | 'vi-to-traveler';
  source: string;
  translated: string;
  phonetic: string;
  tip: string;
}

const STARTER_EXAMPLES = [
  {
    es: '¿Cuánto cuesta esto?',
    en: 'How much is this?',
    vi: 'Cái này bao nhiêu tiền vậy ạ?',
    phonetic: 'Cai nay bao nyew tien vay ah?',
    tip: 'Pregunta universal para tiendas y puestos callejeros.',
  },
  {
    es: 'La cuenta, por favor',
    en: 'The bill, please',
    vi: 'Em ơi, tính tiền giúp tôi với!',
    phonetic: 'Em oy, tin tien zoop toi voy!',
    tip: '«Em ơi» es el saludo cordial habitual para camareros.',
  },
  {
    es: 'Sin picante, por favor',
    en: 'Not spicy, please',
    vi: 'Làm ơn đừng cho ớt, không cay nhé!',
    phonetic: 'Lam on dung cho ot, khong cay nye!',
    tip: 'Útil en sopas donde suelen añadir guindilla fresca.',
  },
  {
    es: '¿Dónde está el baño?',
    en: 'Where is the bathroom?',
    vi: 'Nhà vệ sinh ở đâu vậy ạ?',
    phonetic: 'Nya ve sin o dau vay ah?',
    tip: 'Expresión educada para preguntar por los aseos.',
  },
];

export const ConversationMode: React.FC<ConversationModeProps> = ({
  isOnline,
  selectedCountry,
  targetPhrase,
  onClearTargetPhrase,
  onNavigateTab,
  onOpenBigScreen,
}) => {
  const localLang = selectedCountry.language;
  const activeStarterExamples = selectedCountry.isVietnamLegacy
    ? STARTER_EXAMPLES
    : selectedCountry.starterPhrases.slice(0, 4).map((p) => ({
        es: p.spanish,
        en: p.spanish,
        vi: p.vietnamese,
        phonetic: p.phonetic,
        tip: p.toneTip || `Expresión habitual en ${selectedCountry.nameEs}.`,
      }));
  const [direction, setDirection] = useState<'traveler-to-vi' | 'vi-to-traveler'>('traveler-to-vi');
  const [travelerLang, setTravelerLang] = useState<'es' | 'en'>('es');
  const [inputText, setInputText] = useState<string>('');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [phoneticText, setPhoneticText] = useState<string>('');
  const [tipText, setTipText] = useState<string>('');

  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [customCards, setCustomCards] = useState<CustomTranslationCard[]>(() =>
    getSavedCustomCards()
  );

  const [speakingState, setSpeakingState] = useState<{
    isSpeaking: boolean;
    speakingId: string | null;
  }>({ isSpeaking: false, speakingId: null });

  const recognitionRef = useRef<any>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  useEffect(() => {
    const unsub = subscribeSpeechState((state) => {
      setSpeakingState({
        isSpeaking: state.isSpeaking,
        speakingId: state.speakingId,
      });
    });
    return unsub;
  }, []);

  // Accept incoming phrase handoff from other sections
  useEffect(() => {
    if (targetPhrase) {
      setDirection('traveler-to-vi');
      setInputText(targetPhrase.es);
      setTranslatedText(targetPhrase.vi);
      setPhoneticText(targetPhrase.phonetic || '');
      setTipText(targetPhrase.tip || '');
      if (onClearTargetPhrase) {
        onClearTargetPhrase();
      }
    }
  }, [targetPhrase, onClearTargetPhrase]);

  // Reset active translation when country switches
  useEffect(() => {
    setInputText('');
    setTranslatedText('');
    setPhoneticText('');
    setTipText('');
    setDirection('traveler-to-vi');
  }, [selectedCountry.code]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const isTravelerToVi = direction === 'traveler-to-vi';
  const currentViText = isTravelerToVi ? translatedText : inputText;
  const currentEsText = isTravelerToVi ? inputText : translatedText;

  const isCurrentSaved = Boolean(
    currentViText.trim() &&
      customCards.some(
        (c) => c.vi.trim().toLowerCase() === currentViText.trim().toLowerCase()
      )
  );

  const pushHistory = (entry: Omit<HistoryEntry, 'id'>) => {
    setHistory((prev) => {
      const deduped = prev.filter(
        (item) => item.source.toLowerCase() !== entry.source.toLowerCase()
      );
      return [{ ...entry, id: `h-${Date.now()}` }, ...deduped].slice(0, 6);
    });
  };

  const handleToggleDirection = () => {
    const nextDir = isTravelerToVi ? 'vi-to-traveler' : 'traveler-to-vi';
    setDirection(nextDir);
    if (translatedText) {
      setInputText(translatedText);
      setTranslatedText(inputText);
    } else {
      setInputText('');
      setTranslatedText('');
      setPhoneticText('');
      setTipText('');
    }
  };

  const handleTranslate = async (overrideText?: string) => {
    const textToTranslate = (overrideText !== undefined ? overrideText : inputText).trim();
    if (!textToTranslate) return;

    setIsTranslating(true);
    const isViToTraveler = direction === 'vi-to-traveler';
    const sourceLang = isViToTraveler ? localLang.code : travelerLang;
    const targetLang = isViToTraveler ? travelerLang : localLang.code;

    try {
      if (isOnline) {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: textToTranslate,
            sourceLang,
            targetLang,
            targetLanguageName: isViToTraveler
              ? travelerLang === 'es'
                ? 'Español'
                : 'English'
              : localLang.nameEs,
            countryName: selectedCountry.nameEs,
          }),
        });
        const data = await res.json();
        if (data && data.translation) {
          const resultText =
            data.translation.translatedText || data.translation.vietnamese || textToTranslate;
          const pho = data.translation.phonetic || '';
          const tip = data.translation.tip || '';

          setTranslatedText(resultText);
          setPhoneticText(pho);
          setTipText(tip);
          pushHistory({
            direction,
            source: textToTranslate,
            translated: resultText,
            phonetic: pho,
            tip,
          });

          if (autoSpeak) {
            if (isViToTraveler) {
              if (travelerLang === 'es') speakSpanish(resultText, 'live-output');
              else speakEnglish(resultText, 'live-output');
            } else {
              speakLocalLanguage(resultText, localLang.bcp47, 'live-output');
            }
          }
          return;
        }
      }

      // Offline fallback using active country phrasebook
      const normalized = textToTranslate
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      const poolPhrases = selectedCountry.isVietnamLegacy
        ? TRAVEL_PHRASES
        : selectedCountry.starterPhrases;

      const starterMatch = activeStarterExamples.find(
        (s) =>
          s.es.toLowerCase().includes(textToTranslate.toLowerCase()) ||
          s.en.toLowerCase().includes(textToTranslate.toLowerCase())
      );
      const phraseMatch = poolPhrases.find((p) => {
        const pNorm = p.spanish
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return normalized.includes(pNorm) || pNorm.includes(normalized);
      });

      if (starterMatch) {
        const out = isViToTraveler ? starterMatch.es : starterMatch.vi;
        setTranslatedText(out);
        setPhoneticText(starterMatch.phonetic);
        setTipText(starterMatch.tip);
        if (autoSpeak && !isViToTraveler) speakLocalLanguage(out, localLang.bcp47, 'live-output');
      } else if (phraseMatch) {
        const out = isViToTraveler ? phraseMatch.spanish : phraseMatch.vietnamese;
        setTranslatedText(out);
        setPhoneticText(phraseMatch.phonetic);
        setTipText(phraseMatch.toneTip || '');
        if (autoSpeak && !isViToTraveler) speakLocalLanguage(out, localLang.bcp47, 'live-output');
      } else {
        setTranslatedText(
          isViToTraveler
            ? 'Sin conexión: busca esta expresión en la pestaña Frases'
            : localLang.greeting
        );
        setPhoneticText(isViToTraveler ? '' : localLang.greetingPhonetic);
        setTipText(
          `Sin conexión activa. En la pestaña «Frases» tienes expresiones listas para ${selectedCountry.nameEs}.`
        );
      }
    } catch (err) {
      console.warn('Translate error:', err);
      showToast('No se pudo traducir ahora mismo. Inténtalo de nuevo.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleApplyStarter = (item: (typeof STARTER_EXAMPLES)[number]) => {
    setDirection('traveler-to-vi');
    setInputText(travelerLang === 'es' ? item.es : item.en);
    setTranslatedText(item.vi);
    setPhoneticText(item.phonetic);
    setTipText(item.tip);
    if (autoSpeak) {
      speakLocalLanguage(item.vi, localLang.bcp47, 'live-output');
    }
  };

  const handleSpeakOutput = () => {
    if (!translatedText) return;
    const playId = 'live-output';
    if (speakingState.isSpeaking && speakingState.speakingId === playId) {
      stopAllSpeech();
      return;
    }
    if (isTravelerToVi) {
      speakLocalLanguage(translatedText, localLang.bcp47, playId);
    } else if (travelerLang === 'es') {
      speakSpanish(translatedText, playId);
    } else {
      speakEnglish(translatedText, playId);
    }
  };

  const handleToggleSavePhrase = () => {
    if (!currentViText.trim() || !currentEsText.trim()) return;
    const existing = customCards.find(
      (c) => c.vi.trim().toLowerCase() === currentViText.trim().toLowerCase()
    );
    if (existing) {
      setCustomCards(deleteSavedCustomCard(existing.id));
      showToast('Quitada de tus frases guardadas');
    } else {
      const next = saveCustomCard({
        id: `custom-live-${Date.now()}`,
        label: currentEsText.trim(),
        category: 'cortesia',
        en: currentEsText.trim(),
        es: currentEsText.trim(),
        vi: currentViText.trim(),
        phonetic: phoneticText.trim() || currentViText.trim(),
        tip: tipText.trim() || 'Guardada desde el traductor en vivo',
        createdAt: Date.now(),
      });
      setCustomCards(next);
      showToast('Guardada en la pestaña Frases');
    }
  };

  const handleCopy = () => {
    if (!translatedText) return;
    navigator.clipboard?.writeText(translatedText);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 1800);
  };

  const handleOpenBigScreenResult = () => {
    if (!onOpenBigScreen || !translatedText) return;
    onOpenBigScreen({
      kind: 'phrase',
      kicker: isTravelerToVi ? `Traducción en ${localLang.nameEs}` : 'Traducción',
      primaryText: translatedText,
      secondaryText: inputText,
      phonetic: phoneticText || undefined,
      note: tipText || undefined,
      speakText: isTravelerToVi ? translatedText : undefined,
    });
  };

  const toggleMic = async () => {
    const micPerm = await requestMicrophonePermission();
    if (!micPerm.success && micPerm.status === 'denied') {
      showToast('Permiso de micrófono bloqueado. Actívalo en los ajustes del navegador.');
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition ||
      (window as any).mozSpeechRecognition ||
      (window as any).msSpeechRecognition;

    if (!SpeechRecognition) {
      showToast('Dictado por voz no disponible en este navegador. Escribe directamente.');
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    try {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = isTravelerToVi
        ? travelerLang === 'es'
          ? 'es-ES'
          : 'en-US'
        : localLang.bcp47;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (e: any) => {
        let finalTranscript = '';
        let interimTranscript = '';
        for (let i = e.resultIndex; i < e.results.length; ++i) {
          if (e.results[i].isFinal) {
            finalTranscript += e.results[i][0].transcript;
          } else {
            interimTranscript += e.results[i][0].transcript;
          }
        }
        const current = finalTranscript || interimTranscript;
        if (current) setInputText(current);
        if (finalTranscript) {
          setIsListening(false);
          handleTranslate(finalTranscript);
        }
      };

      recognition.onerror = (e: any) => {
        setIsListening(false);
        if (e.error === 'no-speech') {
          showToast('No se detectó voz. Pulsa el micrófono e inténtalo de nuevo.');
        } else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          showToast('Permiso de micrófono bloqueado en el navegador.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const isPlayingOutput =
    speakingState.isSpeaking && speakingState.speakingId === 'live-output';

  return (
    <div className="space-y-5 w-full min-w-0 relative">
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] px-4 py-2.5 rounded-full shadow-xl text-xs font-semibold">
          {toastMessage}
        </div>
      )}

      {/* Offline Quick Redirect Strip */}
      {!isOnline && (
        <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <WifiOff className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0 mt-0.5" />
            <div className="text-[13px] text-[#63636B] dark:text-[#A1A1AA]">
              <strong className="text-[#18181B] dark:text-[#F4F4F5] font-semibold">Sin conexión:</strong>{' '}
              la traducción libre necesita datos, pero tus frases, platos y tarjetas de alergias funcionan 100% offline.
            </div>
          </div>
          {onNavigateTab && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => onNavigateTab('phrases')}
                className="min-h-[36px] px-3 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Frases</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('food')}
                className="min-h-[36px] px-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Platos</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('allergy')}
                className="min-h-[36px] px-3 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border border-[#FECDD3] dark:border-[#542228] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Alergias</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* FOCAL LIVE TRANSLATOR WORKSPACE */}
      <section
        aria-label="Traductor bidireccional en vivo"
        className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-[0_2px_10px_rgba(24,24,27,0.04)] dark:shadow-none overflow-hidden"
      >
        {/* Top Bar: Direction Switcher + Auto-Speak */}
        <div className="px-4 py-3 sm:px-5 border-b border-[#ECECF0] dark:border-[#2B2B33] flex flex-wrap items-center justify-between gap-2.5 bg-[#FAFAFB] dark:bg-[#151519]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isTravelerToVi) {
                  setTravelerLang((prev) => (prev === 'es' ? 'en' : 'es'));
                }
              }}
              className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323C] text-xs font-bold text-[#18181B] dark:text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
              title={isTravelerToVi ? 'Cambiar entre Español e Inglés' : undefined}
            >
              <span>
                {isTravelerToVi
                  ? travelerLang === 'es'
                    ? 'Español'
                    : 'English'
                  : localLang.nameEs}
              </span>
              {isTravelerToVi && (
                <span className="text-[10px] font-semibold text-[#E5484D] dark:text-[#F06469] bg-[#FFF1F2] dark:bg-[#2A1619] px-1.5 py-0.5 rounded-full">
                  {travelerLang === 'es' ? 'ES' : 'EN'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleDirection}
              className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] transition-colors flex items-center justify-center cursor-pointer shrink-0"
              title="Invertir idioma (habla el viajero o habla la persona local)"
              aria-label="Invertir dirección del traductor"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <span className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323C] text-xs font-bold text-[#E5484D] dark:text-[#F06469] inline-flex items-center">
              {isTravelerToVi
                ? localLang.nameEs
                : travelerLang === 'es'
                ? 'Español'
                : 'English'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoSpeak((prev) => !prev)}
              className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                autoSpeak
                  ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border-[#FECDD3] dark:border-[#542228]'
                  : 'bg-white dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] border-[#E7E7EC] dark:border-[#32323C]'
              }`}
              title="Reproducir audio automáticamente tras traducir"
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>Auto-voz</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openGoogleTranslate(
                  inputText || 'Hola',
                  isTravelerToVi ? travelerLang : localLang.code,
                  isTravelerToVi ? localLang.code : travelerLang
                )
              }
              className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] bg-white dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323C] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Abrir en Google Translate"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Google</span>
            </button>
          </div>
        </div>

        {/* Input Pane */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="relative">
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleTranslate();
                }
              }}
              placeholder={
                isTravelerToVi
                  ? 'Escribe o pulsa el micrófono para hablar en español...'
                  : `Pulsa el micrófono para que hable la persona local en ${localLang.nameEs.toLowerCase()}...`
              }
              className="w-full pr-9 bg-transparent text-[17px] sm:text-lg font-medium text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] focus:outline-none resize-none leading-snug"
            />
            {inputText && (
              <button
                type="button"
                onClick={() => {
                  setInputText('');
                  setTranslatedText('');
                  setPhoneticText('');
                  setTipText('');
                }}
                className="absolute right-0 top-0 w-9 h-9 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] cursor-pointer"
                aria-label="Limpiar texto"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Primary Input Actions: Big Mic + Translate */}
          <div className="flex items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={toggleMic}
              className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold inline-flex items-center gap-2 transition-all cursor-pointer active:scale-95 ${
                isListening
                  ? 'bg-[#E5484D] text-white shadow-sm'
                  : 'bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#381B20] text-[#E5484D] dark:text-[#F06469] border border-[#FECDD3] dark:border-[#542228]'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4 animate-pulse" />
                  <span>Escuchando...</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>{isTravelerToVi ? 'Hablar' : `Escuchar ${localLang.nameEs.toLowerCase()}`}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!inputText.trim() || isTranslating}
              onClick={() => handleTranslate()}
              className="min-h-[44px] px-5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-45 text-white text-[13px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isTranslating ? 'Traduciendo...' : 'Traducir'}</span>
            </button>
          </div>
        </div>

        {/* Live Translation Result Pane */}
        {translatedText && (
          <div className="border-t border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFB] dark:bg-[#151519] p-4 sm:p-6 space-y-3.5 animate-fade-in">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                {isTravelerToVi ? `En ${localLang.nameEs.toLowerCase()}` : 'Traducción'}
              </div>
              <div className="font-display font-extrabold text-[24px] sm:text-[30px] text-[#18181B] dark:text-[#F4F4F5] leading-tight tracking-tight break-words">
                {translatedText}
              </div>
              {phoneticText && (
                <div className="text-[13px] text-[#E5484D] dark:text-[#F06469] font-semibold break-words">
                  {phoneticText}
                </div>
              )}
              {tipText && (
                <p className="text-[13px] text-[#63636B] dark:text-[#A1A1AA] leading-relaxed pt-0.5">
                  {tipText}
                </p>
              )}
            </div>

            {/* Result Action Bar */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSpeakOutput}
                className={`min-h-[42px] min-w-[108px] px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isPlayingOutput
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-[#E5484D] hover:bg-[#D1383D] text-white'
                }`}
              >
                <AudioWaveIndicator isPlaying={isPlayingOutput} size="sm" colorClass="text-white" />
                <span>{isPlayingOutput ? 'Detener' : 'Escuchar'}</span>
              </button>

              {onOpenBigScreen && (
                <button
                  type="button"
                  onClick={handleOpenBigScreenResult}
                  className="min-h-[42px] px-4 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Mostrar grande</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleSavePhrase}
                className={`min-h-[42px] px-3.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isCurrentSaved
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border-[#FECDD3] dark:border-[#542228]'
                    : 'bg-white dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#32323C] hover:bg-[#F3F3F5]'
                }`}
              >
                {isCurrentSaved ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Guardada</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Guardar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[42px] px-3.5 rounded-full bg-white dark:bg-[#232329] hover:bg-[#F3F3F5] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#32323C] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4 Compact Starter Prompts */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
            Prueba en un toque
          </span>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('phrases')}
              className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer"
            >
              Ver todas en Frases →
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {activeStarterExamples.map((item) => (
            <button
              key={item.es}
              type="button"
              onClick={() => handleApplyStarter(item)}
              className="min-h-[38px] px-3.5 py-2 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#E5484D]/50 text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors cursor-pointer"
            >
              {travelerLang === 'es' ? item.es : item.en}
            </button>
          ))}
        </div>
      </div>

      {/* Recent Session History */}
      {history.length > 0 && (
        <section className="space-y-2.5 pt-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
            <Clock className="w-3.5 h-3.5" />
            <span>Traducciones recientes</span>
          </div>

          <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl divide-y divide-[#F0F0F4] dark:divide-[#25252C] overflow-hidden">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDirection(item.direction);
                  setInputText(item.source);
                  setTranslatedText(item.translated);
                  setPhoneticText(item.phonetic);
                  setTipText(item.tip);
                }}
                className="w-full px-4 py-3 text-left hover:bg-[#FAFAFB] dark:hover:bg-[#232329] transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#63636B] dark:text-[#A1A1AA] truncate">
                    {item.source}
                  </div>
                  <div className="text-[15px] font-bold text-[#E5484D] dark:text-[#F06469] truncate mt-0.5">
                    {item.translated}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] shrink-0">
                  Abrir
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
