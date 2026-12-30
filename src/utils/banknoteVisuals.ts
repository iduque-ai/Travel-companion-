import type { CountryBanknote } from '../data/countries';

export interface BanknoteVisualTheme {
  kind: 'coin' | 'bill';
  baseHex: string;
  softBgLight: string;
  borderLight: string;
  badgeText: string;
  paperTint: string;
  stripeTint: string;
  metalType?: 'silver' | 'gold' | 'bronze';
}

const COIN_NOTE_KEYWORDS = [
  'moneda',
  'plata',
  'platead',
  'bronce',
  'latón',
  'laton',
  'bimetálic',
  'bimetalic',
  'níquel',
  'niquel',
  'coin',
];

function normalizeHex(hex: string): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase()}`;
  }
  return '#3B82F6';
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function isCoinDenomination(bill: CountryBanknote, currencyCode?: string): boolean {
  const noteLower = (bill.note || '').toLowerCase();
  if (COIN_NOTE_KEYWORDS.some((kw) => noteLower.includes(kw))) {
    return true;
  }
  const code = (currencyCode || '').toUpperCase();
  if (code === 'JPY' && bill.value <= 500) return true;
  if (code === 'KRW' && bill.value <= 500) return true;
  if ((code === 'EUR' || code === 'GBP' || code === 'CHF') && bill.value <= 2) return true;
  if (code === 'THB' && bill.value <= 10) return true;
  return false;
}

export function formatBanknoteBadgeText(bill: CountryBanknote): string {
  const raw = (bill.short || '').trim();
  if (!raw) return String(bill.value);
  // Keep compact denomination without currency symbol clutter inside tiny SVG
  const cleaned = raw.replace(/[¥₫€$£฿₩₹₱RMCHF]+/gi, '').trim();
  if (cleaned.length > 0 && cleaned.length <= 7) {
    return cleaned;
  }
  if (bill.value >= 1000) {
    const k = bill.value / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return String(bill.value);
}

export function buildBanknoteVisualTheme(
  bill: CountryBanknote,
  currencyCode?: string
): BanknoteVisualTheme {
  const baseHex = normalizeHex(bill.band);
  const coin = isCoinDenomination(bill, currencyCode);
  const noteLower = (bill.note || '').toLowerCase();

  let metalType: 'silver' | 'gold' | 'bronze' | undefined;
  if (coin) {
    if (noteLower.includes('dorad') || noteLower.includes('latón') || noteLower.includes('laton') || noteLower.includes('oro') || bill.value === 500) {
      metalType = 'gold';
    } else if (noteLower.includes('bronce') || noteLower.includes('cobre')) {
      metalType = 'bronze';
    } else {
      metalType = 'silver';
    }
  }

  return {
    kind: coin ? 'coin' : 'bill',
    baseHex,
    softBgLight: mixHex(baseHex, '#FFFFFF', 0.9),
    borderLight: mixHex(baseHex, '#FFFFFF', 0.58),
    badgeText: formatBanknoteBadgeText(bill),
    paperTint: mixHex(baseHex, '#FFFFFF', 0.65),
    stripeTint: mixHex(baseHex, '#18181B', 0.22),
    metalType,
  };
}
