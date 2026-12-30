import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  RefreshCw,
  ChevronDown,
  Maximize2,
  Users,
  PlusCircle,
  Wallet,
  Trash2,
  Check,
  Minus,
  ReceiptText,
  CreditCard,
  Info,
  Camera,
} from 'lucide-react';
import { CurrencyCode, ExchangeRatesData } from '../types';
import { CountryProfile } from '../data/countries';
import { BanknoteGuideModal } from './BanknoteGuideModal';
import { BanknoteIcon } from './BanknoteIcon';
import { BigScreenPayload } from './BigScreenCardModal';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { calculateHomeToLocalRate, formatLocalCurrency } from '../utils/countryUtils';
import { useCountryEditorialPhotos } from '../utils/editorialImages';
import { buildBanknoteVisualTheme } from '../utils/banknoteVisuals';
import {
  getShoppingCultureProfile,
  computeShoppingCalculation,
} from '../utils/shoppingCulture';
import { getCurrencyPaymentInsight } from '../utils/travelIntelligence';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  TravelExpense,
  getSavedExpenses,
  addTravelExpense,
  deleteTravelExpense,
  getSavedDailyBudgetVnd,
  saveDailyBudgetVnd,
  isTodayTimestamp,
  subscribeExpenses,
} from '../utils/expenseStorage';

interface CurrencyConverterProps {
  ratesData: ExchangeRatesData;
  isOnline: boolean;
  onRefreshRates: () => void;
  onSaveCustomRates?: (newRates: ExchangeRatesData) => void;
  isRefreshing: boolean;
  selectedCurrency: CurrencyCode;
  onSelectCurrency?: (currency: CurrencyCode) => void;
  selectedCountry: CountryProfile;
  onOpenCountryModal?: () => void;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
  onOpenCameraModal?: () => void;
}

