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
      <div className="px-5 py-3.5 flex items-center gap-3 text-xs text-[#0E5E4D] dark:text-[#5CE1B8]">
        <span className="w-9 h-9 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="font-semibold text-[#10231F] dark:text-[#ECF4F1]">
            App instalada en el dispositivo
          </div>
          <div className="text-[#4C615B] dark:text-[#9EB5AD] mt-0.5">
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
    // Only show compact header button when natively installable or on iOS mobile
    if (!isInstallable && !isIOS) return null;
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0E5E4D] hover:bg-[#0B4D3F] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
      <div className="p-4 bg-[#E9F3EF]/65 dark:bg-[#122621]">
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-[#0E5E4D] hover:bg-[#0B4D3F] text-white transition-colors cursor-pointer flex items-center justify-between gap-3 text-left shadow-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              {isInstallable ? (
                <Download className="w-4 h-4 text-[#E9C985]" />
              ) : (
                <Smartphone className="w-4 h-4 text-[#E9C985]" />
              )}
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-white leading-tight">
                {isInstallable
                  ? 'Instalar app en el móvil'
                  : isIOS
                  ? 'Añadir a pantalla de inicio (iOS)'
                  : 'Instalar para usar sin conexión'}
              </div>
              <div className="text-xs text-white/80 mt-0.5 truncate">
                Acceso directo a pantalla completa y caché offline
              </div>
            </div>
          </div>
          <Download className="w-4 h-4 text-[#E9C985] shrink-0" />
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
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-[#091411]/70 backdrop-blur-xs p-4 animate-fade-overlay"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cómo instalar la app en tu móvil"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#10201C] border border-[#DFE5E1] dark:border-[#233A34] text-[#10231F] dark:text-[#ECF4F1] shadow-2xl overflow-hidden"
      >
        <div className="bg-[#10231F] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div>
            <h3 className="font-serif font-bold text-lg leading-tight">
              Instalar en tu móvil
            </h3>
            <p className="text-xs text-[#CBE4DB]/80 mt-0.5">
              Úsala a pantalla completa y en modo avión
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Cerrar instrucciones"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          {isIOS ? (
            <ol className="space-y-3.5 text-[#10231F] dark:text-[#ECF4F1]">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] text-[#0E5E4D] dark:text-[#5CE1B8] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-relaxed">
                  Pulsa el botón <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-[#0E5E4D] dark:text-[#5CE1B8]" /> Compartir</strong> en la barra inferior de Safari.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] text-[#0E5E4D] dark:text-[#5CE1B8] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-relaxed">
                  Desliza hacia abajo y elige <strong className="inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 text-[#0E5E4D] dark:text-[#5CE1B8]" /> Añadir a pantalla de inicio</strong>.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] text-[#0E5E4D] dark:text-[#5CE1B8] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <p className="leading-relaxed">
                  Pulsa <strong>Añadir</strong> arriba a la derecha. Tendrás el icono de Vietnam listo sin conexión.
                </p>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3.5 text-[#10231F] dark:text-[#ECF4F1]">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] text-[#0E5E4D] dark:text-[#5CE1B8] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-relaxed">
                  Abre el menú de tu navegador (icono <strong>⋮</strong> o <strong>Compartir</strong> en la barra superior).
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] text-[#0E5E4D] dark:text-[#5CE1B8] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-relaxed">
                  Selecciona <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#E9F3EF] dark:bg-[#17302A] text-[#0E5E4D] dark:text-[#5CE1B8] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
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
            className="w-full min-h-[44px] rounded-xl bg-[#10231F] dark:bg-[#0E5E4D] hover:bg-[#0E5E4D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
