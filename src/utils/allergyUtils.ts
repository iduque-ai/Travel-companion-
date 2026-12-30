import { AllergyCardData, AllergySeverity } from '../types';
import { CountryProfile } from '../data/countries';

export interface SeverityMeta {
  id: AllergySeverity;
  label: string;
  shortLabel: string;
  description: string;
  toneClass: string;
  bannerBg: string;
  borderAccent: string;
}

export const SEVERITY_OPTIONS: SeverityMeta[] = [
  {
    id: 'severe',
    label: 'Alergia grave (Anafilaxia)',
    shortLabel: 'Alergia grave',
    description: 'Riesgo médico severo. Cero trazas, cero aceite compartido y aviso de emergencias.',
    toneClass: 'text-[#C2272D] dark:text-[#FCA5A5]',
    bannerBg: 'bg-[#FDF2F2] dark:bg-[#2A1417]',
    borderAccent: 'border-[#C2272D]',
  },
  {
    id: 'intolerance',
    label: 'Intolerancia / Celiaquía',
    shortLabel: 'Intolerancia',
    description: 'Evitar estrictamente el ingrediente, salsas ocultas y contaminación cruzada.',
    toneClass: 'text-[#B45309] dark:text-[#FCD34D]',
    bannerBg: 'bg-[#FFFBEB] dark:bg-[#281F0E]',
    borderAccent: 'border-[#D97706]',
  },
  {
    id: 'diet',
    label: 'Dieta / Preferencia',
    shortLabel: 'Dieta',
    description: 'Tono amable y respetuoso para dietas vegetariana, vegana, Halal o sin picante.',
    toneClass: 'text-[#15803D] dark:text-[#4ADE80]',
    bannerBg: 'bg-[#F0FDF4] dark:bg-[#14291E]',
    borderAccent: 'border-[#16A34A]',
  },
];

export function getSeverityMeta(severity?: AllergySeverity): SeverityMeta {
  return SEVERITY_OPTIONS.find((s) => s.id === severity) || SEVERITY_OPTIONS[0];
}

export interface QuickAllergyTemplate {
  id: string;
  emoji: string;
  personName: string;
  label: string;
  subtitle: string;
  conditions: string[];
  severity: AllergySeverity;
  crossContamination: boolean;
  carriesEpiPen: boolean;
}

export const QUICK_ALLERGY_TEMPLATES: QuickAllergyTemplate[] = [
  {
    id: 'tpl-nuts',
    emoji: '🥜',
    personName: 'Frutos Secos',
    label: 'Frutos secos y cacahuetes',
    subtitle: 'Alergia grave · sin trazas ni aceites',
    conditions: ['Cacahuetes y frutos secos'],
    severity: 'severe',
    crossContamination: true,
    carriesEpiPen: true,
  },
  {
    id: 'tpl-celiac',
    emoji: '🌾',
    personName: 'Celíaco / Sin Gluten',
    label: 'Gluten y trigo (Celíaco)',
    subtitle: 'Intolerancia · salsas y rebozados',
    conditions: ['Gluten / Trigo / Celíaco'],
    severity: 'intolerance',
    crossContamination: true,
    carriesEpiPen: false,
  },
  {
    id: 'tpl-seafood',
    emoji: '🦐',
    personName: 'Sin Marisco',
    label: 'Marisco, gambas y calamar',
    subtitle: 'Alergia grave · sin caldos de marisco',
    conditions: ['Marisco, gambas y calamar'],
    severity: 'severe',
    crossContamination: true,
    carriesEpiPen: false,
  },
  {
    id: 'tpl-lactose',
    emoji: '🥛',
    personName: 'Sin Lactosa',
    label: 'Lactosa y lácteos',
    subtitle: 'Intolerancia · leche, queso y nata',
    conditions: ['Lactosa y leche de vaca'],
    severity: 'intolerance',
    crossContamination: false,
    carriesEpiPen: false,
  },
  {
    id: 'tpl-egg',
    emoji: '🥚',
    personName: 'Sin Huevo',
    label: 'Huevo y derivados',
    subtitle: 'Alergia · salsas, rebozados y fideos',
    conditions: ['Huevo (gallina, pato, codorniz)'],
    severity: 'severe',
    crossContamination: true,
    carriesEpiPen: false,
  },
  {
    id: 'tpl-vegan',
    emoji: '🌱',
    personName: 'Vegetariano / Vegano',
    label: 'Dieta vegetariana',
    subtitle: 'Dieta · sin carne, pescado ni caldos',
    conditions: ['Vegetariano'],
    severity: 'diet',
    crossContamination: false,
    carriesEpiPen: false,
  },
];

