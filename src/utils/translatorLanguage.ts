import { CountryProfile } from '../data/countries';

export interface TranslatorTargetLang {
  code: string;
  bcp47: string;
  nameEs: string;
  greeting: string;
  greetingPhonetic: string;
}

export interface TranslatorStarterExample {
  es: string;
  en: string;
  target: string;
  phonetic: string;
  tip: string;
}

const VIETNAM_STARTERS: TranslatorStarterExample[] = [
  {
    es: '¿Cuánto cuesta esto?',
    en: 'How much is this?',
    target: 'Cái này bao nhiêu tiền vậy ạ?',
    phonetic: 'Cai nay bao nyew tien vay ah?',
    tip: 'Pregunta universal para tiendas y puestos callejeros.',
  },
  {
    es: 'La cuenta, por favor',
    en: 'The bill, please',
    target: 'Em ơi, tính tiền giúp tôi với!',
    phonetic: 'Em oy, tin tien zoop toi voy!',
    tip: '«Em ơi» es el saludo cordial habitual para camareros.',
  },
  {
    es: 'Sin picante, por favor',
    en: 'Not spicy, please',
    target: 'Làm ơn đừng cho ớt, không cay nhé!',
    phonetic: 'Lam on dung cho ot, khong cay nye!',
    tip: 'Útil en sopas donde suelen añadir guindilla fresca.',
  },
  {
    es: '¿Dónde está el baño?',
    en: 'Where is the bathroom?',
    target: 'Nhà vệ sinh ở đâu vậy ạ?',
    phonetic: 'Nya ve sin o dau vay ah?',
    tip: 'Expresión educada para preguntar por los aseos.',
  },
];

const ENGLISH_FALLBACK_STARTERS: TranslatorStarterExample[] = [
  {
    es: '¿Cuánto cuesta esto?',
    en: 'How much is this?',
    target: 'How much is this?',
    phonetic: 'Jau mach is dis?',
    tip: 'Útil en mercados, tiendas o al preguntar tarifas.',
  },
  {
    es: 'La cuenta, por favor',
    en: 'The bill, please',
    target: 'Could we have the bill, please?',
    phonetic: 'Cud ui jav de bil, plis?',
    tip: 'Forma educada para pedir la cuenta en cualquier restaurante.',
  },
  {
    es: '¿Dónde está la estación?',
    en: 'Where is the station?',
    target: 'Excuse me, where is the station?',
    phonetic: 'Ex-kiús mi, uér is de stéi-shon?',
    tip: 'Añadir «Excuse me» hace la pregunta más cordial.',
  },
  {
    es: 'Una mesa para dos, por favor',
    en: 'A table for two, please',
    target: 'A table for two, please',
    phonetic: 'A téi-bol for tu, plis',
    tip: 'Directa y natural al entrar a un restaurante.',
  },
];

