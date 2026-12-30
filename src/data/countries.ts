import { DishItem, PhraseItem, PointOfInterest, RestaurantItem } from '../types';

export type ContinentRegion =
  | 'Asia'
  | 'Europa'
  | 'América'
  | 'África'
  | 'Oceanía';

export interface CountryBanknote {
  value: number; // Full value in local currency (e.g., 10000 for VND, 1000 for JPY, 20 for EUR)
  short: string; // e.g., '10k', '1.000 ¥', '20 €'
  full: string;  // e.g., '10.000 ₫', '1.000 ¥'
  note: string;  // Color or nickname
  band: string;  // Hex color accent
}

export interface CountryStreetPrice {
  label: string;
  amount: number; // Full amount in local currency
}

export interface CountryEmergencyInfo {
  ambulance: string;
  police: string;
  fire: string;
  embassyName: string;
  embassyAddress: string;
  embassyPhone: string;
  consularEmergencyPhone: string;
  embassyUrl: string;
  phrases: {
    local: string;
    phonetic: string;
    es: string;
  }[];
}

export interface CountryCity {
  id: string;
  name: string;
  localName: string;
  lat: number;
  lng: number;
  regionLabel: string;
  description: string;
  sampleLandmarks: string[];
}

export interface CountryProfile {
  code: string; // ISO-2 e.g. 'JP', 'TH', 'VN', 'IT'
  nameEs: string;
  nativeName: string;
  flag: string;
  continent: ContinentRegion;
  capital: string;
  timeZone: string;
  utcOffsetLabel: string;
  /** True for territories excluded under Google Maps Platform Prohibited Territories Terms */
  googleMapsBlocked?: boolean;
  /** True if this country has the legacy deep Vietnam offline catalog */
  isVietnamLegacy?: boolean;
  /** True if created dynamically by the user */
  isCustom?: boolean;
  currency: {
    code: string; // e.g. 'JPY', 'THB', 'VND', 'EUR', 'USD', 'MXN'
    nameEs: string;
    symbol: string;
    /** When true (e.g. VND, IDR, COP), converter offers fast thousands ("k") input */
    useThousandsInput: boolean;
    defaultDailyBudget: number; // In local currency units
    fallbackRatePerUsd: number; // 1 USD = X local currency
    banknotes: CountryBanknote[];
    streetPrices: CountryStreetPrice[];
    bargainQuotes: number[]; // Typical market quotes in local units
  };
  language: {
    nameEs: string;
    code: string; // Short code e.g. 'ja', 'th', 'vi', 'it', 'fr', 'ko', 'ar', 'en', 'es'
    bcp47: string; // e.g. 'ja-JP', 'th-TH', 'vi-VN'
    greeting: string;
    greetingPhonetic: string;
    taxiPromptLocal: string;
    taxiPromptPhonetic: string;
    guideName: string;
    rideAppName: string; // e.g. 'Grab', 'Uber', 'GO / Uber', 'Bolt / Uber'
  };
  emergency: CountryEmergencyInfo;
  cities: CountryCity[];
  starterPhrases: PhraseItem[];
  starterDishes: DishItem[];
  starterPois: PointOfInterest[];
  starterRestaurants: RestaurantItem[];
}

export const GOOGLE_MAPS_PROHIBITED_COUNTRY_CODES = new Set([
  'CN',
  'CU',
  'IR',
  'KP',
  'SY',
  'VN',
]);

export const DEFAULT_COUNTRY_CODE = 'JP';

function makePoi(
  id: string,
  countryCode: string,
  city: string,
  nameEs: string,
  nameLocal: string,
  category: PointOfInterest['category'],
  lat: number,
  lng: number,
  ticketLocal: number,
  openingHours: string,
  description: string,
  travelerTips: string,
  isIconic = true
): PointOfInterest {
  return {
    id: `${countryCode.toLowerCase()}-${id}`,
    regionId: `reg-${countryCode.toLowerCase()}`,
    nameVi: nameLocal,
    nameEs,
    category,
    lat,
    lng,
    city,
    rating: 4.8,
    ticketVnd: ticketLocal,
    openingHours,
    bestTime: '08:30 - 11:00 o atardecer',
    description,
    travelerTips,
    howToGet: `Accesible en transporte público o taxi en ${city}.`,
    grabFriendly: true,
    isIconic,
  };
}

function makeRestaurant(
  id: string,
  countryCode: string,
  city: string,
  district: string,
  name: string,
  localName: string,
  lat: number,
  lng: number,
  rating: number,
  reviewsCount: number,
  priceTier: 1 | 2 | 3 | 4,
  avgPriceLocal: number,
  category: RestaurantItem['category'],
  mustOrderDish: string,
  description: string,
  travelerTips: string,
  openingHours = '11:00 - 22:00'
): RestaurantItem {
  return {
    id: `${countryCode.toLowerCase()}-rest-${id}`,
    name,
    nameVi: localName,
    city,
    district,
    address: `${district}, ${city}`,
    lat,
    lng,
    rating,
    reviewsCount,
    priceTier,
    avgPriceVnd: avgPriceLocal,
    category,
    cuisineTypes: ['local'],
    specialties: [mustOrderDish],
    mustOrderDish,
    description,
    travelerTips,
    openingHours,
    hasAirConditioning: true,
    grabFoodDelivery: true,
    isCashOnly: false,
    source: 'offline_curated',
  };
}

