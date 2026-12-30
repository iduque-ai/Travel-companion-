import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ChevronDown,
  ClipboardCheck,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { CountryProfile } from '../data/countries';
import {
  ChecklistItem,
  addCustomChecklistItem,
  deleteChecklistItem,
  getChecklistProgress,
  getDefaultChecklistForCountry,
  loadChecklistForCountry,
  saveChecklistForCountry,
  toggleChecklistItem,
} from '../utils/travelChecklist';

interface CountryChecklistCardProps {
  selectedCountry: CountryProfile;
}

export const CountryChecklistCard: React.FC<CountryChecklistCardProps> = ({
  selectedCountry,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<ChecklistItem[]>(() =>
    loadChecklistForCountry(selectedCountry)
  );
  const [newItemLabel, setNewItemLabel] = useState('');

  // Reload country-specific checklist whenever destination changes
  useEffect(() => {
    setItems(loadChecklistForCountry(selectedCountry));
    setNewItemLabel('');
  }, [selectedCountry]);

  const updateItems = (next: ChecklistItem[]) => {
    setItems(next);
    saveChecklistForCountry(selectedCountry.code, next);
  };

  const handleToggle = (id: string) => {
    updateItems(toggleChecklistItem(items, id));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemLabel.trim()) return;
    updateItems(addCustomChecklistItem(items, newItemLabel));
    setNewItemLabel('');
  };

  const handleDelete = (id: string) => {
    updateItems(deleteChecklistItem(items, id));
  };

  const handleReset = () => {
    updateItems(getDefaultChecklistForCountry(selectedCountry));
  };

  const progress = getChecklistProgress(items);
  const isAllDone = progress.total > 0 && progress.completed === progress.total;

  return (
    <section
      aria-label={`Lista de imprescindibles para ${selectedCountry.nameEs}`}
      className="bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] rounded-2xl shadow-card-2b overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full px-4 py-3 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFC] dark:hover:bg-[#202026] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              isAllDone
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                : 'bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="font-display font-bold text-[14px] text-[#18181B] dark:text-[#F4F4F5] truncate">
              Imprescindibles para {selectedCountry.nameEs}
            </h2>
            <div className="flex items-center gap-2.5 mt-1">
              <span className="text-xs text-[#63636B] dark:text-[#A1A1AA] tabular-nums shrink-0">
                {isAllDone
                  ? `¡Todo listo! (${progress.completed}/${progress.total})`
                  : `${progress.completed} de ${progress.total} listos`}
              </span>
              <div className="flex-1 max-w-[120px] h-1.5 rounded-full bg-[#EFEFF3] dark:bg-[#2B2B33] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isAllDone ? 'bg-emerald-500' : 'bg-[#E5484D]'
                  }`}
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA] shrink-0">
          <span>{isOpen ? 'Ocultar' : 'Ver'}</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-2 sm:px-5 border-t border-[#F0F0F4] dark:border-[#25252C] space-y-3">
          {/* Checklist items */}
          <ul className="divide-y divide-[#F3F3F6] dark:divide-[#24242B]">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-1.5 group">
                <button
                  type="button"
                  onClick={() => handleToggle(item.id)}
                  aria-pressed={item.checked}
                  className="flex-1 min-w-0 min-h-[38px] flex items-center gap-2.5 text-left cursor-pointer rounded-lg py-1 focus:outline-none"
                >
                  {item.checked ? (
                    <CheckCircle2 className="w-[18px] h-[18px] text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-[18px] h-[18px] text-[#C4C4CE] dark:text-[#52525B] shrink-0" />
                  )}
                  <span
                    className={`text-[13px] leading-snug break-words transition-colors ${
                      item.checked
                        ? 'line-through text-[#8E8E98] dark:text-[#71717A]'
                        : 'text-[#18181B] dark:text-[#F4F4F5] font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label={`Eliminar ${item.label}`}
                  title="Quitar de la lista"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#A1A1AA] hover:text-[#E5484D] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] transition-colors cursor-pointer shrink-0 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>

          {/* Inline custom item form */}
          <form onSubmit={handleAdd} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newItemLabel}
              onChange={(e) => setNewItemLabel(e.target.value)}
              placeholder="Añadir recordatorio (ej. reserva, medicación)..."
              className="flex-1 min-w-0 min-h-[40px] px-3.5 py-2 rounded-full border border-[#E7E7EC] dark:border-[#2B2B33] bg-[#FAFAFC] dark:bg-[#141418] text-xs text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#E5484D] dark:focus:border-[#F06469] transition-colors"
            />
            <button
              type="submit"
              disabled={!newItemLabel.trim()}
              className="min-h-[40px] px-3.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-default shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir</span>
            </button>
          </form>

          {/* Subtle Reset action */}
          <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
            <span>Se guarda automáticamente en este dispositivo</span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[#63636B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] font-medium cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restablecer</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
