import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { CurrencyCode, ExchangeRatesData } from '../types';
import { CountryProfile } from '../data/countries';
import { useScrollLock } from '../hooks/useScrollLock';
import { CURRENCIES, getCurrencyInfo } from '../utils/currencyUtils';
import { calculateHomeToLocalRate } from '../utils/countryUtils';

interface CustomRateModalProps {
  isOpen: boolean;
  onClose: () => void;
  ratesData: ExchangeRatesData;
  onSaveCustomRates: (newRates: ExchangeRatesData) => void;
  onRefreshRates?: () => void;
  activeCurrency?: CurrencyCode;
  selectedCountry: CountryProfile;
}

export const CustomRateModal: React.FC<CustomRateModalProps> = ({
  isOpen,
  onClose,
  ratesData,
  onSaveCustomRates,
  activeCurrency = 'EUR',
  selectedCountry,
}) => {
  useScrollLock(isOpen);

  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(activeCurrency);
  const [customRateInput, setCustomRateInput] = useState<string>('');

  const localCurrency = selectedCountry.currency;
  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    localCurrency.code,
    localCurrency.fallbackRatePerUsd
  );
  const currInfo = getCurrencyInfo(selectedCurrency);

  const formatForInput = (rate: number): string => {
    if (rate >= 50) return String(Math.round(rate));
    return rate.toFixed(2);
  };

  const cajeroRate = formatForInput(homeToLocalRate * 0.98);
  const baseRate = formatForInput(homeToLocalRate);
  const aeropuertoRate = formatForInput(homeToLocalRate * 0.95);

  const isCajeroSelected = customRateInput === cajeroRate;
  const isBaseSelected = customRateInput === baseRate;
  const isAeropuertoSelected = customRateInput === aeropuertoRate;

  useEffect(() => {
    if (isOpen) {
      setSelectedCurrency(activeCurrency);
      const initRate = calculateHomeToLocalRate(
        ratesData.rates,
        activeCurrency,
        localCurrency.code,
        localCurrency.fallbackRatePerUsd
      );
      setCustomRateInput(formatForInput(initRate));
    }
  }, [isOpen, activeCurrency, ratesData.rates, localCurrency.code, localCurrency.fallbackRatePerUsd]);

  if (!isOpen) return null;

  const handleCurrencyChange = (newCurrency: CurrencyCode) => {
    setSelectedCurrency(newCurrency);
    const newRate = calculateHomeToLocalRate(
      ratesData.rates,
      newCurrency,
      localCurrency.code,
      localCurrency.fallbackRatePerUsd
    );
    setCustomRateInput(formatForInput(newRate));
  };

  const handleSave = () => {
    const val = parseFloat(customRateInput.replace(/,/g, '.'));
    if (!Number.isFinite(val) || val <= 0) return;

    const newRates = { ...ratesData.rates };
    if (selectedCurrency === 'USD') {
      newRates[localCurrency.code] = val;
    } else {
      const foreignUsd = ratesData.rates[selectedCurrency] || 1;
      newRates[localCurrency.code] = val * foreignUsd;
    }

    const updatedData: ExchangeRatesData = {
      ...ratesData,
      source: 'manual_custom',
      timestamp: Date.now(),
      rates: newRates,
    };

    onSaveCustomRates(updatedData);
    onClose();
  };

  const parsedNum = parseFloat(customRateInput.replace(/,/g, '.'));

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Fijar tipo de cambio personalizado"
        className="bg-[#FAFAFA] dark:bg-[#111113] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] rounded-t-3xl sm:rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        <div className="bg-white dark:bg-[#1A1A1E] border-b border-[#ECECF0] dark:border-[#2B2B33] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              Fijar tasa personalizada
            </h3>
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              Ajusta el cambio real de tu cajero o casa de cambio en {selectedCountry.nameEs}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer shrink-0"
            title="Cerrar"
            aria-label="Cerrar ventana"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#1A1A1E] px-3.5 py-2.5 rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] text-xs">
            <span className="text-[#63636B] dark:text-[#A1A1AA] font-medium">Divisa de referencia</span>
            <select
              value={selectedCurrency}
              onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
              className="bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] font-semibold px-3 py-1.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] cursor-pointer focus:outline-none focus:border-[#E5484D]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>

          <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
            Introduce cuántos {localCurrency.nameEs} ({localCurrency.code}) recibes por 1 {currInfo.name} ({currInfo.code}):
          </p>

          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              value={customRateInput}
              onChange={(e) => setCustomRateInput(e.target.value.replace(/,/g, '.').replace(/[^\d.]/g, ''))}
              placeholder={`Ej: ${baseRate}`}
              className="w-full bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl px-4 py-3 pr-24 text-xl font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D] text-center"
              autoFocus
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#E5484D] dark:text-[#F06469]">
              {localCurrency.symbol} {localCurrency.code}
            </span>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] font-medium">Referencias rápidas</span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setCustomRateInput(cajeroRate)}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold text-center cursor-pointer transition border ${
                  isCajeroSelected
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                }`}
              >
                -2% Cajero
              </button>
              <button
                type="button"
                onClick={() => setCustomRateInput(baseRate)}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold text-center cursor-pointer transition border ${
                  isBaseSelected
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                }`}
              >
                Oficial
              </button>
              <button
                type="button"
                onClick={() => setCustomRateInput(aeropuertoRate)}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold text-center cursor-pointer transition border ${
                  isAeropuertoSelected
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                }`}
              >
                -5% Aeropuerto
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] px-5 py-3.5 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] transition cursor-pointer"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!Number.isFinite(parsedNum) || parsedNum <= 0}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-40 text-white transition cursor-pointer flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Guardar tasa</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
