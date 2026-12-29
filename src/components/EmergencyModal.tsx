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
      accentClass: 'text-[#C2272D]',
      btnClass: 'bg-[#C2272D] hover:bg-[#A11F24] text-white',
    },
    {
      number: em.police,
      title: 'Policía local',
      subtitle: 'Seguridad ciudadana',
      icon: ShieldAlert,
      accentClass: 'text-[#0F6251]',
      btnClass: 'bg-[#0F6251] hover:bg-[#0B4D3F] text-white',
    },
    {
      number: em.fire,
      title: 'Bomberos y rescate',
      subtitle: 'Incendios y rescates',
      icon: Flame,
      accentClass: 'text-[#11221E]',
      btnClass: 'bg-[#11221E] hover:bg-[#1E3A34] text-white',
    },
  ];

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2500);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-[#11221E]/75 backdrop-blur-sm animate-fade-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
    >
      <div
        className="bg-[#F4F6F3] dark:bg-[#0B1714] rounded-2xl border border-[#D7DFDA] dark:border-[#223933] max-w-xl w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="bg-[#11221E] text-white px-5 py-4 sm:px-6 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldAlert className="w-5 h-5 text-[#F87171] shrink-0" />
            <div className="min-w-0">
              <h3
                id="emergency-modal-title"
                className="font-serif font-bold text-base sm:text-lg text-white tracking-[-0.015em] truncate"
              >
                Emergencias en {selectedCountry.nameEs}
              </h3>
              <p className="text-xs text-[#A9BEB8] truncate">
                Teléfonos oficiales 24h y frases de auxilio en {selectedCountry.language.nameEs}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 text-[#A9BEB8] hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar emergencias"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
          {/* Dual Time Readout */}
          <div className="bg-white dark:bg-[#10201C] border border-[#D7DFDA] dark:border-[#223933] rounded-xl grid grid-cols-2 divide-x divide-[#E3E8E5] dark:divide-[#223933] text-center">
            <div className="py-3 px-4">
              <span className="text-xs text-[#4E635D] dark:text-[#9BB2AA] block truncate">
                {selectedCountry.flag} {selectedCountry.nameEs} ({selectedCountry.utcOffsetLabel})
              </span>
              <span className="font-mono text-xl font-bold text-[#0F6251] dark:text-[#5CE1B8] tabular-nums">
                {destinationTime || '--:--'}
              </span>
            </div>
            <div className="py-3 px-4">
              <span className="text-xs text-[#4E635D] dark:text-[#9BB2AA] block">España</span>
              <span className="font-mono text-xl font-bold text-[#11221E] dark:text-[#ECF4F1] tabular-nums">
                {spainTime || '--:--'}
              </span>
            </div>
          </div>

          {/* Primary Emergency Numbers */}
          <div className="space-y-2.5">
            <h4 className="font-serif font-bold text-sm text-[#11221E] dark:text-[#ECF4F1]">
              Teléfonos de emergencia locales
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {emergencyServices.map((srv, idx) => {
                const IconComponent = srv.icon;
                return (
                  <div
                    key={`${srv.title}-${idx}`}
                    className="p-3.5 rounded-xl bg-white dark:bg-[#10201C] border border-[#D7DFDA] dark:border-[#223933] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <IconComponent className={`w-4 h-4 ${srv.accentClass}`} />
                        <span className={`font-mono font-bold text-2xl tabular-nums ${srv.accentClass}`}>
                          {srv.number}
                        </span>
                      </div>
                      <h5 className="font-semibold text-xs text-[#11221E] dark:text-[#ECF4F1] leading-snug">
                        {srv.title}
                      </h5>
                      <span className="text-[11px] text-[#4E635D] dark:text-[#9BB2AA] block mt-0.5">
                        {srv.subtitle}
                      </span>
                    </div>

                    <a
                      href={`tel:${srv.number.replace(/\s+/g, '')}`}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${srv.btnClass}`}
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
          <div className="space-y-3 pt-4 border-t border-[#D7DFDA] dark:border-[#223933]">
            <h4 className="font-serif font-bold text-sm text-[#11221E] dark:text-[#ECF4F1]">
              Embajada y emergencia consular
            </h4>

            <div className="bg-[#FDF2F2] dark:bg-[#2B1417] border border-[#C2272D]/25 dark:border-[#5B2328] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="font-semibold text-sm text-[#8F1D22] dark:text-[#FECACA]">
                  Teléfono de emergencia consular 24h
                </h5>
                <p className="text-xs text-[#4E635D] dark:text-[#FCA5A5]/80 mt-1 leading-relaxed">
                  Para situaciones urgentes en {selectedCountry.nameEs}.
                </p>
                <div className="font-mono text-base font-bold text-[#C2272D] dark:text-[#FCA5A5] mt-1.5 tabular-nums">
                  {em.consularEmergencyPhone}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(em.consularEmergencyPhone, 'consular')}
                  className="px-3 py-2 rounded-lg border border-[#D7DFDA] dark:border-[#5B2328] bg-white dark:bg-[#1A1012] text-[#11221E] dark:text-[#ECF4F1] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedText === 'consular' ? (
                    <Check className="w-3.5 h-3.5 text-[#0F6251]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedText === 'consular' ? 'Copiado' : 'Copiar'}</span>
                </button>
                <a
                  href={`tel:${em.consularEmergencyPhone.replace(/\s+/g, '')}`}
                  className="px-4 py-2 rounded-lg bg-[#C2272D] hover:bg-[#A11F24] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Llamar</span>
                </a>
              </div>
            </div>

            <div className="bg-white dark:bg-[#10201C] border border-[#D7DFDA] dark:border-[#223933] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-4 h-4 text-[#0F6251] dark:text-[#5CE1B8] shrink-0" />
                  <h5 className="font-semibold text-xs sm:text-sm text-[#11221E] dark:text-[#ECF4F1] truncate">
                    {em.embassyName}
                  </h5>
                </div>
                <a
                  href={em.embassyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0F6251] dark:text-[#5CE1B8] hover:underline text-xs font-medium inline-flex items-center gap-1 shrink-0"
                >
                  <span>Web oficial</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-xs text-[#4E635D] dark:text-[#9BB2AA]">{em.embassyAddress}</p>
              <div className="pt-1">
                <a
                  href={`tel:${em.embassyPhone.replace(/\s+/g, '')}`}
                  className="text-[#0F6251] dark:text-[#5CE1B8] hover:underline font-semibold font-mono text-xs tabular-nums inline-flex items-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{em.embassyPhone}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Emergency Phrases with Audio */}
          {em.phrases.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-[#D7DFDA] dark:border-[#223933]">
              <h4 className="font-serif font-bold text-sm text-[#11221E] dark:text-[#ECF4F1]">
                Frases de emergencia en {selectedCountry.language.nameEs}
              </h4>
              <div className="divide-y divide-[#E3E8E5] dark:divide-[#223933] bg-white dark:bg-[#10201C] rounded-xl border border-[#D7DFDA] dark:border-[#223933] overflow-hidden">
                {em.phrases.map((phrase, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#11221E] dark:text-[#ECF4F1] leading-snug">
                        {phrase.local}
                      </p>
                      <p className="text-xs text-[#4E635D] dark:text-[#9BB2AA] mt-0.5">
                        {phrase.es}
                      </p>
                      {phrase.phonetic && (
                        <p className="text-[11px] text-[#6E827C] dark:text-[#9BB2AA]/80 mt-0.5">
                          Pronunciación: {phrase.phonetic}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        speakLocalLanguage(phrase.local, selectedCountry.language.bcp47, `em-${idx}`)
                      }
                      className="p-2.5 rounded-lg bg-[#E8F1EE] dark:bg-[#142D26] hover:bg-[#0F6251] text-[#0F6251] dark:text-[#5CE1B8] hover:text-white transition-colors cursor-pointer shrink-0"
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
        <div className="bg-white dark:bg-[#10201C] px-5 py-3.5 sm:px-6 border-t border-[#D7DFDA] dark:border-[#223933] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#0F6251] hover:bg-[#0B4D3F] text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
