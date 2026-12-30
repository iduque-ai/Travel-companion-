import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  X,
  Play,
  Square,
  Gauge,
  User,
} from 'lucide-react';
import {
  SpeechSettings,
  getSavedSpeechSettings,
  saveSpeechSettings,
  playNaturalSpeech,
  stopAllSpeech,
  subscribeSpeechState,
  subscribeSpeechSettings,
} from '../utils/speechSynthesis';
import { useScrollLock } from '../hooks/useScrollLock';
import { CountryProfile } from '../data/countries';
import { getCountryByCode } from '../utils/countryUtils';

interface VoiceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
  selectedCountry?: CountryProfile;
}

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  onClose,
  isOnline,
  selectedCountry,
}) => {
  useScrollLock(isOpen);

  const country = selectedCountry || getCountryByCode('VN');
  const localBcp47 = country.language.bcp47 || 'en-US';
  const localSampleShort = country.isVietnamLegacy
    ? 'Xin chào! Cảm ơn bạn rất nhiều.'
    : country.starterPhrases[0]?.vietnamese || country.language.greeting || 'Hello! Thank you.';
  const localSampleLong = country.isVietnamLegacy
    ? 'Xin chào! Tôi có thể giúp gì cho bạn? Chúc bạn có một chuyến đi tuyệt vời.'
    : `${country.language.greeting}! ${country.starterPhrases[0]?.vietnamese || ''}`.trim();

  const [settings, setSettings] = useState<SpeechSettings>(() => getSavedSpeechSettings());
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [testLang, setTestLang] = useState<'local' | 'es'>('local');

  useEffect(() => {
    const unsub = subscribeSpeechState((state) => {
      setIsPlayingTest(
        state.isSpeaking &&
          (state.speakingId === 'test-voice-sample-local' || state.speakingId === 'test-voice-sample-es')
      );
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = subscribeSpeechSettings((s) => {
      setSettings(s);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleUpdate = (updated: Partial<SpeechSettings>, autoPreview = false) => {
    const newSettings = saveSpeechSettings(updated);
    setSettings(newSettings);

    if (autoPreview) {
      setTimeout(() => {
        playNaturalSpeech({
          text: testLang === 'local' ? localSampleShort : `¡Hola! Te ayudamos en tu viaje por ${country.nameEs}.`,
          lang: testLang === 'local' ? localBcp47 : 'es-ES',
          id: `test-voice-sample-${testLang}`,
          speed: newSettings.speedValue,
          gender: newSettings.gender,
          engineMode: newSettings.engineMode,
        });
      }, 50);
    }
  };

  const handleTestVoice = (lang: 'local' | 'es') => {
    const sampleId = `test-voice-sample-${lang}`;
    if (isPlayingTest) {
      stopAllSpeech();
      return;
    }

    setTestLang(lang);
    const testText =
      lang === 'local'
        ? localSampleLong
        : `¡Hola! Te ayudamos a comunicarte fácilmente durante tu viaje por ${country.nameEs}.`;

    playNaturalSpeech({
      text: testText,
      lang: lang === 'local' ? localBcp47 : 'es-ES',
      id: sampleId,
      speed: settings.speedValue,
      gender: settings.gender,
      engineMode: settings.engineMode,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ajuste de voz y pronunciación"
        className="bg-[#FAFAFA] dark:bg-[#111113] text-[#18181B] dark:text-[#F4F4F5] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-white dark:bg-[#1A1A1E] border-b border-[#ECECF0] dark:border-[#2B2B33] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              Ajuste de voz y pronunciación
            </h3>
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              Voz global para traductor, frases y audioguía
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer shrink-0"
            title="Cerrar"
            aria-label="Cerrar ajustes de voz"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5">
          {/* 1. Voice Gender Picker */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
              <span>Tipo de voz</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleUpdate({ gender: 'female' }, true)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between ${
                  settings.gender === 'female'
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] border-[#E5484D] dark:border-[#F06469] text-[#18181B] dark:text-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329]'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">Femenina</div>
                  <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">Cálida y clara</div>
                </div>
                {settings.gender === 'female' && (
                  <span className="w-5 h-5 rounded-full bg-[#E5484D] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleUpdate({ gender: 'male' }, true)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between ${
                  settings.gender === 'male'
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] border-[#E5484D] dark:border-[#F06469] text-[#18181B] dark:text-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329]'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">Masculina</div>
                  <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">Grave y pausada</div>
                </div>
                {settings.gender === 'male' && (
                  <span className="w-5 h-5 rounded-full bg-[#E5484D] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* 2. Speed Preset */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                <span>Velocidad de habla</span>
              </span>
              <span className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] tabular-nums">
                {settings.speedPreset === 'slow'
                  ? '0.8x lenta'
                  : settings.speedPreset === 'fast'
                  ? '1.1x rápida'
                  : '0.95x normal'}
              </span>
            </label>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleUpdate({ speedPreset: 'slow', speedValue: 0.82 }, true)}
                className={`py-3 px-2 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                  settings.speedPreset === 'slow'
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329]'
                }`}
              >
                <span className="text-xs font-bold">Lenta</span>
                <span
                  className={`text-[10px] ${
                    settings.speedPreset === 'slow' ? 'text-white/75 dark:text-[#111113]/70' : 'text-[#63636B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Para aprender
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdate({ speedPreset: 'natural', speedValue: 0.95 }, true)}
                className={`py-3 px-2 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                  settings.speedPreset === 'natural'
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329]'
                }`}
              >
                <span className="text-xs font-bold">Normal</span>
                <span
                  className={`text-[10px] ${
                    settings.speedPreset === 'natural' ? 'text-white/75 dark:text-[#111113]/70' : 'text-[#63636B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Recomendada
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdate({ speedPreset: 'fast', speedValue: 1.1 }, true)}
                className={`py-3 px-2 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                  settings.speedPreset === 'fast'
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329]'
                }`}
              >
                <span className="text-xs font-bold">Rápida</span>
                <span
                  className={`text-[10px] ${
                    settings.speedPreset === 'fast' ? 'text-white/75 dark:text-[#111113]/70' : 'text-[#63636B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Fluida
                </span>
              </button>
            </div>
            <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
              {country.isVietnamLegacy
                ? 'La velocidad lenta facilita distinguir los 6 tonos del vietnamita.'
                : `La velocidad lenta facilita escuchar y repetir cada sílaba en ${country.language.nameEs.toLowerCase()}.`}
            </p>
          </div>

          {/* 3. Audio Test Box */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Probar pronunciación</span>
              <span className="text-[11px] text-[#E5484D] dark:text-[#F06469] font-medium">
                {isOnline ? 'Voz en línea' : 'Voz local sin conexión'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleTestVoice('local')}
                className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isPlayingTest && testLang === 'local'
                    ? 'bg-[#E5484D] text-white'
                    : 'bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113]'
                }`}
              >
                {isPlayingTest && testLang === 'local' ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Parar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current text-[#F06469] dark:text-[#E5484D]" />
                    <span className="truncate">{country.flag} {country.language.nameEs}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleTestVoice('es')}
                className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isPlayingTest && testLang === 'es'
                    ? 'bg-[#E5484D] text-white'
                    : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5]'
                }`}
              >
                {isPlayingTest && testLang === 'es' ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Parar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current text-[#E5484D] dark:text-[#F06469]" />
                    <span>🇪🇸 Español</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs transition cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
