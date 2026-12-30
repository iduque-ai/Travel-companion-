import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, Share, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'drawer' | 'compact';
  onAfterAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'drawer',
  onAfterAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="px-5 py-3.5 flex items-center gap-3 text-xs text-[#18181B] dark:text-[#F4F4F5]">
        <span className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#16A34A] flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            App instalada en el dispositivo
          </div>
          <div className="text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
            Lista para abrir a pantalla completa y sin conexión
          </div>
        </div>
      </div>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted && onAfterAction) {
        onAfterAction();
      }
      return;
    }
    setShowGuideModal(true);
  };

  if (variant === 'compact') {
    if (!isInstallable && !isIOS) return null;
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] dark:bg-white dark:hover:bg-[#E4E4E7] text-white dark:text-[#18181B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Instalar en tu móvil para uso sin conexión"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Instalar</span>
        </button>
        {showGuideModal && renderGuideModal(isIOS, () => setShowGuideModal(false))}
      </>
    );
  }

  return (
    <>
      <div className="p-4">
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#18181B] hover:bg-[#27272A] dark:bg-[#232329] dark:hover:bg-[#2B2B33] text-white dark:text-[#F4F4F5] dark:border dark:border-[#2E2E37] transition-colors cursor-pointer flex items-center justify-between gap-3 text-left shadow-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-white/15 dark:bg-[#2F1A1D] flex items-center justify-center shrink-0">
              {isInstallable ? (
                <Download className="w-4 h-4 text-[#F06469]" />
              ) : (
                <Smartphone className="w-4 h-4 text-[#F06469]" />
              )}
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-bold leading-tight">
                {isInstallable
                  ? 'Instalar app en el móvil'
                  : isIOS
                  ? 'Añadir a inicio (iOS)'
                  : 'Instalar en tu dispositivo'}
              </div>
              <div className="text-[11px] opacity-75 dark:text-[#A1A1AA] dark:opacity-100 mt-0.5 leading-snug">
                Acceso rápido y modo sin conexión
              </div>
            </div>
          </div>
          <Download className="w-4 h-4 opacity-80 dark:text-[#A1A1AA] shrink-0" />
        </button>
      </div>

      {showGuideModal && renderGuideModal(isIOS, () => setShowGuideModal(false))}
    </>
  );
};

function renderGuideModal(isIOS: boolean, onClose: () => void) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-[#18181B]/55 backdrop-blur-xs p-0 sm:p-4 animate-fade-overlay"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cómo instalar la app en tu móvil"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] shadow-2xl overflow-hidden"
      >
        <div className="bg-[#FAFAFA] dark:bg-[#16161A] border-b border-[#ECECF0] dark:border-[#26262E] px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-lg leading-tight">
              Instalar en tu móvil
            </h3>
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              Úsala a pantalla completa y en modo avión
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-white hover:bg-[#ECECF0] dark:hover:bg-[#26262E] cursor-pointer"
            aria-label="Cerrar instrucciones"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          {isIOS ? (
            <ol className="space-y-3.5">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-relaxed">
                  Pulsa el botón <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-[#E5484D]" /> Compartir</strong> en la barra inferior de Safari.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-relaxed">
                  Desliza hacia abajo y elige <strong className="inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 text-[#E5484D]" /> Añadir a pantalla de inicio</strong>.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <p className="leading-relaxed">
                  Pulsa <strong>Añadir</strong> arriba a la derecha. Tendrás el icono de la app listo sin conexión.
                </p>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3.5">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-relaxed">
                  Abre el menú de tu navegador (icono <strong>⋮</strong> o <strong>Compartir</strong> en la barra superior).
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-relaxed">
                  Selecciona <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <p className="leading-relaxed">
                  La app guardará sus recursos en caché para abrirse incluso en modo avión.
                </p>
              </li>
            </ol>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
