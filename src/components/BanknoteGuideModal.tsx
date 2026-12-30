import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X, ShieldAlert, Info } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { CurrencyCode } from '../types';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { BanknoteIcon } from './BanknoteIcon';

interface BanknoteGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  eurToVndRate: number;
  currencyCode?: CurrencyCode;
}

interface BanknoteInfo {
  vnd: number;
  color: string;
  colorName: string;
  landmark: string;
  material: string;
}

const BANKNOTES: BanknoteInfo[] = [
  {
    vnd: 500000,
    color: '#0891B2',
    colorName: 'Azul verdoso / Cian',
    landmark: 'Casa natal de Ho Chi Minh (Kim Liên, Nghệ An)',
    material: 'Polímero plástico (billete de mayor valor y tamaño)',
  },
  {
    vnd: 200000,
    color: '#DC2626',
    colorName: 'Rojo teja / Terracota',
    landmark: 'Bahía de Hạ Long (Islote Đỉnh Hương)',
    material: 'Polímero plástico',
  },
  {
    vnd: 100000,
    color: '#15803D',
    colorName: 'Verde hoja / Oliva',
    landmark: 'Pabellón Khuê Văn Các (Templo de la Literatura, Hanói)',
    material: 'Polímero plástico',
  },
  {
    vnd: 50000,
    color: '#DB2777',
    colorName: 'Rosa magenta / Violeta suave',
    landmark: 'Pabellón Nghênh Lương Đình y Phu Văn Lâu (Huế)',
    material: 'Polímero plástico',
  },
  {
    vnd: 20000,
    color: '#2563EB',
    colorName: 'Azul marino / Añil',
    landmark: 'Puente Cubierto Japonés Chùa Cầu (Hội An)',
    material: 'Polímero plástico',
  },
  {
    vnd: 10000,
    color: '#CA8A04',
    colorName: 'Marrón amarillento / Ocre dorado',
    landmark: 'Plataforma petrolífera marina Bạch Hổ',
    material: 'Polímero plástico (billete de polímero más pequeño)',
  },
];

