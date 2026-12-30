import { CountryProfile } from '../data/countries';
import { CurrencyCode, PhraseItem } from '../types';
import { getCountryHiddenTraps } from './allergyUtils';

export type MealMoment = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export type SpainCallStatus = 'good' | 'caution' | 'sleeping';
export type TapWaterStatus = 'safe' | 'caution' | 'avoid';
export type AdapterRequirement = 'no' | 'recommended' | 'yes';

export interface DestinationTimeContext {
  destHour: number;
  destTimeFormatted: string;
  spainHour: number;
  spainTimeFormatted: string;
  diffHours: number;
  diffLabel: string;
  spainCallStatus: SpainCallStatus;
  spainCallLabel: string;
  mealMoment: MealMoment;
  mealLabel: string;
  mealSuggestion: string;
  mealQuickQuery: string;
  greetingMoment: 'morning' | 'afternoon' | 'evening';
  greetingLabelEs: string;
}

export interface CountrySurvivalGuide {
  tapWater: {
    status: TapWaterStatus;
    headline: string;
    detail: string;
  };
  payment: {
    headline: string;
    detail: string;
  };
  transport: {
    headline: string;
    detail: string;
  };
  plugFromSpain: {
    requirement: AdapterRequirement;
    headline: string;
    detail: string;
  };
}

export interface CurrencyPaymentInsight {
  zeroTrapWarning: string | null;
  dccCardTip: string | null;
}

export interface TimeGreetingPhrase {
  spanish: string;
  local: string;
  phonetic: string;
  momentLabel: string;
}

function getZonedDateParts(date: Date, timeZone: string): { hour: number; minute: number; dayOfYearKey: number } {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const year = getNum('year');
    const month = getNum('month');
    const day = getNum('day');
    let hour = getNum('hour');
    if (hour === 24) hour = 0;
    const minute = getNum('minute');
    const utcMidnight = Date.UTC(year, month - 1, day);
    return { hour, minute, dayOfYearKey: Math.floor(utcMidnight / 86400000) };
  } catch {
    return {
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      dayOfYearKey: Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000),
    };
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getDestinationTimeContext(
  destTimeZone: string,
  now: Date = new Date()
): DestinationTimeContext {
  const dest = getZonedDateParts(now, destTimeZone);
  const spain = getZonedDateParts(now, 'Europe/Madrid');

  const destMinutesAbs = dest.dayOfYearKey * 1440 + dest.hour * 60 + dest.minute;
  const spainMinutesAbs = spain.dayOfYearKey * 1440 + spain.hour * 60 + spain.minute;
  const diffHoursRaw = (destMinutesAbs - spainMinutesAbs) / 60;
  const diffHours = Math.round(diffHoursRaw * 2) / 2;

  const formatDiff = (h: number): string => {
    if (h === 0) return 'Misma hora que España';
    const sign = h > 0 ? '+' : '';
    const absStr = Number.isInteger(h) ? String(h) : h.toFixed(1).replace('.', ',');
    return `${sign}${absStr} h respecto a España`;
  };

  let spainCallStatus: SpainCallStatus;
  let spainCallLabel: string;
  if (spain.hour >= 9 && spain.hour < 22) {
    spainCallStatus = 'good';
    spainCallLabel = 'Buena hora para llamar';
  } else if (spain.hour === 8 || spain.hour === 22) {
    spainCallStatus = 'caution';
    spainCallLabel = spain.hour === 8 ? 'Temprano en casa' : 'Algo tarde en casa';
  } else {
    spainCallStatus = 'sleeping';
    spainCallLabel = 'De madrugada en España';
  }

  let mealMoment: MealMoment;
  let mealLabel: string;
  let mealSuggestion: string;
  let mealQuickQuery: string;
  if (dest.hour >= 5 && dest.hour < 11) {
    mealMoment = 'breakfast';
    mealLabel = 'Hora de desayuno';
    mealSuggestion = 'Cafés y desayunos locales';
    mealQuickQuery = 'café';
  } else if (dest.hour >= 11 && dest.hour < 16) {
    mealMoment = 'lunch';
    mealLabel = 'Hora de almuerzo';
    mealSuggestion = 'Comida local y menús de mediodía';
    mealQuickQuery = 'almuerzo';
  } else if (dest.hour >= 16 && dest.hour < 19) {
    mealMoment = 'snack';
    mealLabel = 'Tarde y merienda';
    mealSuggestion = 'Cafeterías, té o street food';
    mealQuickQuery = 'café';
  } else {
    mealMoment = 'dinner';
    mealLabel = 'Hora de cena';
    mealSuggestion = 'Cenas locales e izakayas / bares';
    mealQuickQuery = 'cena';
  }

  let greetingMoment: 'morning' | 'afternoon' | 'evening';
  let greetingLabelEs: string;
  if (dest.hour >= 5 && dest.hour < 12) {
    greetingMoment = 'morning';
    greetingLabelEs = 'Buenos días';
  } else if (dest.hour >= 12 && dest.hour < 19) {
    greetingMoment = 'afternoon';
    greetingLabelEs = 'Buenas tardes';
  } else {
    greetingMoment = 'evening';
    greetingLabelEs = 'Buenas noches';
  }

  return {
    destHour: dest.hour,
    destTimeFormatted: `${pad2(dest.hour)}:${pad2(dest.minute)}`,
    spainHour: spain.hour,
    spainTimeFormatted: `${pad2(spain.hour)}:${pad2(spain.minute)}`,
    diffHours,
    diffLabel: formatDiff(diffHours),
    spainCallStatus,
    spainCallLabel,
    mealMoment,
    mealLabel,
    mealSuggestion,
    mealQuickQuery,
    greetingMoment,
    greetingLabelEs,
  };
}

