import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Cloud,
  CloudUpload,
  CloudDownload,
  Users,
  Copy,
  Check,
  Plus,
  Trash2,
  LogOut,
  Loader2,
  CheckCircle2,
  Circle,
  Wallet,
  MapPin,
  ArrowRight,
  LogIn,
} from 'lucide-react';
import { CountryProfile } from '../data/countries';
import { CurrencyCode, ExchangeRatesData } from '../types';
import { useAuth } from '../context/AuthContext';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  addSharedExpense,
  addSharedStop,
  backupCountryToCloud,
  createSharedTrip,
  deleteSharedExpense,
  deleteSharedStop,
  joinSharedTrip,
  leaveSharedTrip,
  restoreCountryFromCloud,
  SharedTripExpenseDoc,
  SharedTripMemberDoc,
  SharedTripStopDoc,
  subscribeSharedTripExpenses,
  subscribeSharedTripMembers,
  subscribeSharedTripStops,
  subscribeUserTripRefs,
  toggleSharedStop,
  UserTripRefDoc,
} from '../utils/cloudSync';
import { SharedExpenseCategory } from '../utils/cloudSyncHelpers';
import { getSavedHotelCard, saveHotelCard } from '../utils/hotelStorage';
import {
  addCustomChecklistItem,
  loadChecklistForCountry,
  saveChecklistForCountry,
} from '../utils/travelChecklist';
import {
  getFavoriteRestaurantIds,
  saveFavoriteRestaurantIds,
} from '../utils/restaurantFavorites';
import {
  getActiveAllergySummary,
  saveAllergyTagIds,
} from '../utils/allergyProfileStorage';
import {
  calculateHomeToLocalRate,
  formatLocalCurrency,
  getCountryByCode,
} from '../utils/countryUtils';
import { getCurrencyInfo } from '../utils/currencyUtils';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry: CountryProfile;
  selectedCurrency: CurrencyCode;
  ratesData: ExchangeRatesData;
  initialSection?: 'backup' | 'shared';
  onNotify?: (message: string) => void;
}

