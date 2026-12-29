import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Check, Plus, Globe2, ChevronRight } from 'lucide-react';
import { CountryProfile, ContinentRegion } from '../data/countries';
import {
  getAllAvailableCountries,
  filterCountries,
  createCustomCountryProfile,
  saveCustomCountry,
} from '../utils/countryUtils';
import { useScrollLock } from '../hooks/useScrollLock';

interface CountrySelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry: CountryProfile;
  onSelectCountry: (country: CountryProfile) => void;
}

const CONTINENTS: ('Todos' | ContinentRegion)[] = [
  'Todos',
  'Asia',
  'Europa',
  'América',
  'África',
  'Oceanía',
];

const QUICK_LANGUAGES = [
  { code: 'en', nameEs: 'Inglés' },
  { code: 'es', nameEs: 'Español' },
  { code: 'fr', nameEs: 'Francés' },
  { code: 'pt', nameEs: 'Portugués' },
  { code: 'de', nameEs: 'Alemán' },
  { code: 'it', nameEs: 'Italiano' },
  { code: 'ar', nameEs: 'Árabe' },
  { code: 'ja', nameEs: 'Japonés' },
  { code: 'zh-CN', nameEs: 'Chino' },
];

export const CountrySelectorModal: React.FC<CountrySelectorModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  onSelectCountry,
}) => {
  useScrollLock(isOpen);

  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState<'Todos' | ContinentRegion>('Todos');
  const [countries, setCountries] = useState<CountryProfile[]>(() => getAllAvailableCountries());
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customCapital, setCustomCapital] = useState('');
  const [customCurrencyCode, setCustomCurrencyCode] = useState('USD');
  const [customCurrencySymbol, setCustomCurrencySymbol] = useState('$');
  const [customLangCode, setCustomLangCode] = useState('en');

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCountries(getAllAvailableCountries());
    setQuery('');
    setContinent('Todos');
    setShowCustomForm(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredCountries = useMemo(
    () => filterCountries(countries, query, continent),
    [countries, query, continent]
  );

  const featuredList = useMemo(
    () => filteredCountries.filter((c) => c.starterPois.length > 0 || c.isVietnamLegacy || c.isCustom),
    [filteredCountries]
  );

  const extendedList = useMemo(
    () => filteredCountries.filter((c) => c.starterPois.length === 0 && !c.isVietnamLegacy && !c.isCustom),
    [filteredCountries]
  );

  const handleChoose = (country: CountryProfile) => {
    onSelectCountry(country);
    onClose();
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim();
    if (!cleanName) return;

    const langObj = QUICK_LANGUAGES.find((l) => l.code === customLangCode) || {
      code: customLangCode,
      nameEs: 'Inglés',
    };

    const profile = createCustomCountryProfile({
      nameEs: cleanName,
      capital: customCapital.trim() || cleanName,
      currencyCode: customCurrencyCode.trim() || 'USD',
      currencySymbol: customCurrencySymbol.trim() || customCurrencyCode.trim() || '$',
      languageNameEs: langObj.nameEs,
      languageCode: langObj.code,
    });

    saveCustomCountry(profile);
    setCountries(getAllAvailableCountries());
    setCustomName('');
    setCustomCapital('');
    setShowCustomForm(false);
    handleChoose(profile);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center sm:p-4 bg-[#0B1714]/60 backdrop-blur-[2px] animate-fade-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="country-selector-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Elegir país de destino"
        className="bg-[#F6F7F4] dark:bg-[#0B1714] border-t sm:border border-[#DFE5E1] dark:border-[#223933] text-[#10231F] dark:text-[#ECF4F1] rounded-t-3xl sm:rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Top Header */}
        <div className="bg-white dark:bg-[#10201C] border-b border-[#DFE5E1] dark:border-[#223933] px-5 sm:px-6 pt-5 pb-4 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-serif font-extrabold text-xl sm:text-2xl tracking-[-0.025em] text-[#10231F] dark:text-[#ECF4F1] leading-tight">
                Elegir país de destino
              </h2>
              <p className="text-sm text-[#4C615B] dark:text-[#9BB2AA] mt-1">
                Cambia la divisa, el idioma, las ciudades, el mapa y las guías en toda la app.
              </p>
            </div>
            <button
              id="btn-close-country-modal"
              type="button"
              onClick={onClose}
              aria-label="Cerrar selector de país"
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-full text-[#4C615B] dark:text-[#9BB2AA] hover:text-[#10231F] dark:hover:text-white hover:bg-[#F6F7F4] dark:hover:bg-[#162924] transition-colors flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Bar */}
          <div className="mt-4 relative">
            <Search className="w-4 h-4 text-[#4C615B] dark:text-[#9BB2AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              id="country-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca por país, ciudad, moneda o idioma (ej. Japón, Baht, Roma...)"
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 bg-[#F6F7F4] dark:bg-[#0B1714] border border-[#DFE5E1] dark:border-[#223933] focus:border-[#0E5E4D] dark:focus:border-[#5CE1B8] rounded-xl text-sm text-[#10231F] dark:text-[#ECF4F1] placeholder:text-[#6B7E78] focus:outline-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Borrar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#4C615B] hover:text-[#10231F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Continent Underline Tabs */}
          <div className="mt-3 flex items-center gap-1 overflow-x-auto no-scrollbar -mx-1 px-1">
            {CONTINENTS.map((item) => {
              const active = continent === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setContinent(item)}
                  className={`px-3 py-2 text-xs sm:text-[13px] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#10231F] dark:bg-[#5CE1B8] text-white dark:text-[#091411] font-semibold'
                      : 'text-[#4C615B] dark:text-[#9BB2AA] hover:text-[#10231F] dark:hover:text-white hover:bg-[#F6F7F4] dark:hover:bg-[#162924] font-medium'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Country Atlas Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-6">
          {/* Curated / Detailed Countries */}
          {!showCustomForm && featuredList.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-[#10231F] dark:text-[#ECF4F1]">
                  Destinos con guía completa
                </h3>
                <span className="text-xs text-[#4C615B] dark:text-[#9BB2AA] tabular-nums">
                  {featuredList.length} {featuredList.length === 1 ? 'país' : 'países'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {featuredList.map((country) => {
                  const isSelected = country.code === selectedCountry.code;
                  const topCities = country.cities
                    .slice(0, 3)
                    .map((c) => c.name)
                    .join(', ');

                  return (
                    <button
                      key={country.code}
                      type="button"
                      data-country-code={country.code}
                      onClick={() => handleChoose(country)}
                      className={`group text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#E9F3EF] dark:bg-[#142D26] border-[#0E5E4D] dark:border-[#5CE1B8]'
                          : 'bg-white dark:bg-[#10201C] border-[#DFE5E1] dark:border-[#223933] hover:border-[#0E5E4D]/60 dark:hover:border-[#5CE1B8]/60'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="text-2xl leading-none select-none shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          {country.flag}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-serif font-bold text-[15px] text-[#10231F] dark:text-[#ECF4F1] leading-snug">
                              {country.nameEs}
                            </span>
                            {country.nativeName !== country.nameEs && (
                              <span className="text-xs text-[#4C615B] dark:text-[#9BB2AA] truncate">
                                {country.nativeName}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#4C615B] dark:text-[#9BB2AA] mt-0.5 truncate">
                            {topCities}
                          </div>
                          <div className="mt-2 flex items-center gap-3 text-[11px] text-[#4C615B] dark:text-[#9BB2AA]">
                            <span className="font-mono font-semibold text-[#0E5E4D] dark:text-[#5CE1B8] tabular-nums">
                              {country.currency.code} ({country.currency.symbol})
                            </span>
                            <span className="h-3 w-px bg-[#DFE5E1] dark:bg-[#223933]" aria-hidden="true" />
                            <span>{country.language.nameEs}</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 mt-0.5">
                        {isSelected ? (
                          <span className="w-6 h-6 rounded-full bg-[#0E5E4D] dark:bg-[#5CE1B8] text-white dark:text-[#091411] flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                          </span>
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#9BB2AA] group-hover:text-[#0E5E4D] dark:group-hover:text-[#5CE1B8] transition-colors mt-1" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Extended World Directory */}
          {!showCustomForm && extendedList.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-[#10231F] dark:text-[#ECF4F1]">
                  Más países del mundo
                </h3>
                <span className="text-xs text-[#4C615B] dark:text-[#9BB2AA] tabular-nums">
                  {extendedList.length} disponibles
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {extendedList.map((country) => {
                  const isSelected = country.code === selectedCountry.code;
                  return (
                    <button
                      key={country.code}
                      type="button"
                      data-country-code={country.code}
                      onClick={() => handleChoose(country)}
                      className={`text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#E9F3EF] dark:bg-[#142D26] border-[#0E5E4D] dark:border-[#5CE1B8]'
                          : 'bg-white dark:bg-[#10201C] border-[#DFE5E1] dark:border-[#223933] hover:border-[#0E5E4D]/60 dark:hover:border-[#5CE1B8]/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg leading-none shrink-0" aria-hidden="true">
                          {country.flag}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#10231F] dark:text-[#ECF4F1] truncate">
                            {country.nameEs}
                          </div>
                          <div className="text-[11px] text-[#4C615B] dark:text-[#9BB2AA] truncate font-mono">
                            {country.currency.code} {country.currency.symbol}
                          </div>
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-[#0E5E4D] dark:text-[#5CE1B8] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Empty Search State -> Direct Invitation to Create Custom Country */}
          {!showCustomForm && filteredCountries.length === 0 && (
            <div className="bg-white dark:bg-[#10201C] border border-[#DFE5E1] dark:border-[#223933] rounded-2xl p-6 text-center space-y-3">
              <Globe2 className="w-7 h-7 text-[#0E5E4D] dark:text-[#5CE1B8] mx-auto" />
              <div>
                <p className="text-sm font-bold text-[#10231F] dark:text-[#ECF4F1]">
                  No encontramos «{query}» en la lista
                </p>
                <p className="text-xs text-[#4C615B] dark:text-[#9BB2AA] mt-1">
                  Puedes añadirlo en diez segundos con su divisa e idioma y empezar a planificar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomName(query.trim());
                  setShowCustomForm(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E5E4D] hover:bg-[#0A4A3D] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir «{query.trim() || 'otro país'}»</span>
              </button>
            </div>
          )}

          {/* Inline Custom Country Creator Form (shown cleanly at top/inside body when toggled) */}
          {showCustomForm && (
            <section className="border-t border-[#DFE5E1] dark:border-[#223933] pt-4">
              <form
                onSubmit={handleCreateCustom}
                className="bg-white dark:bg-[#10201C] border border-[#0E5E4D]/35 dark:border-[#5CE1B8]/35 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-serif font-bold text-base text-[#10231F] dark:text-[#ECF4F1]">
                    Añadir destino personalizado
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(false)}
                    className="text-xs font-semibold text-[#4C615B] hover:text-[#10231F] dark:text-[#9BB2AA] dark:hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="custom-country-name" className="block text-xs font-semibold text-[#4C615B] dark:text-[#9BB2AA] mb-1">
                      Nombre del país
                    </label>
                    <input
                      id="custom-country-name"
                      type="text"
                      required
                      autoFocus
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Ej. Costa Rica"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F6F7F4] dark:bg-[#0B1714] border border-[#DFE5E1] dark:border-[#223933] text-sm focus:outline-none focus:border-[#0E5E4D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="custom-country-capital" className="block text-xs font-semibold text-[#4C615B] dark:text-[#9BB2AA] mb-1">
                      Ciudad principal
                    </label>
                    <input
                      id="custom-country-capital"
                      type="text"
                      value={customCapital}
                      onChange={(e) => setCustomCapital(e.target.value)}
                      placeholder="Ej. San José"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F6F7F4] dark:bg-[#0B1714] border border-[#DFE5E1] dark:border-[#223933] text-sm focus:outline-none focus:border-[#0E5E4D]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="custom-currency-code" className="block text-xs font-semibold text-[#4C615B] dark:text-[#9BB2AA] mb-1">
                      Moneda (ISO)
                    </label>
                    <input
                      id="custom-currency-code"
                      type="text"
                      maxLength={3}
                      value={customCurrencyCode}
                      onChange={(e) => setCustomCurrencyCode(e.target.value.toUpperCase())}
                      placeholder="CRC"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F6F7F4] dark:bg-[#0B1714] border border-[#DFE5E1] dark:border-[#223933] text-sm font-mono uppercase focus:outline-none focus:border-[#0E5E4D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="custom-currency-symbol" className="block text-xs font-semibold text-[#4C615B] dark:text-[#9BB2AA] mb-1">
                      Símbolo
                    </label>
                    <input
                      id="custom-currency-symbol"
                      type="text"
                      maxLength={4}
                      value={customCurrencySymbol}
                      onChange={(e) => setCustomCurrencySymbol(e.target.value)}
                      placeholder="₡"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F6F7F4] dark:bg-[#0B1714] border border-[#DFE5E1] dark:border-[#223933] text-sm font-mono focus:outline-none focus:border-[#0E5E4D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="custom-lang-select" className="block text-xs font-semibold text-[#4C615B] dark:text-[#9BB2AA] mb-1">
                      Idioma local
                    </label>
                    <select
                      id="custom-lang-select"
                      value={customLangCode}
                      onChange={(e) => setCustomLangCode(e.target.value)}
                      className="w-full min-h-[42px] px-2.5 py-2 rounded-xl bg-[#F6F7F4] dark:bg-[#0B1714] border border-[#DFE5E1] dark:border-[#223933] text-sm focus:outline-none focus:border-[#0E5E4D]"
                    >
                      {QUICK_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nameEs}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    id="btn-save-custom-country"
                    type="submit"
                    disabled={!customName.trim()}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0E5E4D] hover:bg-[#0A4A3D] disabled:opacity-40 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Usar este destino
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>

        {/* Sticky Footer Action for Custom Destination */}
        {!showCustomForm && (
          <div className="shrink-0 bg-white dark:bg-[#10201C] border-t border-[#DFE5E1] dark:border-[#223933] px-5 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#10231F] dark:text-[#ECF4F1] truncate">
                ¿Tu destino no está en la lista?
              </p>
              <p className="text-[11px] text-[#4C615B] dark:text-[#9BB2AA] truncate">
                Crea cualquier país con su moneda e idioma al instante
              </p>
            </div>
            <button
              id="btn-toggle-custom-country"
              type="button"
              onClick={() => {
                setShowCustomForm(true);
                setQuery('');
              }}
              className="shrink-0 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#E9F3EF] dark:bg-[#142D26] hover:bg-[#0E5E4D] text-[#0E5E4D] dark:text-[#5CE1B8] hover:text-white dark:hover:text-[#091411] dark:hover:bg-[#5CE1B8] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir país</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