const TAP_WATER_SAFE = new Set([
  'JP', 'KR', 'SG', 'CH', 'NO', 'SE', 'IS', 'DE', 'AT', 'NL', 'FR', 'IT',
  'ES', 'PT', 'GB', 'IE', 'US', 'CA', 'AU', 'NZ', 'HR', 'CZ', 'PL', 'GR', 'CL',
]);
const TAP_WATER_CAUTION = new Set(['TW', 'MY', 'AE', 'ZA', 'CR', 'AR']);

const ADAPTER_YES_US = new Set(['JP', 'US', 'CA', 'MX', 'CR', 'TW', 'PH']);
const ADAPTER_YES_UK = new Set(['GB', 'IE', 'SG', 'MY', 'AE']);
const ADAPTER_YES_AU = new Set(['AU', 'NZ', 'CN', 'AR']);
const ADAPTER_YES_SPECIAL = new Set(['ZA', 'IN']);
const ADAPTER_RECOMMENDED = new Set(['VN', 'TH', 'PE', 'CO', 'BR', 'CH', 'CL']);

const TRANSPORT_OVERRIDES: Record<string, { headline: string; detail: string }> = {
  JP: { headline: 'Suica / Pasmo + GO', detail: 'Añade Suica a tu móvil para metro, tren y konbini' },
  KR: { headline: 'T-money + Kakao T', detail: 'Tarjeta recargable de metro y taxis con Kakao T' },
  VN: { headline: 'Grab', detail: 'Tarifa cerrada antes de subir; evita taxis sin taxímetro' },
  TH: { headline: 'Grab / Bolt + BTS', detail: 'Usa Grab o Bolt en ciudad y tren elevado en Bangkok' },
  ID: { headline: 'Grab / Gojek', detail: 'Imprescindibles para moverte en moto o coche con precio fijo' },
  SG: { headline: 'Contactless MRT + Grab', detail: 'Pasa tu tarjeta directamente en los tornos del metro' },
  GB: { headline: 'Contactless / Oyster', detail: 'Toca con tu tarjeta o móvil al entrar y salir del metro' },
  MA: { headline: 'Petit taxi / InDrive', detail: 'Pide siempre taxímetro o acuerda el importe antes de subir' },
  CN: { headline: 'DiDi + Metro (Alipay)', detail: 'DiDi está integrado en Alipay en inglés sin SIM local' },
  US: { headline: 'Uber / Lyft + Metro', detail: 'Apps de VTC muy extendidas; contactless en metro de NY' },
};

