import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Image as ImageIcon,
  X,
  Loader2,
  Volume2,
  Receipt,
  Check,
  AlertTriangle,
  RotateCcw,
  WifiOff,
} from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { CurrencyCode, ExchangeRatesData } from '../types';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  calculateHomeToLocalRate,
  formatLocalCurrency,
} from '../utils/countryUtils';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { addTravelExpense } from '../utils/expenseStorage';
import { speakLocalLanguage } from '../utils/speechSynthesis';

interface VisionTranslatedItem {
  original: string;
  translationEs: string;
  phonetic?: string;
  priceLocal?: number | null;
  currencyCode?: string | null;
  note?: string | null;
}

interface VisionTranslateResult {
  detectedLanguage: string;
  summaryEs: string;
  items: VisionTranslatedItem[];
  warnings?: string[];
}

interface CameraTranslateModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry: CountryProfile;
  selectedCurrency: CurrencyCode;
  ratesData: ExchangeRatesData;
  isOnline: boolean;
  onNotify?: (message: string) => void;
}

async function compressImageToDataUrl(file: File, maxDimension = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new window.Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const { width, height } = img;
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const CameraTranslateModal: React.FC<CameraTranslateModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  selectedCurrency,
  ratesData,
  isOnline,
  onNotify,
}) => {
  useScrollLock(isOpen);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VisionTranslateResult | null>(null);
  const [loggedIndices, setLoggedIndices] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const homeCurrency = getCurrencyInfo(selectedCurrency);
  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    selectedCountry.currency.code,
    selectedCountry.currency.fallbackRatePerUsd
  );

  const convertToHome = (localAmount: number): string => {
    if (!Number.isFinite(localAmount) || localAmount <= 0 || homeToLocalRate <= 0) return '';
    const homeAmount = localAmount / homeToLocalRate;
    return `${homeAmount.toLocaleString('es-ES', {
      minimumFractionDigits: homeAmount < 10 ? 2 : 1,
      maximumFractionDigits: 2,
    })} ${homeCurrency.symbol}`;
  };

  const resetCapture = () => {
    setPreviewUrl(null);
    setResult(null);
    setError(null);
    setLoggedIndices({});
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setResult(null);
    setLoggedIndices({});

    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setPreviewUrl(compressedDataUrl);

      if (!isOnline) {
        setError('Activa la conexión a internet para traducir carteles y precios con la cámara.');
        return;
      }

      setIsAnalyzing(true);
      const response = await fetch('/api/vision/translate-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressedDataUrl,
          countryName: selectedCountry.nameEs,
          localLanguageName: selectedCountry.language.nameEs,
          currencyCode: selectedCountry.currency.code,
        }),
      });

      const json = await response.json();
      if (!response.ok || !json?.success || !json?.data) {
        throw new Error(json?.error || 'No se pudo interpretar la foto.');
      }
      setResult(json.data as VisionTranslateResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos analizar esta imagen. Prueba con una foto más nítida y con buena luz.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLogExpense = (idx: number, item: VisionTranslatedItem) => {
    if (!item.priceLocal || item.priceLocal <= 0) return;
    const note = item.translationEs.slice(0, 60) || item.original.slice(0, 60) || 'Foto escaneada';
    addTravelExpense(item.priceLocal, 'food', note, selectedCountry.code);
    setLoggedIndices((prev) => ({ ...prev, [idx]: true }));
    onNotify?.(`Gasto apuntado en Divisas: ${note}`);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#18181B]/55 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Traducir foto y convertir precios"
        className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-[#16161A] rounded-t-3xl sm:rounded-3xl border border-[#ECECF0] dark:border-[#26262E] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#26262E] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] leading-tight">
                Traducir foto y precios
              </h2>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                Carteles, cartas, tickets o etiquetas en {selectedCountry.nameEs}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cámara traductora"
            className="min-h-[40px] min-w-[40px] -mr-1 rounded-full text-[#63636B] hover:text-[#18181B] dark:hover:text-white hover:bg-[#F3F3F5] dark:hover:bg-[#232329] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          {!isOnline && (
            <div className="rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] px-3.5 py-3 text-xs text-[#BE123C] dark:text-[#FCA5A5] flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>La lectura de fotos necesita conexión. Las frases y la calculadora siguen 100% offline.</span>
            </div>
          )}

          {!previewUrl ? (
            <div className="space-y-4 py-2">
              <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-dashed border-[#D4D4DC] dark:border-[#34343F] p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#26262E] border border-[#ECECF0] dark:border-[#34343F] mx-auto flex items-center justify-center text-[#E5484D]">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Apunta a cualquier menú, cartel o precio
                  </p>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] max-w-xs mx-auto leading-relaxed">
                    Traducimos al español al instante y convertimos cualquier precio de{' '}
                    {selectedCountry.currency.code} a {homeCurrency.code}.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={!isOnline}
                  className="min-h-[48px] px-4 py-3 rounded-full bg-[#E5484D] hover:bg-[#D43D42] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <Camera className="w-4 h-4" />
                  <span>Hacer foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={!isOnline}
                  className="min-h-[48px] px-4 py-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E7E7EC] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Subir de galería</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Image preview bar */}
              <div className="relative rounded-2xl overflow-hidden border border-[#ECECF0] dark:border-[#2A2A32] bg-[#18181B]">
                <img
                  src={previewUrl}
                  alt="Foto capturada para traducir"
                  className="w-full max-h-48 object-contain mx-auto"
                />
                <button
                  type="button"
                  onClick={resetCapture}
                  className="absolute top-2.5 right-2.5 h-8 px-3 rounded-full bg-black/70 hover:bg-black/85 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Otra foto</span>
                </button>
              </div>

              {isAnalyzing && (
                <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#E5484D]" />
                  <p className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Leyendo texto y precios...
                  </p>
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                    Traduciendo a español y convirtiendo a {homeCurrency.code}
                  </p>
                </div>
              )}

              {error && (
                <div className="rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] px-4 py-3 text-xs text-[#BE123C] dark:text-[#FCA5A5]">
                  {error}
                </div>
              )}

              {result && !isAnalyzing && (
                <div className="space-y-3.5">
                  {/* Summary */}
                  <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2A2A32] p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                      <span>Resumen</span>
                      <span>{result.detectedLanguage}</span>
                    </div>
                    <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                      {result.summaryEs}
                    </p>
                  </div>

                  {/* Warnings if any */}
                  {result.warnings && result.warnings.length > 0 && (
                    <div className="rounded-2xl bg-[#FFFBEB] dark:bg-[#292214] border border-[#FDE68A] dark:border-[#4D3E1C] px-3.5 py-2.5 space-y-1">
                      {result.warnings.map((w, i) => (
                        <div
                          key={i}
                          className="text-xs text-[#92400E] dark:text-[#FCD34D] flex items-start gap-2"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Extracted items */}
                  {result.items.length > 0 ? (
                    <div className="divide-y divide-[#ECECF0] dark:divide-[#26262E] rounded-2xl border border-[#ECECF0] dark:border-[#2A2A32] overflow-hidden">
                      {result.items.map((item, idx) => {
                        const hasPrice = typeof item.priceLocal === 'number' && item.priceLocal > 0;
                        const homeStr = hasPrice ? convertToHome(item.priceLocal!) : '';
                        const isLogged = Boolean(loggedIndices[idx]);

                        return (
                          <div
                            key={idx}
                            className="p-3.5 bg-white dark:bg-[#16161A] space-y-2"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-sm font-bold text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                                  {item.translationEs}
                                </div>
                                {item.original && item.original !== item.translationEs && (
                                  <div className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                                    {item.original}
                                    {item.phonetic ? ` · ${item.phonetic}` : ''}
                                  </div>
                                )}
                                {item.note && (
                                  <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] pt-0.5">
                                    {item.note}
                                  </div>
                                )}
                              </div>

                              {item.original && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakLocalLanguage(
                                      item.original,
                                      selectedCountry.language.bcp47,
                                      `cam-item-${idx}`
                                    )
                                  }
                                  aria-label="Escuchar pronunciación"
                                  className="w-8 h-8 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {hasPrice && (
                              <div className="flex items-center justify-between gap-2 pt-1">
                                <div className="text-xs tabular-nums">
                                  <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                                    {formatLocalCurrency(item.priceLocal!, selectedCountry)}
                                  </span>
                                  {homeStr && (
                                    <span className="text-[#E5484D] dark:text-[#F06469] font-bold ml-1.5">
                                      ≈ {homeStr}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleLogExpense(idx, item)}
                                  disabled={isLogged}
                                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                    isLogged
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#18181B] hover:text-white dark:hover:bg-[#F4F4F5] dark:hover:text-[#18181B] text-[#18181B] dark:text-[#F4F4F5]'
                                  }`}
                                >
                                  {isLogged ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>Apuntado</span>
                                    </>
                                  ) : (
                                    <>
                                      <Receipt className="w-3 h-3" />
                                      <span>Apuntar gasto</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] text-center py-2">
                      No detectamos líneas de texto concretas en esta foto.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
