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
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#11221E]/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Fijar tipo de cambio personalizado"
        className="bg-[#F4F6F3] dark:bg-[#0B1714] border border-[#D7DFDA] dark:border-[#223933] text-[#11221E] dark:text-[#ECF4F1] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        <div className="bg-[#11221E] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-serif font-bold text-base tracking-tight">
              Fijar tasa personalizada
            </h3>
            <p className="text-[12px] text-[#9BB4AC] mt-0.5">
              Ajusta el cambio real de tu cajero o casa de cambio en {selectedCountry.nameEs}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-[#9BB4AC] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer"
            title="Cerrar"
            aria-label="Cerrar ventana"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#10201C] px-3.5 py-2.5 rounded-xl border border-[#D7DFDA] dark:border-[#223933] text-xs">
            <span className="text-[#4E635D] dark:text-[#9BB2AA] font-medium">Divisa de referencia</span>
            <select
              value={selectedCurrency}
              onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
              className="bg-[#F4F6F3] dark:bg-[#162924] text-[#11221E] dark:text-[#ECF4F1] font-semibold px-3 py-1.5 rounded-lg border border-[#D7DFDA] dark:border-[#223933] cursor-pointer focus:outline-none focus:border-[#0F6251]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>

          <p className="text-xs text-[#4E635D] dark:text-[#9BB2AA] leading-relaxed">
            Introduce cuántos {localCurrency.nameEs} ({localCurrency.code}) recibes por 1 {currInfo.name} ({currInfo.code}):
          </p>

          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              value={customRateInput}
              onChange={(e) => setCustomRateInput(e.target.value.replace(/,/g, '.').replace(/[^\d.]/g, ''))}
              placeholder={`Ej: ${baseRate}`}
              className="w-full bg-white dark:bg-[#10201C] border border-[#D7DFDA] dark:border-[#223933] rounded-xl px-4 py-3 pr-24 text-xl font-bold font-mono tabular-nums text-[#11221E] dark:text-[#ECF4F1] focus:outline-none focus:border-[#0F6251] text-center"
              autoFocus
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-[#0F6251] dark:text-[#5CE1B8]">
              {localCurrency.symbol} {localCurrency.code}
            </span>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#4E635D] dark:text-[#9BB2AA] font-medium">Referencias rápidas</span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setCustomRateInput(cajeroRate)}
                className={`py-2 px-2 rounded-lg text-xs font-mono font-semibold text-center cursor-pointer transition border ${
                  isCajeroSelected
                    ? 'bg-[#11221E] dark:bg-[#0E5E4D] text-white border-[#11221E] dark:border-[#0E5E4D]'
                    : 'bg-white dark:bg-[#10201C] hover:bg-[#E8F1EE] text-[#11221E] dark:text-[#ECF4F1] border-[#D7DFDA] dark:border-[#223933]'
                }`}
              >
                -2% Cajero
              </button>
              <button
                type="button"
                onClick={() => setCustomRateInput(baseRate)}
                className={`py-2 px-2 rounded-lg text-xs font-mono font-semibold text-center cursor-pointer transition border ${
                  isBaseSelected
                    ? 'bg-[#11221E] dark:bg-[#0E5E4D] text-white border-[#11221E] dark:border-[#0E5E4D]'
                    : 'bg-white dark:bg-[#10201C] hover:bg-[#E8F1EE] text-[#11221E] dark:text-[#ECF4F1] border-[#D7DFDA] dark:border-[#223933]'
                }`}
              >
                Oficial
              </button>
              <button
                type="button"
                onClick={() => setCustomRateInput(aeropuertoRate)}
                className={`py-2 px-2 rounded-lg text-xs font-mono font-semibold text-center cursor-pointer transition border ${
                  isAeropuertoSelected
                    ? 'bg-[#11221E] dark:bg-[#0E5E4D] text-white border-[#11221E] dark:border-[#0E5E4D]'
                    : 'bg-white dark:bg-[#10201C] hover:bg-[#E8F1EE] text-[#11221E] dark:text-[#ECF4F1] border-[#D7DFDA] dark:border-[#223933]'
                }`}
              >
                -5% Aeropuerto
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#10201C] border-t border-[#D7DFDA] dark:border-[#223933] px-5 py-3 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-[#4E635D] dark:text-[#9BB2AA] hover:text-[#11221E] hover:bg-[#E8ECE9] transition cursor-pointer"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!Number.isFinite(parsedNum) || parsedNum <= 0}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0F6251] hover:bg-[#0B4D3F] disabled:opacity-40 text-white transition cursor-pointer flex items-center gap-1.5"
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