const PAYMENT_OVERRIDES: Record<string, { headline: string; detail: string }> = {
  JP: { headline: 'Tarjeta + efectivo', detail: 'Lleva yenes encima para templos, ramen y puestos pequeños' },
  CN: { headline: 'Alipay / WeChat Pay', detail: 'Vincula tu tarjeta europea antes de volar; casi nadie usa efectivo' },
  VN: { headline: 'Efectivo prioritario', detail: 'Lleva billetes pequeños para mercados, cafés y comida callejera' },
  TH: { headline: 'Efectivo en calle', detail: 'Tarjeta en hoteles y centros; efectivo en mercados nocturnos' },
  MA: { headline: 'Efectivo prioritario', detail: 'Imprescindible llevar dírhams en zocos, taxis y restaurantes locales' },
  EG: { headline: 'Efectivo prioritario', detail: 'Lleva libras en billetes pequeños para entradas, agua y propinas' },
  ID: { headline: 'Efectivo y tarjeta', detail: 'Tarjeta en hoteles/cafés; efectivo en templos y mercados' },
  IN: { headline: 'Efectivo y tarjeta', detail: 'Lleva rupias en billetes pequeños para tuk-tuks y bazares' },
  DE: { headline: 'Tarjeta y efectivo', detail: 'Algunas panaderías y locales tradicionales aún prefieren efectivo' },
  SE: { headline: '100% tarjeta / móvil', detail: 'Muchos locales no aceptan efectivo; todo es contactless' },
  NO: { headline: '100% tarjeta / móvil', detail: 'Contactless aceptado en prácticamente cualquier pago' },
  IS: { headline: '100% tarjeta / móvil', detail: 'No hace falta cambiar efectivo; todo se paga con tarjeta' },
  GB: { headline: 'Contactless / móvil', detail: 'Tarjeta y Apple/Google Pay aceptados en casi todos lados' },
  KR: { headline: 'Tarjeta muy extendida', detail: 'Se acepta tarjeta casi en todo; lleva algo de efectivo para mercados' },
  US: { headline: 'Tarjeta + propina', detail: 'Contactless universal; recuerda reservar margen para propinas' },
};

export function getCountrySurvivalGuide(
  country: Pick<CountryProfile, 'code' | 'nameEs' | 'continent'> & {
    language: Pick<CountryProfile['language'], 'rideAppName'>;
  }
): CountrySurvivalGuide {
  const code = country.code.toUpperCase();

  // 1. Tap water
  let tapWater: CountrySurvivalGuide['tapWater'];
  if (TAP_WATER_SAFE.has(code)) {
    tapWater = {
      status: 'safe',
      headline: 'Agua potable',
      detail: `Puedes beber del grifo en ${country.nameEs} sin problema`,
    };
  } else if (TAP_WATER_CAUTION.has(code)) {
    tapWater = {
      status: 'caution',
      headline: 'Mejor embotellada',
      detail: 'Segura para lavarse los dientes; para beber mejor filtrada o botella',
    };
  } else {
    tapWater = {
      status: 'avoid',
      headline: 'Solo embotellada',
      detail: 'Evita beber del grifo; pide botellas precintadas',
    };
  }

  // 2. Payment style
  const payment = PAYMENT_OVERRIDES[code] || (
    country.continent === 'Europa' || country.continent === 'Oceanía'
      ? { headline: 'Tarjeta habitual', detail: 'Contactless aceptado en la mayoría de comercios y restaurantes' }
      : { headline: 'Tarjeta y efectivo', detail: 'Lleva efectivo en billetes pequeños para mercados y transporte local' }
  );

  // 3. Transport
  const transport = TRANSPORT_OVERRIDES[code] || {
    headline: country.language.rideAppName || 'Transporte local',
    detail: `Usa ${country.language.rideAppName || 'apps oficiales'} o transporte público para tarifas claras`,
  };

  // 4. Plug from Spain (Type C/F, 230V)
  let plugFromSpain: CountrySurvivalGuide['plugFromSpain'];
  if (ADAPTER_YES_US.has(code)) {
    plugFromSpain = {
      requirement: 'yes',
      headline: 'Adaptador tipo A/B',
      detail: code === 'JP'
        ? 'Clavija plana (100V). Necesitas adaptador desde España'
        : 'Clavija plana americana. Necesitas adaptador desde España',
    };
  } else if (ADAPTER_YES_UK.has(code)) {
    plugFromSpain = {
      requirement: 'yes',
      headline: 'Adaptador tipo G',
      detail: 'Clavija británica de 3 patas. Necesitas adaptador desde España',
    };
  } else if (ADAPTER_YES_AU.has(code)) {
    plugFromSpain = {
      requirement: 'yes',
      headline: 'Adaptador tipo I',
      detail: 'Clavijas oblicuas. Necesitas adaptador desde España',
    };
  } else if (ADAPTER_YES_SPECIAL.has(code)) {
    plugFromSpain = {
      requirement: 'yes',
      headline: 'Adaptador universal',
      detail: 'Enchufe diferente al europeo. Lleva adaptador universal',
    };
  } else if (ADAPTER_RECOMMENDED.has(code)) {
    plugFromSpain = {
      requirement: 'recommended',
      headline: 'Mixto · Lleva adaptador',
      detail: code === 'CH'
        ? 'Sirve clavija plana C; el enchufe grueso español necesita adaptador'
        : 'En muchos sitios entra la clavija plana C, pero conviene adaptador universal',
    };
  } else {
    plugFromSpain = {
      requirement: 'no',
      headline: 'Compatible (España)',
      detail: 'Mismo enchufe europeo tipo C/F. No necesitas adaptador',
    };
  }

  return { tapWater, payment, transport, plugFromSpain };
}