const EXPENSE_CAT_OPTIONS: { id: SharedExpenseCategory; label: string }[] = [
  { id: 'food', label: 'Comida' },
  { id: 'transport', label: 'Transporte' },
  { id: 'tickets', label: 'Entradas' },
  { id: 'shopping', label: 'Compras' },
  { id: 'other', label: 'Otros' },
];

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  selectedCurrency,
  ratesData,
  initialSection = 'backup',
  onNotify,
}) => {
  useScrollLock(isOpen);
  const { user, authReady, isSigningIn, authError, signInWithGoogle, signOutUser, clearAuthError } =
    useAuth();

  const [section, setSection] = useState<'backup' | 'shared'>(initialSection);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Shared trips state
  const [tripRefs, setTripRefs] = useState<UserTripRefDoc[]>([]);
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [tripSubTab, setTripSubTab] = useState<'expenses' | 'stops'>('expenses');
  const [sharedExpenses, setSharedExpenses] = useState<SharedTripExpenseDoc[]>([]);
  const [sharedStops, setSharedStops] = useState<SharedTripStopDoc[]>([]);
  const [sharedMembers, setSharedMembers] = useState<SharedTripMemberDoc[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  // Create / join forms
  const [newTripTitle, setNewTripTitle] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [expenseLabel, setExpenseLabel] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCat, setExpenseCat] = useState<SharedExpenseCategory>('food');
  const [stopTitle, setStopTitle] = useState('');
  const [stopDay, setStopDay] = useState('1');
  const [stopTime, setStopTime] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
      setErrorMessage(null);
      setStatusMessage(null);
      clearAuthError();
    }
  }, [isOpen, initialSection, clearAuthError]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Subscribe to user's shared trips index only when open & authenticated
  useEffect(() => {
    if (!isOpen || !authReady || !user || !user.emailVerified) {
      setTripRefs([]);
      return;
    }
    const unsub = subscribeUserTripRefs(
      user.uid,
      (refs) => {
        setTripRefs(refs);
        setActiveTripId((prev) => {
          if (prev && refs.some((r) => r.tripId === prev)) return prev;
          return refs[0]?.tripId || null;
        });
      },
      () => {
        setErrorMessage('No se pudieron cargar tus viajes compartidos.');
      }
    );
    return () => unsub();
  }, [isOpen, authReady, user]);

  // Subscribe to active shared trip collections only when viewing shared tab
  useEffect(() => {
    if (!isOpen || section !== 'shared' || !authReady || !user || !activeTripId) {
      setSharedExpenses([]);
      setSharedStops([]);
      setSharedMembers([]);
      return;
    }
    const unsubExp = subscribeSharedTripExpenses(activeTripId, setSharedExpenses);
    const unsubStops = subscribeSharedTripStops(activeTripId, setSharedStops);
    const unsubMembers = subscribeSharedTripMembers(activeTripId, setSharedMembers);
    return () => {
      unsubExp();
      unsubStops();
      unsubMembers();
    };
  }, [isOpen, section, authReady, user, activeTripId]);

  const activeTripRef = useMemo(
    () => tripRefs.find((r) => r.tripId === activeTripId) || null,
    [tripRefs, activeTripId]
  );

  const activeTripCountry = useMemo(
    () => (activeTripRef ? getCountryByCode(activeTripRef.countryCode) : selectedCountry),
    [activeTripRef, selectedCountry]
  );

  const homeCurrencyInfo = getCurrencyInfo(selectedCurrency);
  const homeToLocalRate = calculateHomeToLocalRate(
    ratesData.rates,
    selectedCurrency,
    activeTripCountry.currency.code,
    activeTripCountry.currency.fallbackRatePerUsd
  );

  // Local summary for backup preview
  const localHotel = isOpen ? getSavedHotelCard(selectedCountry.code) : null;
  const localChecklist = isOpen ? loadChecklistForCountry(selectedCountry) : [];
  const localChecklistDone = localChecklist.filter((i) => i.checked).length;
  const localFavs = isOpen ? getFavoriteRestaurantIds(selectedCountry.code) : [];
  const localAllergies = isOpen ? getActiveAllergySummary(selectedCountry.code) : { tags: [], labels: [], cardCount: 0 };

  const handleBackup = async () => {
    if (!user) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const hotel = getSavedHotelCard(selectedCountry.code);
      const checklist = loadChecklistForCountry(selectedCountry);
      const favs = getFavoriteRestaurantIds(selectedCountry.code);
      const allergies = getActiveAllergySummary(selectedCountry.code);

      await backupCountryToCloud(user.uid, selectedCountry.code, {
        hotelName: hotel?.name,
        hotelAddress: hotel?.address,
        hotelLocalAddress: hotel?.localAddress,
        hotelCity: hotel?.city,
        hotelLat: hotel?.lat,
        hotelLng: hotel?.lng,
        allergyIds: allergies.tags,
        checklistDoneIds: checklist.filter((i) => i.checked).map((i) => i.id),
        customChecklistLabels: checklist.filter((i) => i.isCustom).map((i) => i.label),
        favoriteRestaurantIds: favs,
      });

      const msg = `Copia de ${selectedCountry.nameEs} guardada en tu cuenta.`;
      setStatusMessage(msg);
      onNotify?.(msg);
    } catch {
      setErrorMessage('No se pudo guardar la copia en la nube. Revisa tu conexión.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestore = async () => {
    if (!user) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const snap = await restoreCountryFromCloud(user.uid, selectedCountry.code);
      if (!snap) {
        setErrorMessage(`Todavía no tienes ninguna copia guardada para ${selectedCountry.nameEs}.`);
        return;
      }

      if (snap.hotelName && snap.hotelAddress) {
        saveHotelCard(
          {
            name: snap.hotelName,
            address: snap.hotelAddress,
            localAddress: snap.hotelLocalAddress,
            city: snap.hotelCity || '',
            lat: snap.hotelLat,
            lng: snap.hotelLng,
          },
          selectedCountry.code
        );
      }

      if (snap.allergyIds.length > 0) {
        saveAllergyTagIds(snap.allergyIds);
      }

      if (snap.favoriteRestaurantIds.length > 0) {
        saveFavoriteRestaurantIds(selectedCountry.code, snap.favoriteRestaurantIds);
      }

      if (snap.checklistDoneIds.length > 0 || snap.customChecklistLabels.length > 0) {
        let items = loadChecklistForCountry(selectedCountry);
        const existingLabels = new Set(items.map((i) => i.label.toLowerCase()));
        for (const label of snap.customChecklistLabels) {
          if (!existingLabels.has(label.toLowerCase())) {
            items = addCustomChecklistItem(items, label);
          }
        }
        const doneSet = new Set(snap.checklistDoneIds);
        items = items.map((item) => ({
          ...item,
          checked: item.checked || doneSet.has(item.id),
        }));
        saveChecklistForCountry(selectedCountry.code, items);
      }

      const msg = `Datos de ${selectedCountry.nameEs} restaurados desde la nube.`;
      setStatusMessage(msg);
      onNotify?.(msg);
    } catch {
      setErrorMessage('No se pudo restaurar la copia desde la nube.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const title = newTripTitle.trim() || `Viaje a ${selectedCountry.nameEs}`;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const hotel = getSavedHotelCard(selectedCountry.code);
      const created = await createSharedTrip(
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Viajero',
        title,
        selectedCountry.code,
        hotel ? { name: hotel.name, address: hotel.address } : undefined
      );
      setNewTripTitle('');
      setActiveTripId(created.tripId);
      setStatusMessage(`Viaje creado. Comparte el código ${created.tripId} con tu grupo.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo crear el viaje.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !joinCodeInput.trim()) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const joined = await joinSharedTrip(
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Viajero',
        joinCodeInput
      );
      setJoinCodeInput('');
      setActiveTripId(joined.tripId);
      setStatusMessage(`Te has unido a "${joined.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo unir al viaje.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddSharedExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeTripId) return;
    const numeric = parseFloat(expenseAmount.replace(',', '.'));
    if (!expenseLabel.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setErrorMessage('Introduce un concepto y un importe mayor que 0.');
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const amountHome = homeToLocalRate > 0 ? numeric / homeToLocalRate : numeric;
      await addSharedExpense(
        activeTripId,
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Viajero',
        {
          label: expenseLabel.trim(),
          category: expenseCat,
          amountLocal: numeric,
          amountHome,
          currencyCode: activeTripCountry.currency.code,
        }
      );
      setExpenseLabel('');
      setExpenseAmount('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo añadir el gasto.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddSharedStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeTripId || !stopTitle.trim()) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await addSharedStop(activeTripId, user.uid, {
        dayNumber: parseInt(stopDay, 10) || 1,
        title: stopTitle.trim(),
        timeSlot: stopTime.trim() || undefined,
      });
      setStopTitle('');
      setStopTime('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo añadir la parada.');
    } finally {
      setIsBusy(false);
    }
  };

  const totalSharedLocal = useMemo(
    () => sharedExpenses.reduce((acc, item) => acc + item.amountLocal, 0),
    [sharedExpenses]
  );
  const totalSharedHome = useMemo(
    () => sharedExpenses.reduce((acc, item) => acc + item.amountHome, 0),
    [sharedExpenses]
  );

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
        aria-label="Nube y viajes compartidos"
        className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-[#16161A] rounded-t-3xl sm:rounded-3xl border border-[#ECECF0] dark:border-[#26262E] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ECECF0] dark:border-[#26262E] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] leading-tight">
                Nube y viajes compartidos
              </h2>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate">
                Respaldo personal y gastos en grupo al instante
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar nube y viajes compartidos"
            className="min-h-[40px] min-w-[40px] -mr-1 rounded-full text-[#63636B] hover:text-[#18181B] dark:hover:text-white hover:bg-[#F3F3F5] dark:hover:bg-[#232329] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          {!authReady ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-sm text-[#63636B] dark:text-[#A1A1AA]">
              <Loader2 className="w-5 h-5 animate-spin text-[#E5484D]" />
              <span>Comprobando sesión...</span>
            </div>
          ) : !user ? (
            <div className="space-y-4 py-2">
              <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2A2A32] p-4 space-y-3">
                <h3 className="font-display font-bold text-base text-[#18181B] dark:text-[#F4F4F5]">
                  Lleva tu viaje sincronizado en cualquier móvil
                </h3>
                <ul className="space-y-2 text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <CloudUpload className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
                    <span>Guarda tu hotel, checklist, alergias y restaurantes favoritos de cada país.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Users className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
                    <span>Crea un viaje compartido con código (ej. JP-7K3M9A) para sumar gastos y paradas con tu pareja o amigos en vivo.</span>
                  </li>
                </ul>
              </div>

              {authError && (
                <div className="rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] px-3.5 py-2.5 text-xs text-[#BE123C] dark:text-[#FCA5A5]">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="w-full min-h-[48px] px-4 py-3 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSigningIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Continuar con Google</span>
              </button>
            </div>
          ) : (
            <>
              {/* Signed-in user bar */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2A2A32] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Usuario'}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 rounded-full bg-[#18181B] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'V').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5] truncate">
                      {user.displayName || 'Viajero'}
                    </div>
                    <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] truncate">
                      {user.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="text-xs font-semibold text-[#63636B] hover:text-[#E5484D] inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-[#26262E] cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
              </div>

              {/* Section Switcher */}
              <div className="grid grid-cols-2 gap-1 bg-[#F3F3F5] dark:bg-[#232329] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSection('backup');
                    setErrorMessage(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    section === 'backup'
                      ? 'bg-white dark:bg-[#18181B] text-[#18181B] dark:text-white shadow-xs'
                      : 'text-[#63636B] dark:text-[#A1A1AA]'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Mi copia ({selectedCountry.flag})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSection('shared');
                    setErrorMessage(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    section === 'shared'
                      ? 'bg-white dark:bg-[#18181B] text-[#18181B] dark:text-white shadow-xs'
                      : 'text-[#63636B] dark:text-[#A1A1AA]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Viaje en grupo ({tripRefs.length})</span>
                </button>
              </div>

              {statusMessage && (
                <div className="rounded-xl bg-[#ECFDF5] dark:bg-[#122920] border border-[#A7F3D0] dark:border-[#1E4D3B] px-3.5 py-2.5 text-xs text-[#047857] dark:text-[#6EE7B7] font-medium">
                  {statusMessage}
                </div>
              )}

              {errorMessage && (
                <div className="rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] px-3.5 py-2.5 text-xs text-[#BE123C] dark:text-[#FCA5A5] font-medium">
                  {errorMessage}
                </div>
              )}

              {/* SECTION 1: PERSONAL BACKUP */}
              {section === 'backup' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#ECECF0] dark:border-[#2A2A32] p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Resumen local listo para {selectedCountry.flag} {selectedCountry.nameEs}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#63636B] dark:text-[#A1A1AA]">
                      <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] px-3 py-2">
                        <div className="text-[11px]">Hotel</div>
                        <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                          {localHotel ? localHotel.name : 'Sin guardar'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] px-3 py-2">
                        <div className="text-[11px]">Checklist</div>
                        <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {localChecklistDone}/{localChecklist.length} listos
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] px-3 py-2">
                        <div className="text-[11px]">Restaurantes guardados</div>
                        <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {localFavs.length} sitios
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] px-3 py-2">
                        <div className="text-[11px]">Alergias activas</div>
                        <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {localAllergies.tags.length > 0 ? `${localAllergies.tags.length} filtros` : 'Ninguna'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleBackup()}
                      disabled={isBusy}
                      className="min-h-[46px] px-4 py-2.5 rounded-full bg-[#E5484D] hover:bg-[#D43D42] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                      <span>Guardar en la nube</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRestore()}
                      disabled={isBusy}
                      className="min-h-[46px] px-4 py-2.5 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#E7E7EC] dark:hover:bg-[#2D2D35] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CloudDownload className="w-4 h-4" />
                      <span>Restaurar copia</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION 2: SHARED GROUP TRIPS */}
              {section === 'shared' && (
                <div className="space-y-4">
                  {/* Existing trips selector */}
                  {tripRefs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {tripRefs.map((ref) => {
                        const isSelected = ref.tripId === activeTripId;
                        const c = getCountryByCode(ref.countryCode);
                        return (
                          <button
                            key={ref.tripId}
                            type="button"
                            onClick={() => setActiveTripId(ref.tripId)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                              isSelected
                                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-transparent'
                                : 'bg-white dark:bg-[#1E1E24] text-[#18181B] dark:text-[#F4F4F5] border-[#E7E7EC] dark:border-[#2C2C34]'
                            }`}
                          >
                            <span>{c.flag}</span>
                            <span className="truncate max-w-[140px]">{ref.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Active Shared Trip Workspace */}
                  {activeTripRef && (
                    <div className="rounded-2xl border border-[#ECECF0] dark:border-[#2A2A32] p-4 space-y-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-sm text-[#18181B] dark:text-[#F4F4F5] truncate">
                            {activeTripCountry.flag} {activeTripRef.title}
                          </h3>
                          <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                            {sharedMembers.length || 1} {sharedMembers.length === 1 ? 'viajero' : 'viajeros'} · Código:{' '}
                            <span className="font-mono font-bold text-[#18181B] dark:text-[#F4F4F5]">
                              {activeTripRef.tripId}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(activeTripRef.tripId)}
                            className="h-8 px-2.5 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedCode ? 'Copiado' : 'Código'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void leaveSharedTrip(
                                user.uid,
                                activeTripRef.tripId,
                                activeTripRef.role === 'owner'
                              )
                            }
                            title="Salir de este viaje"
                            className="h-8 w-8 rounded-full text-[#63636B] hover:text-[#E5484D] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Sub-tabs: Gastos vs Planes */}
                      <div className="flex items-center gap-2 border-b border-[#ECECF0] dark:border-[#26262E] pb-2">
                        <button
                          type="button"
                          onClick={() => setTripSubTab('expenses')}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                            tripSubTab === 'expenses'
                              ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469]'
                              : 'text-[#63636B] dark:text-[#A1A1AA]'
                          }`}
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Gastos ({sharedExpenses.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTripSubTab('stops')}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                            tripSubTab === 'stops'
                              ? 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469]'
                              : 'text-[#63636B] dark:text-[#A1A1AA]'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Paradas ({sharedStops.length})</span>
                        </button>
                      </div>

                      {tripSubTab === 'expenses' && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs bg-[#FAFAFA] dark:bg-[#1E1E24] rounded-xl px-3 py-2">
                            <span className="text-[#63636B] dark:text-[#A1A1AA]">Total del grupo</span>
                            <span className="font-bold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                              {formatLocalCurrency(totalSharedLocal, activeTripCountry)} ·{' '}
                              {totalSharedHome.toLocaleString('es-ES', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}{' '}
                              {homeCurrencyInfo.symbol}
                            </span>
                          </div>

                          <form onSubmit={handleAddSharedExpense} className="space-y-2">
                            <div className="grid grid-cols-12 gap-2">
                              <input
                                type="text"
                                value={expenseLabel}
                                onChange={(e) => setExpenseLabel(e.target.value)}
                                placeholder="Cena, taxi, entradas..."
                                maxLength={100}
                                className="col-span-7 min-h-[40px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E7E7EC] dark:border-[#2E2E37] text-xs text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                              />
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={expenseAmount}
                                onChange={(e) => setExpenseAmount(e.target.value)}
                                placeholder={activeTripCountry.currency.code}
                                className="col-span-5 min-h-[40px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E7E7EC] dark:border-[#2E2E37] text-xs text-[#18181B] dark:text-[#F4F4F5] tabular-nums focus:outline-none focus:border-[#E5484D]"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <select
                                value={expenseCat}
                                onChange={(e) => setExpenseCat(e.target.value as SharedExpenseCategory)}
                                className="min-h-[36px] px-2.5 rounded-lg bg-[#F3F3F5] dark:bg-[#232329] text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] focus:outline-none"
                              >
                                {EXPENSE_CAT_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="submit"
                                disabled={isBusy}
                                className="min-h-[36px] px-3.5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Añadir</span>
                              </button>
                            </div>
                          </form>

                          {sharedExpenses.length > 0 ? (
                            <div className="divide-y divide-[#ECECF0] dark:divide-[#26262E] max-h-48 overflow-y-auto">
                              {sharedExpenses.map((exp) => (
                                <div key={exp.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                                      {exp.label}
                                    </div>
                                    <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                                      Pagó {exp.paidByName}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="text-right tabular-nums">
                                      <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                                        {exp.amountLocal.toLocaleString('es-ES')} {exp.currencyCode}
                                      </div>
                                      <div className="text-[10px] text-[#63636B] dark:text-[#A1A1AA]">
                                        ≈ {exp.amountHome.toLocaleString('es-ES', { maximumFractionDigits: 2 })}{' '}
                                        {homeCurrencyInfo.symbol}
                                      </div>
                                    </div>
                                    {(exp.paidByUid === user.uid || activeTripRef.role === 'owner') && (
                                      <button
                                        type="button"
                                        onClick={() => void deleteSharedExpense(activeTripRef.tripId, exp.id)}
                                        aria-label="Eliminar gasto compartido"
                                        className="p-1.5 text-[#A1A1AA] hover:text-[#E5484D] cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] text-center py-3">
                              Aún no hay gastos en este grupo.
                            </p>
                          )}
                        </div>
                      )}

                      {tripSubTab === 'stops' && (
                        <div className="space-y-3">
                          <form onSubmit={handleAddSharedStop} className="space-y-2">
                            <div className="grid grid-cols-12 gap-2">
                              <input
                                type="number"
                                min="1"
                                max="60"
                                value={stopDay}
                                onChange={(e) => setStopDay(e.target.value)}
                                aria-label="Día"
                                className="col-span-3 min-h-[40px] px-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E7E7EC] dark:border-[#2E2E37] text-xs text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                              />
                              <input
                                type="text"
                                value={stopTitle}
                                onChange={(e) => setStopTitle(e.target.value)}
                                placeholder="Añadir parada o plan del día..."
                                maxLength={140}
                                className="col-span-9 min-h-[40px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E7E7EC] dark:border-[#2E2E37] text-xs text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={stopTime}
                                onChange={(e) => setStopTime(e.target.value)}
                                placeholder="Hora (ej. 10:30)"
                                maxLength={30}
                                className="w-32 min-h-[36px] px-2.5 rounded-lg bg-[#F3F3F5] dark:bg-[#232329] text-xs text-[#18181B] dark:text-[#F4F4F5] focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={isBusy}
                                className="min-h-[36px] px-3.5 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Añadir</span>
                              </button>
                            </div>
                          </form>

                          {sharedStops.length > 0 ? (
                            <div className="divide-y divide-[#ECECF0] dark:divide-[#26262E] max-h-48 overflow-y-auto">
                              {sharedStops.map((stop) => (
                                <div key={stop.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void toggleSharedStop(activeTripRef.tripId, stop.id, !stop.isVisited)
                                    }
                                    className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                                  >
                                    {stop.isVisited ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    ) : (
                                      <Circle className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <div
                                        className={`font-semibold truncate ${
                                          stop.isVisited
                                            ? 'line-through text-[#A1A1AA]'
                                            : 'text-[#18181B] dark:text-[#F4F4F5]'
                                        }`}
                                      >
                                        Día {stop.dayNumber} · {stop.title}
                                      </div>
                                      {stop.timeSlot && (
                                        <div className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                                          {stop.timeSlot}
                                        </div>
                                      )}
                                    </div>
                                  </button>
                                  {(stop.addedByUid === user.uid || activeTripRef.role === 'owner') && (
                                    <button
                                      type="button"
                                      onClick={() => void deleteSharedStop(activeTripRef.tripId, stop.id)}
                                      aria-label="Eliminar parada compartida"
                                      className="p-1.5 text-[#A1A1AA] hover:text-[#E5484D] cursor-pointer shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] text-center py-3">
                              Añade la primera parada compartida del grupo.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Create or Join trip cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <form
                      onSubmit={handleCreateTrip}
                      className="rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2A2A32] p-3.5 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        Crear viaje nuevo
                      </div>
                      <input
                        type="text"
                        value={newTripTitle}
                        onChange={(e) => setNewTripTitle(e.target.value)}
                        placeholder={`Ej. ${selectedCountry.nameEs} 2026`}
                        maxLength={100}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#16161A] border border-[#E7E7EC] dark:border-[#2E2E37] text-xs text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                      />
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="w-full min-h-[38px] rounded-full bg-[#E5484D] hover:bg-[#D43D42] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Crear y generar código</span>
                      </button>
                    </form>

                    <form
                      onSubmit={handleJoinTrip}
                      className="rounded-2xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#ECECF0] dark:border-[#2A2A32] p-3.5 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        Unirme con código
                      </div>
                      <input
                        type="text"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="Ej. JP-7K3M9A"
                        maxLength={24}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#16161A] border border-[#E7E7EC] dark:border-[#2E2E37] text-xs font-mono uppercase text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
                      />
                      <button
                        type="submit"
                        disabled={isBusy || !joinCodeInput.trim()}
                        className="w-full min-h-[38px] rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <span>Entrar al grupo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