const REGIONAL_SPAIN_STARTERS: Record<string, TranslatorStarterExample[]> = {
  ca: [
    {
      es: 'Buenos días',
      en: 'Good morning',
      target: 'Bon dia',
      phonetic: 'Bon dí-a',
      tip: 'Saludo habitual en Cataluña, Baleares y Comunidad Valenciana.',
    },
    {
      es: 'Muchas gracias',
      en: 'Thank you very much',
      target: 'Moltes gràcies',
      phonetic: 'Mól-tes grà-sies',
      tip: 'Siempre muy bien recibido en comercios locales.',
    },
    {
      es: 'La cuenta, por favor',
      en: 'The bill, please',
      target: 'El compte, si us plau',
      phonetic: 'El cóm-te, si us pláu',
      tip: '«Si us plau» equivale a «por favor».',
    },
    {
      es: '¿Cuánto cuesta esto?',
      en: 'How much is this?',
      target: 'Quant costa això?',
      phonetic: 'Cuant cós-ta a-shò?',
      tip: 'Pregunta cordial para mercados y tiendas.',
    },
  ],
  eu: [
    {
      es: 'Hola / Buenos días',
      en: 'Hello / Good morning',
      target: 'Kaixo / Egun on',
      phonetic: 'Kái-sho / E-gún on',
      tip: 'Saludos de cortesía muy apreciados en el País Vasco y Navarra.',
    },
    {
      es: 'Muchas gracias',
      en: 'Thank you very much',
      target: 'Eskerrik asko',
      phonetic: 'Es-ké-rrik ás-ko',
      tip: 'Agradecimiento habitual en bares de pintxos y tiendas.',
    },
    {
      es: 'La cuenta, por favor',
      en: 'The bill, please',
      target: 'Kontua, mesedez',
      phonetic: 'Kon-tú-a, me-se-dés',
      tip: '«Mesedez» significa «por favor».',
    },
    {
      es: '¡Hasta luego!',
      en: 'See you later!',
      target: 'Gero arte!',
      phonetic: 'Gué-ro ár-te!',
      tip: 'Despedida cordial al salir de un local.',
    },
  ],
  gl: [
    {
      es: 'Buenos días',
      en: 'Good morning',
      target: 'Bos días',
      phonetic: 'Bos dí-as',
      tip: 'Saludo cotidiano en toda Galicia.',
    },
    {
      es: 'Muchas gracias',
      en: 'Thank you very much',
      target: 'Moitas grazas',
      phonetic: 'Mói-tas grá-zas',
      tip: 'Forma cálida y natural de agradecer.',
    },
    {
      es: 'La cuenta, por favor',
      en: 'The bill, please',
      target: 'A conta, por favor',
      phonetic: 'A cón-ta, por fa-vór',
      tip: 'Para pedir la cuenta en tabernas y restaurantes.',
    },
    {
      es: '¿Cuánto cuesta esto?',
      en: 'How much is this?',
      target: 'Canto custa isto?',
      phonetic: 'Cán-to cús-ta ís-to?',
      tip: 'Útil en plazas de abastos y pequeños comercios.',
    },
  ],
};

/**
 * Resolves sensible target languages for the live translator.
 * Avoids nonsensical "Español ⇄ Español" pairing in Spanish-speaking destinations.
 */
export function getSmartTargetLanguages(country: CountryProfile): TranslatorTargetLang[] {
  const lang = country.language;

  if (lang.code !== 'es') {
    return [
      {
        code: lang.code,
        bcp47: lang.bcp47,
        nameEs: lang.nameEs,
        greeting: lang.greeting,
        greetingPhonetic: lang.greetingPhonetic,
      },
    ];
  }

  if (country.code === 'ES') {
    return [
      {
        code: 'en',
        bcp47: 'en-GB',
        nameEs: 'Inglés',
        greeting: 'Hello',
        greetingPhonetic: 'Je-lóu',
      },
      {
        code: 'ca',
        bcp47: 'ca-ES',
        nameEs: 'Catalán',
        greeting: 'Bon dia',
        greetingPhonetic: 'Bon dí-a',
      },
      {
        code: 'eu',
        bcp47: 'eu-ES',
        nameEs: 'Euskera',
        greeting: 'Kaixo',
        greetingPhonetic: 'Kái-sho',
      },
      {
        code: 'gl',
        bcp47: 'gl-ES',
        nameEs: 'Gallego',
        greeting: 'Bos días',
        greetingPhonetic: 'Bos dí-as',
      },
    ];
  }

  return [
    {
      code: 'en',
      bcp47: 'en-US',
      nameEs: 'Inglés',
      greeting: 'Hello',
      greetingPhonetic: 'Je-lóu',
    },
  ];
}

export function getTranslatorStarterExamples(
  country: CountryProfile,
  targetLang: TranslatorTargetLang
): TranslatorStarterExample[] {
  if (country.isVietnamLegacy && targetLang.code === 'vi') {
    return VIETNAM_STARTERS;
  }

  if (country.code === 'ES' && REGIONAL_SPAIN_STARTERS[targetLang.code]) {
    return REGIONAL_SPAIN_STARTERS[targetLang.code];
  }

  if (country.language.code === 'es' && targetLang.code === 'en') {
    return ENGLISH_FALLBACK_STARTERS;
  }

  return country.starterPhrases.slice(0, 4).map((p) => ({
    es: p.spanish,
    en: p.spanish,
    target: p.vietnamese,
    phonetic: p.phonetic,
    tip: p.toneTip || `Expresión habitual en ${country.nameEs}.`,
  }));
}