const ZERO_TRAP_WARNINGS: Record<string, string> = {
  VN: 'Ojo con los ceros y colores: el billete de 20.000 ₫ (azul claro) y el de 500.000 ₫ (azul verdoso) valen 25 veces distinto.',
  ID: 'Cuidado con los ceros en rupias: 10.000 Rp ≈ 0,55 € y 100.000 Rp ≈ 5,50 €. Revisa siempre los tres últimos ceros.',
  KR: 'Fíjate bien en los ceros: 1.000 ₩ (azul) ≈ 0,65 € y 10.000 ₩ (verde) ≈ 6,50 €.',
  JP: 'Las monedas japonesas engañan: 100 ¥ (~0,60 €) y 500 ¥ (~3 €) equivalen a billetes pequeños.',
  CO: 'En pesos colombianos muchos precios omiten los miles: verifica si un cartel dice 25 (25.000 $) antes de pagar.',
  CL: 'Revisa los miles en pesos chilenos: 1.000 $ (verde) y 10.000 $ (azul) se usan a diario.',
};

export function getCurrencyPaymentInsight(
  country: Pick<CountryProfile, 'code' | 'nameEs'> & {
    currency: Pick<CountryProfile['currency'], 'code' | 'symbol'>;
  },
  homeCurrency: CurrencyCode
): CurrencyPaymentInsight {
  const code = country.code.toUpperCase();
  const zeroTrapWarning = ZERO_TRAP_WARNINGS[code] || null;
  const sameCurrency = country.currency.code.toUpperCase() === homeCurrency.toUpperCase();

  const dccCardTip = sameCurrency
    ? null
    : `En datáfonos y cajeros de ${country.nameEs}, elige siempre pagar en ${country.currency.code} (nunca en ${homeCurrency}) para evitar comisiones ocultas de cambio.`;

  return { zeroTrapWarning, dccCardTip };
}