export const BanknoteGuideModal: React.FC<BanknoteGuideModalProps> = ({
  isOpen,
  onClose,
  eurToVndRate,
  currencyCode = 'EUR',
}) => {
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const currInfo = getCurrencyInfo(currencyCode);
  const formatApprox = (vnd: number) => {
    const val = vnd / eurToVndRate;
    if (currencyCode === 'JPY') {
      return `≈ ${Math.round(val).toLocaleString('es-ES')} ${currInfo.symbol}`;
    }
    return `≈ ${val.toFixed(val < 1 ? 2 : 1).replace('.', ',')} ${currInfo.symbol}`;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/55 backdrop-blur-sm animate-fade-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="banknote-guide-title"
    >
      <div
        className="bg-[#FAFAFA] dark:bg-[#111113] rounded-t-3xl sm:rounded-3xl border border-[#ECECF0] dark:border-[#2B2B33] max-w-2xl w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="bg-white dark:bg-[#1A1A1E] px-5 py-4 sm:px-6 flex items-center justify-between border-b border-[#ECECF0] dark:border-[#2B2B33] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5 text-[#E5484D] dark:text-[#F06469]" />
            </span>
            <div className="min-w-0">
              <h3
                id="banknote-guide-title"
                className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] tracking-[-0.015em] truncate"
              >
                Guía visual de billetes de Vietnam
              </h3>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                Cómo distinguir los billetes de polímero y evitar confusiones
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Cerrar guía"
            aria-label="Cerrar guía visual de billetes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
          {/* Critical Warning Box: 20k vs 500k */}
          <div className="bg-white dark:bg-[#1A1A1E] border border-[#FECDD3] dark:border-[#542228] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#FFF1F2] dark:bg-[#2A1619] border-b border-[#FECDD3] dark:border-[#542228] flex items-center gap-2 text-[#9F1239] dark:text-[#FECDD3] font-semibold text-xs sm:text-sm">
              <ShieldAlert className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>Confusión frecuente: 20.000 ₫ frente a 500.000 ₫</span>
            </div>

            <div className="p-4 space-y-4">
              <p className="text-xs text-[#52525B] dark:text-[#D4D4D8] leading-relaxed">
                Ambos billetes son de polímero azulado. Con poca luz en un taxi o mercado nocturno es fácil entregar un billete de{' '}
                <strong className="tabular-nums text-[#18181B] dark:text-[#F4F4F5]">500.000 ₫ ({formatApprox(500000)})</strong> pensando que es de{' '}
                <strong className="tabular-nums text-[#18181B] dark:text-[#F4F4F5]">20.000 ₫ ({formatApprox(20000)})</strong>: 25 veces su valor.
              </p>

              {/* Side-by-side comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#ECECF0] dark:divide-[#2B2B33] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl overflow-hidden bg-[#FAFAFA] dark:bg-[#232329]">
                <div className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <BanknoteIcon
                      bill={{ value: 20000, short: '20k', full: '20.000 ₫', note: 'Azul marino', band: '#2563EB' }}
                      currencyCode="VND"
                    />
                    <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                      {formatApprox(20000)}
                    </span>
                  </div>
                  <div className="font-display font-bold text-[#1D4ED8] dark:text-[#60A5FA] text-base tabular-nums">
                    20.000 ₫
                  </div>
                  <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Azul marino intenso, más corto
                  </div>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                    Reverso con el Puente Japonés de Hội An y ventana transparente con «20000».
                  </p>
                </div>

                <div className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <BanknoteIcon
                      bill={{ value: 500000, short: '500k', full: '500.000 ₫', note: 'Azul cian', band: '#0891B2' }}
                      currencyCode="VND"
                    />
                    <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] tabular-nums">
                      {formatApprox(500000)}
                    </span>
                  </div>
                  <div className="font-display font-bold text-[#0E7490] dark:text-[#22D3EE] text-base tabular-nums">
                    500.000 ₫
                  </div>
                  <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Azul cian verdoso, el más largo
                  </div>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                    Reverso con la casa natal de Ho Chi Minh y ventana transparente con «500000».
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#9F1239] dark:text-[#FECDD3] bg-[#FFF1F2] dark:bg-[#2A1619] px-3.5 py-2.5 rounded-xl border border-[#FECDD3] dark:border-[#542228]">
                <strong>Regla práctica:</strong> guarda los billetes de 500.000 ₫ en un bolsillo separado de la cartera y no los mezcles con los billetes pequeños de 10k o 20k.
              </p>
            </div>
          </div>

          {/* Complete Banknote Catalog */}
          <div className="space-y-3">
            <h4 className="font-display font-bold text-sm sm:text-base text-[#18181B] dark:text-[#F4F4F5]">
              Billetes de polímero en circulación
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BANKNOTES.map((note) => (
                <div
                  key={note.vnd}
                  className="rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BanknoteIcon
                        bill={{
                          value: note.vnd,
                          short: `${note.vnd / 1000}k`,
                          full: `${note.vnd.toLocaleString('es-ES')} ₫`,
                          note: note.colorName,
                          band: note.color,
                        }}
                        currencyCode="VND"
                      />
                      <span className="font-display font-bold text-base text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                        {note.vnd.toLocaleString('es-ES')} ₫
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] tabular-nums shrink-0">
                      {formatApprox(note.vnd)}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    {note.colorName}
                  </div>

                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                    Reverso: {note.landmark}
                  </p>
                  <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA]/80">
                    {note.material}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Practical Tips */}
          <div className="pt-4 border-t border-[#ECECF0] dark:border-[#2B2B33] space-y-2 text-[#18181B] dark:text-[#F4F4F5]">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Info className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>Consejos al pagar en efectivo</span>
            </div>
            <ul className="text-xs text-[#63636B] dark:text-[#A1A1AA] space-y-1.5 list-disc list-inside leading-relaxed">
              <li>
                Los billetes de papel de 1.000, 2.000 y 5.000 ₫ equivalen a pocos céntimos ({currInfo.symbol}) y se usan para vueltas exactas o aparcamientos.
              </li>
              <li>
                En cartas y puestos callejeros «50» o «50k» significa siempre 50.000 ₫.
              </li>
              <li>
                Revisa que el billete no tenga roturas visibles; muchos comercios los rechazan.
              </li>
            </ul>
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="bg-white dark:bg-[#1A1A1E] px-5 py-3.5 sm:px-6 border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113] text-xs font-semibold cursor-pointer transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