export const CurrencyConverter: React.FC<CurrencyConverterProps> = ({
  ratesData,
  isOnline,
  onRefreshRates,
  isRefreshing,
  selectedCurrency,
  onSelectCurrency,
  selectedCountry,
  onOpenBigScreen,
  onOpenCameraModal,
}) => {
  const localCurrency = selectedCountry.currency;
  const useThousands = localCurrency.useThousandsInput;
  const localInputRef = useRef<HTMLInputElement | null>(null);

  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    localCurrency.code,
    localCurrency.fallbackRatePerUsd
  );

  const currInfo = getCurrencyInfo(selectedCurrency);
  const currSymbol = currInfo.symbol;
  const isSameCurrency = selectedCurrency === localCurrency.code;

  const [localInput, setLocalInput] = useState<string>('');
  const [foreignAmount, setForeignAmount] = useState<string>('');

  // Quick bill splitter (1..6 people)
  const [splitCount, setSplitCount] = useState<number>(1);
  const [showSplitControls, setShowSplitControls] = useState<boolean>(false);

  // Scoped offline expense tracker per country
  const [expenses, setExpenses] = useState<TravelExpense[]>(() =>
    getSavedExpenses(selectedCountry.code)
  );
  const [dailyBudgetLocal, setDailyBudgetLocal] = useState<number>(() =>
    getSavedDailyBudgetVnd(selectedCountry.code, localCurrency.defaultDailyBudget)
  );
  const [isAddingExpense, setIsAddingExpense] = useState<boolean>(false);
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('food');
  const [expenseNote, setExpenseNote] = useState<string>('');
  const [expenseSavedFlash, setExpenseSavedFlash] = useState<boolean>(false);
  const [isEditingBudget, setIsEditingBudget] = useState<boolean>(false);
  const [budgetForeignInput, setBudgetForeignInput] = useState<string>('');

  const shoppingCulture = useMemo(
    () => getShoppingCultureProfile(selectedCountry),
    [selectedCountry]
  );

  const paymentInsight = useMemo(
    () => getCurrencyPaymentInsight(selectedCountry, selectedCurrency),
    [selectedCountry, selectedCurrency]
  );

  const [quotedInput, setQuotedInput] = useState<string>('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(shoppingCulture.defaultPresetId);
  const [isBargainOpen, setIsBargainOpen] = useState<boolean>(false);
  const [isPaymentTipsOpen, setIsPaymentTipsOpen] = useState<boolean>(false);
  const [showAllStreetPrices, setShowAllStreetPrices] = useState<boolean>(false);
  const [isBanknoteGuideOpen, setIsBanknoteGuideOpen] = useState<boolean>(false);
  const [heroImgError, setHeroImgError] = useState<boolean>(false);
  const countryPhotos = useCountryEditorialPhotos(selectedCountry, isOnline);

  useEffect(() => {
    setHeroImgError(false);
  }, [countryPhotos.converter]);

  // Reset active inputs & reload country-scoped expenses when country switches
  useEffect(() => {
    setLocalInput('');
    setForeignAmount('');
    setQuotedInput('');
    setSelectedPresetId(shoppingCulture.defaultPresetId);
    setIsPaymentTipsOpen(false);
    setShowAllStreetPrices(false);
    setSplitCount(1);
    setShowSplitControls(false);
    setIsAddingExpense(false);
    setIsEditingBudget(false);
    setExpenses(getSavedExpenses(selectedCountry.code));
    setDailyBudgetLocal(
      getSavedDailyBudgetVnd(selectedCountry.code, selectedCountry.currency.defaultDailyBudget)
    );
  }, [selectedCountry.code, selectedCountry.currency.defaultDailyBudget, shoppingCulture.defaultPresetId]);

  // Live-sync expenses logged from Mi viaje or Camera price translator
  useEffect(() => {
    return subscribeExpenses(selectedCountry.code, setExpenses);
  }, [selectedCountry.code]);

  // Keep foreign equivalent in sync when reference currency or live rate updates
  useEffect(() => {
    if (localInput) {
      const parsed = parseFloat(localInput.replace(/,/g, '.')) || 0;
      const totalLocalVal = useThousands ? parsed * 1000 : parsed;
      const converted = homeToLocalRate > 0 ? totalLocalVal / homeToLocalRate : 0;
      setForeignAmount(converted ? converted.toFixed(2) : '');
    }
  }, [selectedCurrency, homeToLocalRate, localInput, useThousands]);

  const formatForeign = (num: number, symbol: string) => {
    return (
      num.toLocaleString('es-ES', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) +
      ' ' +
      symbol
    );
  };

  const formatRatePill = (rate: number) => {
    if (rate >= 50) return `${Math.round(rate).toLocaleString('es-ES')} ${localCurrency.symbol}`;
    return `${rate.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${localCurrency.symbol}`;
  };

  const handleLocalChange = (valStr: string) => {
    const clean = useThousands
      ? valStr.replace(/\D/g, '')
      : valStr.replace(/,/g, '.').replace(/[^\d.]/g, '');
    setLocalInput(clean);
    const num = parseFloat(clean) || 0;
    const totalLocalVal = useThousands ? num * 1000 : num;
    const converted = homeToLocalRate > 0 ? totalLocalVal / homeToLocalRate : 0;
    setForeignAmount(converted ? converted.toFixed(2) : '');
  };

  const handleForeignChange = (valStr: string) => {
    const clean = valStr.replace(/,/g, '.').replace(/[^\d.]/g, '');
    setForeignAmount(clean);
    const num = parseFloat(clean) || 0;
    const totalLocalVal = num * homeToLocalRate;
    if (totalLocalVal <= 0) {
      setLocalInput('');
      return;
    }
    if (useThousands) {
      const kVal = Math.round(totalLocalVal / 1000);
      setLocalInput(kVal > 0 ? kVal.toString() : '');
    } else if (homeToLocalRate >= 20) {
      setLocalInput(String(Math.round(totalLocalVal)));
    } else {
      setLocalInput(totalLocalVal.toFixed(2).replace(/\.00$/, ''));
    }
  };

  const handleForeignBlur = () => {
    if (foreignAmount) {
      const num = parseFloat(foreignAmount);
      if (!isNaN(num)) {
        setForeignAmount(num.toFixed(2));
      }
    }
  };

  const setExactLocalAmount = (exactAmount: number) => {
    const safe = Math.max(0, exactAmount);
    if (safe === 0) {
      clearAmount();
      return;
    }
    if (useThousands) {
      const kVal = Math.max(1, Math.round(safe / 1000));
      setLocalInput(kVal.toString());
      const converted = (kVal * 1000) / homeToLocalRate;
      setForeignAmount(converted.toFixed(2));
    } else {
      const cleanVal = safe >= 100 ? Math.round(safe) : Math.round(safe * 100) / 100;
      setLocalInput(String(cleanVal));
      const converted = cleanVal / homeToLocalRate;
      setForeignAmount(converted.toFixed(2));
    }
  };

  const addLocalAmount = (deltaExact: number) => {
    setLocalInput((prev) => {
      const currentNum = parseFloat(prev) || 0;
      const currentExact = useThousands ? currentNum * 1000 : currentNum;
      const updatedExact = Math.max(0, currentExact + deltaExact);

      if (updatedExact === 0) {
        setForeignAmount('');
        return '';
      }

      if (useThousands) {
        const kVal = Math.max(1, Math.round(updatedExact / 1000));
        const converted = homeToLocalRate > 0 ? (kVal * 1000) / homeToLocalRate : 0;
        setForeignAmount(converted ? converted.toFixed(2) : '');
        return kVal.toString();
      }

      const cleanVal =
        updatedExact >= 100 ? Math.round(updatedExact) : Math.round(updatedExact * 100) / 100;
      const converted = homeToLocalRate > 0 ? cleanVal / homeToLocalRate : 0;
      setForeignAmount(converted ? converted.toFixed(2) : '');
      return String(cleanVal);
    });
  };

  const clearAmount = () => {
    setLocalInput('');
    setForeignAmount('');
    setSplitCount(1);
    setShowSplitControls(false);
    setIsAddingExpense(false);
  };

  const numericInput = parseFloat(localInput) || 0;
  const totalLocal = useThousands ? Math.round(numericInput * 1000) : numericInput;
  const totalForeign = homeToLocalRate > 0 ? totalLocal / homeToLocalRate : 0;
  const perPersonLocal =
    splitCount > 1
      ? totalLocal >= 100
        ? Math.round(totalLocal / splitCount)
        : Math.round((totalLocal / splitCount) * 100) / 100
      : totalLocal;
  const perPersonForeign = homeToLocalRate > 0 ? perPersonLocal / homeToLocalRate : 0;

  const smallestBanknote = localCurrency.banknotes[0]?.value || (useThousands ? 10000 : 5);
  const smallestBanknoteShort =
    localCurrency.banknotes[0]?.short ||
    formatLocalCurrency(smallestBanknote, selectedCountry, { compact: true });

  const handleSaveExpense = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const amountToLog = splitCount > 1 ? perPersonLocal : totalLocal;
    if (amountToLog <= 0) return;

    const defaultNote = splitCount > 1 ? `Mi parte (1/${splitCount})` : '';
    const updated = addTravelExpense(
      amountToLog,
      expenseCategory,
      expenseNote.trim() || defaultNote,
      selectedCountry.code
    );
    setExpenses(updated);
    setExpenseNote('');
    setIsAddingExpense(false);
    setExpenseSavedFlash(true);
    setTimeout(() => setExpenseSavedFlash(false), 2200);
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses(deleteTravelExpense(id, selectedCountry.code));
  };

  const handleOpenBudgetEditor = () => {
    const currentForeign = homeToLocalRate > 0 ? dailyBudgetLocal / homeToLocalRate : 0;
    setBudgetForeignInput(Math.round(currentForeign).toString());
    setIsEditingBudget(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedForeign = parseFloat(budgetForeignInput.replace(/,/g, '.'));
    if (Number.isFinite(parsedForeign) && parsedForeign > 0) {
      const nextLocal = useThousands
        ? Math.round((parsedForeign * homeToLocalRate) / 1000) * 1000
        : Math.round(parsedForeign * homeToLocalRate);
      setDailyBudgetLocal(nextLocal);
      saveDailyBudgetVnd(nextLocal, selectedCountry.code);
    }
    setIsEditingBudget(false);
  };

  const { todayLocal, totalTripLocal } = useMemo(() => {
    let today = 0;
    let total = 0;
    for (const exp of expenses) {
      total += exp.amountVnd;
      if (isTodayTimestamp(exp.createdAt)) {
        today += exp.amountVnd;
      }
    }
    return { todayLocal: today, totalTripLocal: total };
  }, [expenses]);

  const budgetPercent = Math.min(
    100,
    Math.round((todayLocal / Math.max(1, dailyBudgetLocal)) * 100)
  );

  // Country-aware shopping, Tax-Free, tipping & bargaining calculations
  const activeShoppingPreset =
    shoppingCulture.presets.find((p) => p.id === selectedPresetId) ||
    shoppingCulture.presets[0];

  const rawQuoteVal = parseFloat(quotedInput.replace(/,/g, '.')) || 0;
  const parsedQuote =
    rawQuoteVal > 0
      ? useThousands && rawQuoteVal < 1000
        ? rawQuoteVal * 1000
        : rawQuoteVal
      : 0;

  const shoppingCalc = useMemo(
    () =>
      computeShoppingCalculation(parsedQuote, activeShoppingPreset, shoppingCulture, {
        useDecimals: !useThousands && homeToLocalRate < 20,
        localCurrencyNameEs: localCurrency.nameEs,
      }),
    [parsedQuote, activeShoppingPreset, shoppingCulture, useThousands, homeToLocalRate, localCurrency.nameEs]
  );

  const hasActiveConversion = totalLocal > 0;

  const handleShowConverterBigScreen = () => {
    if (!onOpenBigScreen || totalLocal <= 0) return;
    if (splitCount > 1) {
      onOpenBigScreen({
        kind: 'price',
        kicker: `Parte por persona (entre ${splitCount})`,
        primaryText: formatLocalCurrency(perPersonLocal, selectedCountry),
        secondaryText: `≈ ${formatForeign(perPersonForeign, currSymbol)} por persona`,
        note: `Cuenta total: ${formatLocalCurrency(totalLocal, selectedCountry)} (≈ ${formatForeign(totalForeign, currSymbol)})`,
      });
    } else {
      onOpenBigScreen({
        kind: 'price',
        kicker: `Importe en ${localCurrency.nameEs} (${localCurrency.code})`,
        primaryText: formatLocalCurrency(totalLocal, selectedCountry),
        secondaryText: `≈ ${formatForeign(totalForeign, currSymbol)}`,
      });
    }
  };

  const handlePrimaryExpenseClick = () => {
    if (!hasActiveConversion) {
      localInputRef.current?.focus();
      return;
    }
    setIsAddingExpense((prev) => !prev);
  };

  const formattedLocalInput = useThousands
    ? localInput
      ? parseInt(localInput, 10).toLocaleString('es-ES')
      : ''
    : localInput;

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* TOP WORKSPACE: COMPACT DAYLIGHT PHOTO + ELEVATED WHITE CONVERTER */}
      <section aria-label={`Conversor de ${localCurrency.nameEs}`} className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          {/* Compact Bright Daylight Country Photo Card (Desktop lg+ only — mobile goes straight to inputs) */}
          <div className="hidden lg:block lg:col-span-5 relative lg:h-auto lg:min-h-[188px] rounded-2xl overflow-hidden bg-[#EFEFF2] dark:bg-[#1E1E24] shadow-[0_2px_10px_-4px_rgba(24,24,27,0.12)] border border-black/5 dark:border-white/5">
            {countryPhotos.converter && !heroImgError ? (
              <img
                src={countryPhotos.converter}
                alt={`Paisaje de viaje de ${selectedCountry.nameEs}`}
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="w-full h-full object-cover object-center select-none"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#F3F3F5] via-[#FFE4E6] to-[#FEF3C7] dark:from-[#232329] dark:via-[#2A1D20] dark:to-[#24201A] flex items-center justify-center">
                <span className="text-4xl" aria-hidden="true">
                  {selectedCountry.flag}
                </span>
              </div>
            )}

            {/* Floating Crisp White Rate Pill (Top-Right, desktop) */}
            <button
              type="button"
              onClick={onRefreshRates}
              disabled={!isOnline || isRefreshing}
              className="absolute top-3 right-3 min-h-[34px] px-3 py-1.5 rounded-full bg-white/95 dark:bg-[#18181B]/92 hover:bg-white dark:hover:bg-[#18181B] backdrop-blur-md shadow-[0_4px_14px_-4px_rgba(24,24,27,0.28)] border border-black/5 dark:border-white/10 text-[12px] sm:text-[13px] font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap"
              title={isOnline ? 'Actualizar tipo de cambio' : 'Tipo de cambio guardado para uso sin conexión'}
            >
              <span>
                1 {currSymbol} = {formatRatePill(homeToLocalRate)}
              </span>
              {isOnline && (
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA] ${
                    isRefreshing ? 'animate-spin text-[#E5484D]' : ''
                  }`}
                />
              )}
            </button>
          </div>

          {/* Elevated Pure White 2B Converter Card */}
          <div className="lg:col-span-7 card-2b rounded-2xl overflow-hidden flex flex-col justify-between">
            {/* Compact Card Header */}
            <div className="px-4 sm:px-5 pt-3.5 pb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="font-display font-bold text-[15px] sm:text-[17px] text-[#18181B] dark:text-[#F4F4F5] leading-tight truncate">
                  {localCurrency.nameEs}
                </h1>
                {useThousands && (
                  <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5 truncate">
                    Miles (.000 {localCurrency.symbol}) automáticos
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Inline Live Rate Pill on Mobile/Tablet (photo hidden below lg) */}
                <button
                  type="button"
                  onClick={onRefreshRates}
                  disabled={!isOnline || isRefreshing}
                  className="lg:hidden min-h-[34px] px-2.5 py-1 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E7E7EC] dark:hover:bg-[#2E2E37] text-[12px] font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap"
                  title={isOnline ? 'Actualizar tipo de cambio' : 'Tipo de cambio guardado para uso sin conexión'}
                >
                  <span>
                    1 {currSymbol} = {formatRatePill(homeToLocalRate)}
                  </span>
                  {isOnline && (
                    <RefreshCw
                      className={`w-3 h-3 text-[#63636B] dark:text-[#A1A1AA] ${
                        isRefreshing ? 'animate-spin text-[#E5484D]' : ''
                      }`}
                    />
                  )}
                </button>

                {onOpenCameraModal && (
                  <button
                    id="btn-open-camera-converter"
                    type="button"
                    onClick={onOpenCameraModal}
                    className="min-h-[34px] px-2.5 sm:px-3 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#381B1F] text-[#E5484D] dark:text-[#F06469] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    title="Hacer foto a un precio, cartel o carta para convertirlo"
                    aria-label="Traducir foto y convertir precios"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Foto precio</span>
                  </button>
                )}

                {hasActiveConversion && (
                  <button
                    type="button"
                    onClick={clearAmount}
                    className="min-h-[34px] px-2.5 sm:px-3 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E7E7EC] dark:hover:bg-[#2E2E37] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    title="Poner a cero"
                    aria-label="Limpiar importe"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Limpiar</span>
                  </button>
                )}
              </div>
            </div>

            {/* Same-currency helper strip */}
            {isSameCurrency && onSelectCurrency && (
              <div className="mx-4 sm:mx-5 mb-2 px-3 py-2 rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] text-xs text-[#9F1239] dark:text-[#FCA5A5] flex flex-wrap items-center justify-between gap-2">
                <span>
                  En {selectedCountry.nameEs} también se usa {localCurrency.code}.
                </span>
                <button
                  type="button"
                  onClick={() => onSelectCurrency(localCurrency.code === 'USD' ? 'EUR' : 'USD')}
                  className="font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Comparar con {localCurrency.code === 'USD' ? 'EUR (€)' : 'USD ($)'}
                </button>
              </div>
            )}

            {/* Side-by-Side 2B Currency Inputs (Compact even on 390px mobile!) */}
            <div className="grid grid-cols-2 divide-x divide-[#ECECF0] dark:divide-[#2B2B33] px-1 pb-4 pt-1 sm:pb-5">
              {/* Local Currency Pane */}
              <label
                htmlFor="input-local-currency"
                className="block px-3 sm:px-4 py-1.5 cursor-text rounded-xl transition-colors focus-within:bg-[#FAFAFA] dark:focus-within:bg-[#222228]"
              >
                <div className="text-[11px] sm:text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] mb-1">
                  {localCurrency.code}
                </div>
                <div className="flex items-baseline gap-1 min-w-0">
                  <input
                    ref={localInputRef}
                    id="input-local-currency"
                    data-display-input="true"
                    type="text"
                    inputMode={useThousands ? 'numeric' : 'decimal'}
                    value={formattedLocalInput}
                    onChange={(e) => handleLocalChange(e.target.value)}
                    placeholder="0"
                    className="w-full min-w-0 text-[24px] sm:text-[34px] font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#D4D4DC] dark:placeholder:text-[#3F3F48] bg-transparent border-none focus:outline-none tracking-tight p-0 leading-none"
                  />
                  <span className="text-[14px] sm:text-xl font-bold text-[#63636B] dark:text-[#A1A1AA] select-none shrink-0">
                    {useThousands ? `.000 ${localCurrency.symbol}` : localCurrency.symbol}
                  </span>
                </div>
              </label>

              {/* Home / Reference Currency Pane */}
              <label
                htmlFor="input-foreign"
                className="block px-3 sm:px-4 py-1.5 cursor-text rounded-xl transition-colors focus-within:bg-[#FAFAFA] dark:focus-within:bg-[#222228]"
              >
                <div className="text-[11px] sm:text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] mb-1">
                  {currInfo.code}
                </div>
                <div className="flex items-baseline gap-1 min-w-0">
                  <input
                    id="input-foreign"
                    data-display-input="true"
                    type="text"
                    inputMode="decimal"
                    value={foreignAmount}
                    onChange={(e) => handleForeignChange(e.target.value)}
                    onBlur={handleForeignBlur}
                    placeholder="0,00"
                    className="w-full min-w-0 text-[24px] sm:text-[34px] font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#D4D4DC] dark:placeholder:text-[#3F3F48] bg-transparent border-none focus:outline-none tracking-tight p-0 leading-none"
                  />
                  <span className="text-[16px] sm:text-2xl font-bold text-[#63636B] dark:text-[#A1A1AA] select-none shrink-0">
                    {currSymbol}
                  </span>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* 2B ILLUSTRATED COLOR-CODED MINI-BANKNOTES & COINS GRID */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
              Toca billetes de {selectedCountry.nameEs} para sumar
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {selectedCountry.isVietnamLegacy && (
                <button
                  type="button"
                  onClick={() => setIsBanknoteGuideOpen(true)}
                  className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>20k vs 500k</span>
                </button>
              )}
              {(paymentInsight.zeroTrapWarning || paymentInsight.dccCardTip) && (
                <button
                  type="button"
                  onClick={() => setIsPaymentTipsOpen((prev) => !prev)}
                  aria-expanded={isPaymentTipsOpen}
                  className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Info className="w-3.5 h-3.5 shrink-0 text-[#E5484D] dark:text-[#F06469]" />
                  <span>Consejos de pago</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isPaymentTipsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}
            </div>
          </div>

          {isPaymentTipsOpen && (paymentInsight.zeroTrapWarning || paymentInsight.dccCardTip) && (
            <div className="rounded-xl bg-[#F4F4F6] dark:bg-[#222228] px-3.5 py-2.5 space-y-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed animate-fade-in">
              {paymentInsight.zeroTrapWarning && (
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{paymentInsight.zeroTrapWarning}</span>
                </div>
              )}
              {paymentInsight.dccCardTip && (
                <div className="flex items-start gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0 mt-0.5" />
                  <span>{paymentInsight.dccCardTip}</span>
                </div>
              )}
            </div>
          )}

          <div
            className={`grid gap-2.5 ${
              localCurrency.banknotes.length <= 4
                ? 'grid-cols-2 sm:grid-cols-4'
                : localCurrency.banknotes.length === 5
                ? 'grid-cols-3 sm:grid-cols-5'
                : 'grid-cols-3 sm:grid-cols-6'
            }`}
          >
            {localCurrency.banknotes.map((bill) => {
              const eqForeign = homeToLocalRate > 0 ? bill.value / homeToLocalRate : 0;
              const visualTheme = buildBanknoteVisualTheme(bill, localCurrency.code);
              return (
                <button
                  key={bill.value}
                  type="button"
                  onClick={() => addLocalAmount(bill.value)}
                  className="group bg-white dark:bg-[#1A1A1E] hover:bg-[#FAFAFA] dark:hover:bg-[#222228] active:scale-[0.97] rounded-2xl px-2 py-2.5 sm:px-3 sm:py-3 flex flex-col items-center justify-center gap-1 text-center shadow-[0_1px_2px_rgba(24,24,27,0.04),0_6px_16px_-10px_rgba(24,24,27,0.12)] hover:shadow-[0_4px_14px_-6px_rgba(24,24,27,0.16)] border transition-all cursor-pointer min-h-[86px]"
                  style={{ borderColor: visualTheme.borderLight }}
                  title={`Sumar ${bill.full} (${bill.note})`}
                >
                  <BanknoteIcon bill={bill} currencyCode={localCurrency.code} />
                  <span className="font-display font-bold text-[13px] sm:text-[14px] text-[#18181B] dark:text-[#F4F4F5] tabular-nums leading-tight mt-0.5">
                    +{bill.short}
                  </span>
                  <span className="text-[11px] font-medium text-[#63636B] dark:text-[#A1A1AA] tabular-nums leading-none">
                    ≈{' '}
                    {eqForeign < 10
                      ? eqForeign.toFixed(2).replace('.', ',')
                      : Math.round(eqForeign)}{' '}
                    {currSymbol}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* PRIMARY CORAL CTA + SECONDARY QUICK TOOLS */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrimaryExpenseClick}
              className={`w-full sm:flex-1 min-h-[48px] px-5 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer ${
                expenseSavedFlash
                  ? 'bg-[#16A34A] text-white shadow-sm'
                  : 'bg-[#E5484D] hover:bg-[#D1383D] text-white shadow-[0_6px_18px_-6px_rgba(229,72,77,0.55)]'
              }`}
            >
              {expenseSavedFlash ? (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Gasto apuntado</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {hasActiveConversion
                      ? `Apuntar gasto (${formatLocalCurrency(
                          splitCount > 1 ? perPersonLocal : totalLocal,
                          selectedCountry,
                          { compact: useThousands }
                        )})`
                      : 'Apuntar gasto'}
                  </span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-end">
              {hasActiveConversion && (
                <button
                  type="button"
                  onClick={() => addLocalAmount(-smallestBanknote)}
                  className="min-h-[44px] px-3.5 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold border border-[#E7E7EC] dark:border-[#2B2B33] transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                  title={`Restar ${smallestBanknoteShort}`}
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>{smallestBanknoteShort}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSplitControls((prev) => !prev)}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  showSplitControls || splitCount > 1
                    ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] border-[#FECDD3] dark:border-[#542228]'
                    : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#2B2B33]'
                }`}
                title="Dividir la cuenta entre varias personas"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>{splitCount > 1 ? `Entre ${splitCount}` : 'Dividir cuenta'}</span>
              </button>

              {hasActiveConversion && onOpenBigScreen && (
                <button
                  type="button"
                  onClick={handleShowConverterBigScreen}
                  className="min-h-[44px] px-3.5 rounded-full bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border border-[#E7E7EC] dark:border-[#2B2B33] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title="Mostrar cifra en pantalla gigante"
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0 text-[#E5484D] dark:text-[#F06469]" />
                  <span>Pantalla grande</span>
                </button>
              )}
            </div>
          </div>

          {/* Inline Bill Splitter Panel */}
          {(showSplitControls || splitCount > 1) && (
            <div className="card-2b rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] mr-1">
                  Personas:
                </span>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSplitCount(n)}
                    className={`min-h-[38px] min-w-[38px] px-2.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      splitCount === n
                        ? 'bg-[#E5484D] text-white border-[#E5484D]'
                        : 'bg-[#F3F3F5] dark:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-transparent hover:bg-[#E7E7EC] dark:hover:bg-[#2E2E37]'
                    }`}
                  >
                    {n === 1 ? '1' : `÷${n}`}
                  </button>
                ))}
              </div>

              {splitCount > 1 && hasActiveConversion && (
                <div className="text-right tabular-nums">
                  <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] mr-2">
                    Cada uno paga:
                  </span>
                  <strong className="text-sm sm:text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    {formatLocalCurrency(perPersonLocal, selectedCountry)}
                  </strong>
                  <span className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469] ml-2">
                    (≈ {formatForeign(perPersonForeign, currSymbol)})
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Inline Quick Expense Logger */}
          {isAddingExpense && hasActiveConversion && (
            <form
              onSubmit={handleSaveExpense}
              className="card-2b rounded-2xl p-4 space-y-3 animate-fade-in"
            >
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {EXPENSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setExpenseCategory(cat.id)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      expenseCategory === cat.id
                        ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                        : 'bg-[#F3F3F5] dark:bg-[#232329] text-[#52525B] dark:text-[#A1A1AA] border-transparent hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  placeholder={`Nota opcional (ej. Comida, ${selectedCountry.language.rideAppName}...)`}
                  maxLength={60}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] border border-transparent focus:border-[#E5484D] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Guardar {formatLocalCurrency(splitCount > 1 ? perPersonLocal : totalLocal, selectedCountry)}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* DESKTOP 2-COLUMN SPLIT: STREET PRICES + OFFLINE EXPENSE JOURNAL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 space-y-3">
          <div className="px-0.5">
            <h2 className="font-display font-bold text-[18px] sm:text-xl text-[#18181B] dark:text-[#F4F4F5] tracking-[-0.02em] inline-flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>Precios orientativos en {selectedCountry.nameEs}</span>
            </h2>
            <p className="text-[13px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              Toca cualquier referencia para cargarla arriba
            </p>
          </div>

          <div className="card-2b rounded-2xl divide-y divide-[#ECECF0] dark:divide-[#2B2B33] overflow-hidden">
            {(showAllStreetPrices
              ? localCurrency.streetPrices
              : localCurrency.streetPrices.slice(0, 3)
            ).map((ref) => {
              const isSelected = totalLocal === ref.amount;
              const eqVal = homeToLocalRate > 0 ? ref.amount / homeToLocalRate : 0;
              return (
                <button
                  key={ref.label}
                  type="button"
                  onClick={() => setExactLocalAmount(ref.amount)}
                  className={`w-full min-h-[52px] px-4 py-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#18181B] dark:text-white'
                      : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#FAFAFA] dark:hover:bg-[#222228] text-[#18181B] dark:text-[#F4F4F5]'
                  }`}
                >
                  <span className={`text-[14px] leading-snug truncate ${isSelected ? 'font-bold text-[#E5484D] dark:text-[#F06469]' : 'font-medium'}`}>
                    {ref.label}
                  </span>
                  <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums">
                    <span
                      className={`text-[13px] font-bold ${
                        isSelected ? 'text-[#E5484D] dark:text-[#F06469]' : 'text-[#18181B] dark:text-[#F4F4F5]'
                      }`}
                    >
                      {formatLocalCurrency(ref.amount, selectedCountry, { compact: useThousands })}
                    </span>
                    <span className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                      ≈ {eqVal.toFixed(2).replace('.', ',')} {currSymbol}
                    </span>
                  </div>
                </button>
              );
            })}

            {localCurrency.streetPrices.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllStreetPrices((prev) => !prev)}
                aria-expanded={showAllStreetPrices}
                className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#FAFAFA] dark:hover:bg-[#222228] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>
                  {showAllStreetPrices
                    ? 'Ver menos'
                    : `Ver ${localCurrency.streetPrices.length - 3} referencias más`}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    showAllStreetPrices ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>
        </section>

        {/* OFFLINE TRAVEL EXPENSE LOG */}
        <section className="lg:col-span-6 space-y-3">
          <div className="px-0.5">
            <h2 className="font-display font-bold text-[18px] sm:text-xl text-[#18181B] dark:text-[#F4F4F5] tracking-[-0.02em] inline-flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>Gastos en {selectedCountry.nameEs}</span>
            </h2>
            <p className="text-[13px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              Guardados por país y disponibles sin conexión
            </p>
          </div>

          <div className="space-y-3">
            <div className="card-2b rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA]">
                    Gasto de hoy
                  </div>
                  <div className="text-xl sm:text-2xl font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] mt-0.5">
                    {formatForeign(homeToLocalRate > 0 ? todayLocal / homeToLocalRate : 0, currSymbol)}
                  </div>
                  <div className="text-xs font-medium tabular-nums text-[#E5484D] dark:text-[#F06469]">
                    {formatLocalCurrency(todayLocal, selectedCountry)}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA]">
                    Total acumulado
                  </div>
                  <div className="text-xl sm:text-2xl font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] mt-0.5">
                    {formatForeign(homeToLocalRate > 0 ? totalTripLocal / homeToLocalRate : 0, currSymbol)}
                  </div>
                  <div className="text-xs tabular-nums text-[#63636B] dark:text-[#A1A1AA]">
                    {formatLocalCurrency(totalTripLocal, selectedCountry)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-2.5 border-t border-[#ECECF0] dark:border-[#2B2B33]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#63636B] dark:text-[#A1A1AA]">
                    Presupuesto diario:{' '}
                    <strong className="tabular-nums text-[#18181B] dark:text-[#F4F4F5]">
                      {formatForeign(
                        homeToLocalRate > 0 ? dailyBudgetLocal / homeToLocalRate : 0,
                        currSymbol
                      )}
                    </strong>
                  </span>
                  {!isEditingBudget ? (
                    <button
                      type="button"
                      onClick={handleOpenBudgetEditor}
                      className="text-[#E5484D] dark:text-[#F06469] font-semibold hover:underline cursor-pointer"
                    >
                      Cambiar límite
                    </button>
                  ) : null}
                </div>

                {isEditingBudget ? (
                  <form onSubmit={handleSaveBudget} className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={budgetForeignInput}
                      onChange={(e) => setBudgetForeignInput(e.target.value)}
                      placeholder="60"
                      className="w-28 min-h-[40px] px-3 rounded-xl border border-[#E7E7EC] dark:border-[#2E2E37] bg-[#F3F3F5] dark:bg-[#232329] text-sm tabular-nums text-[#18181B] dark:text-[#F4F4F5]"
                    />
                    <span className="text-xs text-[#63636B] dark:text-[#A1A1AA]">{currSymbol}/día</span>
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingBudget(false)}
                      className="min-h-[40px] px-2.5 text-xs text-[#63636B] dark:text-[#A1A1AA] hover:underline cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <div className="h-2 w-full rounded-full bg-[#F3F3F5] dark:bg-[#232329] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        budgetPercent >= 95
                          ? 'bg-[#E5484D]'
                          : budgetPercent >= 75
                          ? 'bg-[#D97706]'
                          : 'bg-[#18181B] dark:bg-[#F4F4F5]'
                      }`}
                      style={{ width: `${budgetPercent}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            {expenses.length > 0 ? (
              <div className="card-2b rounded-2xl divide-y divide-[#ECECF0] dark:divide-[#2B2B33] overflow-hidden">
                {expenses.slice(0, 10).map((exp) => {
                  const catInfo =
                    EXPENSE_CATEGORIES.find((c) => c.id === exp.category) ||
                    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
                  const expForeign = homeToLocalRate > 0 ? exp.amountVnd / homeToLocalRate : 0;
                  const timeStr = new Intl.DateTimeFormat('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(exp.createdAt));

                  return (
                    <div
                      key={exp.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: catInfo.accent }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                            {exp.note || catInfo.label}
                          </div>
                          <div className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                            {catInfo.shortLabel} · {timeStr}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <div className="text-[13px] font-bold text-[#18181B] dark:text-[#F4F4F5]">
                            {formatLocalCurrency(exp.amountVnd, selectedCountry)}
                          </div>
                          <div className="text-xs text-[#63636B] dark:text-[#A1A1AA]">
                            {formatForeign(expForeign, currSymbol)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#E5484D] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] transition-colors cursor-pointer"
                          aria-label="Eliminar gasto"
                          title="Eliminar gasto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="card-2b rounded-2xl p-4 text-[13px] text-[#63636B] dark:text-[#A1A1AA]">
                Suma billetes arriba y pulsa{' '}
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">«Apuntar gasto»</strong> para llevar el control de tu día en {selectedCountry.nameEs}.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* SECTION 4: SMART COUNTRY-AWARE PRICING CALCULATOR (TAX-FREE / TIPPING / BARGAINING) */}
      <section className="pt-5 border-t border-[#ECECF0] dark:border-[#26262E]">
        <button
          type="button"
          onClick={() => setIsBargainOpen((prev) => !prev)}
          aria-expanded={isBargainOpen}
          className="w-full min-h-[48px] flex items-center justify-between gap-4 text-left group cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#71717A] dark:text-[#8E8E98]">
              {shoppingCulture.cultureSummary}
            </div>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] tracking-[-0.015em] group-hover:text-[#E5484D] dark:group-hover:text-[#F06469] transition-colors mt-0.5">
              {shoppingCulture.title}
            </h2>
            <p className="text-[13px] text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              {parsedQuote > 0 && !isBargainOpen
                ? `${shoppingCalc.primaryLabel}: ${formatLocalCurrency(shoppingCalc.primaryAmount, selectedCountry, { compact: useThousands })} · ${shoppingCalc.secondaryLabel}: ${formatLocalCurrency(shoppingCalc.secondaryAmount, selectedCountry, { compact: useThousands })}`
                : shoppingCulture.collapsedSubtitle}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5484D] dark:text-[#F06469] shrink-0 whitespace-nowrap">
            <span>{isBargainOpen ? 'Ocultar' : 'Abrir'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isBargainOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        {isBargainOpen && (
          <div className="mt-4 space-y-4 animate-fade-in">
            <p className="text-[13px] text-[#52525B] dark:text-[#A1A1AA] bg-[#F4F4F6] dark:bg-[#222228] rounded-xl px-3.5 py-2.5 leading-relaxed">
              {shoppingCulture.culturalTip}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] mr-1">Ejemplo rápido:</span>
                {localCurrency.bargainQuotes.map((q) => {
                  const displayVal = useThousands ? Math.round(q / 1000).toString() : q.toString();
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuotedInput(displayVal)}
                      className={`min-h-[38px] px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        quotedInput === displayVal
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#2B2B33]'
                      }`}
                    >
                      {formatLocalCurrency(q, selectedCountry, { compact: useThousands })}
                    </button>
                  );
                })}
              </div>

              <div
                className="inline-flex items-center p-1 bg-[#F3F3F5] dark:bg-[#232329] rounded-full max-w-full overflow-x-auto no-scrollbar"
                role="group"
                aria-label="Ajuste de precio"
              >
                {shoppingCulture.presets.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setSelectedPresetId(mode.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeShoppingPreset.id === mode.id
                        ? 'bg-white dark:bg-[#18181B] text-[#18181B] dark:text-white font-semibold shadow-2xs'
                        : 'text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="card-2b rounded-2xl grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#ECECF0] dark:divide-[#2B2B33] overflow-hidden">
              <div className="md:col-span-5 p-5 flex flex-col justify-between">
                <div>
                  <label
                    htmlFor="input-quoted"
                    className="block text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] mb-2"
                  >
                    {shoppingCulture.inputLabel}
                  </label>
                  <div className="flex items-baseline gap-1.5 border-b-2 border-[#E7E7EC] dark:border-[#2E2E37] focus-within:border-[#E5484D] pb-2 transition-colors">
                    <input
                      id="input-quoted"
                      type="text"
                      inputMode="decimal"
                      value={quotedInput}
                      onChange={(e) =>
                        setQuotedInput(
                          useThousands
                            ? e.target.value.replace(/\D/g, '')
                            : e.target.value.replace(/,/g, '.').replace(/[^\d.]/g, '')
                        )
                      }
                      placeholder={useThousands ? '300' : String(localCurrency.bargainQuotes[1] || 50)}
                      className="w-full text-3xl font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#D4D4DC] dark:placeholder:text-[#3F3F48] bg-transparent border-none focus:outline-none p-0"
                    />
                    <span className="text-lg font-semibold text-[#63636B] dark:text-[#A1A1AA] select-none shrink-0">
                      {useThousands ? `.000 ${localCurrency.symbol}` : localCurrency.symbol}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-[#63636B] dark:text-[#A1A1AA]">
                  <span className="tabular-nums">
                    {parsedQuote > 0
                      ? `Base ≈ ${formatForeign(parsedQuote / homeToLocalRate, currSymbol)}`
                      : useThousands
                      ? 'Introduce la cifra en miles'
                      : `Introduce el importe en ${localCurrency.code}`}
                  </span>
                  {parsedQuote > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuotedInput('')}
                      className="text-[#E5484D] dark:text-[#F06469] hover:underline font-medium cursor-pointer"
                    >
                      Borrar
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#ECECF0] dark:divide-[#2B2B33]">
                <div className="p-5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                      {shoppingCalc.primaryLabel}
                    </div>
                    <div className="my-2">
                      <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#E5484D] dark:text-[#F06469] tracking-tight">
                        {parsedQuote > 0
                          ? formatLocalCurrency(shoppingCalc.primaryAmount, selectedCountry, { compact: useThousands })
                          : `-- ${localCurrency.symbol}`}
                      </div>
                      <div className="text-xs tabular-nums text-[#63636B] dark:text-[#A1A1AA] mt-1">
                        {parsedQuote > 0
                          ? `≈ ${formatForeign(shoppingCalc.primaryAmount / homeToLocalRate, currSymbol)}`
                          : 'Importe calculado'}
                      </div>
                    </div>
                  </div>
                  {parsedQuote > 0 ? (
                    <div className="flex flex-wrap items-center gap-2.5">
                      {onOpenBigScreen && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBigScreen({
                              kind: 'price',
                              kicker: shoppingCalc.bigScreenKicker,
                              primaryText: formatLocalCurrency(shoppingCalc.primaryAmount, selectedCountry),
                              secondaryText: `≈ ${formatForeign(shoppingCalc.primaryAmount / homeToLocalRate, currSymbol)}`,
                            })
                          }
                          className="min-h-[36px] px-3 py-1 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>{shoppingCalc.primaryActionLabel}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setExactLocalAmount(shoppingCalc.primaryAmount);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] hover:underline text-left cursor-pointer"
                      >
                        Cargar arriba
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                      {shoppingCalc.primaryHint}
                    </p>
                  )}
                </div>

                <div className="p-5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      {shoppingCalc.secondaryLabel}
                    </div>
                    <div className="my-2">
                      <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
                        {parsedQuote > 0
                          ? formatLocalCurrency(shoppingCalc.secondaryAmount, selectedCountry, { compact: useThousands })
                          : `-- ${localCurrency.symbol}`}
                      </div>
                      <div className="text-xs tabular-nums text-[#63636B] dark:text-[#A1A1AA] mt-1">
                        {parsedQuote > 0
                          ? `≈ ${formatForeign(shoppingCalc.secondaryAmount / homeToLocalRate, currSymbol)}`
                          : 'Referencia'}
                      </div>
                    </div>
                  </div>
                  {shoppingCalc.belowTaxFreeThreshold && shoppingCulture.taxFreeMinLabel ? (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400 leading-relaxed">
                      En {selectedCountry.nameEs}, el Tax-Free suele aplicar a partir de {shoppingCulture.taxFreeMinLabel}.
                    </p>
                  ) : parsedQuote > 0 && shoppingCalc.secondaryActionLabel ? (
                    <button
                      type="button"
                      onClick={() => {
                        setExactLocalAmount(shoppingCalc.secondaryAmount);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] hover:text-[#E5484D] hover:underline text-left cursor-pointer"
                    >
                      {shoppingCalc.secondaryActionLabel}
                    </button>
                  ) : (
                    <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                      {shoppingCalc.secondaryHint}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {selectedCountry.isVietnamLegacy && (
        <BanknoteGuideModal
          isOpen={isBanknoteGuideOpen}
          onClose={() => setIsBanknoteGuideOpen(false)}
          eurToVndRate={homeToLocalRate}
          currencyCode={selectedCurrency}
        />
      )}
    </div>
  );
};