const TIME_GREETINGS: Record<string, Record<'morning' | 'afternoon' | 'evening', { local: string; phonetic: string }>> = {
  JP: {
    morning: { local: 'おはようございます', phonetic: 'Ohayō gozaimasu' },
    afternoon: { local: 'こんにちは', phonetic: 'Konnichiwa' },
    evening: { local: 'こんばんは', phonetic: 'Konbanwa' },
  },
  VN: {
    morning: { local: 'Chào buổi sáng', phonetic: 'Chao buoi sang' },
    afternoon: { local: 'Xin chào', phonetic: 'Sin chao' },
    evening: { local: 'Chào buổi tối', phonetic: 'Chao buoi toi' },
  },
  TH: {
    morning: { local: 'สวัสดีตอนเช้า', phonetic: 'Sawasdee ton chao' },
    afternoon: { local: 'สวัสดีครับ / ค่ะ', phonetic: 'Sawasdee krap / ka' },
    evening: { local: 'สวัสดีตอนเย็น', phonetic: 'Sawasdee ton yen' },
  },
  KR: {
    morning: { local: '좋은 아침이에요', phonetic: 'Jo-eun achim-ieyo' },
    afternoon: { local: '안녕하세요', phonetic: 'Annyeong-haseyo' },
    evening: { local: '안녕하세요', phonetic: 'Annyeong-haseyo' },
  },
  IT: {
    morning: { local: 'Buongiorno', phonetic: 'Buon-yor-no' },
    afternoon: { local: 'Buon pomeriggio', phonetic: 'Buon po-me-ri-yo' },
    evening: { local: 'Buonasera', phonetic: 'Buo-na-se-ra' },
  },
  FR: {
    morning: { local: 'Bonjour', phonetic: 'Bon-yur' },
    afternoon: { local: 'Bonjour', phonetic: 'Bon-yur' },
    evening: { local: 'Bonsoir', phonetic: 'Bon-suar' },
  },
  MA: {
    morning: { local: 'صباح الخير', phonetic: 'Sabah el-jeir' },
    afternoon: { local: 'السلام عليكم', phonetic: 'Salam aleikum' },
    evening: { local: 'مساء الخير', phonetic: 'Masa el-jeir' },
  },
  TR: {
    morning: { local: 'Günaydın', phonetic: 'Gu-nai-din' },
    afternoon: { local: 'İyi günler', phonetic: 'I-yi gun-ler' },
    evening: { local: 'İyi akşamlar', phonetic: 'I-yi ak-sham-lar' },
  },
  DE: {
    morning: { local: 'Guten Morgen', phonetic: 'Gu-ten Mor-guen' },
    afternoon: { local: 'Guten Tag', phonetic: 'Gu-ten Tag' },
    evening: { local: 'Guten Abend', phonetic: 'Gu-ten A-bent' },
  },
  PT: {
    morning: { local: 'Bom dia', phonetic: 'Bon di-a' },
    afternoon: { local: 'Boa tarde', phonetic: 'Bo-a tar-de' },
    evening: { local: 'Boa noite', phonetic: 'Bo-a noi-te' },
  },
  CN: {
    morning: { local: '早上好', phonetic: 'Zǎo shàng hǎo' },
    afternoon: { local: '你好', phonetic: 'Nǐ hǎo' },
    evening: { local: '晚上好', phonetic: 'Wǎn shàng hǎo' },
  },
  ID: {
    morning: { local: 'Selamat pagi', phonetic: 'Se-la-mat pa-gui' },
    afternoon: { local: 'Selamat siang', phonetic: 'Se-la-mat si-ang' },
    evening: { local: 'Selamat malam', phonetic: 'Se-la-mat ma-lam' },
  },
};

export function getTimeGreetingForCountry(
  country: Pick<CountryProfile, 'code' | 'timeZone' | 'nameEs'> & {
    language: Pick<CountryProfile['language'], 'bcp47'>;
  },
  now: Date = new Date()
): TimeGreetingPhrase | null {
  const code = country.code.toUpperCase();
  const timeCtx = getDestinationTimeContext(country.timeZone, now);
  const langPrefix = (country.language.bcp47 || '').split('-')[0].toLowerCase();

  let entry = TIME_GREETINGS[code]?.[timeCtx.greetingMoment];
  if (!entry && langPrefix === 'en') {
    entry =
      timeCtx.greetingMoment === 'morning'
        ? { local: 'Good morning', phonetic: 'Gud mor-ning' }
        : timeCtx.greetingMoment === 'afternoon'
        ? { local: 'Good afternoon', phonetic: 'Gud af-ter-nun' }
        : { local: 'Good evening', phonetic: 'Gud iv-ning' };
  }
  if (!entry && langPrefix === 'es') {
    return null; // Already Spanish-speaking country
  }
  if (!entry) return null;

  return {
    spanish: timeCtx.greetingLabelEs,
    local: entry.local,
    phonetic: entry.phonetic,
    momentLabel: `Ahora en ${country.nameEs} (${timeCtx.destTimeFormatted})`,
  };
}

