import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Mic,
  MicOff,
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
  Users,
  MessageSquare,
  ChevronDown,
} from 'lucide-react';
import {
  speakSpanish,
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
import {
  getSmartTargetLanguages,
  getTranslatorStarterExamples,
  TranslatorStarterExample,
} from '../utils/translatorLanguage';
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
  direction: 'traveler-to-target' | 'target-to-traveler';
  targetCode: string;
  targetName: string;
  targetBcp47: string;
  source: string;
  translated: string;
  phonetic: string;
  tip: string;
}

export const ConversationMode: React.FC<ConversationModeProps> = ({
  isOnline,
  selectedCountry,
  targetPhrase,
  onClearTargetPhrase,
  onNavigateTab,
  onOpenBigScreen,
}) => {
  const targetOptions = useMemo(
    () => getSmartTargetLanguages(selectedCountry),
    [selectedCountry]
  );
  const [selectedTargetCode, setSelectedTargetCode] = useState<string>(
    () => targetOptions[0].code
  );

  const activeTarget = useMemo(
    () => targetOptions.find((t) => t.code === selectedTargetCode) || targetOptions[0],
    [targetOptions, selectedTargetCode]
  );

  const activeStarterExamples = useMemo(
    () => getTranslatorStarterExamples(selectedCountry, activeTarget),
    [selectedCountry, activeTarget]
  );

  const [interactionMode, setInteractionMode] = useState<'text' | 'face'>('text');
  const [direction, setDirection] = useState<'traveler-to-target' | 'target-to-traveler'>(
    'traveler-to-target'
  );
  const [inputText, setInputText] = useState<string>('');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [phoneticText, setPhoneticText] = useState<string>('');
  const [tipText, setTipText] = useState<string>('');

  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [listeningSide, setListeningSide] = useState<'none' | 'traveler' | 'local'>('none');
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
      setDirection('traveler-to-target');
      setInputText(targetPhrase.es);
      setTranslatedText(targetPhrase.vi);
      setPhoneticText(targetPhrase.phonetic || '');
      setTipText(targetPhrase.tip || '');
      if (onClearTargetPhrase) {
        onClearTargetPhrase();
      }
    }
  }, [targetPhrase, onClearTargetPhrase]);

  // Reset active translation and target language when country switches
  useEffect(() => {
    const nextTargets = getSmartTargetLanguages(selectedCountry);
    setSelectedTargetCode(nextTargets[0].code);
    setInputText('');
    setTranslatedText('');
    setPhoneticText('');
    setTipText('');
    setDirection('traveler-to-target');
    setListeningSide('none');
  }, [selectedCountry]);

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

  const isTravelerToTarget = direction === 'traveler-to-target';
  const currentTargetText = isTravelerToTarget ? translatedText : inputText;
  const currentEsText = isTravelerToTarget ? inputText : translatedText;

  const isCurrentSaved = Boolean(
    currentTargetText.trim() &&
      customCards.some(
        (c) => c.vi.trim().toLowerCase() === currentTargetText.trim().toLowerCase()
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
    const nextDir = isTravelerToTarget ? 'target-to-traveler' : 'traveler-to-target';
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

  const handleTargetLanguageChange = (nextCode: string) => {
    setSelectedTargetCode(nextCode);
    setTranslatedText('');
    setPhoneticText('');
    setTipText('');
  };

  const handleTranslate = async (
    overrideText?: string,
    overrideDirection?: 'traveler-to-target' | 'target-to-traveler'
  ) => {
    const activeDir = overrideDirection || direction;
    const textToTranslate = (overrideText !== undefined ? overrideText : inputText).trim();
    if (!textToTranslate) return;

    setIsTranslating(true);
    const isTargetToEs = activeDir === 'target-to-traveler';
    const sourceLang = isTargetToEs ? activeTarget.code : 'es';
    const targetLang = isTargetToEs ? 'es' : activeTarget.code;

    try {
      if (isOnline) {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: textToTranslate,
            sourceLang,
            targetLang,
            targetLanguageName: isTargetToEs ? 'Español' : activeTarget.nameEs,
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
            direction: activeDir,
            targetCode: activeTarget.code,
            targetName: activeTarget.nameEs,
            targetBcp47: activeTarget.bcp47,
            source: textToTranslate,
            translated: resultText,
            phonetic: pho,
            tip,
          });

          if (autoSpeak) {
            if (isTargetToEs) {
              speakSpanish(resultText, 'live-output');
            } else {
              speakLocalLanguage(resultText, activeTarget.bcp47, 'live-output');
            }
          }
          return;
        }
      }

      // Offline fallback using active country phrasebook / starters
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
          s.target.toLowerCase().includes(textToTranslate.toLowerCase())
      );
      const phraseMatch = poolPhrases.find((p) => {
        const pNorm = p.spanish
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return normalized.includes(pNorm) || pNorm.includes(normalized);
      });

      if (starterMatch) {
        const out = isTargetToEs ? starterMatch.es : starterMatch.target;
        setTranslatedText(out);
        setPhoneticText(isTargetToEs ? '' : starterMatch.phonetic);
        setTipText(starterMatch.tip);
        if (autoSpeak) {
          if (isTargetToEs) speakSpanish(out, 'live-output');
          else speakLocalLanguage(out, activeTarget.bcp47, 'live-output');
        }
      } else if (phraseMatch && activeTarget.code === selectedCountry.language.code) {
        const out = isTargetToEs ? phraseMatch.spanish : phraseMatch.vietnamese;
        setTranslatedText(out);
        setPhoneticText(isTargetToEs ? '' : phraseMatch.phonetic);
        setTipText(phraseMatch.toneTip || '');
        if (autoSpeak && !isTargetToEs) {
          speakLocalLanguage(out, activeTarget.bcp47, 'live-output');
        }
      } else {
        setTranslatedText(
          isTargetToEs
            ? 'Sin conexión: busca esta expresión en la pestaña Frases'
            : activeTarget.greeting
        );
        setPhoneticText(isTargetToEs ? '' : activeTarget.greetingPhonetic);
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

  const handleApplyStarter = (item: TranslatorStarterExample) => {
    setDirection('traveler-to-target');
    setInputText(item.es);
    setTranslatedText(item.target);
    setPhoneticText(item.phonetic);
    setTipText(item.tip);
    if (autoSpeak) {
      speakLocalLanguage(item.target, activeTarget.bcp47, 'live-output');
    }
  };

  const handleSpeakOutput = () => {
    if (!translatedText) return;
    const playId = 'live-output';
    if (speakingState.isSpeaking && speakingState.speakingId === playId) {
      stopAllSpeech();
      return;
    }
    if (isTravelerToTarget) {
      speakLocalLanguage(translatedText, activeTarget.bcp47, playId);
    } else {
      speakSpanish(translatedText, playId);
    }
  };

  const handleToggleSavePhrase = () => {
    if (!currentTargetText.trim() || !currentEsText.trim()) return;
    const existing = customCards.find(
      (c) => c.vi.trim().toLowerCase() === currentTargetText.trim().toLowerCase()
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
        vi: currentTargetText.trim(),
        phonetic: phoneticText.trim() || currentTargetText.trim(),
        tip: tipText.trim() || 'Guardada desde el traductor en vivo',
        createdAt: Date.now(),
      });
      setCustomCards(next);
      showToast('Guardada en la pestaña Frases');
    }
  };

  const handleCopy = () => {
    if (!translatedText) return;
    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = translatedText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // Ignore clipboard fallback errors
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(translatedText).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 1800);
  };

  const handleOpenBigScreenResult = () => {
    if (!onOpenBigScreen || !translatedText) return;
    onOpenBigScreen({
      kind: 'phrase',
      kicker: isTravelerToTarget ? `En ${activeTarget.nameEs.toLowerCase()}` : 'En español',
      primaryText: translatedText,
      secondaryText: inputText,
      phonetic: phoneticText || undefined,
      note: tipText || undefined,
      speakText: translatedText,
      speakLang: isTravelerToTarget ? activeTarget.bcp47 : 'es-ES',
    });
  };

  const startVoiceCapture = async (side: 'traveler' | 'local') => {
    if (listeningSide === side) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListeningSide('none');
      return;
    }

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
      showToast('Dictado por voz no disponible en este navegador. Usa el modo Texto.');
      return;
    }

    const captureDir: 'traveler-to-target' | 'target-to-traveler' =
      side === 'traveler' ? 'traveler-to-target' : 'target-to-traveler';
    setDirection(captureDir);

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
      recognition.lang = side === 'traveler' ? 'es-ES' : activeTarget.bcp47;

      recognition.onstart = () => {
        setListeningSide(side);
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
          setListeningSide('none');
          handleTranslate(finalTranscript, captureDir);
        }
      };

      recognition.onerror = (e: any) => {
        setListeningSide('none');
        if (e.error === 'no-speech') {
          showToast('No se detectó voz. Pulsa el micrófono e inténtalo de nuevo.');
        } else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          showToast('Permiso de micrófono bloqueado en el navegador.');
        }
      };

      recognition.onend = () => {
        setListeningSide('none');
      };

      recognition.start();
    } catch {
      setListeningSide('none');
    }
  };

  const isPlayingOutput =
    speakingState.isSpeaking && speakingState.speakingId === 'live-output';
  const isListeningAny = listeningSide !== 'none';

  const renderTargetLabel = (isAccent: boolean) => {
    if (targetOptions.length <= 1) {
      return (
        <span
          className={`text-[14px] font-bold truncate ${
            isAccent
              ? 'text-[#E5484D] dark:text-[#F06469]'
              : 'text-[#18181B] dark:text-[#F4F4F5]'
          }`}
        >
          {activeTarget.nameEs}
        </span>
      );
    }

    return (
      <div className="relative inline-flex items-center max-w-full">
        <select
          aria-label="Seleccionar idioma de traducción"
          value={activeTarget.code}
          onChange={(e) => handleTargetLanguageChange(e.target.value)}
          className={`appearance-none bg-transparent pl-1 pr-5 py-1 text-[14px] font-bold focus:outline-none cursor-pointer truncate ${
            isAccent
              ? 'text-[#E5484D] dark:text-[#F06469]'
              : 'text-[#18181B] dark:text-[#F4F4F5]'
          }`}
        >
          {targetOptions.map((opt) => (
            <option
              key={opt.code}
              value={opt.code}
              className="bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5]"
            >
              {opt.nameEs}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className={`w-3.5 h-3.5 pointer-events-none absolute right-0.5 top-1/2 -translate-y-1/2 shrink-0 ${
            isAccent
              ? 'text-[#E5484D] dark:text-[#F06469]'
              : 'text-[#71717A] dark:text-[#A1A1AA]'
          }`}
        />
      </div>
    );
  };

  return (
    <div className="space-y-4 w-full min-w-0 relative">
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] px-4 py-2.5 rounded-full shadow-xl text-xs font-semibold">
          {toastMessage}
        </div>
      )}

      {/* Offline Quick Redirect Strip */}
      {!isOnline && (
        <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <WifiOff className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-[13px] text-[#63636B] dark:text-[#A1A1AA]">
              <strong className="text-[#18181B] dark:text-[#F4F4F5] font-semibold">Sin conexión:</strong>{' '}
              usa Frases, Platos o Alergias 100% offline.
            </div>
          </div>
          {onNavigateTab && (
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => onNavigateTab('phrases')}
                className="min-h-[34px] px-3 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Frases</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('food')}
                className="min-h-[34px] px-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Platos</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('allergy')}
                className="min-h-[34px] px-3 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border border-[#FECDD3] dark:border-[#542228] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Alergias</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* UNIFIED APPLE-TRANSLATE STYLE WORKSPACE */}
      <section
        aria-label="Traductor bidireccional en vivo"
        className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-[0_2px_10px_rgba(24,24,27,0.04)] dark:shadow-none overflow-hidden"
      >
        {/* Minimal 1-Row Language Bar */}
        <div className="px-3 sm:px-5 py-2.5 border-b border-[#F0F0F4] dark:border-[#25252C] flex items-center justify-between gap-2 bg-[#FAFAFB] dark:bg-[#151519]">
          {/* Spacer to keep language pair optically centered */}
          <div className="w-8 sm:w-9 shrink-0" aria-hidden="true" />

          <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
            <div className="flex justify-end min-w-0">
              {isTravelerToTarget ? (
                <span className="text-[14px] font-bold text-[#18181B] dark:text-[#F4F4F5] truncate">
                  Español
                </span>
              ) : (
                renderTargetLabel(false)
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleDirection}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#232329] border border-[#E7E7EC] dark:border-[#32323C] hover:border-[#E5484D]/50 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] transition-colors flex items-center justify-center cursor-pointer shrink-0 active:scale-95"
              title="Invertir idioma"
              aria-label="Invertir dirección del traductor"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div className="flex justify-start min-w-0">
              {isTravelerToTarget ? (
                renderTargetLabel(true)
              ) : (
                <span className="text-[14px] font-bold text-[#E5484D] dark:text-[#F06469] truncate">
                  Español
                </span>
              )}
            </div>
          </div>

          {/* Discreet Auto-Voice Icon Toggle */}
          <button
            type="button"
            onClick={() => setAutoSpeak((prev) => !prev)}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              autoSpeak
                ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469]'
                : 'text-[#8E8E98] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#EFEFF2] dark:hover:bg-[#232329]'
            }`}
            title={autoSpeak ? 'Voz automática activada' : 'Voz automática desactivada'}
            aria-label={autoSpeak ? 'Desactivar voz automática' : 'Activar voz automática'}
            aria-pressed={autoSpeak}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>

        {/* Mode Switch Strip: Texto y voz vs Cara a cara */}
        <div className="px-4 pt-3 sm:px-5 flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Modo de interacción del traductor"
            className="inline-grid grid-cols-2 bg-[#F3F3F5] dark:bg-[#232329] p-0.5 rounded-xl border border-[#ECECF0] dark:border-[#2E2E37]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={interactionMode === 'text'}
              onClick={() => setInteractionMode('text')}
              className={`min-h-[32px] px-3 rounded-[10px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                interactionMode === 'text'
                  ? 'bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] shadow-[0_1px_2px_rgba(24,24,27,0.08)]'
                  : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Escribir</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={interactionMode === 'face'}
              onClick={() => setInteractionMode('face')}
              className={`min-h-[32px] px-3 rounded-[10px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                interactionMode === 'face'
                  ? 'bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] shadow-[0_1px_2px_rgba(24,24,27,0.08)]'
                  : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Cara a cara</span>
            </button>
          </div>

          {inputText && interactionMode === 'text' && (
            <button
              type="button"
              onClick={() => {
                setInputText('');
                setTranslatedText('');
                setPhoneticText('');
                setTipText('');
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] cursor-pointer"
              aria-label="Limpiar texto"
              title="Limpiar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* TEXT + MIC MODE */}
        {interactionMode === 'text' && (
          <div className="px-4 pb-4 pt-3 sm:px-5 sm:pb-5 space-y-3">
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
                isTravelerToTarget
                  ? 'Escribe o dicta en español...'
                  : `Escribe o dicta en ${activeTarget.nameEs.toLowerCase()}...`
              }
              className="w-full bg-transparent text-[17px] sm:text-[18px] font-medium text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] focus:outline-none resize-none leading-snug"
            />

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  startVoiceCapture(isTravelerToTarget ? 'traveler' : 'local')
                }
                className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold inline-flex items-center gap-2 transition-all cursor-pointer active:scale-95 ${
                  isListeningAny
                    ? 'bg-[#E5484D] text-white shadow-sm'
                    : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFE4E6] dark:hover:bg-[#2A1619] text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D]'
                }`}
              >
                {isListeningAny ? (
                  <>
                    <MicOff className="w-4 h-4 animate-pulse" />
                    <span>Escuchando...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
                    <span>
                      {isTravelerToTarget
                        ? 'Hablar'
                        : `Escuchar ${activeTarget.nameEs.toLowerCase()}`}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!inputText.trim() || isTranslating}
                onClick={() => handleTranslate()}
                className="min-h-[44px] px-5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-40 text-white text-[13px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isTranslating ? 'Traduciendo...' : 'Traducir'}</span>
              </button>
            </div>
          </div>
        )}

        {/* FACE-TO-FACE DUAL-MIC CONVERSATION MODE */}
        {interactionMode === 'face' && (
          <div className="px-4 pb-4 pt-3 sm:px-5 sm:pb-5 space-y-4">
            {!translatedText && (
              <div className="py-4 px-3 rounded-xl bg-[#FAFAFB] dark:bg-[#151519] border border-dashed border-[#E4E4EA] dark:border-[#2B2B33] text-center space-y-1">
                <p className="text-[13.5px] font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Conversación cara a cara
                </p>
                <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] max-w-sm mx-auto">
                  Pulsa tu micrófono para hablar en español o el de la otra persona para traducir su respuesta al instante.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => startVoiceCapture('traveler')}
                className={`min-h-[76px] p-3.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                  listeningSide === 'traveler'
                    ? 'bg-[#B91C1C] text-white ring-4 ring-[#E5484D]/25'
                    : 'bg-[#E5484D] hover:bg-[#D1383D] text-white shadow-sm'
                }`}
              >
                {listeningSide === 'traveler' ? (
                  <MicOff className="w-5 h-5 animate-pulse" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
                <span className="text-[13px] font-bold leading-tight">
                  {listeningSide === 'traveler' ? 'Escuchando...' : 'Tú · Español'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => startVoiceCapture('local')}
                className={`min-h-[76px] p-3.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                  listeningSide === 'local'
                    ? 'bg-[#E5484D] text-white ring-4 ring-[#E5484D]/25'
                    : 'bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113]'
                }`}
              >
                {listeningSide === 'local' ? (
                  <MicOff className="w-5 h-5 animate-pulse" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
                <span className="text-[13px] font-bold leading-tight truncate max-w-full">
                  {listeningSide === 'local'
                    ? 'Escuchando...'
                    : `Local · ${activeTarget.nameEs}`}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Live Translation Result Pane */}
        {translatedText && (
          <div className="border-t border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFB] dark:bg-[#151519] p-4 sm:p-5 space-y-3.5 animate-fade-in">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                  {isTravelerToTarget
                    ? `En ${activeTarget.nameEs.toLowerCase()}`
                    : 'En español'}
                </span>
                {interactionMode === 'face' && inputText && (
                  <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                    «{inputText}»
                  </span>
                )}
              </div>
              <div className="font-display font-extrabold text-[23px] sm:text-[28px] text-[#18181B] dark:text-[#F4F4F5] leading-tight tracking-tight break-words">
                {translatedText}
              </div>
              {phoneticText && (
                <div className="text-[13px] text-[#E5484D] dark:text-[#F06469] font-semibold break-words">
                  {phoneticText}
                </div>
              )}
              {tipText && (
                <p className="text-[12.5px] text-[#63636B] dark:text-[#A1A1AA] leading-relaxed pt-0.5">
                  {tipText}
                </p>
              )}
            </div>

            {/* Clean Single-Row Action Bar (zero wrap on 390px) */}
            <div className="flex items-center gap-2 pt-0.5 flex-nowrap">
              <button
                type="button"
                onClick={handleSpeakOutput}
                className={`min-h-[40px] min-w-[106px] px-3.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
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
                  className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {interactionMode === 'face' ? 'Girar 180°' : 'En grande'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleSavePhrase}
                className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isCurrentSaved
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border-[#FECDD3] dark:border-[#542228]'
                    : 'bg-white dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border-[#E7E7EC] dark:border-[#32323C] hover:text-[#18181B]'
                }`}
                title={isCurrentSaved ? 'Quitar de guardadas' : 'Guardar en Frases'}
                aria-label={isCurrentSaved ? 'Quitar de guardadas' : 'Guardar frase'}
              >
                {isCurrentSaved ? (
                  <BookmarkCheck className="w-4 h-4" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="w-10 h-10 rounded-full bg-white dark:bg-[#232329] hover:bg-[#F3F3F5] dark:hover:bg-[#2C2C34] text-[#52525B] dark:text-[#A1A1AA] border border-[#E7E7EC] dark:border-[#32323C] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title={isCopied ? 'Copiado' : 'Copiar traducción'}
                aria-label="Copiar traducción"
              >
                {isCopied ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Single-Row Scrollable Starter Prompts */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
            Prueba en un toque
          </span>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('phrases')}
              className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer"
            >
              Ver todas →
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar w-full max-w-full overscroll-x-contain touch-pan-x">
          {activeStarterExamples.map((item) => (
            <button
              key={`${activeTarget.code}-${item.es}`}
              type="button"
              onClick={() => handleApplyStarter(item)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#E5484D]/50 text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {item.es}
            </button>
          ))}
        </div>
      </div>

      {/* Recent Session History */}
      {history.length > 0 && (
        <section className="space-y-2 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] px-0.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Recientes</span>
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
                className="w-full px-4 py-2.5 text-left hover:bg-[#FAFAFB] dark:hover:bg-[#232329] transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] truncate">
                    {item.source}
                  </div>
                  <div className="text-[14.5px] font-bold text-[#E5484D] dark:text-[#F06469] truncate mt-0.5">
                    {item.translated}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] shrink-0">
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