export const CURATED_COUNTRIES: CountryProfile[] = [
  // =========================================================================
  // 1. JAPÓN
  // =========================================================================
  {
    code: 'JP',
    nameEs: 'Japón',
    nativeName: '日本',
    flag: '🇯🇵',
    continent: 'Asia',
    capital: 'Tokio',
    timeZone: 'Asia/Tokyo',
    utcOffsetLabel: 'UTC+9',
    currency: {
      code: 'JPY',
      nameEs: 'Yen japonés',
      symbol: '¥',
      useThousandsInput: false,
      defaultDailyBudget: 12000,
      fallbackRatePerUsd: 152,
      banknotes: [
        { value: 100, short: '100 ¥', full: '100 ¥', note: 'Moneda plata', band: '#64748B' },
        { value: 500, short: '500 ¥', full: '500 ¥', note: 'Moneda bicolor', band: '#CA8A04' },
        { value: 1000, short: '1.000 ¥', full: '1.000 ¥', note: 'Azul', band: '#2563EB' },
        { value: 5000, short: '5.000 ¥', full: '5.000 ¥', note: 'Violeta', band: '#7C3AED' },
        { value: 10000, short: '10.000 ¥', full: '10.000 ¥', note: 'Marrón dorado', band: '#B45309' },
      ],
      streetPrices: [
        { label: 'Onigiri en konbini', amount: 180 },
        { label: 'Billete de metro', amount: 220 },
        { label: 'Matcha latte', amount: 600 },
        { label: 'Bol de Ramen artesanal', amount: 1100 },
        { label: 'Menú Izakaya completo', amount: 2800 },
        { label: 'Shinkansen Tokio–Kioto', amount: 14170 },
      ],
      bargainQuotes: [1500, 3500, 8000],
    },
    language: {
      nameEs: 'Japonés',
      code: 'ja',
      bcp47: 'ja-JP',
      greeting: 'こんにちは',
      greetingPhonetic: 'Kon-ni-chi-wa',
      taxiPromptLocal: 'このホテルまでお願いします',
      taxiPromptPhonetic: 'Kono hoteru made onegaishimasu',
      guideName: 'Kenji',
      rideAppName: 'GO / Uber',
    },
    emergency: {
      ambulance: '119',
      police: '110',
      fire: '119',
      embassyName: 'Embajada de España en Tokio',
      embassyAddress: '1-3-29 Roppongi, Minato-ku, Tokio 106-0032',
      embassyPhone: '+81 3 3583 8531',
      consularEmergencyPhone: '+81 80 1304 1234',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/tokio',
      phrases: [
        { local: '助けてください！', phonetic: 'Tasukete kudasai!', es: '¡Ayuda, por favor!' },
        { local: '救急車を呼んでください！', phonetic: 'Kyūkyūsha o yonde kudasai!', es: '¡Por favor llame a una ambulancia!' },
        { local: 'パスポートをなくしました。', phonetic: 'Pasupōto o nakushimashita.', es: 'He perdido mi pasaporte.' },
        { local: '一番近い病院はどこですか？', phonetic: 'Ichiban chikai byōin wa doko desu ka?', es: '¿Dónde está el hospital más cercano?' },
      ],
    },
    cities: [
      {
        id: 'jp-tokyo',
        name: 'Tokio',
        localName: '東京',
        lat: 35.6762,
        lng: 139.6503,
        regionLabel: 'Kantō',
        description: 'Metrópoli futurista entre templos de Asakusa, neones de Shinjuku y santuarios serenos.',
        sampleLandmarks: ['Templo Sensō-ji (Asakusa)', 'Santuario Meiji Jingu', 'Cruce de Shibuya', 'Mercado Exterior de Tsukiji'],
      },
      {
        id: 'jp-kyoto',
        name: 'Kioto',
        localName: '京都',
        lat: 35.0116,
        lng: 135.7681,
        regionLabel: 'Kansai',
        description: 'Antigua capital imperial con miles de torii bermellón, jardines zen y el barrio de Gion.',
        sampleLandmarks: ['Santuario Fushimi Inari Taisha', 'Pabellón Dorado (Kinkaku-ji)', 'Bosque de Bambú de Arashiyama', 'Templo Kiyomizu-dera'],
      },
      {
        id: 'jp-osaka',
        name: 'Osaka',
        localName: '大阪',
        lat: 34.6937,
        lng: 135.5023,
        regionLabel: 'Kansai',
        description: 'Capital gastronómica de Japón: takoyaki, okonomiyaki y vida nocturna en Dotonbori.',
        sampleLandmarks: ['Castillo de Osaka', 'Dotonbori y Canal', 'Mercado Kuromon Ichiba'],
      },
      {
        id: 'jp-nara',
        name: 'Nara',
        localName: '奈良',
        lat: 34.6851,
        lng: 135.8048,
        regionLabel: 'Kansai',
        description: 'Parque de ciervos sagrados y el colosal Gran Buda del templo Tōdai-ji.',
        sampleLandmarks: ['Templo Tōdai-ji', 'Parque de Nara', 'Santuario Kasuga Taisha'],
      },
      {
        id: 'jp-hiroshima',
        name: 'Hiroshima',
        localName: '広島',
        lat: 34.3853,
        lng: 132.4553,
        regionLabel: 'Chūgoku',
        description: 'Parque Memorial de la Paz y la isla sagrada de Miyajima con su torii flotante.',
        sampleLandmarks: ['Parque Memorial de la Paz', 'Santuario de Itsukushima (Miyajima)'],
      },
    ],
    starterPhrases: [
      { id: 'jp-1', category: 'cortesia', spanish: 'Disculpe / Por favor', vietnamese: 'すみません', phonetic: 'Su-mi-ma-sen', toneTip: 'Sirve para pedir atención, disculparse o pasar entre gente.', priority: true },
      { id: 'jp-2', category: 'cortesia', spanish: 'Muchas gracias', vietnamese: 'ありがとうございます', phonetic: 'A-ri-ga-tō go-zai-masu', toneTip: 'Inclina levemente la cabeza al decirlo.', priority: true },
      { id: 'jp-3', category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: 'これはいくらですか？', phonetic: 'Ko-re wa i-ku-ra de-su ka?', toneTip: 'Los precios en Japón son fijos; no se regatea.', priority: true },
      { id: 'jp-4', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'お会計お願いします', phonetic: 'O-kai-kei o-ne-gai-shi-masu', toneTip: 'En muchos locales se paga en caja al salir y no se deja propina.', priority: true },
      { id: 'jp-5', category: 'comida', spanish: '¡Estaba delicioso!', vietnamese: 'ごちそうさまでした', phonetic: 'Go-chi-sō-sa-ma de-shi-ta', toneTip: 'Dilo al salir del restaurante; los chefs lo valoran muchísimo.', priority: true },
      { id: 'jp-6', category: 'transporte', spanish: '¿Dónde está la estación?', vietnamese: '駅はどこですか？', phonetic: 'E-ki wa do-ko de-su ka?', priority: true },
      { id: 'jp-7', category: 'comida', spanish: 'Agua, por favor', vietnamese: 'お水をお願いします', phonetic: 'O-mi-zu o o-ne-gai-shi-masu', priority: false },
      { id: 'jp-8', category: 'emergencias', spanish: 'No hablo japonés', vietnamese: '日本語がわかりません', phonetic: 'Ni-hon-go ga wa-ka-ri-ma-sen', priority: false },
    ],
    starterDishes: [
      { id: 'jp-d1', nameVi: 'ラーメン (Ramen)', nameEs: 'Sopa de fideos Ramen', phonetic: 'Ra-men', region: 'Nacional', category: 'Sopa / Fideos', description: 'Caldo cocido a fuego lento (tonkotsu, shoyu o miso) con fideos alcalinos, chashu y huevo marinado.', ingredients: ['Fideos de trigo', 'Caldo de cerdo/pollo', 'Huevo ajitama', 'Alga nori'], howToOrderTip: 'En muchos locales se pide en una máquina expendedora en la entrada.', dietaryNotes: 'Contiene gluten y suele llevar caldo animal.' },
      { id: 'jp-d2', nameVi: 'お好み焼き (Okonomiyaki)', nameEs: 'Tortilla japonesa a la plancha', phonetic: 'O-ko-no-mi-ya-ki', region: 'Sur', category: 'Plato Principal', description: 'Masa de col, huevo y dashi cocinada en plancha teppan con salsa dulce y copos de bonito.', ingredients: ['Col', 'Huevo', 'Harina', 'Salsa okonomi', 'Cerdo o marisco'], howToOrderTip: 'Especialidad estrella de Osaka e Hiroshima.', dietaryNotes: 'Lleva bonito seco (katsuobushi) salvo versión vegetariana.' },
      { id: 'jp-d3', nameVi: 'たこ焼き (Takoyaki)', nameEs: 'Buñuelos de pulpo callejeros', phonetic: 'Ta-ko-ya-ki', region: 'Sur', category: 'Bocadillo / Street', description: 'Bolitas crujientes por fuera y cremosas por dentro rellenas de pulpo tierno.', ingredients: ['Pulpo', 'Masa de harina y dashi', 'Jengibre encurtido', 'Salsa takoyaki'], howToOrderTip: 'Cuidado al primer bocado: el interior sale ardiendo.', dietaryNotes: 'Contiene marisco y gluten.' },
      { id: 'jp-d4', nameVi: '抹茶パフェ (Matcha)', nameEs: 'Té verde Matcha ceremonial', phonetic: 'Mat-cha', region: 'Centro', category: 'Bebida / Café', description: 'Té verde molido a la piedra, clásico en Uji y las casas de té de Kioto.', ingredients: ['Té verde matcha', 'Agua caliente o leche'], howToOrderTip: 'Pídelo sin azúcar («satō nashi») para apreciar su sabor umami.', dietaryNotes: '100% vegano si se toma con agua.' },
    ],
    starterPois: [
      makePoi('sensoji', 'JP', 'Tokio', 'Templo Sensō-ji (Asakusa)', '浅草寺', 'Monumento', 35.7148, 139.7967, 0, '06:00 - 17:00', 'El templo budista más antiguo de Tokio, precedido por la icónica puerta Kaminarimon y la calle Nakamise.', 'Llega antes de las 08:30 para fotografiar la puerta sin multitudes.'),
      makePoi('meiji', 'JP', 'Tokio', 'Santuario Meiji Jingu', '明治神宮', 'Cultura', 35.6764, 139.6993, 0, '06:00 - 17:30', 'Oasis de 100.000 árboles junto a Harajuku dedicado al emperador Meiji.', 'Haz una reverencia antes de cruzar el gran torii de madera.'),
      makePoi('shibuya', 'JP', 'Tokio', 'Cruce de Shibuya y Hachikō', '渋谷スクランブル交差点', 'Fotografía', 35.6595, 139.7004, 0, '24h', 'El paso peatonal más transitado del planeta, iluminado por pantallas gigantes.', 'Sube al mirador Shibuya Sky al atardecer reservando con antelación.'),
      makePoi('fushimi', 'JP', 'Kioto', 'Santuario Fushimi Inari Taisha', '伏見稲荷大社', 'Monumento', 34.9671, 135.7727, 0, '24h', 'Miles de puertas torii bermellón serpenteando por la ladera del monte Inari.', 'Sube al menos 25 minutos más allá del cruce Yotsutsuji para disfrutarlo casi a solas.'),
      makePoi('kinkakuji', 'JP', 'Kioto', 'Pabellón Dorado (Kinkaku-ji)', '金閣寺', 'Monumento', 35.0394, 135.7292, 500, '09:00 - 17:00', 'Templo zen recubierto de pan de oro reflejado en el estanque Kyōko-chi.', 'Lleva 500 ¥ en efectivo para el billete amuleto.'),
      makePoi('osaka-castle', 'JP', 'Osaka', 'Castillo de Osaka', '大阪城', 'Monumento', 34.6873, 135.5262, 600, '09:00 - 17:00', 'Fortaleza histórica rodeada de fosos de piedra y jardines de cerezos.', 'El jardín Nishinomaru ofrece la mejor vista panorámica del castillo.'),
    ],
    starterRestaurants: [
      makeRestaurant('ichiran-shinjuku', 'JP', 'Tokio', 'Shinjuku', 'Ichiran Ramen Shinjuku', '一蘭 新宿中央東口店', 35.6905, 139.7024, 4.6, 5400, 1, 1180, 'Restaurante Tradicional', 'Tonkotsu Ramen clásico', 'Cabinas individuales pensadas para concentrarse al 100% en el caldo tonkotsu.', 'Puedes personalizar dureza de fideos y nivel de picante en papel.'),
      makeRestaurant('tsukiji-sushi', 'JP', 'Tokio', 'Tsukiji', 'Sushi Daiwa / Mercado Tsukiji', '築地場外市場', 35.6655, 139.7707, 4.7, 3200, 2, 2600, 'Street Food / Puesto Callejero', 'Nigiri de atún Otoro y tamagoyaki', 'Puestos históricos de pescado fresquísimo a primera hora de la mañana.', 'Ve entre las 08:00 y 10:30 antes de que cierren los puestos.'),
      makeRestaurant('nishiki-kyoto', 'JP', 'Kioto', 'Nakagyo', 'Mercado Nishiki Food Hall', '錦市場', 35.005, 135.7649, 4.6, 4800, 1, 1500, 'Street Food / Puesto Callejero', 'Brochetas de wagyu, yuba y dulces matcha', 'La "cocina de Kioto" con cinco manzanas cubiertas de especialidades locales.', 'Come junto al puesto; en Japón está mal visto comer caminando.'),
      makeRestaurant('mizuno-osaka', 'JP', 'Osaka', 'Dotonbori', 'Okonomiyaki Mizuno', '美津の', 34.6687, 135.5021, 4.7, 3900, 2, 1800, 'Restaurante Tradicional', 'Yamaimo-yaki (Okonomiyaki de ñame)', 'Institución familiar desde 1945 con mención Bib Gourmand en Dotonbori.', 'Llega 20 minutos antes de la apertura para evitar largas colas.'),
    ],
  },

  // =========================================================================
  // 2. TAILANDIA
  // =========================================================================
  {
    code: 'TH',
    nameEs: 'Tailandia',
    nativeName: 'ประเทศไทย',
    flag: '🇹🇭',
    continent: 'Asia',
    capital: 'Bangkok',
    timeZone: 'Asia/Bangkok',
    utcOffsetLabel: 'UTC+7',
    currency: {
      code: 'THB',
      nameEs: 'Baht tailandés',
      symbol: '฿',
      useThousandsInput: false,
      defaultDailyBudget: 1500,
      fallbackRatePerUsd: 34.5,
      banknotes: [
        { value: 20, short: '20 ฿', full: '20 ฿', note: 'Verde', band: '#15803D' },
        { value: 50, short: '50 ฿', full: '50 ฿', note: 'Azul', band: '#2563EB' },
        { value: 100, short: '100 ฿', full: '100 ฿', note: 'Rojo', band: '#DC2626' },
        { value: 500, short: '500 ฿', full: '500 ฿', note: 'Violeta', band: '#7C3AED' },
        { value: 1000, short: '1.000 ฿', full: '1.000 ฿', note: 'Gris / Beige', band: '#78716C' },
      ],
      streetPrices: [
        { label: 'Batido de mango fresco', amount: 50 },
        { label: 'Pad Thai callejero', amount: 70 },
        { label: 'Mango Sticky Rice', amount: 90 },
        { label: 'Trayecto BTS Skytrain', amount: 45 },
        { label: 'Masaje tailandés (60m)', amount: 300 },
        { label: 'Entrada Gran Palacio', amount: 500 },
      ],
      bargainQuotes: [200, 450, 1000],
    },
    language: {
      nameEs: 'Tailandés',
      code: 'th',
      bcp47: 'th-TH',
      greeting: 'สวัสดีครับ / ค่ะ',
      greetingPhonetic: 'Sa-wat-dee krap / ka',
      taxiPromptLocal: 'กรุณาพาฉันไปที่โรงแรมนี้',
      taxiPromptPhonetic: 'Ka-ru-na pa chan pai tee rong-raem nee',
      guideName: 'Somchai',
      rideAppName: 'Grab / Bolt',
    },
    emergency: {
      ambulance: '1669',
      police: '191',
      fire: '199',
      embassyName: 'Embajada de España en Bangkok',
      embassyAddress: 'Lake Rajada Office Complex, 23rd Floor, 193 Ratchadaphisek Rd, Bangkok',
      embassyPhone: '+66 2 661 8284',
      consularEmergencyPhone: '+66 81 868 7507',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/bangkok',
      phrases: [
        { local: 'ช่วยด้วย!', phonetic: 'Chuai duai!', es: '¡Ayuda!' },
        { local: 'เรียกรถพยาบาลหน่อย', phonetic: 'Riak rot pa-ya-ban noi', es: 'Llame a una ambulancia, por favor' },
        { local: 'ฉันทำพาสปอร์ตหาย', phonetic: 'Chan tam pas-pot hai', es: 'He perdido mi pasaporte' },
        { local: 'โรงพยาบาลที่ใกล้ที่สุดอยู่ที่ไหน', phonetic: 'Rong-pa-ya-ban tee klai tee sut yoo tee nai', es: '¿Dónde está el hospital más cercano?' },
      ],
    },
    cities: [
      {
        id: 'th-bangkok',
        name: 'Bangkok',
        localName: 'กรุงเทพมหานคร',
        lat: 13.7563,
        lng: 100.5018,
        regionLabel: 'Centro',
        description: 'Templos dorados a orillas del río Chao Phraya, mercados nocturnos y street food legendaria.',
        sampleLandmarks: ['Gran Palacio de Bangkok', 'Templo del Amanecer (Wat Arun)', 'Wat Pho (Buda Reclinado)', 'Chinatown (Yaowarat)'],
      },
      {
        id: 'th-chiangmai',
        name: 'Chiang Mai',
        localName: 'เชียงใหม่',
        lat: 18.7883,
        lng: 98.9853,
        regionLabel: 'Norte',
        description: 'Ciudad amurallada entre montañas, templos Lanna y cafés de especialidad.',
        sampleLandmarks: ['Wat Phra That Doi Suthep', 'Wat Chedi Luang', 'Mercado Nocturno Sunday Walking Street'],
      },
      {
        id: 'th-phuket',
        name: 'Phuket',
        localName: 'ภูเก็ต',
        lat: 7.8804,
        lng: 98.3923,
        regionLabel: 'Sur / Andamán',
        description: 'Playas turquesas, casco antiguo sino-portugués y excursiones a las islas Phi Phi.',
        sampleLandmarks: ['Casco Antiguo de Phuket', 'Gran Buda de Phuket', 'Bahía de Phang Nga'],
      },
      {
        id: 'th-krabi',
        name: 'Krabi',
        localName: 'กระบี่',
        lat: 8.0863,
        lng: 98.9063,
        regionLabel: 'Sur / Andamán',
        description: 'Acantilados kársticos frente al mar, playa de Railay y aguas cristalinas.',
        sampleLandmarks: ['Playa de Railay', 'Templo de la Cueva del Tigre (Wat Tham Suea)'],
      },
    ],
    starterPhrases: [
      { id: 'th-1', category: 'cortesia', spanish: 'Hola', vietnamese: 'สวัสดีครับ / ค่ะ', phonetic: 'Sa-wat-dee krap (h) / ka (m)', toneTip: 'Acompáñalo juntando las palmas en gesto "wai".', priority: true },
      { id: 'th-2', category: 'cortesia', spanish: 'Muchas gracias', vietnamese: 'ขอบคุณมากครับ / ค่ะ', phonetic: 'Kop-kun mak krap / ka', priority: true },
      { id: 'th-3', category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: 'อันนี้เท่าไหร่ครับ / ค่ะ?', phonetic: 'An nee tao rai?', priority: true },
      { id: 'th-4', category: 'comida', spanish: 'Sin picante, por favor', vietnamese: 'ไม่เผ็ดนะครับ / ค่ะ', phonetic: 'Mai phet na krap / ka', toneTip: 'Vital en Tailandia: «phet nit noi» es "un poco picante".', priority: true },
      { id: 'th-5', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'เช็คบิลด้วยครับ / ค่ะ', phonetic: 'Chek bin duai krap / ka', priority: true },
      { id: 'th-6', category: 'compras', spanish: '¿Puede hacer un descuento?', vietnamese: 'ลดหน่อยได้ไหม?', phonetic: 'Lot noi dai mai?', priority: false },
    ],
    starterDishes: [
      { id: 'th-d1', nameVi: 'ผัดไทย (Pad Thai)', nameEs: 'Fideos de arroz salteados al wok', phonetic: 'Pad Tai', region: 'Nacional', category: 'Plato Principal', description: 'Fideos salteados con tamarindo, huevo, brotes de soja, cacahuete picado y lima.', ingredients: ['Fideos de arroz', 'Tamarindo', 'Huevo', 'Cacahuete', 'Langostino o tofu'], howToOrderTip: 'Exprime la lima fresca justo antes de comer.', dietaryNotes: 'Suele llevar salsa de pescado y cacahuete.' },
      { id: 'th-d2', nameVi: 'ต้มยำกุ้ง (Tom Yum Goong)', nameEs: 'Sopa agripicante de langostinos', phonetic: 'Tom Yam Gung', region: 'Centro', category: 'Sopa / Fideos', description: 'Caldo aromático de citronela, galanga, hojas de lima kaffir y chile.', ingredients: ['Langostinos', 'Citronela', 'Lima kaffir', 'Chile', 'Setas'], howToOrderTip: 'Las hierbas aromáticas dan sabor pero no se comen.', dietaryNotes: 'Picante y con marisco.' },
      { id: 'th-d3', nameVi: 'ข้าวเหนียวมะม่วง (Mango Sticky Rice)', nameEs: 'Arroz glutinoso con mango y coco', phonetic: 'Kao Niao Ma-muang', region: 'Nacional', category: 'Postre', description: 'Mango maduro dulce acompañado de arroz pegajoso bañado en leche de coco salada.', ingredients: ['Mango', 'Arroz glutinoso', 'Leche de coco', 'Sésamo'], howToOrderTip: 'Ideal en mercados nocturnos recién cortado.', dietaryNotes: '100% vegano y sin gluten.' },
    ],
    starterPois: [
      makePoi('grand-palace', 'TH', 'Bangkok', 'Gran Palacio de Bangkok', 'พระบรมมหาราชวัง', 'Monumento', 13.75, 100.4913, 500, '08:30 - 15:30', 'Recinto real deslumbrante que alberga al venerado Buda Esmeralda (Wat Phra Kaew).', 'Hombros y piernas cubiertas obligatoriamente; ignora a quienes digan fuera que "está cerrado".'),
      makePoi('wat-arun', 'TH', 'Bangkok', 'Templo del Amanecer (Wat Arun)', 'วัดอรุณราชวราราม', 'Monumento', 13.7437, 100.4888, 200, '08:00 - 18:00', 'Majestuosa torre prang revestida de porcelana multicolor frente al río Chao Phraya.', 'Cruza en ferry desde el muelle Tha Tien por solo 5 ฿.'),
      makePoi('wat-pho', 'TH', 'Bangkok', 'Wat Pho (Buda Reclinado)', 'วัดโพธิ์', 'Cultura', 13.7465, 100.4933, 300, '08:00 - 18:30', 'Hogar del Buda reclinado dorado de 46 metros y cuna del masaje tradicional tailandés.', 'Puedes recibir un masaje tradicional dentro de su escuela oficial.'),
      makePoi('doi-suthep', 'TH', 'Chiang Mai', 'Wat Phra That Doi Suthep', 'วัดพระธาตุดอยสุเทพ', 'Monumento', 18.8049, 98.9216, 30, '06:00 - 20:00', 'Templo dorado en la cima de la montaña con vistas panorámicas de Chiang Mai.', 'Sube los 306 escalones flanqueados por dragones Naga al amanecer.'),
    ],
    starterRestaurants: [
      makeRestaurant('thipsamai', 'TH', 'Bangkok', 'Phra Nakhon', 'Thipsamai Pad Thai', 'ทิพย์สมัย ผัดไทยประตูผี', 13.7528, 100.5048, 4.5, 6200, 1, 140, 'Restaurante Tradicional', 'Pad Thai envuelto en tortilla fina de huevo', 'Leyenda histórica de Bangkok cocinando al fuego de carbón desde 1966.', 'Pide también su zumo de naranja natural recién exprimido.'),
      makeRestaurant('khao-soi-khun-yai', 'TH', 'Chiang Mai', 'Casco Antiguo', 'Khao Soi Khun Yai', 'ข้าวซอยคุณยาย', 18.7955, 98.9838, 4.7, 2900, 1, 80, 'Street Food / Puesto Callejero', 'Khao Soi de pollo con fideos crujientes', 'Uno de los mejores currys norteños de Chiang Mai en un patio sencillo.', 'Abren solo al mediodía (10:00 a 14:00) hasta agotar existencias.'),
    ],
  },

  // =========================================================================
  // 3. VIETNAM (Preserves entire deep offline catalog! ToS compliant OSM map)
  // =========================================================================
  {
    code: 'VN',
    nameEs: 'Vietnam',
    nativeName: 'Việt Nam',
    flag: '🇻🇳',
    continent: 'Asia',
    capital: 'Hà Nội',
    timeZone: 'Asia/Ho_Chi_Minh',
    utcOffsetLabel: 'UTC+7',
    googleMapsBlocked: true,
    isVietnamLegacy: true,
    currency: {
      code: 'VND',
      nameEs: 'Dong vietnamita',
      symbol: '₫',
      useThousandsInput: true,
      defaultDailyBudget: 1000000,
      fallbackRatePerUsd: 26000,
      banknotes: [
        { value: 10000, short: '10k', full: '10.000 ₫', note: 'Amarillo', band: '#CA8A04' },
        { value: 20000, short: '20k', full: '20.000 ₫', note: 'Azul', band: '#2563EB' },
        { value: 50000, short: '50k', full: '50.000 ₫', note: 'Rosado', band: '#DB2777' },
        { value: 100000, short: '100k', full: '100.000 ₫', note: 'Verde', band: '#15803D' },
        { value: 200000, short: '200k', full: '200.000 ₫', note: 'Rojo', band: '#DC2626' },
        { value: 500000, short: '500k', full: '500.000 ₫', note: 'Cian', band: '#0891B2' },
      ],
      streetPrices: [
        { label: 'Bia Hơi / Agua', amount: 15000 },
        { label: 'Bánh Mì callejero', amount: 30000 },
        { label: 'Cà Phê Trứng', amount: 40000 },
        { label: 'Bol de Phở / Bún Chả', amount: 65000 },
        { label: 'Trayecto Grab (3 km)', amount: 45000 },
        { label: 'Masaje de pies (60m)', amount: 250000 },
      ],
      bargainQuotes: [100000, 250000, 500000],
    },
    language: {
      nameEs: 'Vietnamita',
      code: 'vi',
      bcp47: 'vi-VN',
      greeting: 'Xin chào',
      greetingPhonetic: 'Sin chao',
      taxiPromptLocal: 'Làm ơn đưa tôi về khách sạn này',
      taxiPromptPhonetic: 'Lam on dua toi ve khach san nay',
      guideName: 'Nguyễn',
      rideAppName: 'Grab',
    },
    emergency: {
      ambulance: '115',
      police: '113',
      fire: '114',
      embassyName: 'Embajada de España en Hanói',
      embassyAddress: '4 Hoang Dieu, Ba Dinh, Hanói (lunes a viernes, 08:30 a 16:00)',
      embassyPhone: '+84 24 3771 5207',
      consularEmergencyPhone: '+84 93 628 0663',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/hanoi',
      phrases: [
        { local: 'Tôi cần giúp đỡ khẩn cấp!', phonetic: 'Toi kan yiup do kan kap!', es: '¡Necesito ayuda urgente!' },
        { local: 'Làm ơn gọi xe cấp cứu giúp tôi!', phonetic: 'Lam on goi se cap kiu yiup toi!', es: '¡Por favor llame a una ambulancia!' },
        { local: 'Tôi bị mất hộ chiếu và ví tiền.', phonetic: 'Toi bi mat ho chieu va vi tien.', es: 'He perdido mi pasaporte y mi cartera.' },
        { local: 'Bệnh viện quốc tế gần nhất ở đâu?', phonetic: 'Ben vien kuoc te gan nhat o dau?', es: '¿Dónde está el hospital internacional más cercano?' },
      ],
    },
    cities: [
      { id: 'vn-hanoi', name: 'Hà Nội', localName: 'Hà Nội', lat: 21.0285, lng: 105.8542, regionLabel: 'Norte', description: 'Capital milenaria entre lagos, templos y el bullicioso Casco Antiguo.', sampleLandmarks: ['Templo de la Literatura (Văn Miếu - Quốc Tử Giám)', 'Lago Hoàn Kiếm y Templo Ngọc Sơn', 'Calle del Tren (Train Street)', 'Catedral de San José'] },
      { id: 'vn-hoian', name: 'Hội An', localName: 'Hội An', lat: 15.8801, lng: 108.338, regionLabel: 'Centro', description: 'Ciudad histórica de farolillos, sastres y canales iluminados.', sampleLandmarks: ['Puente Japonés Cubierto (Chùa Cầu)', 'Casa Antigua Tan Ky', 'Mercado de Farolillos'] },
      { id: 'vn-hue', name: 'Huế', localName: 'Huế', lat: 16.4637, lng: 107.5909, regionLabel: 'Centro', description: 'Antigua capital imperial de la dinastía Nguyễn a orillas del río Perfume.', sampleLandmarks: ['Ciudadela Imperial de Huế (Đại Nội)', 'Pagoda Thiên Mụ', 'Tumba Imperial de Khải Định'] },
      { id: 'vn-danang', name: 'Đà Nẵng', localName: 'Đà Nẵng', lat: 16.0544, lng: 108.2022, regionLabel: 'Centro', description: 'Ciudad costera moderna con playas, puentes iluminados y Montañas de Mármol.', sampleLandmarks: ['Puente del Dragón (Cầu Rồng)', 'Montañas de Mármol (Ngũ Hành Sơn)', 'Pagoda Linh Ứng (Son Tra)'] },
      { id: 'vn-ninhbinh', name: 'Ninh Bình', localName: 'Ninh Bình', lat: 20.2506, lng: 105.9745, regionLabel: 'Norte', description: 'La "Bahía de Ha Long en tierra", ríos entre montañas kársticas y arrozales.', sampleLandmarks: ['Complejo Paisajístico de Tràng An', 'Cueva y Mirador de Hang Múa', 'Tam Cốc - Bích Động'] },
      { id: 'vn-hcm', name: 'TP. Hồ Chí Minh', localName: 'TP. Hồ Chí Minh', lat: 10.7769, lng: 106.7009, regionLabel: 'Sur', description: 'Vibrante metrópoli del sur: historia, terrazas y energía sin pausa.', sampleLandmarks: ['Túneles de Củ Chi', 'Mercado Bến Thành', 'Basílica de Notre-Dame y Correos'] },
      { id: 'vn-sapa', name: 'Sa Pa', localName: 'Sa Pa', lat: 22.3364, lng: 103.8438, regionLabel: 'Norte', description: 'Terrazas de arroz entre nubes y etnias de montaña.', sampleLandmarks: ['Pico Fansipan', 'Aldea Cat Cat', 'Valle de Muong Hoa'] },
    ],
    starterPhrases: [], // Uses full TRAVEL_PHRASES in VietnameseTranslator
    starterDishes: [],  // Uses full VIETNAMESE_DISHES in VietnameseTranslator
    starterPois: [],    // Uses full POINTS_OF_INTEREST in TripPlanner
    starterRestaurants: [], // Uses full RAW_RESTAURANTS_DATA in RestaurantFinder
  },

  // =========================================================================
  // 4. ITALIA
  // =========================================================================
  {
    code: 'IT',
    nameEs: 'Italia',
    nativeName: 'Italia',
    flag: '🇮🇹',
    continent: 'Europa',
    capital: 'Roma',
    timeZone: 'Europe/Rome',
    utcOffsetLabel: 'UTC+1/+2',
    currency: {
      code: 'EUR',
      nameEs: 'Euro',
      symbol: '€',
      useThousandsInput: false,
      defaultDailyBudget: 95,
      fallbackRatePerUsd: 0.9,
      banknotes: [
        { value: 5, short: '5 €', full: '5 €', note: 'Gris', band: '#64748B' },
        { value: 10, short: '10 €', full: '10 €', note: 'Rojo', band: '#DC2626' },
        { value: 20, short: '20 €', full: '20 €', note: 'Azul', band: '#2563EB' },
        { value: 50, short: '50 €', full: '50 €', note: 'Naranja', band: '#EA580C' },
        { value: 100, short: '100 €', full: '100 €', note: 'Verde', band: '#15803D' },
      ],
      streetPrices: [
        { label: 'Espresso en barra', amount: 1.5 },
        { label: 'Gelato artesanal (2 bolas)', amount: 3.5 },
        { label: 'Pizza Margherita en trattoria', amount: 11 },
        { label: 'Plato de pasta fresca', amount: 15 },
        { label: 'Spritz aperitivo', amount: 7 },
        { label: 'Entrada Coliseo', amount: 18 },
      ],
      bargainQuotes: [15, 30, 60],
    },
    language: {
      nameEs: 'Italiano',
      code: 'it',
      bcp47: 'it-IT',
      greeting: 'Ciao / Buongiorno',
      greetingPhonetic: 'Chao / Buon-yor-no',
      taxiPromptLocal: 'Per favore, mi porti a questo hotel',
      taxiPromptPhonetic: 'Per fa-vo-re, mi por-ti a kues-to o-tel',
      guideName: 'Lorenzo',
      rideAppName: 'FreeNow / Uber',
    },
    emergency: {
      ambulance: '112',
      police: '112',
      fire: '115',
      embassyName: 'Embajada de España en Roma',
      embassyAddress: 'Largo della Fontanella di Borghese 19, 00186 Roma',
      embassyPhone: '+39 06 684 0401',
      consularEmergencyPhone: '+39 335 333 438',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/roma',
      phrases: [
        { local: 'Aiuto, per favore!', phonetic: 'A-iu-to, per fa-vo-re!', es: '¡Ayuda, por favor!' },
        { local: 'Chiami un’ambulanza, per favore!', phonetic: 'Kia-mi un am-bu-lan-tsa!', es: '¡Llame a una ambulancia!' },
        { local: 'Ho perso il passaporto.', phonetic: 'O per-so il pas-sa-por-to.', es: 'He perdido mi pasaporte.' },
        { local: 'Dov’è l’ospedale più vicino?', phonetic: 'Do-vé los-pe-da-le piu vi-chi-no?', es: '¿Dónde está el hospital más cercano?' },
      ],
    },
    cities: [
      { id: 'it-roma', name: 'Roma', localName: 'Roma', lat: 41.9028, lng: 12.4964, regionLabel: 'Lacio', description: 'La Ciudad Eterna: Coliseo, Foro Romano, Trastevere y el Vaticano.', sampleLandmarks: ['Coliseo Romano', 'Fontana di Trevi', 'Panteón de Agripa', 'Basílica de San Pedro'] },
      { id: 'it-florencia', name: 'Florencia', localName: 'Firenze', lat: 43.7696, lng: 11.2558, regionLabel: 'Toscana', description: 'Cuna del Renacimiento, cúpula de Brunelleschi y Galería Uffizi.', sampleLandmarks: ['Duomo de Florencia', 'Ponte Vecchio', 'Galería Uffizi'] },
      { id: 'it-venecia', name: 'Venecia', localName: 'Venezia', lat: 45.4408, lng: 12.3155, regionLabel: 'Véneto', description: 'Canales históricos, góndolas y palacios sobre la laguna.', sampleLandmarks: ['Plaza de San Marcos', 'Puente de Rialto', 'Palacio Ducal'] },
      { id: 'it-napoles', name: 'Nápoles', localName: 'Napoli', lat: 40.8518, lng: 14.2681, regionLabel: 'Campania', description: 'Cuna de la pizza napolitana, el Vesubio y puerta a la Costa Amalfitana.', sampleLandmarks: ['Spaccanapoli', 'Pompeya', 'Castel dell’Ovo'] },
    ],
    starterPhrases: [
      { id: 'it-1', category: 'cortesia', spanish: 'Buenos días / Gracias', vietnamese: 'Buongiorno / Grazie mille', phonetic: 'Buon-yor-no / Grat-sie mi-le', priority: true },
      { id: 'it-2', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'Il conto, per favore', phonetic: 'Il kon-to, per fa-vo-re', toneTip: 'En Italia existe el "coperto" (cubierto) en la factura; la propina es opcional.', priority: true },
      { id: 'it-3', category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: 'Quanto costa questo?', phonetic: 'Kuan-to kos-ta kues-to?', priority: true },
      { id: 'it-4', category: 'comida', spanish: 'Una mesa para dos, por favor', vietnamese: 'Un tavolo per due, per favore', phonetic: 'Un ta-vo-lo per du-e', priority: true },
      { id: 'it-5', category: 'transporte', spanish: '¿Dónde está el baño?', vietnamese: 'Dov’è il bagno?', phonetic: 'Do-vé il ba-ño?', priority: false },
    ],
    starterDishes: [
      { id: 'it-d1', nameVi: 'Cacio e Pepe', nameEs: 'Pasta romana de queso pecorino y pimienta', phonetic: 'Ka-cho e pe-pe', region: 'Centro', category: 'Plato Principal', description: 'Tonnarelli emulsionados con queso Pecorino Romano DOP y pimienta negra tostada.', ingredients: ['Pasta tonnarelli', 'Pecorino Romano', 'Pimienta negra'], howToOrderTip: 'Clásico imprescindible en el barrio de Trastevere.', dietaryNotes: 'Vegetariano; contiene gluten y lácteos.' },
      { id: 'it-d2', nameVi: 'Pizza Napoletana Verace', nameEs: 'Pizza napolitana de horno de leña', phonetic: 'Pit-sa Na-po-le-ta-na', region: 'Sur', category: 'Plato Principal', description: 'Masa de larga fermentación, tomate San Marzano, mozzarella fior di latte y albahaca.', ingredients: ['Harina', 'Tomate San Marzano', 'Mozzarella', 'Albahaca'], howToOrderTip: 'Se come con cuchillo y tenedor empezando desde el centro.', dietaryNotes: 'Contiene gluten y lácteos.' },
    ],
    starterPois: [
      makePoi('coliseo', 'IT', 'Roma', 'Coliseo Romano', 'Colosseo', 'Monumento', 41.8902, 12.4922, 18, '08:30 - 19:00', 'El mayor anfiteatro del Imperio Romano, símbolo eterno de la ciudad.', 'Compra la entrada combinada con Foro y Palatino con semanas de antelación.'),
      makePoi('trevi', 'IT', 'Roma', 'Fontana di Trevi', 'Fontana di Trevi', 'Monumento', 41.9009, 12.4833, 0, '24h', 'Obra maestra barroca donde lanzar una moneda asegura el regreso a Roma.', 'Visítala al amanecer (07:00) o pasada la medianoche para disfrutarla sin aglomeraciones.'),
      makePoi('duomo', 'IT', 'Florencia', 'Duomo de Florencia', 'Cattedrale di Santa Maria del Fiore', 'Monumento', 43.7731, 11.256, 20, '10:15 - 16:45', 'Catedral gótica coronada por la revolucionaria cúpula de Filippo Brunelleschi.', 'Reserva subida a la Cúpula para la mejor vista de toda Florencia.'),
    ],
    starterRestaurants: [
      makeRestaurant('da-enzo', 'IT', 'Roma', 'Trastevere', 'Da Enzo al 29', 'Da Enzo al 29', 41.8879, 12.4777, 4.7, 4600, 2, 22, 'Restaurante Tradicional', 'Carbonara y Alcachofas alla Giudia', 'Trattoria familiar icónica en el corazón tranquilo de Trastevere.', 'Llega 25 minutos antes de abrir para conseguir mesa.'),
      makeRestaurant('all-antico-vinaio', 'IT', 'Florencia', 'Centro Storico', 'All’Antico Vinaio', 'All’Antico Vinaio', 43.7686, 11.2573, 4.7, 19500, 1, 9, 'Bocadillos & Bánh Mì', 'Schiacciata "La Favolosa"', 'Las schiacciate recién horneadas más famosas de la Toscana.', 'Pide la crema de pecorino y berenjena; es enorme y muy saciante.'),
    ],
  },

  // =========================================================================
  // 5. FRANCIA
  // =========================================================================
  {
    code: 'FR',
    nameEs: 'Francia',
    nativeName: 'France',
    flag: '🇫🇷',
    continent: 'Europa',
    capital: 'París',
    timeZone: 'Europe/Paris',
    utcOffsetLabel: 'UTC+1/+2',
    currency: {
      code: 'EUR',
      nameEs: 'Euro',
      symbol: '€',
      useThousandsInput: false,
      defaultDailyBudget: 110,
      fallbackRatePerUsd: 0.9,
      banknotes: [
        { value: 5, short: '5 €', full: '5 €', note: 'Gris', band: '#64748B' },
        { value: 10, short: '10 €', full: '10 €', note: 'Rojo', band: '#DC2626' },
        { value: 20, short: '20 €', full: '20 €', note: 'Azul', band: '#2563EB' },
        { value: 50, short: '50 €', full: '50 €', note: 'Naranja', band: '#EA580C' },
        { value: 100, short: '100 €', full: '100 €', note: 'Verde', band: '#15803D' },
      ],
      streetPrices: [
        { label: 'Croissant de mantequilla', amount: 1.6 },
        { label: 'Billete de metro París', amount: 2.5 },
        { label: 'Café crème en terraza', amount: 4.5 },
        { label: 'Crêpe callejera', amount: 6 },
        { label: 'Menú bistró (plat du jour)', amount: 18 },
        { label: 'Museo del Louvre', amount: 22 },
      ],
      bargainQuotes: [20, 45, 90],
    },
    language: {
      nameEs: 'Francés',
      code: 'fr',
      bcp47: 'fr-FR',
      greeting: 'Bonjour',
      greetingPhonetic: 'Bon-yur',
      taxiPromptLocal: 'S’il vous plaît, emmenez-moi à cet hôtel',
      taxiPromptPhonetic: 'Sil vu ple, an-me-né mua a set o-tel',
      guideName: 'Camille',
      rideAppName: 'Uber / G7 Taxi',
    },
    emergency: {
      ambulance: '15',
      police: '17',
      fire: '18',
      embassyName: 'Embajada de España en París',
      embassyAddress: '22 Avenue Marceau, 75008 París',
      embassyPhone: '+33 1 44 43 18 00',
      consularEmergencyPhone: '+33 6 15 93 87 01',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/paris',
      phrases: [
        { local: 'Au secours, aidez-moi !', phonetic: 'O se-kur, e-dé mua!', es: '¡Socorro, ayúdeme!' },
        { local: 'Appelez une ambulance !', phonetic: 'A-pe-lé ün am-bü-lans!', es: '¡Llame a una ambulancia!' },
        { local: 'J’ai perdu mon passeport.', phonetic: 'Yé per-dü mon pas-por.', es: 'He perdido mi pasaporte.' },
      ],
    },
    cities: [
      { id: 'fr-paris', name: 'París', localName: 'Paris', lat: 48.8566, lng: 2.3522, regionLabel: 'Île-de-France', description: 'La Ciudad de la Luz: Torre Eiffel, Louvre, Le Marais y bistrós junto al Sena.', sampleLandmarks: ['Torre Eiffel', 'Museo del Louvre', 'Basílica del Sacré-Cœur (Montmartre)', 'Catedral de Notre-Dame'] },
      { id: 'fr-lyon', name: 'Lyon', localName: 'Lyon', lat: 45.764, lng: 4.8357, regionLabel: 'Auvernia-Ródano-Alpes', description: 'Capital gastronómica francesa, pasadizos traboules y bouchons tradicionales.', sampleLandmarks: ['Vieux Lyon', 'Basílica de Fourvière'] },
      { id: 'fr-niza', name: 'Niza', localName: 'Nice', lat: 43.7102, lng: 7.262, regionLabel: 'Costa Azul', description: 'Paseo de los Ingleses, casco antiguo ocre y calas mediterráneas.', sampleLandmarks: ['Promenade des Anglais', 'Colina del Castillo'] },
    ],
    starterPhrases: [
      { id: 'fr-1', category: 'cortesia', spanish: 'Buenos días / Por favor', vietnamese: 'Bonjour / S’il vous plaît', phonetic: 'Bon-yur / Sil vu ple', toneTip: 'Decir «Bonjour» al entrar a cualquier tienda es regla de oro en Francia.', priority: true },
      { id: 'fr-2', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'L’addition, s’il vous plaît', phonetic: 'La-di-sión, sil vu ple', priority: true },
      { id: 'fr-3', category: 'comida', spanish: 'Una jarra de agua, por favor', vietnamese: 'Une carafe d’eau, s’il vous plaît', phonetic: 'Ün ka-raf do, sil vu ple', toneTip: 'El agua en jarra es gratuita por ley en todos los restaurantes.', priority: true },
      { id: 'fr-4', category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: 'Combien coûte ceci ?', phonetic: 'Kom-bién kut se-sí?', priority: true },
    ],
    starterDishes: [
      { id: 'fr-d1', nameVi: 'Boeuf Bourguignon', nameEs: 'Estofado de ternera al vino de Borgoña', phonetic: 'Böf Bur-gui-ñón', region: 'Centro', category: 'Plato Principal', description: 'Ternera cocinada lentamente en vino tinto, zanahorias, cebollitas y champiñones.', ingredients: ['Ternera', 'Vino tinto', 'Champiñones', 'Zanahoria'], howToOrderTip: 'Pídelo en un bouillon histórico de París a precio muy razonable.', dietaryNotes: 'Contiene carne y vino reducido.' },
      { id: 'fr-d2', nameVi: 'Croissant au Beurre', nameEs: 'Croissant artesanal de mantequilla', phonetic: 'Kru-a-sán o bör', region: 'Nacional', category: 'Bocadillo / Street', description: 'Hojaldre dorado y crujiente recién salido del horno en boulangerie.', ingredients: ['Harina', 'Mantequilla AOP', 'Levadura'], howToOrderTip: 'Busca el cartel "Artisan Boulanger" para asegurar masa hecha a mano.', dietaryNotes: 'Contiene gluten y lácteos.' },
    ],
    starterPois: [
      makePoi('eiffel', 'FR', 'París', 'Torre Eiffel', 'Tour Eiffel', 'Monumento', 48.8584, 2.2945, 29, '09:30 - 22:45', 'Icono universal de hierro forjado erigido para la Exposición Universal de 1889.', 'Al caer la noche centellea durante 5 minutos cada hora en punto.'),
      makePoi('louvre', 'FR', 'París', 'Museo del Louvre', 'Musée du Louvre', 'Cultura', 48.8606, 2.3376, 22, '09:00 - 18:00', 'El museo más visitado del mundo: Mona Lisa, Victoria de Samotracia y palacio real.', 'Cierra los martes; entra por el acceso Carrousel para evitar filas exteriores.'),
    ],
    starterRestaurants: [
      makeRestaurant('bouillon-chartier', 'FR', 'París', 'Grands Boulevards', 'Bouillon Chartier', 'Bouillon Chartier', 48.8719, 2.3431, 4.5, 16200, 2, 20, 'Restaurante Tradicional', 'Confit de canard y profitéroles', 'Comedor Belle Époque desde 1896 con cocina francesa clásica a precios honestos.', 'Los camareros anotan la cuenta directamente en el mantel de papel.'),
    ],
  },

  // =========================================================================
  // 6. MÉXICO
  // =========================================================================
  {
    code: 'MX',
    nameEs: 'México',
    nativeName: 'México',
    flag: '🇲🇽',
    continent: 'América',
    capital: 'Ciudad de México',
    timeZone: 'America/Mexico_City',
    utcOffsetLabel: 'UTC-6',
    currency: {
      code: 'MXN',
      nameEs: 'Peso mexicano',
      symbol: 'Mex$',
      useThousandsInput: false,
      defaultDailyBudget: 1600,
      fallbackRatePerUsd: 19.5,
      banknotes: [
        { value: 20, short: '$20', full: '20 MXN', note: 'Bicentenario', band: '#15803D' },
        { value: 50, short: '$50', full: '50 MXN', note: 'Ajolote rosa', band: '#DB2777' },
        { value: 100, short: '$100', full: '100 MXN', note: 'Rojo Sor Juana', band: '#DC2626' },
        { value: 200, short: '$200', full: '200 MXN', note: 'Verde', band: '#059669' },
        { value: 500, short: '$500', full: '500 MXN', note: 'Azul', band: '#2563EB' },
      ],
      streetPrices: [
        { label: 'Orden de 3 tacos al pastor', amount: 65 },
        { label: 'Metro CDMX', amount: 5 },
        { label: 'Agua fresca de horchata', amount: 35 },
        { label: 'Comida corrida completa', amount: 120 },
        { label: 'Mezcal artesanal', amount: 110 },
        { label: 'Museo Frida Kahlo', amount: 320 },
      ],
      bargainQuotes: [250, 600, 1200],
    },
    language: {
      nameEs: 'Español (México)',
      code: 'es',
      bcp47: 'es-MX',
      greeting: '¡Qué tal! / Buenos días',
      greetingPhonetic: 'Ke tal',
      taxiPromptLocal: 'Por favor, lléveme a este hotel',
      taxiPromptPhonetic: 'Por favor, lléveme a este hotel',
      guideName: 'Mateo',
      rideAppName: 'Uber / DiDi',
    },
    emergency: {
      ambulance: '911',
      police: '911',
      fire: '911',
      embassyName: 'Embajada de España en Ciudad de México',
      embassyAddress: 'Galileo 114, Polanco, 11560 Ciudad de México',
      embassyPhone: '+52 55 5282 2974',
      consularEmergencyPhone: '+52 55 4246 8136',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/mexico',
      phrases: [
        { local: '¡Necesito una ambulancia, por favor!', phonetic: 'Español local', es: '¡Necesito una ambulancia!' },
        { local: '¿Dónde está el hospital más cercano?', phonetic: 'Español local', es: '¿Dónde está el hospital más cercano?' },
      ],
    },
    cities: [
      { id: 'mx-cdmx', name: 'Ciudad de México', localName: 'CDMX', lat: 19.4326, lng: -99.1332, regionLabel: 'Centro', description: 'Museos de talla mundial, barrios arbolados de Roma y Condesa y cocina callejera inigualable.', sampleLandmarks: ['Zócalo y Templo Mayor', 'Museo Frida Kahlo (Coyoacán)', 'Bosque y Castillo de Chapultepec', 'Pirámides de Teotihuacán'] },
      { id: 'mx-oaxaca', name: 'Oaxaca', localName: 'Oaxaca de Juárez', lat: 17.0732, lng: -96.7266, regionLabel: 'Sur', description: 'Capital del mole, el mezcal artesanal y las ruinas zapotecas de Monte Albán.', sampleLandmarks: ['Templo de Santo Domingo', 'Zona Arqueológica de Monte Albán', 'Hierve el Agua'] },
      { id: 'mx-cancun', name: 'Riviera Maya / Cancún', localName: 'Cancún & Tulum', lat: 21.1619, lng: -86.8515, regionLabel: 'Yucatán', description: 'Cenotes cristalinos, Caribe turquesa y ruinas mayas frente al mar.', sampleLandmarks: ['Chichén Itzá', 'Ruinas Mayas de Tulum', 'Cenote Ik Kil'] },
    ],
    starterPhrases: [
      { id: 'mx-1', category: 'cortesia', spanish: 'Con permiso / Muy amable', vietnamese: '¿Mande? / Con permiso', phonetic: 'Mande = ¿Dígame?', toneTip: 'En México «¿Mande?» es la forma educada de pedir que repitan algo.', priority: true },
      { id: 'mx-2', category: 'comida', spanish: '¿Pica mucho esta salsa?', vietnamese: '¿Pica mucho esta salsa?', phonetic: 'Pregunta siempre antes de poner salsa', toneTip: 'La salsa verde cruda o de habanero suele picar bastante.', priority: true },
      { id: 'mx-3', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: '¿Me regala la cuenta, por favor?', phonetic: 'Me regala = Me trae', toneTip: 'La propina habitual en restaurantes es del 10% al 15%.', priority: true },
    ],
    starterDishes: [
      { id: 'mx-d1', nameVi: 'Tacos al Pastor', nameEs: 'Tacos de cerdo adobado con piña', phonetic: 'Ta-kos al pas-tor', region: 'Centro', category: 'Bocadillo / Street', description: 'Carne marinada en achiote cortada del trompo con piña asada, cilantro y cebolla.', ingredients: ['Tortilla de maíz', 'Cerdo adobado', 'Piña', 'Cilantro', 'Lima'], howToOrderTip: 'Pídelos «con todo» para incluir cilantro, cebolla y piña.', dietaryNotes: 'Sin gluten si la tortilla es 100% maíz.' },
      { id: 'mx-d2', nameVi: 'Mole Negro Oaxaqueño', nameEs: 'Salsa compleja de chiles, especias y cacao', phonetic: 'Mo-le ne-gro', region: 'Sur', category: 'Plato Principal', description: 'Receta ancestral de más de 25 ingredientes servida sobre pollo o enmoladas.', ingredients: ['Chiles secos', 'Cacao', 'Especias', 'Frutos secos'], howToOrderTip: 'Pruébalo en los mercados tradicionales de Oaxaca.', dietaryNotes: 'Suele llevar cacahuete, almendra y sésamo.' },
    ],
    starterPois: [
      makePoi('chapultepec', 'MX', 'Ciudad de México', 'Castillo de Chapultepec', 'Castillo de Chapultepec', 'Monumento', 19.4204, -99.1819, 95, '09:00 - 17:00', 'Único castillo real en Norteamérica, con vistas panorámicas a Paseo de la Reforma.', 'Cierra los lunes; ve temprano para caminar tranquilo por el bosque.'),
      makePoi('frida', 'MX', 'Ciudad de México', 'Museo Frida Kahlo (Casa Azul)', 'Casa Azul', 'Cultura', 19.3551, -99.1625, 320, '10:00 - 17:45', 'Hogar y estudio original de Frida Kahlo en el encantador barrio de Coyoacán.', 'Los boletos se agotan semanas antes; reserva solo en el sitio oficial.'),
    ],
    starterRestaurants: [
      makeRestaurant('el-vilsito', 'MX', 'Ciudad de México', 'Narvarte', 'Tacos El Vilsito', 'El Vilsito', 19.3935, -99.1526, 4.7, 9400, 1, 130, 'Street Food / Puesto Callejero', 'Tacos al pastor y gringa de queso', 'Taller mecánico de día y taquería legendaria de noche.', 'Llega a partir de las 20:00; lleva efectivo.'),
    ],
  },

  // =========================================================================
  // 7. ESTADOS UNIDOS
  // =========================================================================
  {
    code: 'US',
    nameEs: 'Estados Unidos',
    nativeName: 'United States',
    flag: '🇺🇸',
    continent: 'América',
    capital: 'Washington D. C.',
    timeZone: 'America/New_York',
    utcOffsetLabel: 'UTC-5 / -8',
    currency: {
      code: 'USD',
      nameEs: 'Dólar estadounidense',
      symbol: '$',
      useThousandsInput: false,
      defaultDailyBudget: 160,
      fallbackRatePerUsd: 1.0,
      banknotes: [
        { value: 1, short: '$1', full: '$1 USD', note: 'Verde', band: '#15803D' },
        { value: 5, short: '$5', full: '$5 USD', note: 'Verde/Violeta', band: '#7C3AED' },
        { value: 10, short: '$10', full: '$10 USD', note: 'Ámbar', band: '#D97706' },
        { value: 20, short: '$20', full: '$20 USD', note: 'Verde', band: '#059669' },
        { value: 50, short: '$50', full: '$50 USD', note: 'Rojo/Azul', band: '#2563EB' },
        { value: 100, short: '$100', full: '$100 USD', note: 'Azul/Dorado', band: '#0891B2' },
      ],
      streetPrices: [
        { label: 'Porción de pizza NYC', amount: 4 },
        { label: 'Metro NYC (OMNY)', amount: 2.9 },
        { label: 'Café de especialidad', amount: 5.5 },
        { label: 'Burger + patatas', amount: 18 },
        { label: 'Cena restaurante (+propina)', amount: 45 },
      ],
      bargainQuotes: [25, 60, 120],
    },
    language: {
      nameEs: 'Inglés',
      code: 'en',
      bcp47: 'en-US',
      greeting: 'Hi! How are you?',
      greetingPhonetic: 'Jai! Jau ar iu?',
      taxiPromptLocal: 'Please take me to this hotel',
      taxiPromptPhonetic: 'Plis teik mi tu dis joutel',
      guideName: 'Alex',
      rideAppName: 'Uber / Lyft',
    },
    emergency: {
      ambulance: '911',
      police: '911',
      fire: '911',
      embassyName: 'Embajada de España en Washington / Consulado NY',
      embassyAddress: '2375 Pennsylvania Ave NW, Washington, DC 20037',
      embassyPhone: '+1 202 452 0100',
      consularEmergencyPhone: '+1 202 728 2330',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/washington',
      phrases: [
        { local: 'I need urgent medical help!', phonetic: 'Ai nid er-yent me-di-kal jelp!', es: '¡Necesito ayuda médica urgente!' },
        { local: 'Please call 911!', phonetic: 'Plis kol nain-uan-uan!', es: '¡Por favor llame al 911!' },
        { local: 'I lost my passport.', phonetic: 'Ai lost mai pas-port.', es: 'He perdido mi pasaporte.' },
      ],
    },
    cities: [
      { id: 'us-nyc', name: 'Nueva York', localName: 'New York City', lat: 40.7128, lng: -74.006, regionLabel: 'Costa Este', description: 'Rascacielos icónicos, Central Park, Broadway y gastronomía de todo el planeta.', sampleLandmarks: ['Central Park', 'Puente de Brooklyn', 'Estatua de la Libertad', 'Museo Metropolitano (The Met)'] },
      { id: 'us-sf', name: 'San Francisco', localName: 'San Francisco', lat: 37.7749, lng: -122.4194, regionLabel: 'California', description: 'Colinas en tranvía, Golden Gate, bahía brumosa y cultura culinaria.', sampleLandmarks: ['Puente Golden Gate', 'Alcatraz', 'Fisherman’s Wharf'] },
      { id: 'us-la', name: 'Los Ángeles', localName: 'Los Angeles', lat: 34.0522, lng: -118.2437, regionLabel: 'California', description: 'Cine, playas de Santa Mónica, Observatorio Griffith y tacos de primera.', sampleLandmarks: ['Observatorio Griffith', 'Muelle de Santa Mónica', 'Museo Getty'] },
    ],
    starterPhrases: [
      { id: 'us-1', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'Could we get the check, please?', phonetic: 'Kud ui guet de chek, plis?', toneTip: 'Recuerda sumar impuestos estatales y 18%–20% de propina en mesa.', priority: true },
      { id: 'us-2', category: 'compras', spanish: '¿El impuesto está incluido?', vietnamese: 'Is tax included in this price?', phonetic: 'Is taks in-klu-ded?', toneTip: 'Los precios en etiqueta no suelen incluir el sales tax.', priority: true },
      { id: 'us-3', category: 'comida', spanish: 'Agua del grifo, por favor', vietnamese: 'Tap water, please', phonetic: 'Tap uo-ter, plis', priority: true },
    ],
    starterDishes: [
      { id: 'us-d1', nameVi: 'New York Pastrami Sandwich', nameEs: 'Sándwich de pastrami en pan de centeno', phonetic: 'Pas-tra-mi', region: 'Norte', category: 'Bocadillo / Street', description: 'Carne ahumada especiada cortada a mano con mostaza picante y pepinillos.', ingredients: ['Ternera pastrami', 'Pan de centeno', 'Mostaza'], howToOrderTip: 'Un solo sándwich da fácilmente para compartir entre dos.', dietaryNotes: 'Contiene gluten y carne.' },
    ],
    starterPois: [
      makePoi('central-park', 'US', 'Nueva York', 'Central Park', 'Central Park', 'Naturaleza', 40.7829, -73.9654, 0, '06:00 - 01:00', 'Pulmón verde de 341 hectáreas en el corazón de Manhattan.', 'Cruza Bow Bridge y pasa por Bethesda Terrace al atardecer.'),
      makePoi('brooklyn-bridge', 'US', 'Nueva York', 'Puente de Brooklyn', 'Brooklyn Bridge', 'Monumento', 40.7061, -73.9969, 0, '24h', 'Puente colgante histórico de 1883 con vistas inmejorables del skyline.', 'Crúzalo desde Brooklyn hacia Manhattan para tener el skyline siempre de frente.'),
    ],
    starterRestaurants: [
      makeRestaurant('katzs-deli', 'US', 'Nueva York', 'Lower East Side', 'Katz’s Delicatessen', 'Katz’s Delicatessen', 40.7223, -73.9874, 4.6, 36000, 3, 29, 'Restaurante Tradicional', 'Pastrami on Rye Sandwich', 'Delicatessen legendaria de Manhattan desde 1888.', 'No pierdas el ticket de papel que te dan al entrar; lo piden al salir.'),
    ],
  },

  // =========================================================================
  // 8. COREA DEL SUR
  // =========================================================================
  {
    code: 'KR',
    nameEs: 'Corea del Sur',
    nativeName: '대한민국',
    flag: '🇰🇷',
    continent: 'Asia',
    capital: 'Seúl',
    timeZone: 'Asia/Seoul',
    utcOffsetLabel: 'UTC+9',
    currency: {
      code: 'KRW',
      nameEs: 'Won surcoreano',
      symbol: '₩',
      useThousandsInput: false,
      defaultDailyBudget: 95000,
      fallbackRatePerUsd: 1380,
      banknotes: [
        { value: 1000, short: '1.000 ₩', full: '1.000 ₩', note: 'Azul', band: '#2563EB' },
        { value: 5000, short: '5.000 ₩', full: '5.000 ₩', note: 'Naranja', band: '#EA580C' },
        { value: 10000, short: '10.000 ₩', full: '10.000 ₩', note: 'Verde', band: '#15803D' },
        { value: 50000, short: '50.000 ₩', full: '50.000 ₩', note: 'Amarillo dorado', band: '#CA8A04' },
      ],
      streetPrices: [
        { label: 'Metro Seúl (T-money)', amount: 1400 },
        { label: 'Tteokbokki callejero', amount: 4500 },
        { label: 'Americano helado', amount: 4000 },
        { label: 'Bibimbap completo', amount: 11000 },
        { label: 'Barbacoa coreana (p/p)', amount: 22000 },
      ],
      bargainQuotes: [15000, 35000, 70000],
    },
    language: {
      nameEs: 'Coreano',
      code: 'ko',
      bcp47: 'ko-KR',
      greeting: '안녕하세요',
      greetingPhonetic: 'An-nyong-ha-se-yo',
      taxiPromptLocal: '이 호텔로 가주세요',
      taxiPromptPhonetic: 'I jo-tel-lo ga-yu-se-yo',
      guideName: 'Min-ji',
      rideAppName: 'Kakao T / Uber',
    },
    emergency: {
      ambulance: '119',
      police: '112',
      fire: '119',
      embassyName: 'Embajada de España en Seúl',
      embassyAddress: '17 Hannamdaero 36-gil, Yongsan-gu, Seúl',
      embassyPhone: '+82 2 794 3581',
      consularEmergencyPhone: '+82 10 3793 5706',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/seul',
      phrases: [
        { local: '도와주세요!', phonetic: 'Do-ua-yu-se-yo!', es: '¡Ayuda, por favor!' },
        { local: '구급차를 불러주세요!', phonetic: 'Gu-gup-cha-reul bul-lo-yu-se-yo!', es: '¡Llame a una ambulancia!' },
        { local: '여권을 잃어버렸어요.', phonetic: 'Yo-kuon-eul i-ro-bo-ryo-so-yo.', es: 'He perdido mi pasaporte.' },
      ],
    },
    cities: [
      { id: 'kr-seoul', name: 'Seúl', localName: '서울', lat: 37.5665, lng: 126.978, regionLabel: 'Capital', description: 'Palacios Joseon, barrios hanok de Bukchon, mercados nocturnos y diseño vanguardista.', sampleLandmarks: ['Palacio Gyeongbokgung', 'Bukchon Hanok Village', 'Mercado Gwangjang', 'Torre N Seoul'] },
      { id: 'kr-busan', name: 'Busan', localName: '부산', lat: 35.1796, lng: 129.0756, regionLabel: 'Sur', description: 'Ciudad portuaria colorida: Gamcheon Culture Village, templos junto al mar y playa Haeundae.', sampleLandmarks: ['Gamcheon Culture Village', 'Templo Haedong Yonggungsa', 'Mercado Jagalchi'] },
    ],
    starterPhrases: [
      { id: 'kr-1', category: 'cortesia', spanish: 'Hola', vietnamese: '안녕하세요', phonetic: 'An-nyong-ha-se-yo', priority: true },
      { id: 'kr-2', category: 'cortesia', spanish: 'Gracias', vietnamese: '감사합니다', phonetic: 'Kam-sa-ham-ni-da', priority: true },
      { id: 'kr-3', category: 'comida', spanish: 'Sin picante, por favor', vietnamese: '안 맵게 해주세요', phonetic: 'An mep-ke je-yu-se-yo', priority: true },
      { id: 'kr-4', category: 'compras', spanish: '¿Cuánto cuesta?', vietnamese: '얼마예요?', phonetic: 'Ol-ma-ye-yo?', priority: true },
    ],
    starterDishes: [
      { id: 'kr-d1', nameVi: '비빔밥 (Bibimbap)', nameEs: 'Bol de arroz con verduras, huevo y pasta gochujang', phonetic: 'Bi-bim-bap', region: 'Nacional', category: 'Plato Principal', description: 'Arroz caliente coronado con verduras salteadas, carne opcional y salsa picante dulce.', ingredients: ['Arroz', 'Espinacas', 'Zanahoria', 'Huevo', 'Gochujang'], howToOrderTip: 'Mezcla todo enérgicamente con la cuchara antes de comer.', dietaryNotes: 'Fácil de pedir sin carne.' },
    ],
    starterPois: [
      makePoi('gyeongbokgung', 'KR', 'Seúl', 'Palacio Gyeongbokgung', '경복궁', 'Monumento', 37.5796, 126.977, 3000, '09:00 - 18:00', 'El mayor de los cinco palacios reales de la dinastía Joseon.', 'Si vistes un hanbok tradicional alquilado, la entrada es gratuita.'),
      makePoi('gwangjang', 'KR', 'Seúl', 'Mercado Gwangjang', '광장시장', 'Mercado', 37.57, 126.9997, 0, '09:00 - 22:00', 'Mercado centenario famoso por sus tortitas bindaetteok y fideos cortados a cuchillo.', 'Lleva algo de efectivo para los puestos callejeros interiores.'),
    ],
    starterRestaurants: [
      makeRestaurant('myeongdong-kyoja', 'KR', 'Seúl', 'Myeongdong', 'Myeongdong Kyoja', '명동교자', 37.5625, 126.9856, 4.5, 12400, 1, 11000, 'Restaurante Tradicional', 'Kalguksu (fideos artesanales) y Mandu', 'Institución Bib Gourmand con más de 50 años de historia.', 'El kimchi de ajo aquí es famoso por ser intenso y picante.'),
    ],
  },

  // =========================================================================
  // 9. MARRUECOS
  // =========================================================================
  {
    code: 'MA',
    nameEs: 'Marruecos',
    nativeName: 'المغرب',
    flag: '🇲🇦',
    continent: 'África',
    capital: 'Rabat',
    timeZone: 'Africa/Casablanca',
    utcOffsetLabel: 'UTC+1',
    currency: {
      code: 'MAD',
      nameEs: 'Dírham marroquí',
      symbol: 'DH',
      useThousandsInput: false,
      defaultDailyBudget: 600,
      fallbackRatePerUsd: 9.9,
      banknotes: [
        { value: 20, short: '20 DH', full: '20 MAD', note: 'Violeta', band: '#7C3AED' },
        { value: 50, short: '50 DH', full: '50 MAD', note: 'Verde', band: '#15803D' },
        { value: 100, short: '100 DH', full: '100 MAD', note: 'Marrón', band: '#B45309' },
        { value: 200, short: '200 DH', full: '200 MAD', note: 'Azul', band: '#2563EB' },
      ],
      streetPrices: [
        { label: 'Té a la menta', amount: 15 },
        { label: 'Zumo de naranja natural', amount: 10 },
        { label: 'Tajine tradicional', amount: 75 },
        { label: 'Petit taxi urbano', amount: 25 },
        { label: 'Entrada Palacio Bahía', amount: 70 },
      ],
      bargainQuotes: [150, 350, 700],
    },
    language: {
      nameEs: 'Árabe (Darija) / Francés',
      code: 'ar',
      bcp47: 'ar-MA',
      greeting: 'السلام عليكم',
      greetingPhonetic: 'Sa-lam a-lei-kum',
      taxiPromptLocal: 'عافاك ديني لهاد الأوطيل',
      taxiPromptPhonetic: 'A-fak di-ni l-had l-o-tel',
      guideName: 'Youssef',
      rideAppName: 'Careem / Petit Taxi',
    },
    emergency: {
      ambulance: '15',
      police: '19',
      fire: '15',
      embassyName: 'Embajada de España en Rabat',
      embassyAddress: 'Rue Aïn Khalouiya, Souissi, Rabat',
      embassyPhone: '+212 537 63 39 00',
      consularEmergencyPhone: '+212 660 91 56 47',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/rabat',
      phrases: [
        { local: 'عاوني عافاك!', phonetic: 'A-u-ni a-fak!', es: '¡Ayúdeme, por favor!' },
        { local: 'عيط للإسعاف عافاك!', phonetic: 'A-yet l-is-af a-fak!', es: '¡Llame a una ambulancia!' },
      ],
    },
    cities: [
      { id: 'ma-marrakech', name: 'Marrakech', localName: 'مراكش', lat: 31.6295, lng: -7.9811, regionLabel: 'Sur', description: 'La Ciudad Roja: zocos aromáticos, riads escondidos y la vibrante Jemaa el-Fnaa.', sampleLandmarks: ['Plaza Jemaa el-Fnaa', 'Palacio de la Bahía', 'Jardín Majorelle', 'Madraza de Ben Youssef'] },
      { id: 'ma-fez', name: 'Fez', localName: 'فاس', lat: 34.0181, lng: -5.0078, regionLabel: 'Norte', description: 'La medina peatonal más grande del mundo y las históricas curtidurías Chouara.', sampleLandmarks: ['Medina de Fez el-Bali', 'Curtiduría Chouara', 'Madraza Bou Inania'] },
      { id: 'ma-chefchaouen', name: 'Chefchaouen', localName: 'شفشاون', lat: 35.1688, lng: -5.2636, regionLabel: 'Rif', description: 'La Perla Azul en las montañas del Rif.', sampleLandmarks: ['Plaza Uta el-Hammam', 'Mezquita Española'] },
    ],
    starterPhrases: [
      { id: 'ma-1', category: 'cortesia', spanish: 'Hola (la paz sea contigo)', vietnamese: 'السلام عليكم', phonetic: 'Sa-lam a-lei-kum', priority: true },
      { id: 'ma-2', category: 'cortesia', spanish: 'Gracias', vietnamese: 'شكراً', phonetic: 'Shu-kran', priority: true },
      { id: 'ma-3', category: 'compras', spanish: '¿Cuánto cuesta?', vietnamese: 'بشحال هذا؟', phonetic: 'Bsh-hal ha-da?', toneTip: 'En los zocos el regateo cordial es parte de la cultura.', priority: true },
      { id: 'ma-4', category: 'cortesia', spanish: 'No, gracias', vietnamese: 'لا، شكراً', phonetic: 'La, shu-kran', priority: true },
    ],
    starterDishes: [
      { id: 'ma-d1', nameVi: 'طاجين (Tajine)', nameEs: 'Guiso lento en cazuela de barro', phonetic: 'Ta-yin', region: 'Nacional', category: 'Plato Principal', description: 'Cordero, pollo o verduras estofadas con limón encurtido, aceitunas y especias ras el hanout.', ingredients: ['Pollo/cordero/verduras', 'Azafrán', 'Limón encurtido', 'Aceitunas'], howToOrderTip: 'Se disfruta mojando pan khobz recién hecho.', dietaryNotes: 'Opciones vegetarianas en todos los locales.' },
    ],
    starterPois: [
      makePoi('bahia', 'MA', 'Marrakech', 'Palacio de la Bahía', 'قصر الباهية', 'Monumento', 31.6216, -7.9818, 70, '09:00 - 17:00', 'Obra cumbre de la arquitectura islámica y marroquí del siglo XIX.', 'Visita a primera hora para fotografiar el gran patio de mármol casi vacío.'),
      makePoi('majorelle', 'MA', 'Marrakech', 'Jardín Majorelle', 'حديقة ماجوريل', 'Naturaleza', 31.6417, -8.0029, 170, '08:30 - 18:00', 'Jardín botánico de azul cobalto restaurado por Yves Saint Laurent.', 'Es obligatorio comprar la entrada online con franja horaria.'),
    ],
    starterRestaurants: [
      makeRestaurant('nomad-marrakech', 'MA', 'Marrakech', 'Rahba Kedima', 'Nomad Marrakech', 'Nomad', 31.6299, -7.9869, 4.5, 5800, 2, 160, 'Bistró / Fusión', 'Tajine moderno de cordero y especias', 'Terraza panorámica sobre la plaza de las especias en la medina.', 'Reserva mesa en la terraza superior al atardecer.'),
    ],
  },

  // =========================================================================
  // 10. REINO UNIDO
  // =========================================================================
  {
    code: 'GB',
    nameEs: 'Reino Unido',
    nativeName: 'United Kingdom',
    flag: '🇬🇧',
    continent: 'Europa',
    capital: 'Londres',
    timeZone: 'Europe/London',
    utcOffsetLabel: 'UTC+0/+1',
    currency: {
      code: 'GBP',
      nameEs: 'Libra esterlina',
      symbol: '£',
      useThousandsInput: false,
      defaultDailyBudget: 110,
      fallbackRatePerUsd: 0.78,
      banknotes: [
        { value: 5, short: '£5', full: '5 GBP', note: 'Turquesa', band: '#0891B2' },
        { value: 10, short: '£10', full: '10 GBP', note: 'Naranja', band: '#EA580C' },
        { value: 20, short: '£20', full: '20 GBP', note: 'Violeta', band: '#7C3AED' },
        { value: 50, short: '£50', full: '50 GBP', note: 'Rojo', band: '#DC2626' },
      ],
      streetPrices: [
        { label: 'Flat white', amount: 3.8 },
        { label: 'Metro Londres (zona 1)', amount: 2.8 },
        { label: 'Pinta en pub', amount: 6.8 },
        { label: 'Fish & Chips', amount: 15 },
        { label: 'Comida en Borough Market', amount: 11 },
      ],
      bargainQuotes: [20, 45, 90],
    },
    language: {
      nameEs: 'Inglés',
      code: 'en',
      bcp47: 'en-GB',
      greeting: 'Hello / Cheers!',
      greetingPhonetic: 'Je-lou / Chirs',
      taxiPromptLocal: 'Could you take me to this hotel, please?',
      taxiPromptPhonetic: 'Kud iu teik mi tu dis joutel, plis?',
      guideName: 'Oliver',
      rideAppName: 'Uber / Bolt / Black Cab',
    },
    emergency: {
      ambulance: '999',
      police: '999',
      fire: '999',
      embassyName: 'Embajada de España en Londres',
      embassyAddress: '39 Chesham Place, London SW1X 8SB',
      embassyPhone: '+44 20 7235 5555',
      consularEmergencyPhone: '+44 77 1276 4151',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/londres',
      phrases: [
        { local: 'Please call an ambulance!', phonetic: 'Plis kol an am-biu-lans!', es: '¡Por favor llame a una ambulancia!' },
        { local: 'I need urgent help.', phonetic: 'Ai nid er-yent jelp.', es: 'Necesito ayuda urgente.' },
      ],
    },
    cities: [
      { id: 'gb-london', name: 'Londres', localName: 'London', lat: 51.5074, lng: -0.1278, regionLabel: 'Inglaterra', description: 'Museos gratuitos de clase mundial, mercados gastronómicos, parques reales y pubs históricos.', sampleLandmarks: ['Big Ben y Abadía de Westminster', 'Torre de Londres', 'Museo Británico', 'Borough Market'] },
      { id: 'gb-edinburgh', name: 'Edimburgo', localName: 'Edinburgh', lat: 55.9533, lng: -3.1883, regionLabel: 'Escocia', description: 'Castillo medieval sobre roca volcánica, Royal Mile y colinas verdes.', sampleLandmarks: ['Castillo de Edimburgo', 'Royal Mile', 'Arthur’s Seat'] },
    ],
    starterPhrases: [
      { id: 'gb-1', category: 'cortesia', spanish: 'Disculpe / Muchas gracias', vietnamese: 'Excuse me / Cheers, thanks!', phonetic: 'Eks-kius mi / Chirs', priority: true },
      { id: 'gb-2', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'Could I have the bill, please?', phonetic: 'Kud ai jav de bil, plis?', priority: true },
    ],
    starterDishes: [
      { id: 'gb-d1', nameVi: 'Fish & Chips', nameEs: 'Bacalao rebozado con patatas y puré de guisantes', phonetic: 'Fish an chips', region: 'Nacional', category: 'Plato Principal', description: 'Clásico británico crujiente servido con vinagre de malta y salsa tártara.', ingredients: ['Bacalao', 'Patatas', 'Guisantes'], howToOrderTip: 'Pídelo con «mushy peas» para la experiencia completa.', dietaryNotes: 'Contiene pescado y gluten.' },
    ],
    starterPois: [
      makePoi('british-museum', 'GB', 'Londres', 'Museo Británico', 'British Museum', 'Cultura', 51.5194, -0.127, 0, '10:00 - 17:00', 'Dos millones de años de historia humana: Piedra Rosetta y frisos del Partenón.', 'Entrada gratuita; reserva franja horaria online para entrar sin cola.'),
      makePoi('tower-london', 'GB', 'Londres', 'Torre de Londres y Tower Bridge', 'Tower of London', 'Monumento', 51.5081, -0.0759, 34, '09:00 - 17:30', 'Fortaleza normanda a orillas del Támesis que custodia las Joyas de la Corona.', 'Únete a un recorrido guiado gratuito con los Yeoman Warders (Beefeaters).'),
    ],
    starterRestaurants: [
      makeRestaurant('dishoom-shoreditch', 'GB', 'Londres', 'Shoreditch', 'Dishoom Shoreditch', 'Dishoom', 51.5245, -0.0766, 4.7, 9200, 2, 28, 'Restaurante Tradicional', 'Black Daal y Bacon Naan Roll', 'Homenaje a los antiguos cafés iraníes de Bombay, favorito indiscutible de Londres.', 'Su desayuno es igual de célebre que la cena.'),
    ],
  },

  // =========================================================================
  // 11. PORTUGAL
  // =========================================================================
  {
    code: 'PT',
    nameEs: 'Portugal',
    nativeName: 'Portugal',
    flag: '🇵🇹',
    continent: 'Europa',
    capital: 'Lisboa',
    timeZone: 'Europe/Lisbon',
    utcOffsetLabel: 'UTC+0/+1',
    currency: {
      code: 'EUR',
      nameEs: 'Euro',
      symbol: '€',
      useThousandsInput: false,
      defaultDailyBudget: 75,
      fallbackRatePerUsd: 0.9,
      banknotes: [
        { value: 5, short: '5 €', full: '5 €', note: 'Gris', band: '#64748B' },
        { value: 10, short: '10 €', full: '10 €', note: 'Rojo', band: '#DC2626' },
        { value: 20, short: '20 €', full: '20 €', note: 'Azul', band: '#2563EB' },
        { value: 50, short: '50 €', full: '50 €', note: 'Naranja', band: '#EA580C' },
      ],
      streetPrices: [
        { label: 'Pastel de Nata + Bica', amount: 2.5 },
        { label: 'Tranvía / Metro Lisboa', amount: 1.85 },
        { label: 'Bifana tradicional', amount: 4 },
        { label: 'Comida en tasca', amount: 14 },
        { label: 'Vinho Verde (copa)', amount: 4 },
      ],
      bargainQuotes: [15, 30, 60],
    },
    language: {
      nameEs: 'Portugués',
      code: 'pt',
      bcp47: 'pt-PT',
      greeting: 'Olá / Bom dia',
      greetingPhonetic: 'O-lá / Bom dí-a',
      taxiPromptLocal: 'Por favor, leve-me a este hotel',
      taxiPromptPhonetic: 'Por fa-vor, le-ve-me a esh-te o-tel',
      guideName: 'Tiago',
      rideAppName: 'Bolt / Uber',
    },
    emergency: {
      ambulance: '112',
      police: '112',
      fire: '112',
      embassyName: 'Embajada de España en Lisboa',
      embassyAddress: 'Rua do Salitre 1, 1269-052 Lisboa',
      embassyPhone: '+351 21 347 2381',
      consularEmergencyPhone: '+351 91 726 7420',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/lisboa',
      phrases: [
        { local: 'Preciso de ajuda urgente!', phonetic: 'Pre-si-zu de a-yu-da ur-yen-te!', es: '¡Necesito ayuda urgente!' },
        { local: 'Chame uma ambulância, por favor!', phonetic: 'Sha-me u-ma am-bu-lan-sia!', es: '¡Llame a una ambulancia!' },
      ],
    },
    cities: [
      { id: 'pt-lisbon', name: 'Lisboa', localName: 'Lisboa', lat: 38.7223, lng: -9.1393, regionLabel: 'Centro', description: 'Siete colinas, azulejos, miradores sobre el Tajo y tranvías históricos.', sampleLandmarks: ['Torre de Belém', 'Monasterio de los Jerónimos', 'Barrio de Alfama y Castillo de San Jorge', 'Plaza del Comercio'] },
      { id: 'pt-porto', name: 'Oporto', localName: 'Porto', lat: 41.1579, lng: -8.6291, regionLabel: 'Norte', description: 'Bodegas sobre el Duero, Puente Dom Luís I y Librería Lello.', sampleLandmarks: ['Ribeira y Puente Dom Luís I', 'Librería Lello', 'Estación de São Bento'] },
    ],
    starterPhrases: [
      { id: 'pt-1', category: 'cortesia', spanish: 'Muchas gracias', vietnamese: 'Muito obrigado / obrigada', phonetic: 'Mui-tu o-bri-ga-du / da', priority: true },
      { id: 'pt-2', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'A conta, se faz favor', phonetic: 'A kon-ta, se fash fa-vor', priority: true },
      { id: 'pt-3', category: 'comida', spanish: 'Un café solo, por favor', vietnamese: 'Uma bica, por favor', phonetic: 'U-ma bi-ka', toneTip: 'En Lisboa el espresso se llama «bica» y en Oporto «cimbalino».', priority: true },
    ],
    starterDishes: [
      { id: 'pt-d1', nameVi: 'Bacalhau à Brás', nameEs: 'Bacalao desmigado con patata paja y huevo', phonetic: 'Ba-ka-llau a brash', region: 'Nacional', category: 'Plato Principal', description: 'Uno de los platos más queridos de Portugal, coronado con aceitunas negras y perejil.', ingredients: ['Bacalao', 'Patata paja', 'Huevo', 'Cebolla', 'Aceitunas'], howToOrderTip: 'Acompáñalo de un Vinho Verde bien frío.', dietaryNotes: 'Contiene pescado y huevo.' },
    ],
    starterPois: [
      makePoi('jeronimos', 'PT', 'Lisboa', 'Monasterio de los Jerónimos', 'Mosteiro dos Jerónimos', 'Monumento', 38.6979, -9.2067, 12, '09:30 - 17:30', 'Joya del arte manuelino Patrimonio de la Humanidad en el barrio de Belém.', 'A dos pasos están los originales Pastéis de Belém desde 1837.'),
    ],
    starterRestaurants: [
      makeRestaurant('pasteis-belem', 'PT', 'Lisboa', 'Belém', 'Pastéis de Belém', 'Pastéis de Belém', 38.6975, -9.2032, 4.7, 74000, 1, 5, 'Café de Especialidad', 'Pastel de Belém tibio con canela', 'Receta secreta de los monjes del monasterio desde 1837.', 'La cola para sentarse dentro suele avanzar mucho más rápido de lo que parece.'),
    ],
  },

  // =========================================================================
  // 12. GRECIA
  // =========================================================================
  {
    code: 'GR',
    nameEs: 'Grecia',
    nativeName: 'Ελλάδα',
    flag: '🇬🇷',
    continent: 'Europa',
    capital: 'Atenas',
    timeZone: 'Europe/Athens',
    utcOffsetLabel: 'UTC+2/+3',
    currency: {
      code: 'EUR',
      nameEs: 'Euro',
      symbol: '€',
      useThousandsInput: false,
      defaultDailyBudget: 85,
      fallbackRatePerUsd: 0.9,
      banknotes: [
        { value: 5, short: '5 €', full: '5 €', note: 'Gris', band: '#64748B' },
        { value: 10, short: '10 €', full: '10 €', note: 'Rojo', band: '#DC2626' },
        { value: 20, short: '20 €', full: '20 €', note: 'Azul', band: '#2563EB' },
        { value: 50, short: '50 €', full: '50 €', note: 'Naranja', band: '#EA580C' },
      ],
      streetPrices: [
        { label: 'Gyros pita callejero', amount: 4 },
        { label: 'Freddo Espresso', amount: 3 },
        { label: 'Ensalada griega (Horiatiki)', amount: 9 },
        { label: 'Cena en taberna', amount: 20 },
        { label: 'Entrada Acrópolis', amount: 20 },
      ],
      bargainQuotes: [15, 35, 70],
    },
    language: {
      nameEs: 'Griego',
      code: 'el',
      bcp47: 'el-GR',
      greeting: 'Γεια σας',
      greetingPhonetic: 'Ya sas',
      taxiPromptLocal: 'Παρακαλώ, πηγαίνετέ με σε αυτό το ξενοδοχείο',
      taxiPromptPhonetic: 'Pa-ra-ka-ló, pi-ye-ne-te me se af-tó to kse-no-do-jí-o',
      guideName: 'Nikos',
      rideAppName: 'FreeNow / Uber',
    },
    emergency: {
      ambulance: '166',
      police: '100',
      fire: '199',
      embassyName: 'Embajada de España en Atenas',
      embassyAddress: 'Dionysiou Areopagitou 21, 117 42 Atenas',
      embassyPhone: '+30 210 921 3123',
      consularEmergencyPhone: '+30 694 422 2922',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/atenas',
      phrases: [
        { local: 'Βοήθεια, παρακαλώ!', phonetic: 'Vo-í-thi-a, pa-ra-ka-ló!', es: '¡Ayuda, por favor!' },
        { local: 'Καλέστε ασθενοφόρο!', phonetic: 'Ka-lés-te as-the-no-fó-ro!', es: '¡Llame a una ambulancia!' },
      ],
    },
    cities: [
      { id: 'gr-athens', name: 'Atenas', localName: 'Αθήνα', lat: 37.9838, lng: 23.7275, regionLabel: 'Ática', description: 'La Acrópolis, barrios blancos de Plaka y Anafiotika y tabernas con vistas al Partenón.', sampleLandmarks: ['Acrópolis y Partenón', 'Museo de la Acrópolis', 'Barrio de Plaka y Anafiotika', 'Ágora Antigua'] },
      { id: 'gr-santorini', name: 'Santorini', localName: 'Σαντορίνη', lat: 36.3932, lng: 25.4615, regionLabel: 'Cícladas', description: 'Pueblos blancos colgados sobre la caldera volcánica y atardeceres en Oia.', sampleLandmarks: ['Oia y su caldera', 'Fira', 'Yacimiento de Akrotiri'] },
    ],
    starterPhrases: [
      { id: 'gr-1', category: 'cortesia', spanish: 'Hola / Gracias', vietnamese: 'Γεια σας / Ευχαριστώ', phonetic: 'Ya sas / Ef-ja-ris-tó', priority: true },
      { id: 'gr-2', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'Τον λογαριασμό, παρακαλώ', phonetic: 'Ton lo-ga-rias-mó, pa-ra-ka-ló', priority: true },
    ],
    starterDishes: [
      { id: 'gr-d1', nameVi: 'Μουσακάς (Moussaka)', nameEs: 'Pastel horneado de berenjena y bechamel', phonetic: 'Mu-sa-kás', region: 'Nacional', category: 'Plato Principal', description: 'Capas de berenjena asada, carne especiada con canela y cremosa bechamel gratinada.', ingredients: ['Berenjena', 'Carne picada', 'Tomate', 'Bechamel'], howToOrderTip: 'Se disfruta mejor templada en una taberna familiar.', dietaryNotes: 'Contiene lácteos y gluten.' },
    ],
    starterPois: [
      makePoi('acropolis', 'GR', 'Atenas', 'Acrópolis y Partenón', 'Ακρόπολη Αθηνών', 'Monumento', 37.9715, 23.7257, 20, '08:00 - 20:00', 'Santuario clásico del siglo V a. C. que domina el horizonte ateniense.', 'Entra a las 08:00 en punto para evitar el calor y los cruceros.'),
    ],
    starterRestaurants: [
      makeRestaurant('kostas-souvlaki', 'GR', 'Atenas', 'Syntagma', 'Kostas Souvlaki', 'Ο Κώστας', 37.9769, 23.7327, 4.7, 4100, 1, 5, 'Street Food / Puesto Callejero', 'Souvlaki pita con yogur y tomate', 'Puesto legendario ateniense abierto desde 1950.', 'Solo abre al mediodía y cierra cuando se acaba el pan pita.'),
    ],
  },

  // =========================================================================
  // 13. TURQUÍA
  // =========================================================================
  {
    code: 'TR',
    nameEs: 'Turquía',
    nativeName: 'Türkiye',
    flag: '🇹🇷',
    continent: 'Asia',
    capital: 'Ankara',
    timeZone: 'Europe/Istanbul',
    utcOffsetLabel: 'UTC+3',
    currency: {
      code: 'TRY',
      nameEs: 'Lira turca',
      symbol: '₺',
      useThousandsInput: false,
      defaultDailyBudget: 2500,
      fallbackRatePerUsd: 35,
      banknotes: [
        { value: 20, short: '20 ₺', full: '20 TRY', note: 'Verde', band: '#15803D' },
        { value: 50, short: '50 ₺', full: '50 TRY', note: 'Naranja', band: '#EA580C' },
        { value: 100, short: '100 ₺', full: '100 TRY', note: 'Azul', band: '#2563EB' },
        { value: 200, short: '200 ₺', full: '200 TRY', note: 'Violeta', band: '#7C3AED' },
      ],
      streetPrices: [
        { label: 'Té turco (Çay)', amount: 30 },
        { label: 'Simit callejero', amount: 20 },
        { label: 'Dürüm / Kebab', amount: 220 },
        { label: 'Ferry por el Bósforo', amount: 35 },
        { label: 'Baklava artesanal', amount: 180 },
      ],
      bargainQuotes: [500, 1200, 3000],
    },
    language: {
      nameEs: 'Turco',
      code: 'tr',
      bcp47: 'tr-TR',
      greeting: 'Merhaba',
      greetingPhonetic: 'Mer-ja-ba',
      taxiPromptLocal: 'Lütfen beni bu otele götürün',
      taxiPromptPhonetic: 'Lüt-fen be-ni bu o-te-le gö-tü-rün',
      guideName: 'Emre',
      rideAppName: 'BiTaksi / Uber',
    },
    emergency: {
      ambulance: '112',
      police: '112',
      fire: '112',
      embassyName: 'Embajada de España en Ankara / Consulado Estambul',
      embassyAddress: 'Karanfil Aralığı Sok. 16, Levent, Estambul',
      embassyPhone: '+90 212 270 7410',
      consularEmergencyPhone: '+90 532 547 4943',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/ankara',
      phrases: [
        { local: 'Yardım edin lütfen!', phonetic: 'Yar-dim e-din lüt-fen!', es: '¡Ayúdeme, por favor!' },
        { local: 'Ambulans çağırın!', phonetic: 'Am-bu-lans cha-i-rin!', es: '¡Llame a una ambulancia!' },
      ],
    },
    cities: [
      { id: 'tr-istanbul', name: 'Estambul', localName: 'İstanbul', lat: 41.0082, lng: 28.9784, regionLabel: 'Bósforo', description: 'Entre Europa y Asia: Santa Sofía, Mezquita Azul, bazares históricos y cafés de Karaköy.', sampleLandmarks: ['Santa Sofía (Ayasofya)', 'Mezquita Azul', 'Gran Bazar', 'Palacio de Topkapi'] },
      { id: 'tr-cappadocia', name: 'Capadocia (Göreme)', localName: 'Kapadokya', lat: 38.6431, lng: 34.8289, regionLabel: 'Anatolia', description: 'Chimeneas de hadas, ciudades subterráneas y amaneceres en globo aerostático.', sampleLandmarks: ['Museo al Aire Libre de Göreme', 'Valle del Amor', 'Castillo de Uçhisar'] },
    ],
    starterPhrases: [
      { id: 'tr-1', category: 'cortesia', spanish: 'Hola / Gracias', vietnamese: 'Merhaba / Teşekkür ederim', phonetic: 'Mer-ja-ba / Te-she-kür e-de-rim', priority: true },
      { id: 'tr-2', category: 'compras', spanish: '¿Cuánto cuesta?', vietnamese: 'Ne kadar?', phonetic: 'Ne ka-dar?', priority: true },
      { id: 'tr-3', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'Hesap lütfen', phonetic: 'Je-sap lüt-fen', priority: true },
    ],
    starterDishes: [
      { id: 'tr-d1', nameVi: 'İskender Kebap', nameEs: 'Cordero asado sobre pan pita con salsa de tomate y yogur', phonetic: 'Is-ken-der ke-bap', region: 'Norte', category: 'Plato Principal', description: 'Finas lonchas de cordero regadas con mantequilla fundida y yogur fresco.', ingredients: ['Cordero', 'Pan pide', 'Salsa de tomate', 'Yogur'], howToOrderTip: 'Pídelo acompañado de Ayran bien frío.', dietaryNotes: 'Contiene carne, gluten y lácteos.' },
    ],
    starterPois: [
      makePoi('hagia-sophia', 'TR', 'Estambul', 'Santa Sofía', 'Ayasofya', 'Monumento', 41.0086, 28.9802, 950, '09:00 - 19:00', 'Obra maestra arquitectónica bizantina y otomana con 1.500 años de historia.', 'Lleva pañuelo para cubrir cabeza/hombros al entrar a las mezquitas.'),
    ],
    starterRestaurants: [
      makeRestaurant('ciya-sofrasi', 'TR', 'Estambul', 'Kadıköy (lado asiático)', 'Çiya Sofrası', 'Çiya Sofrası', 40.9891, 29.0243, 4.6, 8900, 2, 480, 'Restaurante Tradicional', 'Guisos regionales de Anatolia y mezes', 'Templo gastronómico que recupera recetas tradicionales de toda Turquía.', 'Cruza en ferry desde Eminönü a Kadıköy para una experiencia auténtica.'),
    ],
  },

  // =========================================================================
  // 14. INDONESIA
  // =========================================================================
  {
    code: 'ID',
    nameEs: 'Indonesia',
    nativeName: 'Indonesia',
    flag: '🇮🇩',
    continent: 'Asia',
    capital: 'Yakarta',
    timeZone: 'Asia/Makassar',
    utcOffsetLabel: 'UTC+7/+8',
    currency: {
      code: 'IDR',
      nameEs: 'Rupia indonesia',
      symbol: 'Rp',
      useThousandsInput: true,
      defaultDailyBudget: 700000,
      fallbackRatePerUsd: 16000,
      banknotes: [
        { value: 5000, short: '5k', full: '5.000 Rp', note: 'Marrón', band: '#B45309' },
        { value: 10000, short: '10k', full: '10.000 Rp', note: 'Violeta', band: '#7C3AED' },
        { value: 20000, short: '20k', full: '20.000 Rp', note: 'Verde', band: '#15803D' },
        { value: 50000, short: '50k', full: '50.000 Rp', note: 'Azul', band: '#2563EB' },
        { value: 100000, short: '100k', full: '100.000 Rp', note: 'Rojo', band: '#DC2626' },
      ],
      streetPrices: [
        { label: 'Nasi Goreng en warung', amount: 30000 },
        { label: 'Coco fresco', amount: 25000 },
        { label: 'Moto Grab / Gojek (4 km)', amount: 20000 },
        { label: 'Masaje balinés (60m)', amount: 150000 },
        { label: 'Entrada templo en Bali', amount: 75000 },
      ],
      bargainQuotes: [100000, 250000, 500000],
    },
    language: {
      nameEs: 'Indonesio',
      code: 'id',
      bcp47: 'id-ID',
      greeting: 'Selamat pagi / Halo',
      greetingPhonetic: 'Se-la-mat pa-gui',
      taxiPromptLocal: 'Tolong antar saya ke hotel ini',
      taxiPromptPhonetic: 'To-long an-tar sa-ya ke jo-tel i-ni',
      guideName: 'Made',
      rideAppName: 'Gojek / Grab',
    },
    emergency: {
      ambulance: '118',
      police: '110',
      fire: '113',
      embassyName: 'Embajada de España en Yakarta',
      embassyAddress: 'Jl. Haji Agus Salim 61, Menteng, Yakarta',
      embassyPhone: '+62 21 314 2355',
      consularEmergencyPhone: '+62 811 878 860',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/yakarta',
      phrases: [
        { local: 'Tolong! Saya butuh bantuan!', phonetic: 'To-long! Sa-ya bu-tu ban-tu-an!', es: '¡Ayuda! ¡Necesito asistencia!' },
      ],
    },
    cities: [
      { id: 'id-ubud', name: 'Bali (Ubud)', localName: 'Ubud, Bali', lat: -8.5069, lng: 115.2625, regionLabel: 'Bali', description: 'Terrazas de arroz, templos hinduistas, selva tropical y cultura artesanal.', sampleLandmarks: ['Terrazas de Arroz de Tegallalang', 'Templo Tirta Empul', 'Bosque Sagrado de los Monos'] },
      { id: 'id-yogya', name: 'Yogyakarta', localName: 'Yogyakarta', lat: -7.7956, lng: 110.3695, regionLabel: 'Java', description: 'Corazón cultural de Java, hogar de los templos milenarios Borobudur y Prambanan.', sampleLandmarks: ['Templo de Borobudur', 'Templo de Prambanan'] },
    ],
    starterPhrases: [
      { id: 'id-1', category: 'cortesia', spanish: 'Muchas gracias', vietnamese: 'Terima kasih banyak', phonetic: 'Te-ri-ma ka-si ba-ñak', priority: true },
      { id: 'id-2', category: 'comida', spanish: 'Sin picante, por favor', vietnamese: 'Tidak pedas, ya', phonetic: 'Ti-dak pe-das, ya', priority: true },
      { id: 'id-3', category: 'compras', spanish: '¿Cuánto cuesta?', vietnamese: 'Berapa harganya?', phonetic: 'Be-ra-pa jar-ga-ña?', priority: true },
    ],
    starterDishes: [
      { id: 'id-d1', nameVi: 'Nasi Goreng', nameEs: 'Arroz salteado especiado con huevo y satay', phonetic: 'Na-si Go-reng', region: 'Nacional', category: 'Plato Principal', description: 'El plato nacional indonesio: arroz frito con salsa dulce kecap manis, chalota y huevo frito.', ingredients: ['Arroz', 'Kecap manis', 'Huevo', 'Chalota'], howToOrderTip: 'Delicioso tanto en desayuno como en cena en cualquier warung.', dietaryNotes: 'Suele llevar pasta de gambas (terasi) si no pides versión vegetariana.' },
    ],
    starterPois: [
      makePoi('tegallalang', 'ID', 'Bali (Ubud)', 'Terrazas de Arroz de Tegallalang', 'Tegalalang Rice Terrace', 'Naturaleza', -8.4312, 115.2793, 25000, '07:00 - 18:00', 'Valles esculpidos en escalones verdes con el sistema ancestral de riego Subak.', 'Llega antes de las 08:30 para ver los rayos de sol entre las palmeras.'),
    ],
    starterRestaurants: [
      makeRestaurant('warung-biah', 'ID', 'Bali (Ubud)', 'Ubud Centro', 'Warung Biah Biah', 'Warung Biah Biah', -8.5094, 115.2654, 4.6, 3800, 1, 55000, 'Restaurante Tradicional', 'Nasi Campur Balinés', 'Warung familiar queridísimo con cocina balinesa auténtica a precios locales.', 'Ideal para probar varios pequeños platos en un solo plato combinado.'),
    ],
  },

  // =========================================================================
  // 15. COLOMBIA
  // =========================================================================
  {
    code: 'CO',
    nameEs: 'Colombia',
    nativeName: 'Colombia',
    flag: '🇨🇴',
    continent: 'América',
    capital: 'Bogotá',
    timeZone: 'America/Bogota',
    utcOffsetLabel: 'UTC-5',
    currency: {
      code: 'COP',
      nameEs: 'Peso colombiano',
      symbol: '$',
      useThousandsInput: true,
      defaultDailyBudget: 250000,
      fallbackRatePerUsd: 4200,
      banknotes: [
        { value: 2000, short: '2k', full: '2.000 COP', note: 'Azul', band: '#2563EB' },
        { value: 10000, short: '10k', full: '10.000 COP', note: 'Rojo', band: '#DC2626' },
        { value: 20000, short: '20k', full: '20.000 COP', note: 'Naranja', band: '#EA580C' },
        { value: 50000, short: '50k', full: '50.000 COP', note: 'Violeta', band: '#7C3AED' },
        { value: 100000, short: '100k', full: '100.000 COP', note: 'Verde', band: '#15803D' },
      ],
      streetPrices: [
        { label: 'Café tinto', amount: 4000 },
        { label: 'Arepa con queso', amount: 6000 },
        { label: 'Almuerzo del día', amount: 22000 },
        { label: 'Trayecto Uber urbano', amount: 15000 },
        { label: 'Teleférico Monserrate', amount: 30000 },
      ],
      bargainQuotes: [40000, 100000, 200000],
    },
    language: {
      nameEs: 'Español (Colombia)',
      code: 'es',
      bcp47: 'es-CO',
      greeting: '¡Buenas! ¿Cómo está?',
      greetingPhonetic: 'Español local',
      taxiPromptLocal: 'Por favor, lléveme a este hotel',
      taxiPromptPhonetic: 'Por favor, lléveme a este hotel',
      guideName: 'Camilo',
      rideAppName: 'Uber / InDrive',
    },
    emergency: {
      ambulance: '123',
      police: '123',
      fire: '123',
      embassyName: 'Embajada de España en Bogotá',
      embassyAddress: 'Calle 92 nº 12-68, Bogotá',
      embassyPhone: '+57 601 622 0090',
      consularEmergencyPhone: '+57 315 332 4206',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/bogota',
      phrases: [
        { local: '¡Necesito ayuda médica urgente!', phonetic: 'Español local', es: '¡Necesito ayuda médica urgente!' },
      ],
    },
    cities: [
      { id: 'co-medellin', name: 'Medellín', localName: 'Medellín', lat: 6.2442, lng: -75.5812, regionLabel: 'Antioquia', description: 'La Ciudad de la Eterna Primavera entre montañas verdes y cafés de origen.', sampleLandmarks: ['Comuna 13', 'Plaza Botero', 'Piedra del Peñol (Guatapé)'] },
      { id: 'co-cartagena', name: 'Cartagena de Indias', localName: 'Cartagena', lat: 10.391, lng: -75.4794, regionLabel: 'Caribe', description: 'Ciudad amurallada colonial frente al mar Caribe, plazas coloridas y brisa cálida.', sampleLandmarks: ['Ciudad Amurallada', 'Castillo San Felipe de Barajas', 'Barrio Getsemaní'] },
      { id: 'co-bogota', name: 'Bogotá', localName: 'Bogotá', lat: 4.711, lng: -74.0721, regionLabel: 'Andes', description: 'Capital andina a 2.600 m: La Candelaria, Museo del Oro y Cerro de Monserrate.', sampleLandmarks: ['Cerro de Monserrate', 'Museo del Oro', 'Barrio La Candelaria'] },
    ],
    starterPhrases: [
      { id: 'co-1', category: 'cortesia', spanish: 'Con mucho gusto / Gracias', vietnamese: '¡A la orden! / Con mucho gusto', phonetic: 'Expresión cordial de bienvenida', priority: true },
      { id: 'co-2', category: 'comida', spanish: 'Un café negro, por favor', vietnamese: 'Me regala un tinto, por favor', phonetic: 'Tinto = café negro', priority: true },
    ],
    starterDishes: [
      { id: 'co-d1', nameVi: 'Bandeja Paisa', nameEs: 'Plato tradicional antioqueño completo', phonetic: 'Ban-de-ja pai-sa', region: 'Centro', category: 'Plato Principal', description: 'Frijoles, arroz, chicharrón, carne molida, aguacate, plátano maduro, huevo y arepa.', ingredients: ['Frijoles', 'Arroz', 'Aguacate', 'Plátano maduro', 'Arepa'], howToOrderTip: 'Es muy abundante; ideal para compartir o como comida principal del día.', dietaryNotes: 'Sin gluten si la arepa es de maíz puro.' },
    ],
    starterPois: [
      makePoi('monserrate', 'CO', 'Bogotá', 'Cerro de Monserrate', 'Monserrate', 'Naturaleza', 4.6057, -74.0555, 30000, '06:30 - 22:00', 'Mirador icónico a 3.152 metros de altitud sobre toda la sabana de Bogotá.', 'Lleva chaqueta; arriba hace frío incluso en días soleados.'),
    ],
    starterRestaurants: [
      makeRestaurant('carmen-cartagena', 'CO', 'Cartagena de Indias', 'Centro Histórico', 'La Cevichería', 'La Cevichería', 10.427, -75.549, 4.6, 5100, 2, 75000, 'Restaurante Tradicional', 'Ceviche caribeño de mango y marisco', 'Esquina emblemática de la Ciudad Amurallada con cocina de mar fresca.', 'Llega pronto para mesa en el callejón.'),
    ],
  },

  // =========================================================================
  // 16. ARGENTINA
  // =========================================================================
  {
    code: 'AR',
    nameEs: 'Argentina',
    nativeName: 'Argentina',
    flag: '🇦🇷',
    continent: 'América',
    capital: 'Buenos Aires',
    timeZone: 'America/Argentina/Buenos_Aires',
    utcOffsetLabel: 'UTC-3',
    currency: {
      code: 'ARS',
      nameEs: 'Peso argentino',
      symbol: '$',
      useThousandsInput: false,
      defaultDailyBudget: 65000,
      fallbackRatePerUsd: 1050,
      banknotes: [
        { value: 1000, short: '$1.000', full: '1.000 ARS', note: 'Naranja', band: '#EA580C' },
        { value: 2000, short: '$2.000', full: '2.000 ARS', note: 'Rosa/Gris', band: '#DB2777' },
        { value: 10000, short: '$10.000', full: '10.000 ARS', note: 'Azul', band: '#2563EB' },
        { value: 20000, short: '$20.000', full: '20.000 ARS', note: 'Celeste', band: '#0891B2' },
      ],
      streetPrices: [
        { label: 'Empanada artesanal', amount: 1800 },
        { label: 'Café con medialunas', amount: 4500 },
        { label: 'Subte Buenos Aires', amount: 800 },
        { label: 'Parrilla con Malbec', amount: 28000 },
      ],
      bargainQuotes: [15000, 35000, 70000],
    },
    language: {
      nameEs: 'Español (Argentina)',
      code: 'es',
      bcp47: 'es-AR',
      greeting: '¡Hola! ¿Todo bien?',
      greetingPhonetic: 'Español rioplatense',
      taxiPromptLocal: 'Por favor, llevame a este hotel',
      taxiPromptPhonetic: 'Por favor, llevame a este hotel',
      guideName: 'Valentina',
      rideAppName: 'Uber / Cabify',
    },
    emergency: {
      ambulance: '107',
      police: '911',
      fire: '100',
      embassyName: 'Embajada de España en Buenos Aires',
      embassyAddress: 'Av. Figueroa Alcorta 3102, Buenos Aires',
      embassyPhone: '+54 11 4809 4900',
      consularEmergencyPhone: '+54 9 11 5400 7235',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/buenosaires',
      phrases: [
        { local: '¡Necesito una ambulancia urgente!', phonetic: 'Español local', es: '¡Necesito una ambulancia!' },
      ],
    },
    cities: [
      { id: 'ar-ba', name: 'Buenos Aires', localName: 'Buenos Aires', lat: -34.6037, lng: -58.3816, regionLabel: 'Capital', description: 'Tango en San Telmo, librerías monumentales, cafés notables y parrillas de Palermo.', sampleLandmarks: ['Caminito (La Boca)', 'Teatro Colón', 'El Ateneo Grand Splendid', 'Cementerio de la Recoleta'] },
      { id: 'ar-bariloche', name: 'Bariloche', localName: 'San Carlos de Bariloche', lat: -41.1335, lng: -71.3103, regionLabel: 'Patagonia', description: 'Lagos andinos turquesas, bosques de arrayanes y chocolates artesanales.', sampleLandmarks: ['Circuito Chico', 'Cerro Campanario', 'Lago Nahuel Huapi'] },
    ],
    starterPhrases: [
      { id: 'ar-1', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: '¿Me traés la cuenta, por favor?', phonetic: 'Voseo argentino', toneTip: 'La propina habitual en restaurantes es del 10% en efectivo.', priority: true },
      { id: 'ar-2', category: 'comida', spanish: 'Punto de la carne (poco hecho / al punto)', vietnamese: 'Jugoso / A punto / Cocido', phonetic: 'Jugoso = poco hecho', toneTip: 'En parrillas argentinas «jugoso» equivale a poco hecho y «a punto» a término medio.', priority: true },
      { id: 'ar-3', category: 'cortesia', spanish: '¡Muchas gracias! / De nada', vietnamese: '¡Mil gracias! / ¡Bárbaro!', phonetic: 'Bárbaro = genial', toneTip: 'Expresiones cotidianas muy cálidas en Buenos Aires y todo el país.', priority: true },
      { id: 'ar-4', category: 'transporte', spanish: '¿Dónde cargo la tarjeta SUBE?', vietnamese: '¿Dónde puedo cargar la SUBE?', phonetic: 'Tarjeta de transporte', toneTip: 'La tarjeta SUBE sirve para subte (metro) y colectivos (autobuses); se recarga en kioscos.', priority: true },
      { id: 'ar-5', category: 'compras', spanish: '¿Hacen descuento en efectivo?', vietnamese: '¿Tiene descuento pagando en efectivo?', phonetic: 'Pago en efectivo', toneTip: 'Muchos comercios pequeños ofrecen un 10%–15% menos al pagar en efectivo.', priority: true },
    ],
    starterDishes: [
      { id: 'ar-d1', nameVi: 'Asado y Bife de Chorizo', nameEs: 'Corte argentino a las brasas con chimichurri', phonetic: 'Bi-fe de cho-ri-so', region: 'Nacional', category: 'Plato Principal', description: 'Carne a la parrilla servida al punto deseado con ensalada criolla y Malbec.', ingredients: ['Ternera', 'Chimichurri', 'Sal parrillera'], howToOrderTip: 'Pide «jugoso» (poco hecho) o «a punto» según tu gusto.', dietaryNotes: 'Sin gluten.' },
    ],
    starterPois: [
      makePoi('teatro-colon', 'AR', 'Buenos Aires', 'Teatro Colón', 'Teatro Colón', 'Cultura', -34.6011, -58.3831, 18000, '09:00 - 17:00', 'Uno de los teatros líricos con mejor acústica del mundo.', 'Haz la visita guiada de 50 minutos o consigue localidad para un concierto.'),
    ],
    starterRestaurants: [
      makeRestaurant('don-julio', 'AR', 'Buenos Aires', 'Palermo', 'Parrilla Don Julio', 'Don Julio', -34.5862, -58.4243, 4.7, 24000, 4, 55000, 'Alta Cocina / Michelin', 'Ojo de bife y provoleta a la brasa', 'Parrilla emblemática con estrella Michelin y cava de vinos argentinos.', 'Reserva con semanas de antelación o prueba en la lista de espera al abrir.'),
    ],
  },

  // =========================================================================
  // 17. PERÚ
  // =========================================================================
  {
    code: 'PE',
    nameEs: 'Perú',
    nativeName: 'Perú',
    flag: '🇵🇪',
    continent: 'América',
    capital: 'Lima',
    timeZone: 'America/Lima',
    utcOffsetLabel: 'UTC-5',
    currency: {
      code: 'PEN',
      nameEs: 'Sol peruano',
      symbol: 'S/',
      useThousandsInput: false,
      defaultDailyBudget: 260,
      fallbackRatePerUsd: 3.75,
      banknotes: [
        { value: 10, short: 'S/ 10', full: '10 PEN', note: 'Verde', band: '#15803D' },
        { value: 20, short: 'S/ 20', full: '20 PEN', note: 'Marrón', band: '#B45309' },
        { value: 50, short: 'S/ 50', full: '50 PEN', note: 'Rojo', band: '#DC2626' },
        { value: 100, short: 'S/ 100', full: '100 PEN', note: 'Azul', band: '#2563EB' },
      ],
      streetPrices: [
        { label: 'Chicha morada', amount: 6 },
        { label: 'Menú del día', amount: 18 },
        { label: 'Ceviche clásico', amount: 42 },
        { label: 'Pisco Sour', amount: 28 },
        { label: 'Boleto Machu Picchu', amount: 152 },
      ],
      bargainQuotes: [40, 100, 200],
    },
    language: {
      nameEs: 'Español (Perú)',
      code: 'es',
      bcp47: 'es-PE',
      greeting: '¡Hola! ¿Cómo estás?',
      greetingPhonetic: 'Español local',
      taxiPromptLocal: 'Por favor, lléveme a este hotel',
      taxiPromptPhonetic: 'Por favor, lléveme a este hotel',
      guideName: 'Diego',
      rideAppName: 'Uber / Cabify',
    },
    emergency: {
      ambulance: '106',
      police: '105',
      fire: '116',
      embassyName: 'Embajada de España en Lima',
      embassyAddress: 'Av. Jorge Basadre 498, San Isidro, Lima',
      embassyPhone: '+51 1 212 5155',
      consularEmergencyPhone: '+51 995 655 880',
      embassyUrl: 'https://www.exteriores.gob.es/embajadas/lima',
      phrases: [
        { local: '¡Necesito atención médica urgente!', phonetic: 'Español local', es: '¡Necesito atención médica urgente!' },
      ],
    },
    cities: [
      { id: 'pe-cusco', name: 'Cusco', localName: 'Cusco', lat: -13.5319, lng: -71.9675, regionLabel: 'Andes', description: 'Antigua capital del Imperio Inca, puerta del Valle Sagrado y Machu Picchu.', sampleLandmarks: ['Plaza de Armas y Qorikancha', 'Sacsayhuamán', 'Machu Picchu', 'Barrio de San Blas'] },
      { id: 'pe-lima', name: 'Lima', localName: 'Lima', lat: -12.0464, lng: -77.0428, regionLabel: 'Costa', description: 'Capital gastronómica de América sobre los acantilados de Miraflores y Barranco.', sampleLandmarks: ['Malecón de Miraflores', 'Puente de los Suspiros (Barranco)', 'Centro Histórico de Lima'] },
    ],
    starterPhrases: [
      { id: 'pe-1', category: 'comida', spanish: '¿Tiene mate de coca para la altura?', vietnamese: '¿Tiene mate de coca o muña?', phonetic: 'Ideal en Cusco para aclimatarse', toneTip: 'Tómalo el primer día en Cusco o Puno para aliviar el soroche (mal de altura).', priority: true },
      { id: 'pe-2', category: 'comida', spanish: 'Sin picante, por favor', vietnamese: 'Sin ají, por favor', phonetic: 'Ají = picante / chile', toneTip: 'En Perú al picante se le llama «ají»; el rocoto y el ají limo pueden picar bastante.', priority: true },
      { id: 'pe-3', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'Joven, la cuenta por favor', phonetic: '«Joven» o «Señorita» al camarero', toneTip: 'Llamar «joven» al camarero es una fórmula educada y muy habitual en Perú.', priority: true },
      { id: 'pe-4', category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: '¿Cuánto está esto? ¿Me hace una rebajita?', phonetic: 'Mercados artesanales', toneTip: 'En mercados de artesanía puedes pedir una pequeña rebaja con una sonrisa.', priority: true },
      { id: 'pe-5', category: 'cortesia', spanish: 'Gracias (en quechua de Cusco)', vietnamese: 'Sulpayki / Añay', phonetic: 'Sul-pai-ki (Gracias en quechua)', toneTip: 'Un gesto muy apreciado en el Valle Sagrado y comunidades andinas.', priority: true },
    ],
    starterDishes: [
      { id: 'pe-d1', nameVi: 'Ceviche Clásico', nameEs: 'Pescado fresco curado en lima y ají limo', phonetic: 'Se-vi-che', region: 'Norte', category: 'Plato Principal', description: 'Pesca del día marinada al instante en leche de tigre con camote y choclo.', ingredients: ['Pescado blanco', 'Lima', 'Ají limo', 'Cebolla roja', 'Camote'], howToOrderTip: 'Tradicionalmente se come al mediodía cuando el pescado está más fresco.', dietaryNotes: 'Sin gluten; contiene pescado.' },
    ],
    starterPois: [
      makePoi('machu-picchu', 'PE', 'Cusco', 'Machu Picchu', 'Machu Picchu', 'Monumento', -13.1631, -72.545, 152, '06:00 - 17:30', 'Ciudadela inca del siglo XV suspendida entre cumbres de la selva nubosa.', 'Reserva el Circuito 2 con meses de antelación para la foto clásica.'),
    ],
    starterRestaurants: [
      makeRestaurant('la-mar-lima', 'PE', 'Lima', 'Miraflores', 'La Mar Cebichería', 'La Mar', -12.1132, -77.0454, 4.7, 11800, 3, 95, 'Restaurante Tradicional', 'Ceviche Clásico y Causa Limeña', 'Referente mundial del ceviche dirigido por el equipo de Gastón Acurio.', 'No acepta reservas; llega a las 12:00 en punto.'),
    ],
  },

  // =========================================================================
  // 18. ESPAÑA
  // =========================================================================
  {
    code: 'ES',
    nameEs: 'España',
    nativeName: 'España',
    flag: '🇪🇸',
    continent: 'Europa',
    capital: 'Madrid',
    timeZone: 'Europe/Madrid',
    utcOffsetLabel: 'UTC+1/+2',
    currency: {
      code: 'EUR',
      nameEs: 'Euro',
      symbol: '€',
      useThousandsInput: false,
      defaultDailyBudget: 90,
      fallbackRatePerUsd: 0.9,
      banknotes: [
        { value: 5, short: '5 €', full: '5 €', note: 'Gris', band: '#64748B' },
        { value: 10, short: '10 €', full: '10 €', note: 'Rojo', band: '#DC2626' },
        { value: 20, short: '20 €', full: '20 €', note: 'Azul', band: '#2563EB' },
        { value: 50, short: '50 €', full: '50 €', note: 'Naranja', band: '#EA580C' },
      ],
      streetPrices: [
        { label: 'Café con leche', amount: 2 },
        { label: 'Caña + tapa', amount: 3.5 },
        { label: 'Menú del día', amount: 15 },
        { label: 'Billete sencillo metro', amount: 2.5 },
        { label: 'Entrada Museo del Prado', amount: 15 },
      ],
      bargainQuotes: [15, 35, 70],
    },
    language: {
      nameEs: 'Español',
      code: 'es',
      bcp47: 'es-ES',
      greeting: '¡Hola! ¡Buenos días!',
      greetingPhonetic: 'Español',
      taxiPromptLocal: 'Por favor, lléveme a este hotel',
      taxiPromptPhonetic: 'Por favor, lléveme a este hotel',
      guideName: 'Elena',
      rideAppName: 'Cabify / Uber / FreeNow',
    },
    emergency: {
      ambulance: '112',
      police: '091',
      fire: '112',
      embassyName: 'Atención Ciudadana 060 / Emergencias 112',
      embassyAddress: 'Servicio público estatal en toda España',
      embassyPhone: '060',
      consularEmergencyPhone: '112',
      embassyUrl: 'https://administracion.gob.es',
      phrases: [
        { local: '¡Necesito una ambulancia urgente!', phonetic: 'Español', es: '¡Necesito una ambulancia!' },
      ],
    },
    cities: [
      { id: 'es-madrid', name: 'Madrid', localName: 'Madrid', lat: 40.4168, lng: -3.7038, regionLabel: 'Centro', description: 'Triángulo del Arte, Parque del Retiro, barrios con terrazas y gastronomía vibrante.', sampleLandmarks: ['Museo del Prado', 'Parque del Retiro', 'Palacio Real', 'Plaza Mayor'] },
      { id: 'es-barcelona', name: 'Barcelona', localName: 'Barcelona', lat: 41.3874, lng: 2.1686, regionLabel: 'Cataluña', description: 'Modernismo de Gaudí, Barrio Gótico y Mediterráneo.', sampleLandmarks: ['Sagrada Familia', 'Park Güell', 'Barrio Gótico'] },
      { id: 'es-granada', name: 'Granada', localName: 'Granada', lat: 37.1773, lng: -3.5986, regionLabel: 'Andalucía', description: 'La Alhambra nazarí, el Albaicín y tapas gratuitas con cada bebida.', sampleLandmarks: ['La Alhambra y Generalife', 'Mirador de San Nicolás (Albaicín)'] },
    ],
    starterPhrases: [
      { id: 'es-1', category: 'comida', spanish: 'La cuenta, por favor', vietnamese: '¿Nos trae la cuenta, por favor?', phonetic: 'En bares y restaurantes', toneTip: 'En España no es obligatorio dejar propina; si el servicio fue muy bueno se suele redondear o dejar un 5%.', priority: true },
      { id: 'es-2', category: 'comida', spanish: 'Pedir cerveza y tapas', vietnamese: 'Una caña y una ración para compartir, por favor', phonetic: 'Caña = cerveza de barril pequeña', toneTip: 'En ciudades como Granada, León o Lugo la tapa suele venir gratis con la bebida.', priority: true },
      { id: 'es-3', category: 'comida', spanish: 'Pedir agua del grifo gratuita', vietnamese: '¿Nos puede poner una jarra de agua del grifo?', phonetic: 'Derecho gratuito por ley', toneTip: 'Por ley en España todos los bares y restaurantes deben ofrecer agua del grifo gratis si la pides.', priority: true },
      { id: 'es-4', category: 'cortesia', spanish: 'Buenos días / Gracias (Catalán · Barcelona)', vietnamese: 'Bon dia! / Moltes gràcies', phonetic: 'Bon di-a / Mol-tes grà-si-es', toneTip: 'Muy apreciado al saludar en Barcelona, Cataluña, Baleares y Comunidad Valenciana.', priority: true },
      { id: 'es-5', category: 'cortesia', spanish: 'Buenos días / Gracias (Euskera · País Vasco)', vietnamese: 'Egun on! / Eskerrik asko', phonetic: 'E-gun on / Es-ke-rrik as-ko', toneTip: 'Saludo habitual en Bilbao, San Sebastián y Navarra.', priority: true },
      { id: 'es-6', category: 'cortesia', spanish: 'Buenos días / Gracias (Gallego · Galicia)', vietnamese: 'Bo día! / Moitas grazas', phonetic: 'Bo di-a / Moi-tas gra-zas', toneTip: 'Ideal en Santiago de Compostela, A Coruña y Rías Baixas.', priority: true },
      { id: 'es-7', category: 'compras', spanish: 'Pagar con tarjeta / Tax-Free', vietnamese: '¿Puedo pagar con tarjeta? / ¿Tienen formulario DIVA (Tax-Free)?', phonetic: 'Tarjeta aceptada casi siempre', toneTip: 'El pago contactless funciona en prácticamente todos los comercios y autobuses urbanos.', priority: true },
      { id: 'es-8', category: 'transporte', spanish: 'Pedir parada o dirección en taxi', vietnamese: 'Por favor, lléveme a esta dirección', phonetic: 'Taxis oficiales con taxímetro', toneTip: 'Los taxis oficiales llevan luz verde arriba cuando están libres y tarifas reguladas.', priority: true },
    ],
    starterDishes: [
      { id: 'es-d1', nameVi: 'Tortilla de Patatas', nameEs: 'Tortilla española jugosa', phonetic: 'Tor-ti-lla', region: 'Nacional', category: 'Plato Principal', description: 'Patata confitada en aceite de oliva virgen extra y huevo cuajado al punto.', ingredients: ['Patata', 'Huevo', 'Aceite de oliva', 'Cebolla opcional'], howToOrderTip: 'Pide un pincho recién hecho a media mañana en una taberna clásica.', dietaryNotes: 'Sin gluten; contiene huevo.' },
    ],
    starterPois: [
      makePoi('prado', 'ES', 'Madrid', 'Museo Nacional del Prado', 'Museo del Prado', 'Cultura', 40.4138, -3.6921, 15, '10:00 - 20:00', 'Pinacoteca imprescindible: Velázquez, Goya, El Bosco y Rubens.', 'Acceso gratuito las dos últimas horas de apertura cada día.'),
      makePoi('alhambra', 'ES', 'Granada', 'La Alhambra', 'La Alhambra', 'Monumento', 37.1761, -3.5881, 19, '08:30 - 20:00', 'Palacios nazaríes, patios de agua y jardines del Generalife.', 'Compra entradas en el portal oficial al menos 1-2 meses antes.'),
    ],
    starterRestaurants: [
      makeRestaurant('casa-dani', 'ES', 'Madrid', 'Salamanca (Mercado de la Paz)', 'Casa Dani', 'Casa Dani', 40.4278, -3.6852, 4.6, 5200, 1, 14, 'Restaurante Tradicional', 'Pincho de tortilla de patata jugosa', 'Clásico madrileño dentro del Mercado de la Paz.', 'Ve a desayunar o antes de las 13:30 para evitar esperas.'),
    ],
  },
];

