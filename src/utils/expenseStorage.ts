export type ExpenseCategory =
  | 'food'
  | 'transport'
  | 'shopping'
  | 'lodging'
  | 'activity'
  | 'other';

export interface TravelExpense {
  id: string;
  amountVnd: number; // Represents local currency amount for the active country
  category: ExpenseCategory;
  note: string;
  createdAt: number;
}

export const EXPENSE_CATEGORIES: {
  id: ExpenseCategory;
  label: string;
  shortLabel: string;
  accent: string;
}[] = [
  { id: 'food', label: 'Comida y café', shortLabel: 'Comida', accent: '#E5484D' },
  { id: 'transport', label: 'Taxi y transporte', shortLabel: 'Transporte', accent: '#2563EB' },
  { id: 'shopping', label: 'Mercados y compras', shortLabel: 'Compras', accent: '#D97706' },
  { id: 'activity', label: 'Entradas y tours', shortLabel: 'Visitas', accent: '#7C3AED' },
  { id: 'lodging', label: 'Alojamiento', shortLabel: 'Hotel', accent: '#0891B2' },
  { id: 'other', label: 'Otros', shortLabel: 'Otros', accent: '#63636B' },
];

const LEGACY_EXPENSES_KEY = 'vietnam_travel_expenses_v1';
const LEGACY_BUDGET_KEY = 'vietnam_travel_daily_budget_vnd_v1';

function expensesKeyFor(countryCode: string = 'VN'): string {
  const clean = countryCode.trim().toUpperCase();
  return clean === 'VN' ? LEGACY_EXPENSES_KEY : `travel_companion_expenses_${clean}_v1`;
}

function budgetKeyFor(countryCode: string = 'VN'): string {
  const clean = countryCode.trim().toUpperCase();
  return clean === 'VN' ? LEGACY_BUDGET_KEY : `travel_companion_budget_${clean}_v1`;
}

export function getSavedExpenses(countryCode: string = 'VN'): TravelExpense[] {
  try {
    const raw = localStorage.getItem(expensesKeyFor(countryCode));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TravelExpense =>
        item &&
        typeof item.id === 'string' &&
        typeof item.amountVnd === 'number' &&
        item.amountVnd > 0 &&
        typeof item.createdAt === 'number'
    );
  } catch {
    return [];
  }
}

const EXPENSES_EVENT_NAME = 'travel-expenses-changed';

export function saveExpenses(expenses: TravelExpense[], countryCode: string = 'VN'): void {
  try {
    localStorage.setItem(expensesKeyFor(countryCode), JSON.stringify(expenses));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EXPENSES_EVENT_NAME, { detail: { countryCode, expenses } }));
    }
  } catch {
    // ignore quota errors
  }
}

export function subscribeExpenses(
  countryCode: string,
  cb: (expenses: TravelExpense[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(getSavedExpenses(countryCode));
  window.addEventListener(EXPENSES_EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EXPENSES_EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}

export function addTravelExpense(
  amountLocal: number,
  category: ExpenseCategory,
  note: string,
  countryCode: string = 'VN'
): TravelExpense[] {
  const existing = getSavedExpenses(countryCode);
  const rounded = amountLocal >= 100 ? Math.round(amountLocal) : Math.round(amountLocal * 100) / 100;
  const next: TravelExpense[] = [
    {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amountVnd: rounded,
      category,
      note: note.trim(),
      createdAt: Date.now(),
    },
    ...existing,
  ];
  saveExpenses(next, countryCode);
  return next;
}

export function deleteTravelExpense(id: string, countryCode: string = 'VN'): TravelExpense[] {
  const next = getSavedExpenses(countryCode).filter((item) => item.id !== id);
  saveExpenses(next, countryCode);
  return next;
}

export function clearAllExpenses(countryCode: string = 'VN'): TravelExpense[] {
  saveExpenses([], countryCode);
  return [];
}

export function getSavedDailyBudgetVnd(
  countryCode: string = 'VN',
  defaultAmount: number = 1000000
): number {
  try {
    const raw = localStorage.getItem(budgetKeyFor(countryCode));
    if (!raw) return defaultAmount;
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultAmount;
  } catch {
    return defaultAmount;
  }
}

export function saveDailyBudgetVnd(amount: number, countryCode: string = 'VN'): void {
  try {
    if (Number.isFinite(amount) && amount > 0) {
      const normalized = amount >= 100 ? Math.round(amount) : Math.round(amount * 100) / 100;
      localStorage.setItem(budgetKeyFor(countryCode), normalized.toString());
    }
  } catch {
    // ignore
  }
}

export function isTodayTimestamp(timestamp: number): boolean {
  const d = new Date(timestamp);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}
