import React, { useMemo } from 'react';
import { ShieldAlert } from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { getDestinationTimeContext } from '../utils/travelIntelligence';

interface FooterProps {
  selectedCountry: CountryProfile;
  destinationTime: string;
  spainTime: string;
  onOpenEmergencyModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  selectedCountry,
  destinationTime,
  spainTime,
  onOpenEmergencyModal,
}) => {
  const timeContext = useMemo(
    () => getDestinationTimeContext(selectedCountry.timeZone),
    [selectedCountry.timeZone, destinationTime, spainTime]
  );

  const isSameAsSpain =
    selectedCountry.code === 'ES' ||
    (Boolean(destinationTime) && destinationTime === spainTime && timeContext.diffHours === 0);

  return (
    <footer
      aria-label="Pie de página y asistencia en viaje"
      className="mt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-6"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-t border-[#E8E8EE] dark:border-[#24242C] pt-4 flex items-center justify-between gap-3">
          {/* Left: Subtle single-line time strip integrated into page canvas */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-[#71717A] dark:text-[#8E8E98] min-w-0 truncate">
            <span className="text-sm leading-none shrink-0" aria-hidden="true">
              {selectedCountry.flag}
            </span>

            {isSameAsSpain ? (
              <span className="truncate">
                <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                  {destinationTime || '--:--'}
                </strong>{' '}
                <span>{selectedCountry.nameEs}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="truncate">
                  <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                    {destinationTime || '--:--'}
                  </strong>{' '}
                  <span>{selectedCountry.nameEs}</span>
                </span>
                <span className="text-[#D4D4DC] dark:text-[#3A3A44] shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    {spainTime || '--:--'}
                  </span>{' '}
                  España
                </span>
                <span className="hidden md:inline text-[#A1A1AA] dark:text-[#71717A] shrink-0">
                  · {timeContext.diffLabel}
                </span>
              </span>
            )}
          </div>

          {/* Right: Clean elevated SOS button */}
          <button
            type="button"
            onClick={onOpenEmergencyModal}
            className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#1A1A1E] border border-[#E7E7EC] dark:border-[#2B2B33] hover:border-[#E5484D]/50 text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition-colors active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            title={`Abrir teléfonos de emergencia en ${selectedCountry.nameEs}`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0" />
            <span>Emergencias</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