// =========================================================================
// EXTENDED DIRECTORY (30+ more countries ready in 1 tap!)
// =========================================================================
export interface WorldCountryStub {
  code: string;
  nameEs: string;
  nativeName: string;
  flag: string;
  continent: ContinentRegion;
  capital: string;
  lat: number;
  lng: number;
  timeZone: string;
  utcOffsetLabel: string;
  currencyCode: string;
  currencyNameEs: string;
  currencySymbol: string;
  fallbackRatePerUsd: number;
  useThousandsInput?: boolean;
  languageNameEs: string;
  languageCode: string;
  languageBcp47: string;
  greeting: string;
  emergencyNumber: string;
  googleMapsBlocked?: boolean;
}

export const EXTENDED_WORLD_COUNTRIES: WorldCountryStub[] = [
  { code: 'DE', nameEs: 'Alemania', nativeName: 'Deutschland', flag: '🇩🇪', continent: 'Europa', capital: 'Berlín', lat: 52.52, lng: 13.405, timeZone: 'Europe/Berlin', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'EUR', currencyNameEs: 'Euro', currencySymbol: '€', fallbackRatePerUsd: 0.9, languageNameEs: 'Alemán', languageCode: 'de', languageBcp47: 'de-DE', greeting: 'Hallo / Guten Tag', emergencyNumber: '112' },
  { code: 'CH', nameEs: 'Suiza', nativeName: 'Schweiz / Suisse', flag: '🇨🇭', continent: 'Europa', capital: 'Zúrich', lat: 47.3769, lng: 8.5417, timeZone: 'Europe/Zurich', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'CHF', currencyNameEs: 'Franco suizo', currencySymbol: 'CHF', fallbackRatePerUsd: 0.88, languageNameEs: 'Alemán / Francés', languageCode: 'de', languageBcp47: 'de-CH', greeting: 'Grüezi / Bonjour', emergencyNumber: '112' },
  { code: 'NL', nameEs: 'Países Bajos', nativeName: 'Nederland', flag: '🇳🇱', continent: 'Europa', capital: 'Ámsterdam', lat: 52.3676, lng: 4.9041, timeZone: 'Europe/Amsterdam', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'EUR', currencyNameEs: 'Euro', currencySymbol: '€', fallbackRatePerUsd: 0.9, languageNameEs: 'Neerlandés', languageCode: 'nl', languageBcp47: 'nl-NL', greeting: 'Hallo / Goedendag', emergencyNumber: '112' },
  { code: 'CZ', nameEs: 'República Checa', nativeName: 'Česko', flag: '🇨🇿', continent: 'Europa', capital: 'Praga', lat: 50.0755, lng: 14.4378, timeZone: 'Europe/Prague', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'CZK', currencyNameEs: 'Corona checa', currencySymbol: 'Kč', fallbackRatePerUsd: 23.5, languageNameEs: 'Checo', languageCode: 'cs', languageBcp47: 'cs-CZ', greeting: 'Dobrý den', emergencyNumber: '112' },
  { code: 'AT', nameEs: 'Austria', nativeName: 'Österreich', flag: '🇦🇹', continent: 'Europa', capital: 'Viena', lat: 48.2082, lng: 16.3738, timeZone: 'Europe/Vienna', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'EUR', currencyNameEs: 'Euro', currencySymbol: '€', fallbackRatePerUsd: 0.9, languageNameEs: 'Alemán', languageCode: 'de', languageBcp47: 'de-AT', greeting: 'Grüß Gott', emergencyNumber: '112' },
  { code: 'PL', nameEs: 'Polonia', nativeName: 'Polska', flag: '🇵🇱', continent: 'Europa', capital: 'Cracovia', lat: 50.0647, lng: 19.945, timeZone: 'Europe/Warsaw', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'PLN', currencyNameEs: 'Zloty polaco', currencySymbol: 'zł', fallbackRatePerUsd: 4.0, languageNameEs: 'Polaco', languageCode: 'pl', languageBcp47: 'pl-PL', greeting: 'Dzień dobry', emergencyNumber: '112' },
  { code: 'HR', nameEs: 'Croacia', nativeName: 'Hrvatska', flag: '🇭🇷', continent: 'Europa', capital: 'Dubrovnik', lat: 42.6507, lng: 18.0944, timeZone: 'Europe/Zagreb', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'EUR', currencyNameEs: 'Euro', currencySymbol: '€', fallbackRatePerUsd: 0.9, languageNameEs: 'Croata', languageCode: 'hr', languageBcp47: 'hr-HR', greeting: 'Dobar dan', emergencyNumber: '112' },
  { code: 'IS', nameEs: 'Islandia', nativeName: 'Ísland', flag: '🇮🇸', continent: 'Europa', capital: 'Reikiavik', lat: 64.1466, lng: -21.9426, timeZone: 'Atlantic/Reykjavik', utcOffsetLabel: 'UTC+0', currencyCode: 'ISK', currencyNameEs: 'Corona islandesa', currencySymbol: 'kr', fallbackRatePerUsd: 138, languageNameEs: 'Islandés', languageCode: 'is', languageBcp47: 'is-IS', greeting: 'Halló / Góðan dag', emergencyNumber: '112' },
  { code: 'NO', nameEs: 'Noruega', nativeName: 'Norge', flag: '🇳🇴', continent: 'Europa', capital: 'Oslo', lat: 59.9139, lng: 10.7522, timeZone: 'Europe/Oslo', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'NOK', currencyNameEs: 'Corona noruega', currencySymbol: 'kr', fallbackRatePerUsd: 10.9, languageNameEs: 'Noruego', languageCode: 'no', languageBcp47: 'nb-NO', greeting: 'Hei / God dag', emergencyNumber: '112' },
  { code: 'SE', nameEs: 'Suecia', nativeName: 'Sverige', flag: '🇸🇪', continent: 'Europa', capital: 'Estocolmo', lat: 59.3293, lng: 18.0686, timeZone: 'Europe/Stockholm', utcOffsetLabel: 'UTC+1/+2', currencyCode: 'SEK', currencyNameEs: 'Corona sueca', currencySymbol: 'kr', fallbackRatePerUsd: 10.6, languageNameEs: 'Sueco', languageCode: 'sv', languageBcp47: 'sv-SE', greeting: 'Hej', emergencyNumber: '112' },
  { code: 'IE', nameEs: 'Irlanda', nativeName: 'Ireland', flag: '🇮🇪', continent: 'Europa', capital: 'Dublín', lat: 53.3498, lng: -6.2603, timeZone: 'Europe/Dublin', utcOffsetLabel: 'UTC+0/+1', currencyCode: 'EUR', currencyNameEs: 'Euro', currencySymbol: '€', fallbackRatePerUsd: 0.9, languageNameEs: 'Inglés', languageCode: 'en', languageBcp47: 'en-IE', greeting: 'Hello / Dia duit', emergencyNumber: '112' },
  { code: 'BR', nameEs: 'Brasil', nativeName: 'Brasil', flag: '🇧🇷', continent: 'América', capital: 'Río de Janeiro', lat: -22.9068, lng: -43.1729, timeZone: 'America/Sao_Paulo', utcOffsetLabel: 'UTC-3', currencyCode: 'BRL', currencyNameEs: 'Real brasileño', currencySymbol: 'R$', fallbackRatePerUsd: 5.7, languageNameEs: 'Portugués (Brasil)', languageCode: 'pt', languageBcp47: 'pt-BR', greeting: 'Oi / Tudo bem?', emergencyNumber: '190' },
  { code: 'CA', nameEs: 'Canadá', nativeName: 'Canada', flag: '🇨🇦', continent: 'América', capital: 'Toronto', lat: 43.6532, lng: -79.3832, timeZone: 'America/Toronto', utcOffsetLabel: 'UTC-5 / -8', currencyCode: 'CAD', currencyNameEs: 'Dólar canadiense', currencySymbol: 'C$', fallbackRatePerUsd: 1.38, languageNameEs: 'Inglés / Francés', languageCode: 'en', languageBcp47: 'en-CA', greeting: 'Hello / Bonjour', emergencyNumber: '911' },
  { code: 'CL', nameEs: 'Chile', nativeName: 'Chile', flag: '🇨🇱', continent: 'América', capital: 'Santiago', lat: -33.4489, lng: -70.6693, timeZone: 'America/Santiago', utcOffsetLabel: 'UTC-4/-3', currencyCode: 'CLP', currencyNameEs: 'Peso chileno', currencySymbol: '$', fallbackRatePerUsd: 950, useThousandsInput: true, languageNameEs: 'Español', languageCode: 'es', languageBcp47: 'es-CL', greeting: '¡Hola!', emergencyNumber: '133' },
  { code: 'CR', nameEs: 'Costa Rica', nativeName: 'Costa Rica', flag: '🇨🇷', continent: 'América', capital: 'San José', lat: 9.9281, lng: -84.0907, timeZone: 'America/Costa_Rica', utcOffsetLabel: 'UTC-6', currencyCode: 'CRC', currencyNameEs: 'Colón costarricense', currencySymbol: '₡', fallbackRatePerUsd: 515, languageNameEs: 'Español', languageCode: 'es', languageBcp47: 'es-CR', greeting: '¡Pura vida!', emergencyNumber: '911' },
  { code: 'SG', nameEs: 'Singapur', nativeName: 'Singapore', flag: '🇸🇬', continent: 'Asia', capital: 'Singapur', lat: 1.3521, lng: 103.8198, timeZone: 'Asia/Singapore', utcOffsetLabel: 'UTC+8', currencyCode: 'SGD', currencyNameEs: 'Dólar de Singapur', currencySymbol: 'S$', fallbackRatePerUsd: 1.34, languageNameEs: 'Inglés / Mandarín', languageCode: 'en', languageBcp47: 'en-SG', greeting: 'Hello', emergencyNumber: '999' },
  { code: 'MY', nameEs: 'Malasia', nativeName: 'Malaysia', flag: '🇲🇾', continent: 'Asia', capital: 'Kuala Lumpur', lat: 3.139, lng: 101.6869, timeZone: 'Asia/Kuala_Lumpur', utcOffsetLabel: 'UTC+8', currencyCode: 'MYR', currencyNameEs: 'Ringgit malasio', currencySymbol: 'RM', fallbackRatePerUsd: 4.45, languageNameEs: 'Malayo / Inglés', languageCode: 'ms', languageBcp47: 'ms-MY', greeting: 'Selamat pagi', emergencyNumber: '999' },
  { code: 'PH', nameEs: 'Filipinas', nativeName: 'Pilipinas', flag: '🇵🇭', continent: 'Asia', capital: 'Manila', lat: 14.5995, lng: 120.9842, timeZone: 'Asia/Manila', utcOffsetLabel: 'UTC+8', currencyCode: 'PHP', currencyNameEs: 'Peso filipino', currencySymbol: '₱', fallbackRatePerUsd: 57, languageNameEs: 'Tagalo / Inglés', languageCode: 'tl', languageBcp47: 'fil-PH', greeting: 'Kumusta!', emergencyNumber: '911' },
  { code: 'IN', nameEs: 'India', nativeName: 'भारत', flag: '🇮🇳', continent: 'Asia', capital: 'Nueva Delhi', lat: 28.6139, lng: 77.209, timeZone: 'Asia/Kolkata', utcOffsetLabel: 'UTC+5:30', currencyCode: 'INR', currencyNameEs: 'Rupia india', currencySymbol: '₹', fallbackRatePerUsd: 84.5, languageNameEs: 'Hindi / Inglés', languageCode: 'hi', languageBcp47: 'hi-IN', greeting: 'नमस्ते (Namaste)', emergencyNumber: '112' },
  { code: 'AE', nameEs: 'Emiratos Árabes', nativeName: 'الإمارات', flag: '🇦🇪', continent: 'Asia', capital: 'Dubái', lat: 25.2048, lng: 55.2708, timeZone: 'Asia/Dubai', utcOffsetLabel: 'UTC+4', currencyCode: 'AED', currencyNameEs: 'Dírham EAU', currencySymbol: 'AED', fallbackRatePerUsd: 3.67, languageNameEs: 'Árabe / Inglés', languageCode: 'ar', languageBcp47: 'ar-AE', greeting: 'مرحبا (Marhaba)', emergencyNumber: '999' },
  { code: 'TW', nameEs: 'Taiwán', nativeName: '台灣', flag: '🇹🇼', continent: 'Asia', capital: 'Taipéi', lat: 25.033, lng: 121.5654, timeZone: 'Asia/Taipei', utcOffsetLabel: 'UTC+8', currencyCode: 'TWD', currencyNameEs: 'Nuevo dólar taiwanés', currencySymbol: 'NT$', fallbackRatePerUsd: 32.5, languageNameEs: 'Chino mandarín', languageCode: 'zh-TW', languageBcp47: 'zh-TW', greeting: '你好 (Nǐ hǎo)', emergencyNumber: '119' },
  { code: 'EG', nameEs: 'Egipto', nativeName: 'مصر', flag: '🇪🇬', continent: 'África', capital: 'El Cairo', lat: 30.0444, lng: 31.2357, timeZone: 'Africa/Cairo', utcOffsetLabel: 'UTC+2', currencyCode: 'EGP', currencyNameEs: 'Libra egipcia', currencySymbol: 'E£', fallbackRatePerUsd: 49, languageNameEs: 'Árabe egipcio', languageCode: 'ar', languageBcp47: 'ar-EG', greeting: 'أهلاً (Ahlan)', emergencyNumber: '122' },
  { code: 'ZA', nameEs: 'Sudáfrica', nativeName: 'South Africa', flag: '🇿🇦', continent: 'África', capital: 'Ciudad del Cabo', lat: -33.9249, lng: 18.4241, timeZone: 'Africa/Johannesburg', utcOffsetLabel: 'UTC+2', currencyCode: 'ZAR', currencyNameEs: 'Rand sudafricano', currencySymbol: 'R', fallbackRatePerUsd: 18.2, languageNameEs: 'Inglés', languageCode: 'en', languageBcp47: 'en-ZA', greeting: 'Howzit / Hello', emergencyNumber: '10111' },
  { code: 'AU', nameEs: 'Australia', nativeName: 'Australia', flag: '🇦🇺', continent: 'Oceanía', capital: 'Sídney', lat: -33.8688, lng: 151.2093, timeZone: 'Australia/Sydney', utcOffsetLabel: 'UTC+10/+11', currencyCode: 'AUD', currencyNameEs: 'Dólar australiano', currencySymbol: 'A$', fallbackRatePerUsd: 1.54, languageNameEs: 'Inglés', languageCode: 'en', languageBcp47: 'en-AU', greeting: 'G’day!', emergencyNumber: '000' },
  { code: 'NZ', nameEs: 'Nueva Zelanda', nativeName: 'Aotearoa / New Zealand', flag: '🇳🇿', continent: 'Oceanía', capital: 'Auckland', lat: -36.8509, lng: 174.7645, timeZone: 'Pacific/Auckland', utcOffsetLabel: 'UTC+12/+13', currencyCode: 'NZD', currencyNameEs: 'Dólar neozelandés', currencySymbol: 'NZ$', fallbackRatePerUsd: 1.68, languageNameEs: 'Inglés / Maorí', languageCode: 'en', languageBcp47: 'en-NZ', greeting: 'Kia ora!', emergencyNumber: '111' },
  { code: 'CN', nameEs: 'China', nativeName: '中国', flag: '🇨🇳', continent: 'Asia', capital: 'Pekín', lat: 39.9042, lng: 116.4074, timeZone: 'Asia/Shanghai', utcOffsetLabel: 'UTC+8', currencyCode: 'CNY', currencyNameEs: 'Yuan chino', currencySymbol: '¥', fallbackRatePerUsd: 7.25, languageNameEs: 'Chino mandarín', languageCode: 'zh-CN', languageBcp47: 'zh-CN', greeting: '你好 (Nǐ hǎo)', emergencyNumber: '110', googleMapsBlocked: true },
];