const COUNTRY_KEY_PHRASES: Record<string, PhraseItem[]> = {
  JP: [
    {
      id: 'smart-jp-card',
      category: 'compras',
      spanish: '¿Puedo pagar con tarjeta?',
      vietnamese: 'カードは使えますか？',
      phonetic: 'Kādo wa tsukaemasu ka?',
      toneTip: 'Muy útil en restaurantes tradicionales y puestos de ramen que solo aceptan efectivo.',
      priority: true,
    },
    {
      id: 'smart-jp-taxfree',
      category: 'compras',
      spanish: 'Tax-Free, por favor (tengo pasaporte)',
      vietnamese: '免税をお願いします',
      phonetic: 'Menzei o onegaishimasu',
      toneTip: 'Aplica desde 5.000 ¥ en tiendas adheridas mostrando el pasaporte físico.',
      priority: true,
    },
    {
      id: 'smart-jp-dashi',
      category: 'comida',
      spanish: 'Sin caldo de pescado (dashi), por favor',
      vietnamese: '出汁抜きでお願いします',
      phonetic: 'Dashi nuki de onegaishimasu',
      toneTip: 'Clave si eres vegano, vegetariano o alérgico al pescado.',
      priority: true,
    },
  ],
  VN: [
    {
      id: 'smart-vn-noice',
      category: 'comida',
      spanish: 'Sin hielo, por favor',
      vietnamese: 'Không đá nhé',
      phonetic: 'Jom da ñe',
      toneTip: 'Útil si prefieres evitar hielo en puestos callejeros.',
      priority: true,
    },
    {
      id: 'smart-vn-meter',
      category: 'transporte',
      spanish: 'Con taxímetro, por favor',
      vietnamese: 'Bật đồng hồ tính tiền nhé',
      phonetic: 'Bat dong ho tiñ tien ñe',
      toneTip: 'Pídelo nada más subir si no usas Grab.',
      priority: true,
    },
  ],
  TH: [
    {
      id: 'smart-th-noice',
      category: 'comida',
      spanish: 'Sin hielo, por favor',
      vietnamese: 'ไม่ใส่น้ำแข็ง',
      phonetic: 'Mai sai nam kheng',
      toneTip: 'En Tailandia las bebidas suelen servirse llenas de hielo por defecto.',
      priority: true,
    },
    {
      id: 'smart-th-meter',
      category: 'transporte',
      spanish: 'Con taxímetro, por favor',
      vietnamese: 'เปิดมิเตอร์ด้วยครับ / ค่ะ',
      phonetic: 'Poet miter duai krap / ka',
      toneTip: 'Fundamental en taxis de Bangkok para evitar tarifas infladas.',
      priority: true,
    },
    {
      id: 'smart-th-nospicy',
      category: 'comida',
      spanish: 'Sin picante, por favor',
      vietnamese: 'ไม่เผ็ดครับ / ค่ะ',
      phonetic: 'Mai phet krap / ka',
      toneTip: 'El nivel «poco picante» tailandés puede resultar muy intenso.',
      priority: true,
    },
  ],
  MA: [
    {
      id: 'smart-ma-meter',
      category: 'transporte',
      spanish: '¿Ponemos el taxímetro, por favor?',
      vietnamese: 'دير الكونتور عافاك',
      phonetic: 'Dir el-compteur afak',
      toneTip: 'En los petit taxis urbanos es obligatorio usar el taxímetro.',
      priority: true,
    },
    {
      id: 'smart-ma-noice',
      category: 'comida',
      spanish: 'Agua embotellada sin hielo',
      vietnamese: 'ماء معدني بلا ثلج',
      phonetic: 'Ma maadani bla telj',
      toneTip: 'Recomendado beber siempre agua cerrada en Marruecos.',
      priority: true,
    },
  ],
  KR: [
    {
      id: 'smart-kr-card',
      category: 'compras',
      spanish: '¿Puedo pagar con tarjeta?',
      vietnamese: '카드 결제 되나요?',
      phonetic: 'Kadeu gyeolje doenayo?',
      toneTip: 'Prácticamente todos los comercios aceptan tarjeta; solo algunos puestos callejeros piden efectivo.',
      priority: true,
    },
    {
      id: 'smart-kr-taxfree',
      category: 'compras',
      spanish: 'Tax-Free, por favor',
      vietnamese: '택스 프리 해주세요',
      phonetic: 'Taekseu peuri haejuseyo',
      toneTip: 'Disponible en tiendas adheridas desde 15.000 ₩ con pasaporte.',
      priority: true,
    },
  ],
  FR: [
    {
      id: 'smart-fr-carafe',
      category: 'comida',
      spanish: 'Una jarra de agua del grifo, por favor',
      vietnamese: "Une carafe d'eau, s'il vous plaît",
      phonetic: 'Un ca-raf do, sil vu ple',
      toneTip: 'En Francia el agua en jarra es gratuita por ley en todos los restaurantes.',
      priority: true,
    },
    {
      id: 'smart-fr-card',
      category: 'compras',
      spanish: '¿Puedo pagar con tarjeta?',
      vietnamese: 'Je peux payer par carte ?',
      phonetic: 'Ye pe pe-ye par cart?',
      toneTip: 'Algunas panaderías pequeñas piden mínimo de compra para tarjeta.',
      priority: true,
    },
  ],
  IT: [
    {
      id: 'smart-it-water',
      category: 'comida',
      spanish: 'Agua sin gas, por favor',
      vietnamese: 'Acqua naturale, per favore',
      phonetic: 'Ac-cua na-tu-ra-le, per fa-vo-re',
      toneTip: 'Si solo pides «acqua», a menudo te preguntarán «naturale o frizzante?».',
      priority: true,
    },
    {
      id: 'smart-it-gluten',
      category: 'comida',
      spanish: '¿Tienen opciones sin gluten?',
      vietnamese: 'Avete opzioni senza glutine?',
      phonetic: 'A-ve-te op-tsio-ni sen-tsa glu-ti-ne?',
      toneTip: 'Italia tiene una de las mejores ofertas celíacas de Europa.',
      priority: true,
    },
  ],
  US: [
    {
      id: 'smart-us-tip',
      category: 'comida',
      spanish: '¿La propina está incluida?',
      vietnamese: 'Is gratuity included?',
      phonetic: 'Is gra-tiú-i-ti in-clú-ded?',
      toneTip: 'Útil en grupos grandes donde algunos locales ya cargan un 18–20% automático.',
      priority: true,
    },
    {
      id: 'smart-us-tap',
      category: 'comida',
      spanish: 'Agua del grifo, por favor',
      vietnamese: 'Tap water, please',
      phonetic: 'Tap uó-ter, plis',
      toneTip: 'Siempre gratuita en restaurantes de Estados Unidos.',
      priority: true,
    },
  ],
  GB: [
    {
      id: 'smart-gb-service',
      category: 'comida',
      spanish: '¿El servicio está incluido?',
      vietnamese: 'Is service charge included?',
      phonetic: 'Is sér-vis charch in-clú-ded?',
      toneTip: 'En Londres muchos restaurantes añaden un 12,5% opcional a la cuenta.',
      priority: true,
    },
    {
      id: 'smart-gb-tap',
      category: 'comida',
      spanish: 'Agua del grifo, por favor',
      vietnamese: 'Tap water, please',
      phonetic: 'Tap uó-ter, plis',
      toneTip: 'Gratuita por ley en locales con licencia en Reino Unido.',
      priority: true,
    },
  ],
};

