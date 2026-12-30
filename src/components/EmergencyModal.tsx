import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  PhoneCall,
  ShieldAlert,
  HeartPulse,
  Flame,
  X,
  ExternalLink,
  Building2,
  Copy,
  Check,
} from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { subscribeSpeechState, stopAllSpeech } from '../utils/storage';
import { groupEmergencyServices } from '../utils/emergencyServices';
import { useScrollLock } from '../hooks/useScrollLock';
import { AudioWaveIndicator } from './AudioWaveIndicator';

interface EmergencyModalProps {
  isOpen: boolean;
  onClose: () => void;
  destinationTime: string;
  spainTime: string;
  selectedCountry: CountryProfile;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
}) => {
  useScrollLock(isOpen);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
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
    return subscribeSpeechState((state) => {
      setSpeakingId(state.isSpeaking ? state.speakingId : null);
    });
  }, []);

  const em = selectedCountry.emergency;
  const groupedServices = useMemo(() => groupEmergencyServices(em), [em]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCopy = (text: string, key: string) => {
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
        // Ignore clipboard fallback errors
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSpeakPhrase = (text: string, id: string) => {
    if (speakingId === id) {
      stopAllSpeech();
      return;
    }
    speakLocalLanguage(text, selectedCountry.language.bcp47, id);
  };

  const handleClose = () => {
    stopAllSpeech();
    onClose();
  };

  const gridColsClass =
    groupedServices.length === 1
      ? 'grid-cols-1'
      : groupedServices.length === 2
      ? 'grid-cols-2'
      : 'grid-cols-3';

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/55 backdrop-blur-sm animate-fade-overlay"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
    >
      <div
        className="bg-[#FAFAFA] dark:bg-[#111113] rounded-t-3xl sm:rounded-3xl border border-[#ECECF0] dark:border-[#2B2B33] max-w-lg w-full max-h-[86dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile bottom-sheet drag indicator */}
        <div className="bg-white dark:bg-[#1A1A1E] pt-2.5 sm:hidden flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#D4D4DC] dark:bg-[#32323C]" aria-hidden="true" />
        </div>

        {/* Clean Compact Header */}
        <div className="bg-white dark:bg-[#1A1A1E] px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-[#ECECF0] dark:border-[#2B2B33] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
            </span>
            <div className="min-w-0">
              <h3
                id="emergency-modal-title"
                className="font-semibold text-[16px] text-[#18181B] dark:text-[#F4F4F5] leading-tight truncate"
              >
                SOS · {selectedCountry.nameEs}
              </h3>
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] mt-0.5 truncate">
                Llamada rápida 24h y asistencia consular
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar emergencias"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-5"
          style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {/* 1. Direct 1-Tap Local Emergency Tiles (Deduplicated!) */}
          <section className="space-y-2">
            <h4 className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] px-0.5">
              Llamada directa local
            </h4>

            <div className={`grid ${gridColsClass} gap-2.5`}>
              {groupedServices.map((srv) => {
                const isPrimary = srv.kind === 'medical' || srv.kind === 'all';
                const IconComp =
                  srv.kind === 'medical'
                    ? HeartPulse
                    : srv.kind === 'fire'
                    ? Flame
                    : ShieldAlert;

                return (
                  <a
                    key={`${srv.kind}-${srv.number}`}
                    href={`tel:${srv.number.replace(/\s+/g, '')}`}
                    className={`group rounded-2xl p-3.5 transition-all active:scale-[0.98] flex flex-col justify-between gap-2.5 border ${
                      isPrimary
                        ? 'bg-[#E5484D] hover:bg-[#D1383D] text-white border-[#E5484D] shadow-sm'
                        : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F5F5F7] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <IconComp
                        className={`w-4 h-4 shrink-0 ${
                          isPrimary ? 'text-white/90' : 'text-[#71717A] dark:text-[#A1A1AA]'
                        }`}
                      />
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          isPrimary ? 'text-white/90' : 'text-[#E5484D] dark:text-[#F06469]'
                        }`}
                      >
                        <PhoneCall className="w-3 h-3" />
                        <span>Llamar</span>
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div
                        className={`font-display font-extrabold text-[26px] leading-none tabular-nums tracking-tight ${
                          isPrimary ? 'text-white' : 'text-[#18181B] dark:text-[#F4F4F5]'
                        }`}
                      >
                        {srv.number}
                      </div>
                      <div
                        className={`text-[12px] font-medium leading-snug mt-1 ${
                          isPrimary ? 'text-white/90' : 'text-[#63636B] dark:text-[#A1A1AA]'
                        }`}
                      >
                        {srv.title}
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>

          {/* 2. Embassy & 24h Consular Card (Compact Grouped Card) */}
          <section className="space-y-2">
            <h4 className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] px-0.5">
              Embajada y asistencia consular
            </h4>

            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl divide-y divide-[#F0F0F4] dark:divide-[#25252C] overflow-hidden">
              {/* Row 1: 24h Consular Emergency */}
              <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                    Emergencia consular 24h
                  </div>
                  <div className="text-[15px] font-bold text-[#E5484D] dark:text-[#F06469] tabular-nums mt-0.5 truncate">
                    {em.consularEmergencyPhone}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(em.consularEmergencyPhone, 'consular')}
                    className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] text-[#52525B] dark:text-[#A1A1AA] flex items-center justify-center transition-colors cursor-pointer"
                    title="Copiar teléfono consular"
                    aria-label="Copiar teléfono de emergencia consular"
                  >
                    {copiedKey === 'consular' ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href={`tel:${em.consularEmergencyPhone.replace(/\s+/g, '')}`}
                    className="min-h-[36px] px-3.5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#E5484D] text-white dark:text-[#111113] dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Llamar</span>
                  </a>
                </div>
              </div>

              {/* Row 2: Embassy Details */}
              <div className="p-3.5 sm:p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                    <span className="font-semibold text-[13px] text-[#18181B] dark:text-[#F4F4F5] truncate">
                      {em.embassyName}
                    </span>
                  </div>
                  <a
                    href={em.embassyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E5484D] dark:text-[#F06469] hover:underline text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Web</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                  {em.embassyAddress}
                </p>
                <div className="pt-0.5">
                  <a
                    href={`tel:${em.embassyPhone.replace(/\s+/g, '')}`}
                    className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] tabular-nums inline-flex items-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                    <span>{em.embassyPhone}</span>
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Scannable Emergency Phrases with Audio */}
          {em.phrases.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] px-0.5">
                Frases de auxilio en {selectedCountry.language.nameEs.toLowerCase()}
              </h4>

              <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl divide-y divide-[#F0F0F4] dark:divide-[#25252C] overflow-hidden">
                {em.phrases.map((phrase, idx) => {
                  const id = `em-${idx}`;
                  const isPlaying = speakingId === id;
                  return (
                    <div
                      key={idx}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                          {phrase.es}
                        </div>
                        <div className="text-[15px] font-bold text-[#E5484D] dark:text-[#F06469] leading-snug mt-0.5 break-words">
                          {phrase.local}
                        </div>
                        {phrase.phonetic && (
                          <div className="text-[11.5px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                            {phrase.phonetic}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSpeakPhrase(phrase.local, id)}
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95 ${
                          isPlaying
                            ? 'bg-[#E5484D] text-white'
                            : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E5484D] text-[#18181B] dark:text-[#F4F4F5] hover:text-white'
                        }`}
                        title={isPlaying ? 'Detener audio' : `Escuchar «${phrase.es}»`}
                        aria-label={isPlaying ? `Detener ${phrase.es}` : `Escuchar ${phrase.es}`}
                      >
                        <AudioWaveIndicator
                          isPlaying={isPlaying}
                          size="sm"
                          colorClass="text-current"
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
