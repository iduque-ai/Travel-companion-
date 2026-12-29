import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  ArrowRightLeft,
  RefreshCw,
  ChevronDown,
  Maximize2,
  Users,
  PlusCircle,
  Wallet,
  Trash2,
  Check,
  Minus,
  Globe2,
} from 'lucide-react';
import { CurrencyCode, ExchangeRatesData } from '../types';
import { CountryProfile } from '../data/countries';
import { BanknoteGuideModal } from './BanknoteGuideModal';
import { BigScreenPayload } from './BigScreenCardModal';
import { getCurrencyInfo } from '../utils/currencyUtils';
import { calculateHomeToLocalRate, formatLocalCurrency } from '../utils/countryUtils';
import { EDITORIAL_IMAGES } from '../utils/editorialImages';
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
}

export const CurrencyConverter: React.FC<CurrencyConverterProps> = ({
  ratesData,
  isOnline,
  onRefreshRates,
  isRefreshing,
  selectedCurrency,
  onSelectCurrency,
  selectedCountry,
  onOpenCountryModal,
  onOpenBigScreen,
}) => {
  const localCurrency = selectedCountry.currency;
  const useThousands = localCurrency.useThousandsInput;

  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    localCurrency.code,
    localCurrency.fallbackRatePerUsd
  );

  const currInfo = getCurrencyInfo(selectedCurrency);
  const currSymbol = currInfo.symbol;
  const isSameCurrency = selectedCurrency === localCurrency.code;

  // For thousands-scale currencies (VND, IDR, COP), localInput stores the "k" value (e.g., "50" = 50.000).
  // For standard currencies (JPY, THB, EUR, USD, MXN, etc.), localInput stores exact units (e.g., "1500" or "25.5").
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

  const [quotedInput, setQuotedInput] = useState<string>('');
  const [targetDiscount, setTargetDiscount] = useState<number>(35);
  const [isBargainOpen, setIsBargainOpen] = useState<boolean>(false);
  const [isBanknoteGuideOpen, setIsBanknoteGuideOpen] = useState<boolean>(false);
  const [heroImgError, setHeroImgError] = useState<boolean>(false);

  // Reset active inputs & reload country-scoped expenses when country switches
  useEffect(() => {
    setLocalInput('');
    setForeignAmount('');
    setQuotedInput('');
    setSplitCount(1);
    setShowSplitControls(false);
    setIsAddingExpense(false);
    setIsEditingBudget(false);
    setExpenses(getSavedExpenses(selectedCountry.code));
    setDailyBudgetLocal(
      getSavedDailyBudgetVnd(selectedCountry.code, selectedCountry.currency.defaultDailyBudget)
    );
  }, [selectedCountry.code, selectedCountry.currency.defaultDailyBudget]);

  // Keep foreign equivalent in sync when reference currency or live rate updates
  useEffect(() => {
    if (localInput) {
      const parsed = parseFloat(localInput.replace(/,/g, '.')) || 0;
      const totalLocal = useThousands ? parsed * 1000 : parsed;
      const converted = homeToLocalRate > 0 ? totalLocal / homeToLocalRate : 0;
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
    const totalLocal = useThousands ? num * 1000 : num;
    const converted = homeToLocalRate > 0 ? totalLocal / homeToLocalRate : 0;
    setForeignAmount(converted ? converted.toFixed(2) : '');
  };

  const handleForeignChange = (valStr: string) => {
    const clean = valStr.replace(/,/g, '.').replace(/[^\d.]/g, '');
    setForeignAmount(clean);
    const num = parseFloat(clean) || 0;
    const totalLocal = num * homeToLocalRate;
    if (totalLocal <= 0) {
      setLocalInput('');
      return;
    }
    if (useThousands) {
      const kVal = Math.round(totalLocal / 1000);
      setLocalInput(kVal > 0 ? kVal.toString() : '');
    } else if (homeToLocalRate >= 20) {
      setLocalInput(String(Math.round(totalLocal)));
    } else {
      setLocalInput(totalLocal.toFixed(2).replace(/\.00$/, ''));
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
    const currentNum = parseFloat(localInput) || 0;
    const currentExact = useThousands ? currentNum * 1000 : currentNum;
    const updatedExact = Math.max(0, currentExact + deltaExact);
    setExactLocalAmount(updatedExact);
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
  const smallestBanknoteShort = localCurrency.banknotes[0]?.short || formatLocalCurrency(smallestBanknote, selectedCountry, { compact: true });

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

  // Market bargaining calculations
  const rawQuoteVal = parseFloat(quotedInput.replace(/,/g, '.')) || 0;
  const parsedQuote =
    rawQuoteVal > 0
      ? useThousands && rawQuoteVal < 1000
        ? rawQuoteVal * 1000
        : rawQuoteVal
      : 0;
  const initialCounterOffer =
    parsedQuote > 0 ? Math.round((parsedQuote * (100 - targetDiscount)) / 100) : 0;
  const fairDealMax =
    parsedQuote > 0 ? Math.round((parsedQuote * (100 - (targetDiscount - 12))) / 100) : 0;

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

  const formattedLocalInput = useThousands
    ? localInput
      ? parseInt(localInput, 10).toLocaleString('es-ES')
      : ''
    : localInput;

  return (
    <div className="space-y-8">
      {/* FOCAL INSTRUMENT: UNIFIED LACQUER-JADE CONVERTER + LOCAL BANKNOTES */}
      <section
        aria-label={`Conversor de ${localCurrency.nameEs}`}
        className="relative bg-[#10231F] text-white rounded-2xl overflow-hidden shadow-[0_18px_40px_-20px_rgba(16,35,31,0.48)] border border-white/10"
      >
        {/* Atmospheric Header Strip */}
        <div className="relative overflow-hidden border-b border-white/12">
          {selectedCountry.isVietnamLegacy && !heroImgError ? (
            <>
              <img
                src={EDITORIAL_IMAGES.hoiAnLanterns}
                alt={`Paisaje de viaje para ${selectedCountry.nameEs}`}
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="absolute inset-0 w-full h-full object-cover object-center select-none"
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#0B1916]/94 via-[#10231F]/84 to-[#10231F]/68"
                aria-hidden="true"
              />
            </>
          ) : (
            <div
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(200,138,34,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(14,94,77,0.45),transparent_60%),linear-gradient(125deg,#0B1916_0%,#112722_55%,#0F221E_100%)]"
              aria-hidden="true"
            />
          )}

          <div className="relative z-10 px-4 py-3.5 sm:px-7 sm:py-5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E9C985]">
                <span>{selectedCountry.flag}</span>
                <span>{selectedCountry.nameEs}</span>
                {onOpenCountryModal && (
                  <button
                    type="button"
                    onClick={onOpenCountryModal}
                    className="inline-flex items-center gap-1 text-white/80 hover:text-white underline underline-offset-2 ml-1 cursor-pointer"
                  >
                    <Globe2 className="w-3 h-3" />
                    <span>Cambiar país</span>
                  </button>
                )}
              </div>
              <div className="flex items-baseline gap-3 flex-wrap">
                <h1 className="font-serif font-bold text-[22px] sm:text-[28px] tracking-[-0.025em] text-white leading-tight text-balance">
                  Conversor de {localCurrency.nameEs}
                </h1>
                {useThousands && (
                  <span className="text-[13px] text-white/80 hidden sm:inline">
                    Los miles (.000 {localCurrency.symbol}) se añaden solos
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasActiveConversion ? (
                <button
                  type="button"
                  onClick={clearAmount}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-white/14 hover:bg-white/22 backdrop-blur-sm border border-white/20 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title="Poner a cero"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpiar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRefreshRates}
                  disabled={!isOnline || isRefreshing}
                  className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#0B1916]/55 hover:bg-[#0B1916]/75 backdrop-blur-sm border border-white/15 text-[13px] font-mono font-medium text-[#E9C985] disabled:opacity-85 tabular-nums inline-flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap"
                  title={isOnline ? 'Actualizar tipo de cambio' : 'Tipo de cambio guardado para uso sin conexión'}
                >
                  <span>
                    1 {currSymbol} = {formatRatePill(homeToLocalRate)}
                  </span>
                  {isOnline && (
                    <RefreshCw className={`w-3.5 h-3.5 text-[#E9C985]/85 ${isRefreshing ? 'animate-spin' : ''}`} />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Same-currency helper banner (e.g., EUR traveler visiting Italy/France/Spain) */}
        {isSameCurrency && onSelectCurrency && (
          <div className="px-4 sm:px-7 py-2.5 bg-[#15312A] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#D2E3DD]">
            <span>
              En {selectedCountry.nameEs} también se usa {localCurrency.code}. Puedes comparar contra otra divisa si lo necesitas.
            </span>
            <button
              type="button"
              onClick={() => onSelectCurrency(localCurrency.code === 'USD' ? 'EUR' : 'USD')}
              className="font-semibold text-[#5CE1B8] hover:underline cursor-pointer whitespace-nowrap"
            >
              Comparar con {localCurrency.code === 'USD' ? 'EUR (€)' : 'USD ($)'}
            </button>
          </div>
        )}

        <div className="relative grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/12">
          <div
            className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#17312B] border border-white/15 items-center justify-center text-[#7BE3C0] pointer-events-none z-10 shadow-sm"
            aria-hidden="true"
          >
            <ArrowRightLeft className="w-4 h-4" />
          </div>

          {/* Left Pane: Local Currency */}
          <label
            htmlFor="input-local-currency"
            className="block px-4 py-4 sm:px-7 sm:py-6 cursor-text transition-colors focus-within:bg-white/[0.04]"
          >
            <div className="flex items-center justify-between text-[13px] text-[#B4C8C2] mb-2">
              <span className="font-semibold text-white/95">
                {localCurrency.nameEs} ({localCurrency.code})
              </span>
              <span className="text-xs font-mono text-[#7BE3C0]">
                {useThousands ? 'Escala ×1.000' : 'Moneda local'}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <input
                id="input-local-currency"
                type="text"
                inputMode={useThousands ? 'numeric' : 'decimal'}
                value={formattedLocalInput}
                onChange={(e) => handleLocalChange(e.target.value)}
                placeholder="0"
                className="w-full text-[34px] sm:text-5xl font-bold font-mono tabular-nums text-white placeholder:text-white/25 bg-transparent border-none focus:outline-none tracking-tight p-0 leading-none"
              />
              <span className="text-xl sm:text-2xl font-semibold font-mono text-[#7BE3C0] select-none shrink-0">
                {useThousands ? `.000 ${localCurrency.symbol}` : localCurrency.symbol}
              </span>
            </div>
          </label>

          {/* Right Pane: Home / Reference Currency */}
          <label
            htmlFor="input-foreign"
            className="block px-4 py-4 sm:px-7 sm:py-6 cursor-text transition-colors focus-within:bg-white/[0.04]"
          >
            <div className="flex items-center justify-between text-[13px] text-[#B4C8C2] mb-2">
              <span className="font-semibold text-white/95">
                {currInfo.name} ({currInfo.code})
              </span>
              <span className="text-xs text-[#B4C8C2]">Tu divisa</span>
            </div>

            <div className="flex items-baseline gap-2">
              <input
                id="input-foreign"
                type="text"
                inputMode="decimal"
                value={foreignAmount}
                onChange={(e) => handleForeignChange(e.target.value)}
                onBlur={handleForeignBlur}
                placeholder="0.00"
                className="w-full text-[34px] sm:text-5xl font-bold font-mono tabular-nums text-white placeholder:text-white/25 bg-transparent border-none focus:outline-none tracking-tight p-0 leading-none"
              />
              <span className="text-2xl sm:text-3xl font-semibold font-mono text-white/60 select-none shrink-0">
                {currSymbol}
              </span>
            </div>
          </label>
        </div>

        {/* UNIFIED BANKNOTE KEYPAD + UTILITIES */}
        <div className="border-t border-white/12 bg-[#0B1916]/75 px-4 py-3.5 sm:px-7 sm:py-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#B4C8C2]">
              Pulsa billetes de {selectedCountry.nameEs} para sumar
            </span>
            {selectedCountry.isVietnamLegacy && (
              <button
                type="button"
                onClick={() => setIsBanknoteGuideOpen(true)}
                className="text-xs font-semibold text-[#FCA5A5] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Guía 20k vs 500k</span>
              </button>
            )}
          </div>

          <div
            className={`grid gap-2 ${
              localCurrency.banknotes.length <= 4
                ? 'grid-cols-2 sm:grid-cols-4'
                : localCurrency.banknotes.length === 5
                ? 'grid-cols-3 sm:grid-cols-5'
                : 'grid-cols-3 sm:grid-cols-6'
            }`}
          >
            {localCurrency.banknotes.map((bill) => {
              const eqForeign = homeToLocalRate > 0 ? bill.value / homeToLocalRate : 0;
              return (
                <button
                  key={bill.value}
                  type="button"
                  onClick={() => addLocalAmount(bill.value)}
                  className="group relative overflow-hidden rounded-xl bg-white/[0.07] hover:bg-white/[0.14] active:scale-95 border border-white/12 text-left transition-all cursor-pointer"
                  title={`Sumar billete de ${bill.full} (${bill.note})`}
                >
                  <div
                    className="h-1.5 w-full"
                    style={{ backgroundColor: bill.band }}
                    aria-hidden="true"
                  />
                  <div className="px-2.5 py-2">
                    <div className="font-mono font-bold text-[14px] sm:text-[15px] text-white tabular-nums leading-tight">
                      +{bill.short}
                    </div>
                    <div className="font-mono text-[11px] text-[#B4C8C2] group-hover:text-[#E9C985] tabular-nums mt-0.5 truncate">
                      ≈{' '}
                      {eqForeign < 10
                        ? eqForeign.toFixed(2).replace('.', ',')
                        : Math.round(eqForeign)}{' '}
                      {currSymbol}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Utility Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {hasActiveConversion && (
                <button
                  type="button"
                  onClick={() => addLocalAmount(-smallestBanknote)}
                  className="min-h-[40px] px-3 rounded-lg bg-white/8 hover:bg-white/15 active:scale-95 text-[#D2E3DD] hover:text-white font-mono text-xs font-semibold border border-white/12 transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                  title={`Restar ${smallestBanknoteShort}`}
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>{smallestBanknoteShort}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSplitControls((prev) => !prev)}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  showSplitControls || splitCount > 1
                    ? 'bg-[#0E5E4D] text-white border-[#5CE1B8]/40'
                    : 'bg-white/8 hover:bg-white/15 text-[#D2E3DD] border-white/12'
                }`}
                title="Dividir la cuenta entre varias personas"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>{splitCount > 1 ? `÷ ${splitCount}` : 'Dividir cuenta'}</span>
              </button>
            </div>

            {hasActiveConversion && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {onOpenBigScreen && (
                  <button
                    type="button"
                    onClick={handleShowConverterBigScreen}
                    className="min-h-[40px] px-3 rounded-lg bg-white/10 hover:bg-white/18 text-[#E9C985] border border-[#E9C985]/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    title="Mostrar cifra en pantalla gigante"
                  >
                    <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Mostrar grande</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsAddingExpense((prev) => !prev)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    expenseSavedFlash
                      ? 'bg-[#15803D] text-white'
                      : isAddingExpense
                      ? 'bg-[#E9C985] text-[#10231F]'
                      : 'bg-[#0E5E4D] hover:bg-[#12745F] text-white'
                  }`}
                >
                  {expenseSavedFlash ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Apuntado</span>
                    </>
                  ) : (
                    <>
                      <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Apuntar gasto</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Inline Bill Splitter Panel */}
          {(showSplitControls || splitCount > 1) && (
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-[#B4C8C2] mr-1">Personas:</span>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSplitCount(n)}
                    className={`min-h-[36px] min-w-[36px] px-2.5 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      splitCount === n
                        ? 'bg-[#E9C985] text-[#10231F] border-[#E9C985]'
                        : 'bg-white/8 text-white/85 border-white/12 hover:bg-white/15'
                    }`}
                  >
                    {n === 1 ? '1' : `÷${n}`}
                  </button>
                ))}
              </div>

              {splitCount > 1 && hasActiveConversion && (
                <div className="text-right font-mono tabular-nums">
                  <span className="text-xs text-[#B4C8C2] font-sans mr-2">Cada uno paga:</span>
                  <strong className="text-sm sm:text-base font-bold text-[#E9C985]">
                    {formatLocalCurrency(perPersonLocal, selectedCountry)}
                  </strong>
                  <span className="text-xs text-[#7BE3C0] ml-2">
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
              className="pt-3 border-t border-white/10 space-y-2.5 animate-fade-in"
            >
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {EXPENSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setExpenseCategory(cat.id)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      expenseCategory === cat.id
                        ? 'bg-[#E9C985] text-[#10231F] border-[#E9C985]'
                        : 'bg-white/8 text-white/85 border-white/14 hover:bg-white/15'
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
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#7BE3C0]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[#5CE1B8] hover:bg-[#49CFA6] text-[#0B1916] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Guardar {formatLocalCurrency(splitCount > 1 ? perPersonLocal : totalLocal, selectedCountry)}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* DESKTOP 2-COLUMN SPLIT: STREET PRICES + OFFLINE EXPENSE JOURNAL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <section className="lg:col-span-6 space-y-3.5">
          <div>
            <h2 className="font-serif font-bold text-[19px] sm:text-xl text-[#10231F] tracking-[-0.02em]">
              Precios orientativos en {selectedCountry.nameEs}
            </h2>
            <p className="text-[13px] text-[#4C615B] mt-0.5">
              Toca cualquier referencia para cargarla arriba
            </p>
          </div>

          <div className="card-editorial rounded-2xl divide-y divide-[#EBEEEB] overflow-hidden">
            {localCurrency.streetPrices.map((ref) => {
              const isSelected = totalLocal === ref.amount;
              const eqVal = homeToLocalRate > 0 ? ref.amount / homeToLocalRate : 0;
              return (
                <button
                  key={ref.label}
                  type="button"
                  onClick={() => setExactLocalAmount(ref.amount)}
                  className={`w-full min-h-[54px] px-4 py-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#0E5E4D] dark:bg-[#0E5E4D] text-white dark:text-white'
                      : 'bg-white hover:bg-[#F6F8F6] dark:hover:bg-[#152823] text-[#10231F]'
                  }`}
                >
                  <span className="text-[14px] font-medium leading-snug truncate">
                    {ref.label}
                  </span>
                  <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums font-mono">
                    <span
                      className={`text-[13px] font-bold ${
                        isSelected ? 'text-[#E9C985] dark:text-[#E9C985]' : 'text-[#0E5E4D]'
                      }`}
                    >
                      {formatLocalCurrency(ref.amount, selectedCountry, { compact: useThousands })}
                    </span>
                    <span
                      className={`text-xs ${
                        isSelected ? 'text-white/85 dark:text-white/85' : 'text-[#4C615B]'
                      }`}
                    >
                      ≈ {eqVal.toFixed(2).replace('.', ',')} {currSymbol}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* OFFLINE TRAVEL EXPENSE LOG */}
        <section className="lg:col-span-6 space-y-3.5">
          <div>
            <h2 className="font-serif font-bold text-[19px] sm:text-xl text-[#10231F] tracking-[-0.02em] inline-flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#0E5E4D] shrink-0" />
              <span>Gastos en {selectedCountry.nameEs}</span>
            </h2>
            <p className="text-[13px] text-[#4C615B] mt-0.5">
              Guardados por país y disponibles sin conexión
            </p>
          </div>

          <div className="space-y-3">
            <div className="card-editorial rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-medium text-[#4C615B]">Gasto de hoy</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#10231F] mt-0.5">
                    {formatForeign(homeToLocalRate > 0 ? todayLocal / homeToLocalRate : 0, currSymbol)}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#0E5E4D]">
                    {formatLocalCurrency(todayLocal, selectedCountry)}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-medium text-[#4C615B]">Total acumulado</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#10231F] mt-0.5">
                    {formatForeign(homeToLocalRate > 0 ? totalTripLocal / homeToLocalRate : 0, currSymbol)}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#4C615B]">
                    {formatLocalCurrency(totalTripLocal, selectedCountry)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#E6EBE7]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#4C615B]">
                    Presupuesto diario:{' '}
                    <strong className="font-mono text-[#10231F]">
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
                      className="text-[#0E5E4D] font-semibold hover:underline cursor-pointer"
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
                      className="w-28 min-h-[40px] px-3 rounded-lg border border-[#D7DFDA] bg-white text-sm font-mono text-[#10231F]"
                    />
                    <span className="text-xs font-mono text-[#4C615B]">{currSymbol}/día</span>
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#0E5E4D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingBudget(false)}
                      className="min-h-[40px] px-2.5 text-xs text-[#4C615B] hover:underline cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <div className="h-2 w-full rounded-full bg-[#E9ECE8] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        budgetPercent >= 95
                          ? 'bg-[#C2272D]'
                          : budgetPercent >= 75
                          ? 'bg-[#C88A22]'
                          : 'bg-[#0E5E4D]'
                      }`}
                      style={{ width: `${budgetPercent}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            {expenses.length > 0 ? (
              <div className="card-editorial rounded-2xl divide-y divide-[#EBEEEB] overflow-hidden">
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
                          <div className="text-[14px] font-semibold text-[#10231F] truncate">
                            {exp.note || catInfo.label}
                          </div>
                          <div className="text-xs text-[#4C615B]">
                            {catInfo.shortLabel} · {timeStr}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-[13px] font-bold text-[#10231F]">
                            {formatLocalCurrency(exp.amountVnd, selectedCountry)}
                          </div>
                          <div className="text-xs text-[#0E5E4D]">
                            {formatForeign(expForeign, currSymbol)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B7E78] hover:text-[#C2272D] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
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
              <div className="card-editorial rounded-2xl p-4 text-[13px] text-[#4C615B]">
                Suma billetes arriba y pulsa{' '}
                <strong className="text-[#10231F]">«Apuntar gasto»</strong> para llevar el control de tu día en {selectedCountry.nameEs}.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* SECTION 4: MARKET BARGAINING CALCULATOR (COLLAPSIBLE DISCLOSURE) */}
      <section className="pt-6 border-t border-[#DFE5E1]">
        <button
          type="button"
          onClick={() => setIsBargainOpen((prev) => !prev)}
          aria-expanded={isBargainOpen}
          className="w-full min-h-[48px] flex items-center justify-between gap-4 text-left group cursor-pointer"
        >
          <div className="min-w-0">
            <h2 className="font-serif font-bold text-lg text-[#11221E] tracking-[-0.015em] group-hover:text-[#0F6251] transition-colors">
              Calculadora de descuentos y regateo
            </h2>
            <p className="text-[13px] text-[#4E635D] mt-0.5">
              {parsedQuote > 0 && !isBargainOpen
                ? `Contraoferta sugerida: ${formatLocalCurrency(initialCounterOffer, selectedCountry, { compact: useThousands })} · Cierre justo: ${formatLocalCurrency(fairDealMax, selectedCountry, { compact: useThousands })}`
                : `Calcula contraofertas o descuentos en mercados locales en ${localCurrency.code}`}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F6251] shrink-0 whitespace-nowrap">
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-[#4E635D] mr-1">Ejemplo rápido:</span>
                {localCurrency.bargainQuotes.map((q) => {
                  const displayVal = useThousands ? Math.round(q / 1000).toString() : q.toString();
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuotedInput(displayVal)}
                      className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        quotedInput === displayVal
                          ? 'bg-[#11221E] dark:bg-[#0E5E4D] text-white border-[#11221E] dark:border-[#0E5E4D]'
                          : 'bg-white hover:bg-[#FAFBF9] text-[#11221E] border-[#D7DFDA]'
                      }`}
                    >
                      {formatLocalCurrency(q, selectedCountry, { compact: useThousands })}
                    </button>
                  );
                })}
              </div>

              <div
                className="inline-flex items-center p-1 bg-[#E8ECE9] rounded-lg"
                role="group"
                aria-label="Intensidad de descuento"
              >
                {[
                  { pct: 20, label: 'Suave -20%' },
                  { pct: 35, label: 'Estándar -35%' },
                  { pct: 50, label: 'Mercado -50%' },
                ].map((mode) => (
                  <button
                    key={mode.pct}
                    type="button"
                    onClick={() => setTargetDiscount(mode.pct)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      targetDiscount === mode.pct
                        ? 'bg-white dark:bg-[#0E5E4D] text-[#11221E] dark:text-white font-semibold shadow-2xs'
                        : 'text-[#4E635D] hover:text-[#11221E]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#D7DFDA] rounded-2xl grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#E3E8E5] overflow-hidden">
              <div className="md:col-span-5 p-5 flex flex-col justify-between">
                <div>
                  <label
                    htmlFor="input-quoted"
                    className="block text-xs font-medium text-[#4E635D] mb-2"
                  >
                    Precio inicial que te piden
                  </label>
                  <div className="flex items-baseline gap-1.5 border-b-2 border-[#D7DFDA] focus-within:border-[#0F6251] pb-2 transition-colors">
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
                      className="w-full text-3xl font-bold font-mono tabular-nums text-[#11221E] placeholder:text-[#B8C4BE] bg-transparent border-none focus:outline-none p-0"
                    />
                    <span className="text-lg font-semibold font-mono text-[#0F6251] select-none shrink-0">
                      {useThousands ? `.000 ${localCurrency.symbol}` : localCurrency.symbol}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-[#4E635D]">
                  <span className="font-mono tabular-nums">
                    {parsedQuote > 0
                      ? `Pide ≈ ${formatForeign(parsedQuote / homeToLocalRate, currSymbol)}`
                      : useThousands
                      ? 'Introduce la cifra en miles'
                      : `Introduce el precio en ${localCurrency.code}`}
                  </span>
                  {parsedQuote > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuotedInput('')}
                      className="text-[#0F6251] hover:underline font-medium cursor-pointer"
                    >
                      Borrar
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E3E8E5]">
                <div className="p-5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#0F6251]">
                      Primera contraoferta (-{targetDiscount}%)
                    </div>
                    <div className="my-2">
                      <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0F6251] tracking-tight">
                        {parsedQuote > 0
                          ? formatLocalCurrency(initialCounterOffer, selectedCountry, { compact: useThousands })
                          : `-- ${localCurrency.symbol}`}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#4E635D] mt-1">
                        {parsedQuote > 0
                          ? `≈ ${formatForeign(initialCounterOffer / homeToLocalRate, currSymbol)}`
                          : 'Tu punto de partida'}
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
                              kicker: `Mi oferta en ${localCurrency.nameEs}`,
                              primaryText: formatLocalCurrency(initialCounterOffer, selectedCountry),
                              secondaryText: `≈ ${formatForeign(initialCounterOffer / homeToLocalRate, currSymbol)}`,
                            })
                          }
                          className="min-h-[36px] px-3 py-1 rounded-full bg-[#E9F3EF] text-[#0E5E4D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Enseñar oferta</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setExactLocalAmount(initialCounterOffer);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-xs font-semibold text-[#0F6251] hover:underline text-left cursor-pointer"
                      >
                        Cargar arriba
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#4E635D] leading-relaxed">
                      Empieza ofreciendo este importe con calma.
                    </p>
                  )}
                </div>

                <div className="p-5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#11221E]">
                      Precio justo de cierre
                    </div>
                    <div className="my-2">
                      <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#11221E] tracking-tight">
                        {parsedQuote > 0
                          ? formatLocalCurrency(fairDealMax, selectedCountry, { compact: useThousands })
                          : `-- ${localCurrency.symbol}`}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#4E635D] mt-1">
                        {parsedQuote > 0
                          ? `≈ ${formatForeign(fairDealMax / homeToLocalRate, currSymbol)}`
                          : 'Acuerdo razonable'}
                      </div>
                    </div>
                  </div>
                  {parsedQuote > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setExactLocalAmount(fairDealMax);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-xs font-semibold text-[#11221E] hover:text-[#0F6251] hover:underline text-left cursor-pointer"
                    >
                      Cargar cierre arriba
                    </button>
                  ) : (
                    <p className="text-xs text-[#4E635D] leading-relaxed">
                      Punto intermedio habitual para cerrar la compra.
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