export function normalizeSearchText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface SearchablePresetLike {
  id: string;
  emoji: string;
  labelEs: string;
  labelVi: string;
  forbiddenEs: string[];
  category: string;
}

export function dedupePresetsByCanonicalName<T extends SearchablePresetLike>(
  presets: T[],
  labelTransform: (label: string) => string
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of presets) {
    const key = normalizeSearchText(labelTransform(item.labelEs));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function filterAllergenPresets<T extends SearchablePresetLike>(
  presets: T[],
  query: string,
  category: string,
  labelTransform: (label: string) => string
): T[] {
  const normalizedQuery = normalizeSearchText(query);
  const base =
    category === 'todos'
      ? dedupePresetsByCanonicalName(presets, labelTransform)
      : presets.filter((p) => p.category === category);

  if (!normalizedQuery) return base;

  return dedupePresetsByCanonicalName(
    presets.filter((p) => {
      const haystacks = [
        labelTransform(p.labelEs),
        p.labelEs,
        p.labelVi,
        ...(p.forbiddenEs || []),
      ];
      return haystacks.some((h) => normalizeSearchText(h).includes(normalizedQuery));
    }),
    labelTransform
  );
}

const EMOJI_RULES: Array<{ pattern: RegExp; emoji: string }> = [
  { pattern: /cacahuete|man[ií]|anacardo|pistacho|fruto.*seco/i, emoji: '🥜' },
  { pattern: /nuez|nueces|almendra|avellana/i, emoji: '🌰' },
  { pattern: /marisco|gamba|langostino|camar[oó]n/i, emoji: '🦐' },
  { pattern: /calamar|sepia|pulpo/i, emoji: '🦑' },
  { pattern: /cangrejo/i, emoji: '🦀' },
  { pattern: /almeja|mejill[oó]n|ostra|molusco/i, emoji: '🦪' },
  { pattern: /pescado|at[uú]n|salm[oó]n|dashi|nước mắm/i, emoji: '🐟' },
  { pattern: /gluten|trigo|cel[ií]ac|avena|cebada|centeno|pan\b/i, emoji: '🌾' },
  { pattern: /lactosa|leche|l[aá]cteo|nata|yogur/i, emoji: '🥛' },
  { pattern: /queso/i, emoji: '🧀' },
  { pattern: /mantequilla/i, emoji: '🧈' },
  { pattern: /huevo/i, emoji: '🥚' },
  { pattern: /soja|tofu/i, emoji: '🫘' },
  { pattern: /s[eé]samo|ajonjol[ií]/i, emoji: '🌱' },
  { pattern: /picante|chile|guindilla/i, emoji: '🌶️' },
  { pattern: /ajo/i, emoji: '🧄' },
  { pattern: /cebolla/i, emoji: '🧅' },
  { pattern: /cerdo|ternera|cordero|carne/i, emoji: '🥩' },
  { pattern: /pollo|ave/i, emoji: '🍗' },
  { pattern: /vegan|vegetar/i, emoji: '🥗' },
  { pattern: /halal/i, emoji: '🕌' },
  { pattern: /msg|glutamato/i, emoji: '🧂' },
  { pattern: /apio/i, emoji: '🥬' },
  { pattern: /mostaza/i, emoji: '🟡' },
  { pattern: /tomate/i, emoji: '🍅' },
  { pattern: /seta|champi/i, emoji: '🍄' },
  { pattern: /kiwi/i, emoji: '🥝' },
  { pattern: /fresa/i, emoji: '🍓' },
];

export function getAllergenEmoji(condition: string): string {
  for (const rule of EMOJI_RULES) {
    if (rule.pattern.test(condition)) return rule.emoji;
  }
  return '⚠️';
}

export interface WaiterConfirmationPhrases {
  questionLocal: string;
  questionEs: string;
  yesLocal: string;
  noLocal: string;
}

const WAITER_PHRASES_BY_LANG: Record<string, WaiterConfirmationPhrases> = {
  ja: {
    questionLocal: 'この料理は安全に食べられますか？',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'はい・安全 (SÍ)',
    noLocal: 'いいえ・危険 (NO)',
  },
  th: {
    questionLocal: 'อาหารจานนี้ปลอดภัยสำหรับฉันไหมครับ/คะ?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'ใช่ ปลอดภัย (SÍ)',
    noLocal: 'ไม่ ปลอดภัย (NO)',
  },
  vi: {
    questionLocal: 'Món này có an toàn cho tôi không?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'CÓ · An toàn (SÍ)',
    noLocal: 'KHÔNG · Nguy hiểm (NO)',
  },
  ko: {
    questionLocal: '이 음식은 제가 먹어도 안전한가요?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: '네 · 안전해요 (SÍ)',
    noLocal: '아니요 · 안 돼요 (NO)',
  },
  it: {
    questionLocal: 'Questo piatto è sicuro per me?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'SÌ · Sicuro',
    noLocal: 'NO · Contiene allergeni',
  },
  fr: {
    questionLocal: 'Ce plat est-il sans danger pour moi ?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'OUI · Sans danger',
    noLocal: 'NON · Contient allergènes',
  },
  de: {
    questionLocal: 'Ist dieses Gericht für mich sicher?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'JA · Sicher',
    noLocal: 'NEIN · Nicht sicher',
  },
  pt: {
    questionLocal: 'Este prato é seguro para mim?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'SIM · Seguro',
    noLocal: 'NÃO · Contém alérgenos',
  },
  el: {
    questionLocal: 'Είναι αυτό το πιάτο ασφαλές για μένα;',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'ΝΑΙ · Ασφαλές (SÍ)',
    noLocal: 'ΟΧΙ · Όχι ασφαλές (NO)',
  },
  tr: {
    questionLocal: 'Bu yemek benim için güvenli mi?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'EVET · Güvenli (SÍ)',
    noLocal: 'HAYIR · Güvenli değil (NO)',
  },
  id: {
    questionLocal: 'Apakah makanan ini aman untuk saya?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'YA · Aman (SÍ)',
    noLocal: 'TIDAK · Berbahaya (NO)',
  },
  ar: {
    questionLocal: 'هل هذا الطبق آمن لي؟',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'نعم · آمن (SÍ)',
    noLocal: 'لا · غير آمن (NO)',
  },
  zh: {
    questionLocal: '这道菜对我来说安全吗？',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: '是 · 安全 (SÍ)',
    noLocal: '否 · 含过敏原 (NO)',
  },
  es: {
    questionLocal: '¿Este plato es completamente seguro para mí?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'SÍ · Es seguro',
    noLocal: 'NO · Contiene alérgenos',
  },
  en: {
    questionLocal: 'Is this dish completely safe for me?',
    questionEs: '¿Este plato es seguro para mí?',
    yesLocal: 'YES · Safe',
    noLocal: 'NO · Not safe',
  },
};

export function getWaiterConfirmationPhrases(langCode?: string): WaiterConfirmationPhrases {
  const short = (langCode || 'en').toLowerCase().split(/[-_]/)[0];
  return WAITER_PHRASES_BY_LANG[short] || WAITER_PHRASES_BY_LANG.en;
}

export function getCountryHiddenTraps(countryCode: string, conditions: string[]): string[] {
  const code = (countryCode || '').toUpperCase();
  const joined = normalizeSearchText(conditions.join(' '));
  const traps: string[] = [];

  const hasGluten = /gluten|trigo|celiac|pan\b|soja/.test(joined);
  const hasSeafoodOrFish = /marisco|pescado|gamba|calamar|cangrejo|almeja|vegetar|vegan/.test(joined);
  const hasNuts = /cacahuete|mani|frutos|nuez|nueces|anacardo|almendra|sesamo/.test(joined);
  const hasDairy = /lactosa|leche|queso|mantequilla|nata|vegan/.test(joined);
  const hasEgg = /huevo|vegan/.test(joined);
  const hasPork = /cerdo|halal|vegetar|vegan/.test(joined);

  if (code === 'JP') {
    if (hasSeafoodOrFish) traps.push('El caldo «dashi» (en sopa de miso, ramen, udon, tamagoyaki y salsas) suele hacerse con bonito seco (katsuobushi).');
    if (hasGluten) traps.push('La salsa de soja japonesa (shoyu), el teriyaki y el vinagre sazonado del sushi suelen contener trigo.');
    if (hasNuts) traps.push('El aceite de sésamo (goma-abura) y el aderezo gomadare aparecen con frecuencia en ramen y ensaladas.');
    if (hasEgg) traps.push('El rebozado de tempura, la mayonesa Kewpie y muchos fideos ramen llevan huevo.');
  } else if (code === 'TH') {
    if (hasNuts) traps.push('El Pad Thai, las ensaladas Som Tam y los pinchos satay suelen llevar cacahuete picado o aceite de cacahuete.');
    if (hasSeafoodOrFish) traps.push('Casi todos los curris tailandeses llevan pasta de gamba (kapi) y la mayoría de salteados usan salsa de pescado (nam pla).');
    if (hasGluten) traps.push('La salsa de ostras y muchas salsas de soja tailandesas contienen harina de trigo.');
  } else if (code === 'VN') {
    if (hasSeafoodOrFish) traps.push('La salsa de pescado (nước mắm) y la pasta de gamba (mắm tôm) son base habitual incluso en platos de carne o verduras.');
    if (hasNuts) traps.push('El cacahuete tostado picado (đậu phộng) se añade por defecto como topping en Bún Chả, Bún Bò Nam Bộ y ensaladas.');
    if (hasDairy) traps.push('El café vietnamita (Cà phê sữa đá) lleva leche condensada dulce (sữa đặc) salvo que pidas «Cà phê đen».');
  } else if (code === 'IT') {
    if (hasNuts) traps.push('El pesto genovés tradicional lleva piñones (y a veces anacardos) y muchos postres llevan almendra o avellana.');
    if (hasGluten) traps.push('Pregunta por «senza glutine (AIC)»: Italia tiene excelente cultura celíaca, pero la pasta fresca y el pan rallado son omnipresentes.');
    if (hasDairy) traps.push('Muchas salsas, risottos y pastas se terminan con mantequilla o Parmigiano Reggiano rallado.');
  } else if (code === 'FR') {
    if (hasDairy) traps.push('La mantequilla (beurre) y la nata (crème fraîche) son la base de casi todas las salsas, purés y bollería francesa.');
    if (hasNuts) traps.push('La pastelería francesa usa habitualmente harina de almendra (frangipane, macarons) y aceite de nuez en ensaladas.');
    if (hasGluten) traps.push('El roux (harina de trigo + mantequilla) se utiliza para espesar muchas sopas y salsas clásicas.');
  } else if (code === 'KR') {
    if (hasSeafoodOrFish) traps.push('El kimchi tradicional y muchos guisos (jjigae) llevan pasta de gamba salada (saeujeot) o caldo de anchoa.');
    if (hasNuts) traps.push('El aceite y las semillas de sésamo (chamgireum) se usan en casi todos los banchan (acompañamientos).');
    if (hasGluten) traps.push('El gochujang (pasta de chile) y la salsa de soja coreana suelen contener trigo o cebada.');
  } else if (code === 'ID') {
    if (hasNuts) traps.push('La salsa de cacahuete (bumbu kacang) es ingrediente principal en Gado-Gado, Satay y muchos platos callejeros.');
    if (hasSeafoodOrFish) traps.push('El sambal tradicional suele incluir pasta de gamba fermentada (terasi).');
  } else if (code === 'TR' || code === 'GR' || code === 'MA') {
    if (hasNuts) traps.push('Postres como el baklava, pastela o couscous dulce llevan pistacho, nuez o almendra; el tahini es pasta de sésamo.');
    if (hasDairy) traps.push('El yogur y quesos como el feta o el labneh acompañan habitualmente entrantes y salsas.');
  } else if (code === 'MX') {
    if (hasNuts) traps.push('El mole poblano y algunas salsas macha contienen cacahuete, almendra o ajonjolí (sésamo).');
    if (hasPork) traps.push('Los frijoles refritos y tamales tradicionales pueden cocinarse con manteca de cerdo.');
  }

  if (traps.length === 0) {
    if (hasGluten) traps.push('Revisa salsas espesadas, rebozados, caldos preparados y salsa de soja, donde el trigo suele estar oculto.');
    if (hasNuts) traps.push('Pregunta siempre por aceites de cocina, aderezos de ensalada, pestos y toppings crujientes.');
    if (hasSeafoodOrFish) traps.push('Comprueba si los caldos, sopas o salsas de salteado usan base de pescado o marisco.');
    if (hasDairy) traps.push('Verifica si los salteados, salsas o bebidas locales llevan mantequilla, nata o leche condensada.');
    if (hasPork) traps.push('Confirma que los caldos y frituras no utilicen manteca ni huesos de cerdo.');
  }

  return traps.slice(0, 3);
}

export function buildEnglishBackupCard(
  conditions: string[],
  severity: AllergySeverity,
  crossContamination: boolean,
  carriesEpiPen: boolean,
  ambulance: string
): string {
  const list = conditions.length > 0 ? conditions : ['Peanuts & tree nuts'];
  const header =
    severity === 'severe'
      ? 'MEDICAL ALERT — SEVERE FOOD ALLERGY'
      : severity === 'intolerance'
      ? 'FOOD INTOLERANCE / CELIAC NOTICE'
      : 'DIETARY PREFERENCE REQUEST';

  const intro =
    severity === 'severe'
      ? 'I have a life-threatening food allergy and CANNOT eat:'
      : severity === 'intolerance'
      ? 'I have a medical food intolerance and CANNOT eat:'
      : 'For dietary reasons, I do NOT eat:';

  const rules: string[] = [
    '1. Please DO NOT include these ingredients in my food.',
  ];
  if (crossContamination) {
    rules.push('2. Please DO NOT reuse frying oil, pans, or utensils that touched these ingredients.');
  }
  rules.push(
    `${rules.length + 1}. Please check sauces, broths, and seasonings for hidden traces.`
  );
  if (carriesEpiPen && severity === 'severe') {
    rules.push(`EMERGENCY: I carry an adrenaline auto-injector (EpiPen). If I have a reaction, call ${ambulance} immediately.`);
  } else if (severity === 'severe') {
    rules.push(`EMERGENCY: Severe reaction risk. Call ${ambulance} immediately if needed.`);
  }

  return `${header}\n${intro}\n\n${list.map((c) => `⛔ ${c}`).join('\n')}\n\n${rules.join('\n')}\n\nThank you very much for helping me eat safely!`;
}

export function unwrapAllergyApiResponse(payload: any): Partial<AllergyCardData> | null {
  if (!payload || typeof payload !== 'object') return null;
  const candidate = payload.card && typeof payload.card === 'object' ? payload.card : payload;
  if (!candidate.vietnameseLarge || typeof candidate.vietnameseLarge !== 'string') {
    return null;
  }
  return {
    title: typeof candidate.title === 'string' ? candidate.title : undefined,
    vietnameseLarge: candidate.vietnameseLarge,
    phonetic: typeof candidate.phonetic === 'string' ? candidate.phonetic : undefined,
    allowedFoods: Array.isArray(candidate.allowedFoods) ? candidate.allowedFoods : undefined,
    forbiddenIngredients: Array.isArray(candidate.forbiddenIngredients)
      ? candidate.forbiddenIngredients
      : undefined,
    emergencyNote: typeof candidate.emergencyNote === 'string' ? candidate.emergencyNote : undefined,
    hiddenTraps: Array.isArray(candidate.hiddenTraps) ? candidate.hiddenTraps : undefined,
    englishBackup: typeof candidate.englishBackup === 'string' ? candidate.englishBackup : undefined,
    waiterQuestionLocal:
      typeof candidate.waiterQuestionLocal === 'string' ? candidate.waiterQuestionLocal : undefined,
    waiterYesLocal: typeof candidate.waiterYesLocal === 'string' ? candidate.waiterYesLocal : undefined,
    waiterNoLocal: typeof candidate.waiterNoLocal === 'string' ? candidate.waiterNoLocal : undefined,
  };
}

export function isCardTranslatedForCountry(card: AllergyCardData, country: CountryProfile): boolean {
  if (!card) return false;
  const targetLang = (country.language.code || '').toLowerCase();
  if (card.countryCode && card.countryCode.toUpperCase() === country.code.toUpperCase()) {
    return true;
  }
  if (card.languageCode && card.languageCode.toLowerCase() === targetLang) {
    return true;
  }
  if (country.isVietnamLegacy && !card.countryCode) {
    return true;
  }
  return false;
}

export function renderAllergyCardToPngDataUrl(
  card: AllergyCardData,
  country: CountryProfile
): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const width = 1080;
  const height = 1480;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const severity = card.severity || 'severe';
  const accent =
    severity === 'severe' ? '#E5484D' : severity === 'intolerance' ? '#B45309' : '#15803D';
  const lightTint =
    severity === 'severe' ? '#FFF1F2' : severity === 'intolerance' ? '#FFFBEB' : '#F0FDF4';

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Outer medical frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 18;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Header band
  ctx.fillStyle = accent;
  ctx.fillRect(24, 24, width - 48, 150);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(
    severity === 'severe'
      ? `AVISO MÉDICO DE ALERGIA · ${country.nameEs.toUpperCase()}`
      : severity === 'intolerance'
      ? `INTOLERANCIA ALIMENTARIA · ${country.nameEs.toUpperCase()}`
      : `PREFERENCIA DIETÉTICA · ${country.nameEs.toUpperCase()}`,
    64,
    92
  );
  ctx.font = '500 24px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(
    `${card.personName || 'Viajero'}  ·  ${country.language.nameEs}  ·  Emergencias: ${country.emergency.ambulance}`,
    64,
    138
  );

  // Helper to wrap text cleanly
  const drawWrapped = (
    text: string,
    x: number,
    startY: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number
  ): number => {
    const paragraphs = text.split('\n');
    let y = startY;
    let linesUsed = 0;
    for (const para of paragraphs) {
      if (linesUsed >= maxLines) break;
      if (!para.trim()) {
        y += lineHeight * 0.55;
        continue;
      }
      const words = para.split(/\s+/);
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width > maxWidth && line) {
          ctx.fillText(line, x, y);
          y += lineHeight;
          linesUsed++;
          line = word;
          if (linesUsed >= maxLines) break;
        } else {
          line = candidate;
        }
      }
      if (line && linesUsed < maxLines) {
        ctx.fillText(line, x, y);
        y += lineHeight;
        linesUsed++;
      }
    }
    return y;
  };

  // Main Local Warning Box
  ctx.fillStyle = lightTint;
  ctx.fillRect(58, 206, width - 116, 680);
  ctx.fillStyle = '#18181B';
  ctx.font = 'bold 34px sans-serif';
  drawWrapped(card.vietnameseLarge || '', 88, 268, width - 176, 48, 13);

  // Forbidden items list
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('INGREDIENTES PROHIBIDOS:', 64, 944);

  const forbidden = (card.forbiddenIngredients || card.conditions || []).slice(0, 8);
  let fx = 64;
  let fy = 970;
  ctx.font = 'bold 26px sans-serif';
  for (const item of forbidden) {
    const label = `⛔ ${item}`;
    const boxW = Math.min(ctx.measureText(label).width + 38, width - 128);
    if (fx + boxW > width - 64) {
      fx = 64;
      fy += 64;
    }
    if (fy > 1170) break;
    ctx.fillStyle = accent;
    ctx.fillRect(fx, fy, boxW, 50);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, fx + 18, fy + 34);
    fx += boxW + 14;
  }

  // Emergency footer
  ctx.fillStyle = '#F3F3F5';
  ctx.fillRect(58, 1250, width - 116, 165);
  ctx.fillStyle = '#18181B';
  ctx.font = 'bold 24px sans-serif';
  drawWrapped(
    card.emergencyNote || `Emergencias médicas (${country.nameEs}): ${country.emergency.ambulance}`,
    84,
    1300,
    width - 168,
    36,
    3
  );

  return canvas.toDataURL('image/png');
}
