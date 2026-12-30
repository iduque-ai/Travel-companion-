import { CountryProfile } from '../data/countries';
import { getCountrySurvivalGuide } from './travelIntelligence';

export type ChecklistCategory = 'docs' | 'money' | 'tech' | 'essentials';

export interface ChecklistItem {
  id: string;
  label: string;
  category: ChecklistCategory;
  checked: boolean;
  isCustom?: boolean;
}

export interface ChecklistProgress {
  completed: number;
  total: number;
  percent: number;
}

const EU_ROAMING_CODES = new Set([
  'FR', 'IT', 'PT', 'DE', 'NL', 'BE', 'AT', 'GR', 'HR',
  'CZ', 'PL', 'SE', 'NO', 'DK', 'FI', 'IE', 'IS', 'HU',
]);

const EU_TSE_CODES = new Set([
  ...EU_ROAMING_CODES,
  'CH',
]);

const CASH_HEAVY_CODES = new Set(['VN', 'MA', 'EG', 'TH', 'ID', 'IN']);
const CASHLESS_CODES = new Set(['SE', 'NO', 'IS']);

/**
 * Generates a concise, genuinely destination-aware travel checklist
 * tailored for travelers departing from Spain.
 */
export function getDefaultChecklistForCountry(
  country: Pick<CountryProfile, 'code' | 'nameEs' | 'continent' | 'currency'> & {
    language: Pick<CountryProfile['language'], 'rideAppName'>;
  }
): ChecklistItem[] {
  const code = country.code.toUpperCase();
  const guide = getCountrySurvivalGuide(country);
  const items: ChecklistItem[] = [];

  // 1. Documents & Entry
  if (code === 'ES') {
    items.push({
      id: 'docs-es',
      label: 'DNI y tarjeta sanitaria',
      category: 'docs',
      checked: false,
    });
  } else if (EU_TSE_CODES.has(code)) {
    items.push({
      id: 'docs-eu',
      label: 'DNI o pasaporte + Tarjeta Sanitaria Europea (TSE)',
      category: 'docs',
      checked: false,
    });
  } else if (code === 'JP') {
    items.push({
      id: 'docs-jp',
      label: 'Pasaporte físico (también necesario para compras Tax-Free)',
      category: 'docs',
      checked: false,
    });
  } else if (code === 'US') {
    items.push({
      id: 'docs-us',
      label: 'Pasaporte en vigor + autorización ESTA aprobada',
      category: 'docs',
      checked: false,
    });
  } else if (code === 'GB') {
    items.push({
      id: 'docs-gb',
      label: 'Pasaporte en vigor + autorización ETA',
      category: 'docs',
      checked: false,
    });
  } else {
    items.push({
      id: `docs-${code.toLowerCase()}`,
      label: 'Pasaporte en vigor y copia del seguro de viaje',
      category: 'docs',
      checked: false,
    });
  }

  // 2. Power Adapter (only when required or recommended from Spain)
  const plugDetail = guide.plugFromSpain.headline.replace(/^Adaptador\s+/i, '');
  if (guide.plugFromSpain.requirement === 'yes') {
    items.push({
      id: 'tech-adapter',
      label: `Adaptador de enchufe (${plugDetail})`,
      category: 'tech',
      checked: false,
    });
  } else if (guide.plugFromSpain.requirement === 'recommended') {
    items.push({
      id: 'tech-adapter-opt',
      label: `Adaptador universal recomendado (${plugDetail})`,
      category: 'tech',
      checked: false,
    });
  }

  // 3. Mobile Data / Connectivity
  if (code !== 'ES') {
    if (EU_ROAMING_CODES.has(code)) {
      items.push({
        id: 'tech-roaming-eu',
        label: 'Activar itinerancia de datos (roaming gratis en UE)',
        category: 'tech',
        checked: false,
      });
    } else if (code === 'CN') {
      items.push({
        id: 'tech-esim-cn',
        label: 'eSIM internacional (incluye acceso a apps bloqueadas)',
        category: 'tech',
        checked: false,
      });
    } else {
      items.push({
        id: 'tech-esim',
        label: `eSIM o tarjeta de datos lista para ${country.nameEs}`,
        category: 'tech',
        checked: false,
      });
    }
  }

  // 4. Local Transport & Mobility
  if (code === 'JP') {
    items.push({
      id: 'transit-jp',
      label: 'Tarjeta Suica / Pasmo / ICOCA (en el móvil o física)',
      category: 'essentials',
      checked: false,
    });
  } else if (code === 'KR') {
    items.push({
      id: 'transit-kr',
      label: 'Tarjeta T-money y Naver Map instalados',
      category: 'essentials',
      checked: false,
    });
  } else if (code === 'CN') {
    items.push({
      id: 'transit-cn',
      label: 'Alipay / WeChat Pay vinculados a tu tarjeta antes de volar',
      category: 'money',
      checked: false,
    });
  } else if (code === 'VN' || code === 'TH' || code === 'ID') {
    items.push({
      id: `transit-${code.toLowerCase()}`,
      label: `App ${country.language.rideAppName || 'Grab'} instalada con tarjeta`,
      category: 'essentials',
      checked: false,
    });
  } else if (code === 'GB') {
    items.push({
      id: 'transit-gb',
      label: 'Tarjeta contactless u Oyster para metro y bus',
      category: 'essentials',
      checked: false,
    });
  } else if (code === 'MA') {
    items.push({
      id: 'transit-ma',
      label: 'Mapas sin conexión descargados para la medina',
      category: 'essentials',
      checked: false,
    });
  } else if (code === 'ES') {
    items.push({
      id: 'transit-es',
      label: 'Tarjeta contactless o abono de transporte local',
      category: 'essentials',
      checked: false,
    });
  }

  // 5. Money & Payments
  if (code === 'JP') {
    items.push({
      id: 'money-jp',
      label: 'Efectivo en yenes para templos, ramen y puestos pequeños',
      category: 'money',
      checked: false,
    });
  } else if (CASH_HEAVY_CODES.has(code)) {
    items.push({
      id: 'money-cash',
      label: `Efectivo en ${country.currency.nameEs} para mercados y taxis`,
      category: 'money',
      checked: false,
    });
  } else if (CASHLESS_CODES.has(code)) {
    items.push({
      id: 'money-cashless',
      label: 'Tarjeta sin comisiones de divisa (casi todo es contactless)',
      category: 'money',
      checked: false,
    });
  } else if (code === 'ES') {
    items.push({
      id: 'money-es',
      label: 'Tarjeta contactless y algo de efectivo suelto',
      category: 'money',
      checked: false,
    });
  } else if (code !== 'CN') {
    items.push({
      id: 'money-card',
      label: `Tarjeta sin comisiones en ${country.currency.code} y algo de efectivo`,
      category: 'money',
      checked: false,
    });
  }

  // 6. Health / Practical Comfort
  if (guide.tapWater.status === 'avoid') {
    items.push({
      id: 'essentials-water',
      label: 'Batería externa y recordar beber solo agua embotellada',
      category: 'essentials',
      checked: false,
    });
  } else if (code === 'JP') {
    items.push({
      id: 'essentials-jp',
      label: 'Batería externa y calzado cómodo fácil de descalzar',
      category: 'essentials',
      checked: false,
    });
  } else {
    items.push({
      id: 'essentials-powerbank',
      label: 'Batería externa (power bank) y calzado cómodo',
      category: 'essentials',
      checked: false,
    });
  }

  return items;
}

export function toggleChecklistItem(items: ChecklistItem[], id: string): ChecklistItem[] {
  return items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item));
}

export function addCustomChecklistItem(items: ChecklistItem[], rawLabel: string): ChecklistItem[] {
  const label = rawLabel.trim();
  if (!label) return items;
  const customItem: ChecklistItem = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    category: 'essentials',
    checked: false,
    isCustom: true,
  };
  return [...items, customItem];
}

export function deleteChecklistItem(items: ChecklistItem[], id: string): ChecklistItem[] {
  return items.filter((item) => item.id !== id);
}

export function getChecklistProgress(items: ChecklistItem[]): ChecklistProgress {
  const total = items.length;
  const completed = items.filter((i) => i.checked).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percent };
}

function getStorageKey(countryCode: string): string {
  return `travel_checklist_v1_${countryCode.toUpperCase()}`;
}

export function loadChecklistForCountry(country: CountryProfile): ChecklistItem[] {
  try {
    const raw = localStorage.getItem(getStorageKey(country.code));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as ChecklistItem[];
      }
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultChecklistForCountry(country);
}

export function saveChecklistForCountry(countryCode: string, items: ChecklistItem[]): void {
  try {
    localStorage.setItem(getStorageKey(countryCode), JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}
