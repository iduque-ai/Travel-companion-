import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Building2, Maximize2, Copy, Check, Trash2, MapPin } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { CountryProfile } from '../data/countries';
import {
  HotelCardData,
  getSavedHotelCard,
  saveHotelCard,
  clearHotelCard,
  buildHotelBigScreenPayload,
} from '../utils/hotelStorage';
import { BigScreenPayload } from './BigScreenCardModal';

interface HotelCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry: CountryProfile;
  onOpenBigScreen?: (payload: BigScreenPayload) => void;
}

export const HotelCardModal: React.FC<HotelCardModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  onOpenBigScreen,
}) => {
  useScrollLock(isOpen);

  const countryCities = selectedCountry.cities.map((c) => c.name);
  const defaultCity = countryCities[0] || selectedCountry.capital;

  const [existing, setExisting] = useState<HotelCardData | null>(() =>
    getSavedHotelCard(selectedCountry.code)
  );
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState(defaultCity);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const saved = getSavedHotelCard(selectedCountry.code);
    setExisting(saved);
    setName(saved?.name || '');
    setAddress(saved?.address || '');
    setCity(saved?.city || defaultCity);
    setPhone(saved?.phone || '');
    setNotes(saved?.notes || '');
  }, [isOpen, selectedCountry.code, defaultCity]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const canSave = name.trim().length > 0 && address.trim().length > 0;
  const rideApp = selectedCountry.language.rideAppName || 'Taxi';

  const handleSubmit = (e: React.FormEvent, openBigScreenAfter = false) => {
    e.preventDefault();
    if (!canSave) return;
    const saved = saveHotelCard({ name, address, city, phone, notes }, selectedCountry.code);
    setExisting(saved);
    onClose();
    if (openBigScreenAfter && onOpenBigScreen) {
      onOpenBigScreen(buildHotelBigScreenPayload(saved, selectedCountry));
    }
  };

  const handleCopyForRide = () => {
    if (!canSave) return;
    const text = `${name.trim()}, ${address.trim()}${city.trim() ? `, ${city.trim()}` : ''}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = () => {
    clearHotelCard(selectedCountry.code);
    setExisting(null);
    setName('');
    setAddress('');
    setPhone('');
    setNotes('');
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 animate-fade-overlay"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Tarjeta de mi hotel en ${selectedCountry.nameEs}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="bg-white dark:bg-[#1A1A1E] border-b border-[#ECECF0] dark:border-[#2B2B33] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base sm:text-lg leading-tight text-[#18181B] dark:text-[#F4F4F5] truncate">
                Mi hotel en {selectedCountry.nameEs}
              </h3>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5 truncate">
                Guárdalo offline para enseñarlo al taxista o copiar en {rideApp}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-full bg-[#F3F3F5] dark:bg-[#232329] flex items-center justify-center text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer shrink-0 transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => handleSubmit(e, false)}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="hotel-name" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
              Nombre del hotel o alojamiento *
            </label>
            <input
              id="hotel-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Ej. Hotel Central ${defaultCity}`}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] dark:placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E5484D]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="hotel-address" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
              Dirección exacta (tal como sale en tu reserva) *
            </label>
            <textarea
              id="hotel-address"
              required
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={`Calle, número y barrio en ${defaultCity}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] dark:placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E5484D] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="hotel-city" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
              Ciudad
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {countryCities.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCity(c)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    city === c
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] border-[#ECECF0] dark:border-[#2B2B33] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <input
              id="hotel-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Otra ciudad..."
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="hotel-phone" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                Teléfono recepción (opcional)
              </label>
              <input
                id="hotel-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={selectedCountry.emergency.embassyPhone}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm tabular-nums text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] dark:placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E5484D]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="hotel-notes" className="block text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                Referencia visual (opcional)
              </label>
              <input
                id="hotel-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Junto a la estación"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFA] dark:bg-[#232329] text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] dark:placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E5484D]"
              />
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            {onOpenBigScreen && (
              <button
                type="button"
                disabled={!canSave}
                onClick={(e) => handleSubmit(e, true)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-45 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Guardar y mostrar al taxista</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!canSave}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white disabled:opacity-45 text-white dark:text-[#111113] text-xs font-semibold transition-colors cursor-pointer"
              >
                Solo guardar
              </button>

              {canSave && (
                <button
                  type="button"
                  onClick={handleCopyForRide}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              )}

              {existing && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center cursor-pointer"
                  title="Eliminar hotel guardado"
                  aria-label="Eliminar hotel guardado"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0" />
            <span>Se guarda en tu móvil para {selectedCountry.nameEs} y funciona sin conexión.</span>
          </p>
        </form>
      </div>
    </div>,
    document.body
  );
};
