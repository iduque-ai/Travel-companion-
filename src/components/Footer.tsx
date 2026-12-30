import React, { useMemo } from 'react';
import { ChevronRight, PhoneCall, ShieldAlert } from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { getDestinationTimeContext } from '../utils/travelIntelligence';

interface FooterProps {
  selectedCountry: CountryProfile;
  destinationTime: string;
  spainTime: string;
  onOpenCountryModal: () => void;
  onOpenEmergencyModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  selectedCountry,
  destinationTime,
  spainTime,
  onOpenCountryModal,
  onOpenEmergencyModal,
}) => {
  const timeContext = useMemo(
    () => getDestinationTimeContext(selectedCountry.timeZone),
    [selectedCountry.timeZone, destinationTime, spainTime]
  );

  return (
    <footer
      aria-label="Pie de página y asistencia en viaje"
      className="mt-4 bg-white dark:bg-[#16161A] border-t border-[#ECECF0] dark:border-[#26262E] pt-7 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:pt-8 md:pb-8"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Utility Row: Destination Clocks + Emergency Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8">
          {/* Left: Active Destination & Dual Live Clocks */}
          <div className="md:col-span-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onOpenCountryModal}
                className="group inline-flex items-center gap-2.5 min-h-[44px] text-left cursor-pointer"
                title="Cambiar país de destino"
              >
                <span className="text-xl leading-none shrink-0" aria-hidden="true">
                  {selectedCountry.flag}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-display font-bold text-[15px] text-[#18181B] dark:text-[#F4F4F5] group-hover:text-[#E5484D] dark:group-hover:text-[#F06469] transition-colors leading-tight">
                    <span>{selectedCountry.nameEs}</span>
                    <ChevronRight className="w-4 h-4 text-[#A1A1AA] group-hover:text-[#E5484D] dark:group-hover:text-[#F06469] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </span>
                  <span className="block text-xs text-[#71717A] dark:text-[#8E8E98] mt-0.5 truncate">
                    {selectedCountry.capital} · {selectedCountry.currency.code} ({selectedCountry.currency.symbol})
                  </span>
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-6">
                <div>
                  <div className="font-display font-bold text-[26px] leading-none tracking-[-0.02em] text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                    {destinationTime || '--:--'}
                  </div>
                  <div className="text-[11px] font-medium text-[#71717A] dark:text-[#8E8E98] mt-1.5">
                    Hora en {selectedCountry.nameEs}
                  </div>
                </div>

                <div className="h-9 w-px bg-[#ECECF0] dark:bg-[#26262E] shrink-0" aria-hidden="true" />

                <div>
                  <div className="font-display font-semibold text-[26px] leading-none tracking-[-0.02em] text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                    {spainTime || '--:--'}
                  </div>
                  <div className="text-[11px] font-medium text-[#71717A] dark:text-[#8E8E98] mt-1.5">
                    Hora en España
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-[#71717A] dark:text-[#8E8E98] tabular-nums">
                {timeContext.diffLabel} ·{' '}
                <span
                  className={
                    timeContext.spainCallStatus === 'good'
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : timeContext.spainCallStatus === 'caution'
                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                      : 'text-[#63636B] dark:text-[#A1A1AA] font-medium'
                  }
                >
                  {timeContext.spainCallLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Tactile Emergency Contacts */}
          <div className="md:col-span-7 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-semibold text-[13px] text-[#18181B] dark:text-[#F4F4F5]">
                Asistencia en {selectedCountry.nameEs}
              </h2>
              <button
                type="button"
                onClick={onOpenEmergencyModal}
                className="inline-flex items-center gap-1 min-h-[36px] text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>Guía SOS completa</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-2.5 mt-2.5">
              <a
                href={`tel:${selectedCountry.emergency.ambulance}`}
                className="group rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#361B20] px-3 py-3 min-h-[66px] flex flex-col justify-between transition-colors active:scale-[0.98]"
                title={`Llamar a ambulancia en ${selectedCountry.nameEs} (${selectedCountry.emergency.ambulance})`}
              >
                <span className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#9F1239] dark:text-[#FDA4AF]">
                  <span className="truncate">Ambulancia</span>
                  <PhoneCall className="w-3.5 h-3.5 shrink-0 text-[#E5484D] dark:text-[#F06469]" />
                </span>
                <span className="font-display font-bold text-[19px] sm:text-[21px] leading-none tracking-[-0.02em] text-[#E5484D] dark:text-[#F06469] tabular-nums mt-2 truncate">
                  {selectedCountry.emergency.ambulance}
                </span>
              </a>

              <a
                href={`tel:${selectedCountry.emergency.police}`}
                className="group rounded-2xl bg-[#F4F4F6] dark:bg-[#222228] hover:bg-[#EAEAEF] dark:hover:bg-[#2B2B33] px-3 py-3 min-h-[66px] flex flex-col justify-between transition-colors active:scale-[0.98]"
                title={`Llamar a policía en ${selectedCountry.nameEs} (${selectedCountry.emergency.police})`}
              >
                <span className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA]">
                  <span className="truncate">Policía</span>
                  <PhoneCall className="w-3.5 h-3.5 shrink-0 text-[#71717A] dark:text-[#A1A1AA]" />
                </span>
                <span className="font-display font-bold text-[19px] sm:text-[21px] leading-none tracking-[-0.02em] text-[#18181B] dark:text-[#F4F4F5] tabular-nums mt-2 truncate">
                  {selectedCountry.emergency.police}
                </span>
              </a>

              <button
                type="button"
                onClick={onOpenEmergencyModal}
                className="group rounded-2xl bg-[#F4F4F6] dark:bg-[#222228] hover:bg-[#EAEAEF] dark:hover:bg-[#2B2B33] px-3 py-3 min-h-[66px] flex flex-col justify-between text-left transition-colors active:scale-[0.98] cursor-pointer"
                title="Abrir teléfonos de embajada y frases de emergencia"
              >
                <span className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA] w-full">
                  <span className="truncate">Embajada</span>
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-[#E5484D] dark:text-[#F06469]" />
                </span>
                <span className="font-display font-bold text-[14px] sm:text-[15px] leading-none text-[#18181B] dark:text-[#F4F4F5] mt-2 truncate">
                  Ver SOS
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
