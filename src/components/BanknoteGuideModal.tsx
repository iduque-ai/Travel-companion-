import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X, ShieldAlert, Info } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { CurrencyCode } from '../types';
import { getCurrencyInfo } from '../utils/currencyUtils';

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
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-[#11221E]/75 backdrop-blur-sm animate-fade-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="banknote-guide-title"
    >
      <div
        className="bg-[#F4F6F3] rounded-2xl border border-[#D7DFDA] max-w-2xl w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="bg-[#11221E] text-white px-5 py-4 sm:px-6 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#7BE3C0] shrink-0" />
            <div className="min-w-0">
              <h3
                id="banknote-guide-title"
                className="font-serif font-bold text-base sm:text-lg text-white tracking-[-0.015em] truncate"
              >
                Guía visual de billetes de Vietnam
              </h3>
              <p className="text-xs text-[#A9BEB8] truncate">
                Cómo distinguir los billetes de polímero y evitar confusiones
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#A9BEB8] hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            title="Cerrar guía"
            aria-label="Cerrar guía visual de billetes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
          {/* Critical Warning Box: 20k vs 500k */}
          <div className="bg-white border border-[#C2272D]/35 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#FDF2F2] border-b border-[#C2272D]/20 flex items-center gap-2 text-[#8F1D22] font-semibold text-xs sm:text-sm">
              <ShieldAlert className="w-4 h-4 text-[#C2272D] shrink-0" />
              <span>Confusión frecuente: 20.000 ₫ frente a 500.000 ₫</span>
            </div>

            <div className="p-4 space-y-4">
              <p className="text-xs text-[#2B3E38] leading-relaxed">
                Ambos billetes son de polímero azulado. Con poca luz en un taxi o mercado nocturno es fácil entregar un billete de{' '}
                <strong className="font-mono text-[#11221E]">500.000 ₫ ({formatApprox(500000)})</strong> pensando que es de{' '}
                <strong className="font-mono text-[#11221E]">20.000 ₫ ({formatApprox(20000)})</strong>: 25 veces su valor.
              </p>

              {/* Side-by-side comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#D7DFDA] border border-[#D7DFDA] rounded-xl overflow-hidden bg-[#F8FAF8]">
                <div className="p-3.5 space-y-1.5">
                  <div className="h-1 w-12 rounded-full bg-[#2563EB] mb-2" aria-hidden="true" />
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono font-bold text-[#1D4ED8] text-base sm:text-lg tabular-nums">
                      20.000 ₫
                    </span>
                    <span className="text-xs font-mono text-[#4E635D] tabular-nums">
                      {formatApprox(20000)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#11221E]">
                    Azul marino intenso, más corto
                  </div>
                  <p className="text-xs text-[#4E635D] leading-relaxed">
                    Reverso con el Puente Japonés de Hội An y ventana transparente con «20000».
                  </p>
                </div>

                <div className="p-3.5 space-y-1.5">
                  <div className="h-1 w-12 rounded-full bg-[#0891B2] mb-2" aria-hidden="true" />
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono font-bold text-[#0E7490] text-base sm:text-lg tabular-nums">
                      500.000 ₫
                    </span>
                    <span className="text-xs font-mono text-[#4E635D] tabular-nums">
                      {formatApprox(500000)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#11221E]">
                    Azul cian verdoso, el más largo
                  </div>
                  <p className="text-xs text-[#4E635D] leading-relaxed">
                    Reverso con la casa natal de Ho Chi Minh y ventana transparente con «500000».
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#8F1D22] bg-[#FDF2F2] px-3.5 py-2.5 rounded-lg border border-[#C2272D]/15">
                <strong>Regla práctica:</strong> guarda los billetes de 500.000 ₫ en un bolsillo separado de la cartera y no los mezcles con los billetes pequeños de 10k o 20k.
              </p>
            </div>
          </div>

          {/* Complete Banknote Catalog */}
          <div className="space-y-3">
            <h4 className="font-serif font-bold text-sm sm:text-base text-[#11221E]">
              Billetes de polímero en circulación
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BANKNOTES.map((note) => (
                <div
                  key={note.vnd}
                  className="rounded-xl bg-white border border-[#D7DFDA] overflow-hidden"
                >
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: note.color }}
                    aria-hidden="true"
                  />
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono font-bold text-base text-[#11221E] tabular-nums">
                        {note.vnd.toLocaleString('es-ES')} ₫
                      </span>
                      <span className="text-xs font-mono font-semibold text-[#0F6251] tabular-nums">
                        {formatApprox(note.vnd)}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-[#2B3E38]">
                      {note.colorName}
                    </div>

                    <p className="text-xs text-[#4E635D] leading-relaxed">
                      Reverso: {note.landmark}
                    </p>
                    <p className="text-[11px] text-[#6E827C]">
                      {note.material}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Practical Tips */}
          <div className="pt-4 border-t border-[#D7DFDA] space-y-2 text-[#11221E]">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Info className="w-4 h-4 text-[#0F6251] shrink-0" />
              <span>Consejos al pagar en efectivo</span>
            </div>
            <ul className="text-xs text-[#4E635D] space-y-1.5 list-disc list-inside leading-relaxed">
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
        <div className="bg-white px-5 py-3.5 sm:px-6 border-t border-[#D7DFDA] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#0F6251] hover:bg-[#0B4D3F] text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
