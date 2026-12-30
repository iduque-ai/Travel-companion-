import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  PhoneCall,
  ShieldAlert,
  HeartPulse,
  Flame,
  Volume2,
  X,
  ExternalLink,
  Building2,
  Copy,
  Check,
} from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { useScrollLock } from '../hooks/useScrollLock';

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
  destinationTime,
  spainTime,
  selectedCountry,
}) => {
  useScrollLock(isOpen);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const em = selectedCountry.emergency;
  const emergencyServices = [
    {
      number: em.ambulance,
      title: 'Ambulancia y urgencias',
      subtitle: 'Asistencia médica',
      icon: HeartPulse,
      accentClass: 'text-[#E5484D] dark:text-[#F06469]',
      btnClass: 'bg-[#E5484D] hover:bg-[#D1383D] text-white',
    },
    {
      number: em.police,
      title: 'Policía local',
      subtitle: 'Seguridad ciudadana',
      icon: ShieldAlert,
      accentClass: 'text-[#18181B] dark:text-[#F4F4F5]',
      btnClass: 'bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113]',
    },
    {
      number: em.fire,
      title: 'Bomberos y rescate',
      subtitle: 'Incendios y rescates',
      icon: Flame,
      accentClass: 'text-[#52525B] dark:text-[#D4D4D8]',
      btnClass: 'bg-[#3F3F46] hover:bg-[#27272A] text-white',
    },
  ];

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2500);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/55 backdrop-blur-sm animate-fade-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
    >
      <div
        className="bg-[#FAFAFA] dark:bg-[#111113] rounded-t-3xl sm:rounded-3xl border border-[#ECECF0] dark:border-[#2B2B33] max-w-xl w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="bg-white dark:bg-[#1A1A1E] px-5 py-4 sm:px-6 flex items-center justify-between border-b border-[#ECECF0] dark:border-[#2B2B33] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#E5484D] dark:text-[#F06469]" />
            </span>
            <div className="min-w-0">
              <h3
                id="emergency-modal-title"
                className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] tracking-[-0.015em] truncate"
              >
                Emergencias en {selectedCountry.nameEs}
              </h3>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                Teléfonos oficiales 24h y frases de auxilio en {selectedCountry.language.nameEs}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar emergencias"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
          {/* Dual Time Readout */}
          <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl grid grid-cols-2 divide-x divide-[#F0F0F4] dark:divide-[#25252C] text-center">
            <div className="py-3 px-4">
              <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] block truncate">
                {selectedCountry.flag} {selectedCountry.nameEs} ({selectedCountry.utcOffsetLabel})
              </span>
              <span className="font-display text-xl font-bold text-[#E5484D] dark:text-[#F06469] tabular-nums">
                {destinationTime || '--:--'}
              </span>
            </div>
            <div className="py-3 px-4">
              <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] block">España</span>
              <span className="font-display text-xl font-bold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                {spainTime || '--:--'}
              </span>
            </div>
          </div>

          {/* Primary Emergency Numbers */}
          <div className="space-y-2.5">
            <h4 className="font-display font-bold text-sm text-[#18181B] dark:text-[#F4F4F5]">
              Teléfonos de emergencia locales
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {emergencyServices.map((srv, idx) => {
                const IconComponent = srv.icon;
                return (
                  <div
                    key={`${srv.title}-${idx}`}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <IconComponent className={`w-4 h-4 ${srv.accentClass}`} />
                        <span className={`font-display font-bold text-2xl tabular-nums ${srv.accentClass}`}>
                          {srv.number}
                        </span>
                      </div>
                      <h5 className="font-semibold text-xs text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                        {srv.title}
                      </h5>
                      <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block mt-0.5">
                        {srv.subtitle}
                      </span>
                    </div>

                    <a
                      href={`tel:${srv.number.replace(/\s+/g, '')}`}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${srv.btnClass}`}
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Llamar {srv.number}</span>
                    </a>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Spanish Embassy & Consular Protection */}
          <div className="space-y-3 pt-4 border-t border-[#ECECF0] dark:border-[#2B2B33]">
            <h4 className="font-display font-bold text-sm text-[#18181B] dark:text-[#F4F4F5]">
              Embajada y emergencia consular
            </h4>

            <div className="bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="font-semibold text-sm text-[#9F1239] dark:text-[#FECDD3]">
                  Teléfono de emergencia consular 24h
                </h5>
                <p className="text-xs text-[#63636B] dark:text-[#FCA5A5]/85 mt-1 leading-relaxed">
                  Para situaciones urgentes en {selectedCountry.nameEs}.
                </p>
                <div className="font-display text-base font-bold text-[#E5484D] dark:text-[#F06469] mt-1.5 tabular-nums">
                  {em.consularEmergencyPhone}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(em.consularEmergencyPhone, 'consular')}
                  className="px-3 py-2 rounded-xl border border-[#FECDD3] dark:border-[#542228] bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedText === 'consular' ? (
                    <Check className="w-3.5 h-3.5 text-[#E5484D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedText === 'consular' ? 'Copiado' : 'Copiar'}</span>
                </button>
                <a
                  href={`tel:${em.consularEmergencyPhone.replace(/\s+/g, '')}`}
                  className="px-4 py-2 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Llamar</span>
                </a>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
                  <h5 className="font-semibold text-xs sm:text-sm text-[#18181B] dark:text-[#F4F4F5] truncate">
                    {em.embassyName}
                  </h5>
                </div>
                <a
                  href={em.embassyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#E5484D] dark:text-[#F06469] hover:underline text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <span>Web oficial</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA]">{em.embassyAddress}</p>
              <div className="pt-1">
                <a
                  href={`tel:${em.embassyPhone.replace(/\s+/g, '')}`}
                  className="text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] dark:hover:text-[#F06469] font-semibold text-xs tabular-nums inline-flex items-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                  <span>{em.embassyPhone}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Emergency Phrases with Audio */}
          {em.phrases.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-[#ECECF0] dark:border-[#2B2B33]">
              <h4 className="font-display font-bold text-sm text-[#18181B] dark:text-[#F4F4F5]">
                Frases de emergencia en {selectedCountry.language.nameEs}
              </h4>
              <div className="divide-y divide-[#F0F0F4] dark:divide-[#25252C] bg-white dark:bg-[#1A1A1E] rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] overflow-hidden">
                {em.phrases.map((phrase, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                        {phrase.local}
                      </p>
                      <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                        {phrase.es}
                      </p>
                      {phrase.phonetic && (
                        <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA]/80 mt-0.5">
                          Pronunciación: {phrase.phonetic}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        speakLocalLanguage(phrase.local, selectedCountry.language.bcp47, `em-${idx}`)
                      }
                      className="p-2.5 rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#E5484D] text-[#E5484D] dark:text-[#F06469] hover:text-white transition-colors cursor-pointer shrink-0"
                      title={`Escuchar pronunciación en ${selectedCountry.language.nameEs}`}
                      aria-label={`Escuchar ${phrase.es}`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="bg-white dark:bg-[#1A1A1E] px-5 py-3.5 sm:px-6 border-t border-[#ECECF0] dark:border-[#2B2B33] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113] text-xs font-semibold cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
