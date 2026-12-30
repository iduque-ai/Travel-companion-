import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, RotateCw, Sun, Moon, Volume2 } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { stopAllSpeech, subscribeSpeechState } from '../utils/storage';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { CountryProfile } from '../data/countries';
import { AudioWaveIndicator } from './AudioWaveIndicator';

export interface BigScreenPayload {
  kind: 'price' | 'phrase' | 'dish';
  kicker?: string;
  primaryText: string;
  secondaryText?: string;
  phonetic?: string;
  note?: string;
  speakText?: string;
  speakLang?: string;
}

interface BigScreenCardModalProps {
  payload: BigScreenPayload | null;
  onClose: () => void;
  selectedCountry?: CountryProfile;
}

export const BigScreenCardModal: React.FC<BigScreenCardModalProps> = ({
  payload,
  onClose,
  selectedCountry,
}) => {
  const isOpen = Boolean(payload);
  useScrollLock(isOpen);

  const [isFlipped, setIsFlipped] = useState(false);
  const [highContrastDark, setHighContrastDark] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });
  const [isSpeaking, setIsSpeaking] = useState(false);

  const speakId = payload ? `bigscreen-${payload.primaryText.slice(0, 24)}` : '';

  useEffect(() => {
    if (!isOpen) {
      setIsFlipped(false);
      return;
    }
    if (typeof document !== 'undefined') {
      setHighContrastDark(document.documentElement.classList.contains('dark'));
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopAllSpeech();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const unsub = subscribeSpeechState((state) => {
      setIsSpeaking(state.isSpeaking && state.speakingId === speakId);
    });
    return unsub;
  }, [speakId]);

  if (!payload || typeof document === 'undefined') return null;

  const handleSpeak = () => {
    if (!payload.speakText) return;
    if (isSpeaking) {
      stopAllSpeech();
      return;
    }
    const targetBcp47 = payload.speakLang || selectedCountry?.language.bcp47 || 'vi-VN';
    speakLocalLanguage(payload.speakText, targetBcp47, speakId);
  };

  const handleClose = () => {
    stopAllSpeech();
    onClose();
  };

  const textLength = payload.primaryText.length;
  const primarySizeClass =
    payload.kind === 'price'
      ? 'text-[clamp(2.6rem,12vw,5.75rem)] tabular-nums tracking-[-0.035em]'
      : textLength <= 22
      ? 'text-[clamp(2.3rem,10vw,4.5rem)] tracking-[-0.025em]'
      : textLength <= 48
      ? 'text-[clamp(1.85rem,7.8vw,3.5rem)] tracking-[-0.02em]'
      : 'text-[clamp(1.45rem,6vw,2.6rem)] tracking-[-0.015em]';

  return createPortal(
    <div
      data-force-light={!highContrastDark ? 'true' : undefined}
      className={`fixed inset-0 z-[140] flex flex-col justify-between transition-colors duration-200 animate-fade-overlay ${
        highContrastDark
          ? 'bg-[#111113] text-[#F4F4F5]'
          : 'bg-white text-[#18181B]'
      }`}
      style={{
        paddingTop: 'calc(0.75rem + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Modo mostrar en pantalla grande"
    >
      {/* Top Action Bar */}
      <div className="px-4 sm:px-6 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsFlipped((prev) => !prev)}
            className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              isFlipped
                ? 'bg-[#E5484D] text-white border-[#E5484D]'
                : highContrastDark
                ? 'bg-[#1A1A1E] text-[#F4F4F5] border-[#2B2B33] hover:bg-[#232329]'
                : 'bg-[#F3F3F5] text-[#18181B] border-[#ECECF0] hover:bg-[#E7E7EC]'
            }`}
            title="Girar el texto 180° para mostrarlo frente a ti"
          >
            <RotateCw className={`w-4 h-4 transition-transform ${isFlipped ? 'rotate-180' : ''}`} />
            <span>Girar 180°</span>
          </button>

          <button
            type="button"
            onClick={() => setHighContrastDark((prev) => !prev)}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              highContrastDark
                ? 'bg-[#1A1A1E] text-[#F4F4F5] border-[#2B2B33] hover:bg-[#232329]'
                : 'bg-[#F3F3F5] text-[#18181B] border-[#ECECF0] hover:bg-[#E7E7EC]'
            }`}
            title={highContrastDark ? 'Cambiar a fondo blanco de día' : 'Cambiar a fondo oscuro de noche'}
            aria-label="Cambiar contraste día o noche"
          >
            {highContrastDark ? <Sun className="w-4 h-4 text-[#F06469]" /> : <Moon className="w-4 h-4" />}
            <span className="hidden sm:inline">{highContrastDark ? 'Modo día' : 'Modo noche'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className={`min-h-[44px] min-w-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
            highContrastDark
              ? 'bg-[#F4F4F5] text-[#111113] border-[#F4F4F5] hover:bg-white'
              : 'bg-[#18181B] text-white border-[#18181B] hover:bg-[#27272A]'
          }`}
          aria-label="Cerrar pantalla grande"
        >
          <X className="w-4 h-4" />
          <span>Cerrar</span>
        </button>
      </div>

      {/* Center Display Card (Flippable 180° for across-the-counter reading) */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-5 sm:px-10 py-6 overflow-y-auto">
        <div
          className={`w-full max-w-3xl text-center space-y-5 transition-transform duration-300 ${
            isFlipped ? 'rotate-180' : ''
          }`}
        >
          {payload.kicker && (
            <p
              className={`text-sm sm:text-base font-semibold ${
                highContrastDark ? 'text-[#F06469]' : 'text-[#E5484D]'
              }`}
            >
              {payload.kicker}
            </p>
          )}

          <div
            className={`font-display font-extrabold leading-[1.12] break-words ${primarySizeClass} ${
              highContrastDark
                ? payload.kind === 'price'
                  ? 'text-[#F06469]'
                  : 'text-[#F4F4F5]'
                : payload.kind === 'price'
                ? 'text-[#E5484D]'
                : 'text-[#18181B]'
            }`}
          >
            {payload.primaryText}
          </div>

          {payload.secondaryText && (
            <p
              className={`text-xl sm:text-2xl font-semibold leading-snug break-words ${
                highContrastDark ? 'text-[#A1A1AA]' : 'text-[#52525B]'
              }`}
            >
              {payload.secondaryText}
            </p>
          )}

          {payload.phonetic && (
            <div
              className={`inline-block px-4 py-2 rounded-2xl text-sm sm:text-base font-semibold ${
                highContrastDark
                  ? 'bg-[#2A1619] text-[#F06469] border border-[#542228]'
                  : 'bg-[#FFF1F2] text-[#E5484D] border border-[#FECDD3]'
              }`}
            >
              {payload.phonetic}
            </div>
          )}

          {payload.note && (
            <p
              className={`text-sm sm:text-base max-w-xl mx-auto leading-relaxed ${
                highContrastDark ? 'text-[#A1A1AA]' : 'text-[#63636B]'
              }`}
            >
              {payload.note}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Audio / Hint Bar */}
      <div className="px-5 sm:px-6 flex items-center justify-center shrink-0">
        {payload.speakText ? (
          <button
            type="button"
            onClick={handleSpeak}
            className={`min-h-[52px] px-7 py-3 rounded-full text-sm sm:text-base font-bold inline-flex items-center gap-2.5 shadow-md transition-transform active:scale-95 cursor-pointer ${
              isSpeaking
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : 'bg-[#E5484D] hover:bg-[#D1383D] text-white'
            }`}
          >
            {isSpeaking ? (
              <AudioWaveIndicator isPlaying size="md" colorClass="text-[#E5484D]" />
            ) : (
              <Volume2 className="w-5 h-5" />
            )}
            <span>
              {isSpeaking
                ? 'Detener audio'
                : `Reproducir en ${(selectedCountry?.language.nameEs || 'idioma local').toLowerCase()}`}
            </span>
          </button>
        ) : (
          <p
            className={`text-xs font-medium text-center ${
              highContrastDark ? 'text-[#A1A1AA]' : 'text-[#63636B]'
            }`}
          >
            Sube el brillo del móvil si estás al aire libre · Pulsa «Girar 180°» para enseñarlo de frente
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};
