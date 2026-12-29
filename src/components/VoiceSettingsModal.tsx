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

interface VoiceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
}

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  onClose,
  isOnline,
}) => {
  useScrollLock(isOpen);

  const [settings, setSettings] = useState<SpeechSettings>(() => getSavedSpeechSettings());
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [testLang, setTestLang] = useState<'vi' | 'es'>('vi');

  useEffect(() => {
    const unsub = subscribeSpeechState((state) => {
      setIsPlayingTest(
        state.isSpeaking &&
          (state.speakingId === 'test-voice-sample-vi' || state.speakingId === 'test-voice-sample-es')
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
          text: testLang === 'vi' ? 'Xin chào! Cảm ơn bạn rất nhiều.' : '¡Hola! Te ayudamos en tu viaje.',
          lang: testLang === 'vi' ? 'vi-VN' : 'es-ES',
          id: `test-voice-sample-${testLang}`,
          speed: newSettings.speedValue,
          gender: newSettings.gender,
          engineMode: newSettings.engineMode,
        });
      }, 50);
    }
  };

  const handleTestVoice = (lang: 'vi' | 'es') => {
    const sampleId = `test-voice-sample-${lang}`;
    if (isPlayingTest) {
      stopAllSpeech();
      return;
    }

    setTestLang(lang);
    const testText =
      lang === 'vi'
        ? 'Xin chào! Tôi có thể giúp gì cho bạn? Chúc bạn có một chuyến đi tuyệt vời.'
        : '¡Hola! Te ayudamos a comunicarte fácilmente durante tu viaje por Vietnam.';

    playNaturalSpeech({
      text: testText,
      lang: lang === 'vi' ? 'vi-VN' : 'es-ES',
      id: sampleId,
      speed: settings.speedValue,
      gender: settings.gender,
      engineMode: settings.engineMode,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#11221E]/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ajuste de voz y pronunciación"
        className="bg-[#F4F6F3] text-[#11221E] border border-[#D7DFDA] rounded-[24px] w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="relative bg-[#11221E] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-serif font-bold text-base tracking-tight">
              Ajuste de voz y pronunciación
            </h3>
            <p className="text-[12px] text-[#9BB4AC] mt-0.5">
              Voz global para traductor, frases y audioguía
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full text-[#9BB4AC] hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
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
            <label className="text-xs font-semibold text-[#4E635D] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#0F6251]" />
              <span>Tipo de voz</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleUpdate({ gender: 'female' }, true)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between ${
                  settings.gender === 'female'
                    ? 'bg-[#E8F1EE] border-[#0F6251] text-[#11221E]'
                    : 'bg-white border-[#D7DFDA] text-[#11221E] hover:bg-[#FAFBF9]'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">Femenina</div>
                  <div className="text-[11px] text-[#4E635D]">Cálida y clara</div>
                </div>
                {settings.gender === 'female' && (
                  <span className="w-5 h-5 rounded-full bg-[#0F6251] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleUpdate({ gender: 'male' }, true)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between ${
                  settings.gender === 'male'
                    ? 'bg-[#E8F1EE] border-[#0F6251] text-[#11221E]'
                    : 'bg-white border-[#D7DFDA] text-[#11221E] hover:bg-[#FAFBF9]'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">Masculina</div>
                  <div className="text-[11px] text-[#4E635D]">Grave y pausada</div>
                </div>
                {settings.gender === 'male' && (
                  <span className="w-5 h-5 rounded-full bg-[#0F6251] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* 2. Speed Preset */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#4E635D] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#0F6251]" />
                <span>Velocidad de habla</span>
              </span>
              <span className="text-xs font-mono font-semibold text-[#0F6251] tabular-nums">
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
                    ? 'bg-[#11221E] text-white border-[#11221E]'
                    : 'bg-white border-[#D7DFDA] text-[#11221E] hover:bg-[#E8F1EE]'
                }`}
              >
                <span className="text-xs font-bold">Lenta</span>
                <span
                  className={`text-[10px] ${
                    settings.speedPreset === 'slow' ? 'text-[#9BB4AC]' : 'text-[#4E635D]'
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
                    ? 'bg-[#11221E] text-white border-[#11221E]'
                    : 'bg-white border-[#D7DFDA] text-[#11221E] hover:bg-[#E8F1EE]'
                }`}
              >
                <span className="text-xs font-bold">Normal</span>
                <span
                  className={`text-[10px] ${
                    settings.speedPreset === 'natural' ? 'text-[#9BB4AC]' : 'text-[#4E635D]'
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
                    ? 'bg-[#11221E] text-white border-[#11221E]'
                    : 'bg-white border-[#D7DFDA] text-[#11221E] hover:bg-[#E8F1EE]'
                }`}
              >
                <span className="text-xs font-bold">Rápida</span>
                <span
                  className={`text-[10px] ${
                    settings.speedPreset === 'fast' ? 'text-[#9BB4AC]' : 'text-[#4E635D]'
                  }`}
                >
                  Fluida
                </span>
              </button>
            </div>
            <p className="text-[11px] text-[#4E635D] leading-relaxed">
              La velocidad lenta facilita distinguir los 6 tonos del vietnamita.
            </p>
          </div>

          {/* 3. Audio Test Box */}
          <div className="p-4 rounded-2xl bg-white border border-[#D7DFDA] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#11221E]">Probar pronunciación</span>
              <span className="text-[11px] text-[#0F6251] font-medium">
                {isOnline ? 'Voz en línea' : 'Voz local sin conexión'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleTestVoice('vi')}
                className={`min-h-[42px] py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isPlayingTest && testLang === 'vi'
                    ? 'bg-[#7BE3C0] text-[#11221E]'
                    : 'bg-[#11221E] hover:bg-[#1B332D] text-white'
                }`}
              >
                {isPlayingTest && testLang === 'vi' ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Parar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current text-[#7BE3C0]" />
                    <span>🇻🇳 Vietnamita</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleTestVoice('es')}
                className={`min-h-[42px] py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isPlayingTest && testLang === 'es'
                    ? 'bg-[#7BE3C0] text-[#11221E]'
                    : 'bg-[#11221E] hover:bg-[#1B332D] text-white'
                }`}
              >
                {isPlayingTest && testLang === 'es' ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Parar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current text-[#7BE3C0]" />
                    <span>🇪🇸 Español</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-[#D7DFDA] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs transition cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