export function getCountryContextualPhrases(countryCode: string): PhraseItem[] {
  return COUNTRY_KEY_PHRASES[(countryCode || '').toUpperCase()] || [];
}

/**
 * Extracts active dietary/allergy trap alerts for the RestaurantFinder
 * based on the selected cuisine filter and search query.
 */
export function getRestaurantDietaryAlert(
  countryCode: string,
  cuisineFilter: string,
  searchQuery: string
): { headline: string; traps: string[] } | null {
  const conditions: string[] = [];
  const q = (searchQuery || '').toLowerCase();

  if (cuisineFilter === 'vegetarian' || /vegan|vegetar|plant.?based|sin carne/.test(q)) {
    conditions.push('vegano', 'vegetariano');
  }
  if (cuisineFilter === 'seafood' || /marisco|pescado|gamba|alerg/.test(q)) {
    if (/sin\s+(marisco|pescado)|alerg/.test(q)) conditions.push('marisco', 'pescado');
  }
  if (/gluten|celiac|celíac/.test(q)) conditions.push('gluten', 'celiaco');
  if (/lactos|sin leche|sin lacteos|sin lácteos/.test(q)) conditions.push('lactosa', 'leche');
  if (/cacahuet|maní|mani|frutos secos|nueces|sésamo|sesamo/.test(q)) conditions.push('cacahuete', 'frutos secos');
  if (/huevo/.test(q)) conditions.push('huevo');
  if (/halal|sin cerdo/.test(q)) conditions.push('cerdo', 'halal');

  if (conditions.length === 0) return null;

  const traps = getCountryHiddenTraps(countryCode, conditions);
  if (traps.length === 0) return null;

  return {
    headline: 'Ojo con ingredientes ocultos en esta cocina',
    traps: traps.slice(0, 2),
  };
}
