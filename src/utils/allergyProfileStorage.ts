import { getSavedAllergyCards } from './storage';

const ALLERGY_IDS_KEY = 'travel_saved_allergy_profile_v1';
const EVENT_NAME = 'travel-allergy-profile-changed';

export type CanonicalAllergyTag =
  | 'gluten'
  | 'peanuts'
  | 'shellfish'
  | 'lactose'
  | 'soy'
  | 'egg'
  | 'sesame'
  | 'vegan'
  | 'vegetarian'
  | 'halal';

export interface ActiveAllergySummary {
  tags: CanonicalAllergyTag[];
  labels: string[];
  cardCount: number;
}

const KEYWORD_TO_TAG: { tag: CanonicalAllergyTag; label: string; regex: RegExp }[] = [
  { tag: 'gluten', label: 'Sin gluten / Celíaco', regex: /gluten|cel[ií]ac|trigo|b[aá]nh m[iì]|harina/i },
  { tag: 'peanuts', label: 'Sin cacahuetes / Frutos secos', regex: /cacahuete|man[ií]|frutos secos|nuez|nueces|anacardo|almendra|avellana|pistacho/i },
  { tag: 'shellfish', label: 'Sin marisco / Pescado', regex: /marisco|gamba|langostino|camar[oó]n|calamar|cangrejo|crust[aá]ceo|molusco|pescado|ostra|almeja|mejill[oó]n/i },
  { tag: 'lactose', label: 'Sin lactosa / Lácteos', regex: /lactosa|leche|queso|mantequilla|nata|l[aá]cteo/i },
  { tag: 'soy', label: 'Sin soja', regex: /\bsoja\b|tofu|x[iì] d[aầ]u/i },
  { tag: 'egg', label: 'Sin huevo', regex: /\bhuevo/i },
  { tag: 'sesame', label: 'Sin sésamo', regex: /s[eé]samo|ajonjol[ií]/i },
  { tag: 'vegan', label: 'Vegano', regex: /vegan|thu[aầ]n chay/i },
  { tag: 'vegetarian', label: 'Vegetariano', regex: /vegetarian|[aă]n chay/i },
  { tag: 'halal', label: 'Halal / Sin cerdo', regex: /halal|sin cerdo|carne de cerdo/i },
];

export function extractAllergyTagsFromStrings(items: string[]): CanonicalAllergyTag[] {
  const joined = items.join(' ');
  const tags = new Set<CanonicalAllergyTag>();
  for (const rule of KEYWORD_TO_TAG) {
    if (rule.regex.test(joined)) {
      tags.add(rule.tag);
    }
  }
  return Array.from(tags);
}

export function getAllergyTagLabel(tag: CanonicalAllergyTag): string {
  return KEYWORD_TO_TAG.find((r) => r.tag === tag)?.label || tag;
}

export function getSavedAllergyTagIds(): CanonicalAllergyTag[] {
  try {
    const raw = localStorage.getItem(ALLERGY_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = new Set(KEYWORD_TO_TAG.map((r) => r.tag));
        return parsed.filter((id): id is CanonicalAllergyTag => typeof id === 'string' && valid.has(id as CanonicalAllergyTag));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveAllergyTagIds(tags: string[]): CanonicalAllergyTag[] {
  const valid = new Set(KEYWORD_TO_TAG.map((r) => r.tag));
  const clean = Array.from(
    new Set(tags.filter((id): id is CanonicalAllergyTag => typeof id === 'string' && valid.has(id as CanonicalAllergyTag)))
  ).slice(0, 30);
  try {
    localStorage.setItem(ALLERGY_IDS_KEY, JSON.stringify(clean));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { tags: clean } }));
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function notifyAllergyProfileChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  }
}

/**
 * Merges saved Allergy Cards (from Traductor > Alergias) and explicit restored allergy tags
 * so Comer can surface tailored alerts automatically without re-typing.
 */
export function getActiveAllergySummary(countryCode?: string): ActiveAllergySummary {
  const cards = getSavedAllergyCards(countryCode);
  const cardConditions: string[] = [];
  for (const card of cards) {
    if (Array.isArray(card.conditions)) {
      cardConditions.push(...card.conditions);
    }
    if (card.title) {
      cardConditions.push(card.title);
    }
  }
  const fromCards = extractAllergyTagsFromStrings(cardConditions);
  const explicitTags = getSavedAllergyTagIds();
  const merged = Array.from(new Set<CanonicalAllergyTag>([...fromCards, ...explicitTags]));
  return {
    tags: merged,
    labels: merged.map(getAllergyTagLabel),
    cardCount: cards.length,
  };
}

export function subscribeAllergyProfile(
  countryCode: string | undefined,
  cb: (summary: ActiveAllergySummary) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(getActiveAllergySummary(countryCode));
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}