export function buildProfileFromStub(stub: WorldCountryStub): CountryProfile {
  const unit = stub.fallbackRatePerUsd;
  const roundClean = (n: number) => {
    if (n >= 10000) return Math.round(n / 1000) * 1000;
    if (n >= 1000) return Math.round(n / 100) * 100;
    if (n >= 100) return Math.round(n / 10) * 10;
    if (n >= 10) return Math.round(n);
    return Math.max(1, Math.round(n));
  };

  const b1 = roundClean(unit * 2);
  const b2 = roundClean(unit * 5);
  const b3 = roundClean(unit * 10);
  const b4 = roundClean(unit * 20);
  const b5 = roundClean(unit * 50);

  const fmtShort = (val: number) =>
    stub.useThousandsInput && val >= 1000
      ? `${Math.round(val / 1000)}k`
      : `${val.toLocaleString('es-ES')} ${stub.currencySymbol}`;

  return {
    code: stub.code,
    nameEs: stub.nameEs,
    nativeName: stub.nativeName,
    flag: stub.flag,
    continent: stub.continent,
    capital: stub.capital,
    timeZone: stub.timeZone,
    utcOffsetLabel: stub.utcOffsetLabel,
    googleMapsBlocked: stub.googleMapsBlocked || GOOGLE_MAPS_PROHIBITED_COUNTRY_CODES.has(stub.code),
    currency: {
      code: stub.currencyCode,
      nameEs: stub.currencyNameEs,
      symbol: stub.currencySymbol,
      useThousandsInput: Boolean(stub.useThousandsInput),
      defaultDailyBudget: roundClean(unit * 80),
      fallbackRatePerUsd: stub.fallbackRatePerUsd,
      banknotes: [
        { value: b1, short: fmtShort(b1), full: `${b1.toLocaleString('es-ES')} ${stub.currencySymbol}`, note: 'Cambio rápido', band: '#0E5E4D' },
        { value: b2, short: fmtShort(b2), full: `${b2.toLocaleString('es-ES')} ${stub.currencySymbol}`, note: 'Billete bajo', band: '#2563EB' },
        { value: b3, short: fmtShort(b3), full: `${b3.toLocaleString('es-ES')} ${stub.currencySymbol}`, note: 'Billete medio', band: '#7C3AED' },
        { value: b4, short: fmtShort(b4), full: `${b4.toLocaleString('es-ES')} ${stub.currencySymbol}`, note: 'Billete habitual', band: '#D97706' },
        { value: b5, short: fmtShort(b5), full: `${b5.toLocaleString('es-ES')} ${stub.currencySymbol}`, note: 'Billete alto', band: '#DC2626' },
      ],
      streetPrices: [
        { label: 'Café / Bebida local', amount: roundClean(unit * 3) },
        { label: 'Comida callejera / Menú', amount: roundClean(unit * 10) },
        { label: 'Transporte urbano', amount: roundClean(unit * 2.5) },
        { label: 'Cena restaurante local', amount: roundClean(unit * 22) },
      ],
      bargainQuotes: [roundClean(unit * 15), roundClean(unit * 35), roundClean(unit * 70)],
    },
    language: {
      nameEs: stub.languageNameEs,
      code: stub.languageCode,
      bcp47: stub.languageBcp47,
      greeting: stub.greeting,
      greetingPhonetic: stub.greeting,
      taxiPromptLocal: `Please take me to this hotel (${stub.capital})`,
      taxiPromptPhonetic: `Llévame a este hotel en ${stub.capital}`,
      guideName: `Guía local de ${stub.nameEs}`,
      rideAppName: 'Uber / Taxi local',
    },
    emergency: {
      ambulance: stub.emergencyNumber,
      police: stub.emergencyNumber,
      fire: stub.emergencyNumber,
      embassyName: `Embajada / Consulado de España en ${stub.nameEs}`,
      embassyAddress: `Consulta la sede oficial en ${stub.capital}`,
      embassyPhone: '+34 91 394 89 00',
      consularEmergencyPhone: '+34 91 394 89 00',
      embassyUrl: 'https://www.exteriores.gob.es/es/EmbajadasConsulados/Paginas/index.aspx',
      phrases: [
        { local: 'I need urgent medical help!', phonetic: 'Ai nid er-yent me-di-kal jelp!', es: '¡Necesito ayuda médica urgente!' },
        { local: 'Please call an ambulance!', phonetic: 'Plis kol an am-biu-lans!', es: '¡Por favor llame a una ambulancia!' },
      ],
    },
    cities: [
      {
        id: `${stub.code.toLowerCase()}-capital`,
        name: stub.capital,
        localName: stub.capital,
        lat: stub.lat,
        lng: stub.lng,
        regionLabel: stub.continent,
        description: `Explora ${stub.capital} y descubre gastronomía, mapas e historia local en ${stub.nameEs}.`,
        sampleLandmarks: [`Centro Histórico de ${stub.capital}`, `Museo Nacional de ${stub.capital}`, `Mercado tradicional de ${stub.capital}`],
      },
    ],
    starterPhrases: [
      { id: `${stub.code}-1`, category: 'cortesia', spanish: 'Hola', vietnamese: stub.greeting, phonetic: stub.greeting, priority: true },
      { id: `${stub.code}-2`, category: 'compras', spanish: '¿Cuánto cuesta esto?', vietnamese: 'How much is this?', phonetic: 'Usa el traductor en vivo arriba para traducirlo a ' + stub.languageNameEs, priority: true },
      { id: `${stub.code}-3`, category: 'comida', spanish: 'La cuenta, por favor', vietnamese: 'The bill, please', phonetic: 'Pulsa «Traducir ahora» para escucharlo en ' + stub.languageNameEs, priority: true },
    ],
    starterDishes: [],
    starterPois: [
      makePoi('center', stub.code, stub.capital, `Centro Histórico de ${stub.capital}`, stub.capital, 'Monumento', stub.lat, stub.lng, 0, '24h', `Punto de partida ideal para recorrer ${stub.capital} a pie.`, `Usa la pestaña Audioguía para generar un Free Tour detallado de cualquier monumento en ${stub.nameEs}.`),
    ],
    starterRestaurants: [],
  };
}

export const ALL_PREDEFINED_COUNTRIES: CountryProfile[] = [
  ...CURATED_COUNTRIES,
  ...EXTENDED_WORLD_COUNTRIES.map(buildProfileFromStub),
];
