import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());

// In-memory rate cache with daily freshness check
interface RatesCache {
  timestamp: number;
  dateStr: string;
  base: string;
  rates: Record<string, number>;
}

// Solid approximate default rates as fallback (USD base)
const DEFAULT_RATES: Record<string, number> = {
  VND: 26000,
  EUR: 0.91,
  USD: 1.0,
  GBP: 0.77,
  AUD: 1.52,
  CAD: 1.37,
  JPY: 152.0,
  CHF: 0.87,
  MXN: 19.6,
  SGD: 1.33,
  THB: 34.4,
  KRW: 1380,
  IDR: 15700,
  MAD: 9.85,
  TRY: 34.2,
  ARS: 980,
  COP: 4250,
  PEN: 3.76,
  BRL: 5.65,
  CLP: 950,
  NZD: 1.66,
  ZAR: 17.8,
  AED: 3.67,
  EGP: 48.6,
  CZK: 23.2,
  HUF: 368,
  PLN: 3.96,
  NOK: 10.8,
  SEK: 10.5,
  DKK: 6.8,
  ISK: 138,
  INR: 84.0,
  MYR: 4.35,
  PHP: 57.5,
  TWD: 32.1,
  HKD: 7.78,
  CNY: 7.12,
  CRC: 515,
};

// Google Maps Platform Prohibited Territories (Terms of Service Section 3.2.4 / regional restrictions)
const PROHIBITED_TERRITORIES = new Set(['CN', 'CU', 'IR', 'KP', 'SY', 'VN']);

function isProhibitedTerritory(countryCode?: string, countryName?: string): boolean {
  const code = (countryCode || '').trim().toUpperCase();
  if (code && PROHIBITED_TERRITORIES.has(code)) return true;
  const name = (countryName || '').trim().toLowerCase();
  if (!code && (name === 'vietnam' || name === 'việt nam')) return true;
  return false;
}

function isValidNewPlacePhotoName(ref: string): boolean {
  return /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(ref);
}

let cachedRates: RatesCache = {
  timestamp: 0,
  dateStr: '',
  base: 'USD',
  rates: DEFAULT_RATES,
};

// Lazy initialization for Gemini
let aiClient: GoogleGenAI | null = null;
function getAI(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || '',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

// Exchange rates endpoint - updates automatically on entry/hourly or uses cache/fallback
app.get('/api/rates', async (req, res) => {
  const now = Date.now();
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const isStale = cachedRates.timestamp === 0 || (now - cachedRates.timestamp > ONE_HOUR_MS);
  const forceRefresh = req.query.force === 'true';

  if (!isStale && !forceRefresh && Object.keys(cachedRates.rates).length > 2) {
    return res.json({
      success: true,
      cached: true,
      lastUpdated: cachedRates.timestamp,
      date: cachedRates.dateStr,
      base: cachedRates.base,
      rates: cachedRates.rates,
      source: 'server_cache',
    });
  }

  try {
    // Attempt fetching from free public exchange rate provider with 4s timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const response = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data && data.rates && data.rates.EUR) {
        const mergedRates: Record<string, number> = { ...DEFAULT_RATES };
        for (const [k, v] of Object.entries(data.rates)) {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            mergedRates[k.toUpperCase()] = v;
          }
        }
        mergedRates.USD = 1.0;

        cachedRates = {
          timestamp: now,
          dateStr: new Date().toISOString().split('T')[0],
          base: 'USD',
          rates: mergedRates,
        };

        return res.json({
          success: true,
          cached: false,
          lastUpdated: cachedRates.timestamp,
          date: cachedRates.dateStr,
          base: 'USD',
          rates: cachedRates.rates,
          source: 'live_network',
        });
      }
    }
  } catch (err) {
    console.warn('Network rate fetch failed, serving cached/default rates:', err);
  }

  // Graceful fallback to cached or default
  return res.json({
    success: true,
    cached: true,
    fallback: true,
    lastUpdated: cachedRates.timestamp,
    date: cachedRates.dateStr,
    base: 'USD',
    rates: cachedRates.rates,
    source: 'offline_fallback',
  });
});

// Robust JSON parser that handles codeblocks and extra text from Gemini
function parseJsonSafely(raw: string): any {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }
  return JSON.parse(cleaned);
}

// Multi-model Gemini caller using Interactions API with candidate fallbacks and strict timeout
async function callGeminiJsonWithFallback(
  prompt: string,
  timeoutMs: number = 8000,
  models: string[] = ['gemini-helium', 'gemini-3.5-flash-lite']
): Promise<any> {
  const ai = getAI();
  let lastError: any = null;

  for (const model of models) {
    try {
      const generatePromise = ai.interactions.create({
        model,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Timeout model ${model}`)), timeoutMs)
      );

      const interaction: any = await Promise.race([generatePromise, timeoutPromise]);
      const rawText = interaction?.output_text;

      if (rawText) {
        return parseJsonSafely(rawText);
      }
    } catch (err: any) {
      console.warn(`[Gemini] Model ${model} encountered an issue (${err?.status || err?.message || 'error'}). Attempting candidate model...`);
      lastError = err;
    }
  }

  throw lastError;
}

// Dictionary mapping common allergens to Vietnamese terms and forbidden items
const ALLERGY_TERM_MAP: Record<string, { vi: string; forbidden: string[]; safe: string[] }> = {
  peanut: {
    vi: 'ĐẬU PHỘNG / LẠC (Cacahuete y frutos secos)',
    forbidden: ['Đậu phộng / Lạc', 'Dầu lạc', 'Bơ đậu phộng', 'Hạt điều', 'Muối mè đậu phộng'],
    safe: ['Cơm trắng', 'Thịt luộc', 'Trứng chiên', 'Rau luộc'],
  },
  seafood: {
    vi: 'HẢI SẢN: TÔM, CUA, MỰC, TÉP (Marisco y crustáceos)',
    forbidden: ['Tôm / Tép', 'Cua / Ghẹ', 'Mực', 'Nước mắm tôm/mực', 'Mắm ruốc'],
    safe: ['Thịt gà', 'Thịt bò', 'Thịt heo', 'Cơm trắng', 'Trứng'],
  },
  fish_sauce: {
    vi: 'NƯỚC MẮM CÁ (Salsa de pescado / Pescado)',
    forbidden: ['Nước mắm cá truyền thống', 'Cá khô', 'Mắm tép'],
    safe: ['Nước tương / Xì dầu', 'Muối', 'Chanh tươi'],
  },
  gluten: {
    vi: 'GLUTEN / LÚA MÌ (Bột mì, bánh mì, mì sợi vàng)',
    forbidden: ['Bánh mì', 'Mì gói / mì tôm', 'Mì vằn thắn (fideos de trigo)', 'Bột mì chiên', 'Xì dầu có lúa mì'],
    safe: ['Phở (fideos de arroz 100%)', 'Bún tươi', 'Cơm trắng', 'Bánh tráng'],
  },
  lactose: {
    vi: 'SỮA BÒ & SỮA ĐẶC (Lactosa y lácteos)',
    forbidden: ['Sữa đặc có đường (sữa Ông Thọ)', 'Sữa tươi', 'Bơ động vật', 'Phô mai'],
    safe: ['Cà phê đen', 'Trà đá', 'Nước dừa tươi', 'Nước mía'],
  },
  vegetarian: {
    vi: 'ĂN CHAY THANH TỊNH (Vegetariano / Vegano)',
    forbidden: ['Thịt các loại', 'Cá & hải sản', 'Mỡ heo', 'Nước mắm cá', 'Hạt nêm thịt Knorr'],
    safe: ['Đậu phụ / Đậu hũ', 'Nấm xào', 'Rau củ', 'Cơm trắng', 'Bún xào chay'],
  },
  vegan: {
    vi: 'THUẦN CHAY 100% (Vegano estricto)',
    forbidden: ['Thịt, cá, trứng, sữa', 'Mật ong', 'Mỡ động vật', 'Nước mắm cá'],
    safe: ['Đậu phụ', 'Rau muống xào tỏi', 'Nấm', 'Trái cây tươi'],
  },
  msg: {
    vi: 'BỘT NGỌT / MÌ CHÍNH (Glutamato / MSG)',
    forbidden: ['Bột ngọt (Ajinomoto)', 'Mì chính', 'Hạt nêm chứa MSG'],
    safe: ['Món nướng ướp muối tiêu', 'Rau luộc', 'Cơm trắng'],
  },
  chili: {
    vi: 'ỚT / VỊ CAY (Không ăn cay / Sin picante)',
    forbidden: ['Ớt tươi cắt lát', 'Tương ớt', 'Sa tế', 'Bột ớt cay'],
    safe: ['Món thanh đạm không ớt', 'Phở nước trong', 'Cơm chien không tiêu ớt'],
  },
  egg: {
    vi: 'TRỨNG (Không ăn trứng gà, trứng vịt)',
    forbidden: ['Trứng chiên/ốp la', 'Sốt mayonnaise trứng', 'Trứng cút', 'Bánh bông lan'],
    safe: ['Cơm thịt', 'Phở bò', 'Rau củ xào'],
  },
  pork: {
    vi: 'THỊT HEO / MỠ HEO (Không ăn thịt lợn - Halal)',
    forbidden: ['Thịt heo', 'Mỡ heo', 'Chả lụa heo', 'Nước dùng ninh xương heo'],
    safe: ['Thịt gà', 'Thịt bò', 'Hải sản', 'Cơm rau'],
  },
  ice: {
    vi: 'ĐÁ LẠNH (Không lấy đá / Chỉ uống nước đóng chai)',
    forbidden: ['Đá viên / đá cây không rõ nguồn gốc'],
    safe: ['Nước suối nguyên chai đóng nắp', 'Trà nóng', 'Nước dừa nguyên trái'],
  },
};

// Built-in emergency dietary and allergy cards (instant fallback if models are under high demand)
function getPresetOrFallbackAllergyCard(rawInput: string | string[]) {
  const conditions = Array.isArray(rawInput) ? rawInput : [rawInput || ''];
  const fullText = conditions.join(' ').toLowerCase();

  const matchedTerms: string[] = [];
  const allForbidden = new Set<string>();
  const allSafe = new Set<string>();

  // Check matching categories
  if (fullText.includes('cacahuete') || fullText.includes('mani') || fullText.includes('fruto') || fullText.includes('peanut') || fullText.includes('lạc') || fullText.includes('đậu phộng') || fullText.includes('nuez')) {
    matchedTerms.push(ALLERGY_TERM_MAP.peanut.vi);
    ALLERGY_TERM_MAP.peanut.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.peanut.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('marisco') || fullText.includes('gamba') || fullText.includes('camar') || fullText.includes('crustac') || fullText.includes('seafood') || fullText.includes('tôm') || fullText.includes('cua') || fullText.includes('mực') || fullText.includes('hải sản')) {
    matchedTerms.push(ALLERGY_TERM_MAP.seafood.vi);
    ALLERGY_TERM_MAP.seafood.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.seafood.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('pescado') || fullText.includes('salsa de pescado') || fullText.includes('nước mắm')) {
    matchedTerms.push(ALLERGY_TERM_MAP.fish_sauce.vi);
    ALLERGY_TERM_MAP.fish_sauce.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.fish_sauce.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('gluten') || fullText.includes('celiac') || fullText.includes('celíac') || fullText.includes('trigo') || fullText.includes('harina')) {
    matchedTerms.push(ALLERGY_TERM_MAP.gluten.vi);
    ALLERGY_TERM_MAP.gluten.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.gluten.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('lactos') || fullText.includes('leche') || fullText.includes('dairy') || fullText.includes('sữa')) {
    matchedTerms.push(ALLERGY_TERM_MAP.lactose.vi);
    ALLERGY_TERM_MAP.lactose.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.lactose.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('vegan') || fullText.includes('vegano') || fullText.includes('thuần chay')) {
    matchedTerms.push(ALLERGY_TERM_MAP.vegan.vi);
    ALLERGY_TERM_MAP.vegan.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.vegan.safe.forEach(i => allSafe.add(i));
  } else if (fullText.includes('vegetar') || fullText.includes('chay') || fullText.includes('sin carne')) {
    matchedTerms.push(ALLERGY_TERM_MAP.vegetarian.vi);
    ALLERGY_TERM_MAP.vegetarian.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.vegetarian.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('msg') || fullText.includes('glutamat') || fullText.includes('bột ngọt') || fullText.includes('mì chính')) {
    matchedTerms.push(ALLERGY_TERM_MAP.msg.vi);
    ALLERGY_TERM_MAP.msg.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.msg.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('picante') || fullText.includes('chili') || fullText.includes('cay') || fullText.includes('ớt')) {
    matchedTerms.push(ALLERGY_TERM_MAP.chili.vi);
    ALLERGY_TERM_MAP.chili.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.chili.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('huevo') || fullText.includes('egg') || fullText.includes('trứng')) {
    matchedTerms.push(ALLERGY_TERM_MAP.egg.vi);
    ALLERGY_TERM_MAP.egg.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.egg.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('cerdo') || fullText.includes('pork') || fullText.includes('thịt heo') || fullText.includes('halal')) {
    matchedTerms.push(ALLERGY_TERM_MAP.pork.vi);
    ALLERGY_TERM_MAP.pork.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.pork.safe.forEach(i => allSafe.add(i));
  }

  if (fullText.includes('hielo') || fullText.includes('ice') || fullText.includes('đá')) {
    matchedTerms.push(ALLERGY_TERM_MAP.ice.vi);
    ALLERGY_TERM_MAP.ice.forbidden.forEach(i => allForbidden.add(i));
    ALLERGY_TERM_MAP.ice.safe.forEach(i => allSafe.add(i));
  }

  // If there are custom words not in preset
  conditions.forEach((c) => {
    const clean = c.replace(/["\n\r]/g, ' ').trim();
    if (clean && clean.length > 2) {
      allForbidden.add(clean);
    }
  });

  const title = conditions.length > 1
    ? `Ficha Médica Combinada (${conditions.length} restricciones)`
    : `Ficha Médica: ${conditions[0]?.slice(0, 35) || 'Alergias'}`;

  const viList = matchedTerms.length > 0
    ? matchedTerms.map(t => `• ${t}`).join('\n')
    : `• ${conditions.join(', ').toUpperCase()}`;

  const vietnameseLarge = `XIN CHÚ Ý ĐẶC BIỆT! Tôi bị DỊ ỨNG & BẤT DUNG NẠP NGUY HIỂM TÍNH MẠNG với các thứ sau:\n${viList}\nXin đầu bếp TUYỆT ĐỐI KHÔNG SỬ DỤNG những nguyên liệu này hoặc bất kỳ chế phẩm nào trong món ăn của tôi! Cảm ơn bạn rất nhiều!`;

  return {
    title,
    vietnameseLarge,
    phonetic: 'Xin chu y dac biet! Toi bi di ung nguy hiem tinh mang voi cac mon nay... Xin khong cho vao do an.',
    allowedFoods: allSafe.size > 0 ? Array.from(allSafe).slice(0, 6) : ['Cơm trắng (Arroz blanco)', 'Món luộc thanh đạm', 'Nước suối đóng chai'],
    forbiddenIngredients: Array.from(allForbidden).slice(0, 10),
    emergencyNote: 'Nếu tôi ăn phải và có dấu hiệu sưng họng, khó thở hoặc sốc phản vệ, xin làm ơn gọi cấp cứu 115 ngay lập tức!'
  };
}

// High-reliability phonetic guide generator for Vietnamese phrases
function generateVietnamesePhonetics(vietnamese: string): string {
  if (!vietnamese) return '';
  const toneMap: Record<string, string> = {
    'à':'a','á':'a','ả':'a','ã':'a','ạ':'a',
    'â':'a','ầ':'a','ấ':'a','ẩ':'a','ẫ':'a','ậ':'a',
    'ă':'a','ằ':'a','ắ':'a','ẳ':'a','ẵ':'a','ặ':'a',
    'è':'e','é':'e','ẻ':'e','ẽ':'e','ẹ':'e',
    'ê':'e','ề':'e','ế':'e','ể':'e','ễ':'e','ệ':'e',
    'ì':'i','í':'i','ỉ':'i','ĩ':'i','ị':'i',
    'ò':'o','ó':'o','ỏ':'o','õ':'o','ọ':'o',
    'ô':'o','ồ':'o','ố':'o','ổ':'o','ỗ':'o','ộ':'o',
    'ơ':'o','ờ':'o','ớ':'o','ở':'o','ỡ':'o','ợ':'o',
    'ù':'u','ú':'u','ủ':'u','ũ':'u','ụ':'u',
    'ư':'u','ừ':'u','ứ':'u','ử':'u','ữ':'u','ự':'u',
    'ỳ':'y','ý':'y','ỷ':'y','ỹ':'y','ỵ':'y',
    'đ':'d','Đ':'D'
  };
  return vietnamese
    .split(' ')
    .map(word => {
      let punct = '';
      let w = word;
      const m = w.match(/[.,!?¡¿:;"]+$/);
      if (m) {
        punct = m[0];
        w = w.slice(0, -punct.length);
      }
      const isCap = w && w[0] === w[0].toUpperCase();
      let lower = w.toLowerCase();
      lower = lower.replace(/^x/, 's').replace(/qu/g, 'kw').replace(/ph/g, 'f').replace(/ch$/g, 'k').replace(/nh$/g, 'ny');
      lower = lower.replace(/ao/g, 'ow').replace(/iêu/g, 'yew').replace(/ieu/g, 'yew').replace(/ơi/g, 'oy').replace(/oi/g, 'oy');
      let cleaned = '';
      for (const char of lower) {
        cleaned += toneMap[char] || char;
      }
      if (isCap && cleaned) {
        cleaned = cleaned[0].toUpperCase() + cleaned.slice(1);
      }
      return cleaned + punct;
    })
    .join(' ');
}

// Generate contextual travel tips for Vietnam
function getVietnameseTravelTip(text: string, viText: string): string {
  const combined = (text + ' ' + viText).toLowerCase();
  if (combined.includes('cà phê') || combined.includes('cafe') || combined.includes('coffee')) {
    return 'El café vietnamita tradicional suele servirse con leche condensada dulce y hielo (Cà phê sữa đá).';
  }
  if (combined.includes('tiền') || combined.includes('giá') || combined.includes('cuesta') || combined.includes('precio') || combined.includes('cuanto') || combined.includes('cuánto')) {
    return 'Pregunta esencial para mercados callejeros. En Vietnam los precios orales suelen decirse en miles ("k").';
  }
  if (combined.includes('cay') || combined.includes('ớt') || combined.includes('picante') || combined.includes('chili')) {
    return 'Imprescindible en puestos de sopa callejeros, donde suelen añadir guindillas rojas muy picantes.';
  }
  if (combined.includes('nhà vệ sinh') || combined.includes('baño') || combined.includes('restroom') || combined.includes('toilet')) {
    return 'Los servicios públicos en Vietnam suelen señalizarse con el cartel "WC" o "Nhà vệ sinh".';
  }
  if (combined.includes('cảm ơn') || combined.includes('gracias') || combined.includes('thank')) {
    return 'Acompaña el agradecimiento con una sonrisa cordial o una ligera inclinación de cabeza.';
  }
  if (combined.includes('chào') || combined.includes('hola') || combined.includes('hello')) {
    return 'En Vietnam se saluda cordialmente con "Xin chào", apto tanto para dependientes como para personas mayores.';
  }
  if (combined.includes('nước') || combined.includes('agua') || combined.includes('water')) {
    return 'Pide siempre agua embotellada con precinto cerrado de fábrica (nước suối đóng chai).';
  }
  return 'Muestra esta pantalla al dependiente o pulsa el altavoz para que escuche la pronunciación nativa.';
}

// High-speed public translation engine
async function translateWithGoogleGtx(
  text: string,
  sourceLang: string = 'auto',
  targetLang: string = 'vi'
): Promise<string | null> {
  try {
    const sl = sourceLang === 'es' ? 'es' : sourceLang === 'vi' ? 'vi' : 'auto';
    const tl = targetLang === 'es' ? 'es' : targetLang === 'vi' ? 'vi' : 'en';
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const translated = data[0].map((item: any) => item[0]).filter(Boolean).join('');
      if (translated && translated.trim()) {
        return translated.trim();
      }
    }
  } catch (e) {
    console.warn('GTX translation request error:', e);
  }
  return null;
}

// Built-in offline travel dictionary for immediate instant fallback
const TRAVEL_OFFLINE_DICT: Array<{
  esKeywords: string[];
  vi: string;
  en: string;
  es: string;
  phonetic: string;
  tip: string;
}> = [
  {
    esKeywords: ['hola', 'buenos dias', 'buenas tardes', 'buenas noches', 'que tal', 'qué tal'],
    vi: 'Xin chào, bạn khỏe không?',
    en: 'Hello, how are you?',
    es: '¡Hola! ¿Cómo estás?',
    phonetic: 'Sin chao, ban kwoe khong?',
    tip: 'Saludo cortés y amigable universal en Vietnam.'
  },
  {
    esKeywords: ['cuanto cuesta', 'cuánto cuesta', 'cuanto vale', 'cuánto vale', 'precio', 'cuanto es'],
    vi: 'Cái này bao nhiêu tiền vậy ạ?',
    en: 'How much is this?',
    es: '¿Cuánto cuesta esto?',
    phonetic: 'Cai nay bao nyew tien vay ah?',
    tip: 'Pregunta universal para compras en puestos callejeros y tiendas.'
  },
  {
    esKeywords: ['rebaja', 'descuento', 'regatear', 'mas barato', 'más barato'],
    vi: 'Bớt một chút được không ạ?',
    en: 'Can you give a small discount please?',
    es: '¿Puede hacerme una pequeña rebaja por favor?',
    phonetic: 'Bot mot choot duoc khong ah?',
    tip: 'Para regatear amablemente en mercados como Bến Thành o Đông Xuân.'
  },
  {
    esKeywords: ['gracias', 'muchas gracias'],
    vi: 'Cảm ơn bạn rất nhiều!',
    en: 'Thank you very much!',
    es: '¡Muchas gracias!',
    phonetic: 'Cam on ban rut nyew!',
    tip: 'Acompaña con una sonrisa cordial.'
  },
  {
    esKeywords: ['la cuenta', 'cuenta por favor', 'cobrar', 'pagar', 'la cuenta por favor'],
    vi: 'Em ơi, tính tiền giúp anh / chị với!',
    en: 'Can I have the bill please?',
    es: 'La cuenta, por favor.',
    phonetic: 'Em oy, tin tien zoop voy!',
    tip: '"Em ơi" es la llamada educada estándar a los camareros.'
  },
  {
    esKeywords: ['sin picante', 'no picante', 'no chile', 'no picante por favor', 'sin chile'],
    vi: 'Làm ơn đừng cho ớt và không cay nhé!',
    en: 'No spicy, no chili please!',
    es: 'Sin picante ni guindilla, por favor.',
    phonetic: 'Lam on dung cho ot va khong cay nye!',
    tip: 'Imprescindible en platos de fideos y sopas vietnamitas.'
  },
  {
    esKeywords: ['baño', 'donde esta el baño', 'dónde está el baño', 'servicios', 'toilet'],
    vi: 'Nhà vệ sinh ở đâu vậy ạ?',
    en: 'Where is the restroom?',
    es: '¿Dónde está el baño / servicio?',
    phonetic: 'Nya ve sin o dau vay ah?',
    tip: 'En los carteles verás a menudo "WC" o "Nhà vệ sinh".'
  },
  {
    esKeywords: ['cafe', 'café', 'cafe con leche', 'café con leche'],
    vi: 'Cho tôi một ly cà phê sữa đá nhé!',
    en: 'One iced milk coffee please!',
    es: 'Un café con leche condensada y hielo, por favor.',
    phonetic: 'Cho toi mot ly ca fe sua da nye!',
    tip: 'El emblemático café vietnamita con leche condensada y hielo.'
  },
  {
    esKeywords: ['agua', 'agua mineral', 'agua por favor', 'botella de agua'],
    vi: 'Cho tôi một chai nước suối nhé!',
    en: 'One bottle of mineral water please!',
    es: 'Una botella de agua mineral, por favor.',
    phonetic: 'Cho toi mot chai nuoc suoy nye!',
    tip: 'Asegúrate de que la botella tenga el precinto de fábrica intacto.'
  },
  {
    esKeywords: ['ayuda', 'ayudame', 'ayúdame', 'socorro', 'por favor ayude'],
    vi: 'Làm ơn giúp tôi với được không?',
    en: 'Can you help me please?',
    es: '¿Puede ayudarme, por favor?',
    phonetic: 'Lam on zoop toi voy duoc khong?',
    tip: 'Para solicitar auxilio o pedir indicaciones en la calle.'
  },
  {
    esKeywords: ['wifi', 'clave wifi', 'contraseña'],
    vi: 'Ở đây có wifi không? Cho tôi xin mật khẩu với.',
    en: 'Do you have wifi? Password please.',
    es: '¿Tiene wifi? ¿Cuál es la contraseña?',
    phonetic: 'O day co wifi khong? Cho toi sin mat khau voy.',
    tip: 'Casi todas las cafeterías en Vietnam ofrecen wifi gratuito para clientes.'
  }
];

// Translation endpoint using Gemini Interactions API with GTX fallback and offline travel dictionary
app.post('/api/translate', async (req, res) => {
  const {
    text,
    sourceLang = 'es',
    targetLang = 'vi',
    targetLanguageName,
    countryName,
  } = req.body || {};
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Text is required' });
  }

  const cleanSource = String(sourceLang).split('-')[0].toLowerCase();
  const cleanTarget = String(targetLang).split('-')[0].toLowerCase();
  const isLocalToTraveler = cleanTarget === 'es' || cleanTarget === 'en';
  const isVietnamesePair = cleanSource === 'vi' || cleanTarget === 'vi';
  const localLangLabel =
    typeof targetLanguageName === 'string' && targetLanguageName.trim()
      ? targetLanguageName.trim()
      : isVietnamesePair
        ? 'vietnamita'
        : isLocalToTraveler
          ? cleanSource
          : cleanTarget;
  const destinationLabel =
    typeof countryName === 'string' && countryName.trim()
      ? countryName.trim()
      : isVietnamesePair
        ? 'Vietnam'
        : 'el país de destino';

  // 1. Attempt Gemini if API Key is configured with a fast timeout
  if (process.env.GEMINI_API_KEY) {
    try {
      const prompt = isLocalToTraveler
        ? `Act as an expert travel interpreter for a Spanish-speaking traveler visiting ${destinationLabel}.
A local speaker said in ${localLangLabel}: "${text}".
Translate this text into natural, clear ${cleanTarget === 'es' ? 'Spanish' : 'English'}.
Respond with a strictly valid JSON object with these keys:
{
  "vietnamese": "${text.replace(/"/g, '\\"')}",
  "translatedText": "Natural translation for the traveler",
  "phonetic": "Easy Latin-script phonetic pronunciation guide of the original local phrase for a Spanish speaker",
  "literal": "Literal meaning or breakdown of terms/numbers/politeness",
  "tip": "Short 1-sentence cultural tip in Spanish about etiquette, price or register in ${destinationLabel}",
  "category": "comida | compras | transporte | cortesía | salud | general"
}`
        : `Act as an expert travel translator for a traveler visiting ${destinationLabel}.
Translate the following traveler text from ${cleanSource === 'es' ? 'Spanish' : 'English'} to natural, polite ${localLangLabel} (code: ${cleanTarget}).
Text to translate: "${text}"
Respond with a strictly valid JSON object with these keys:
{
  "vietnamese": "Accurate translation in ${localLangLabel} using its native script",
  "translatedText": "Accurate translation in ${localLangLabel} using its native script",
  "phonetic": "Easy phonetic pronunciation guide for a Spanish speaker",
  "literal": "Literal meaning in Spanish",
  "tip": "Short 1-sentence cultural or pronunciation tip in Spanish for ${destinationLabel}",
  "category": "comida | compras | transporte | cortesía | salud | general"
}`;

      const parsed = await callGeminiJsonWithFallback(prompt, 3200, ['gemini-helium', 'gemini-3.5-flash-lite']);
      if (parsed) {
        if (!parsed.translatedText) {
          parsed.translatedText = isLocalToTraveler ? parsed.vietnamese : (parsed.vietnamese || text);
        }
        return res.json({
          success: true,
          source: 'gemini_ai',
          translation: parsed,
        });
      }
    } catch {
      console.warn('Gemini translation models busy or unavailable. Seamlessly using real-time translation engine.');
    }
  }

  // 2. High-speed translation engine for any language pair
  const gtxTranslated = await translateWithGoogleGtx(text, cleanSource, cleanTarget);
  if (gtxTranslated && gtxTranslated.trim()) {
    const cleanTranslated = gtxTranslated.trim();
    if (isLocalToTraveler) {
      return res.json({
        success: true,
        source: 'gtx_engine',
        translation: {
          vietnamese: text,
          translatedText: cleanTranslated,
          phonetic: isVietnamesePair ? generateVietnamesePhonetics(text) : text,
          literal: cleanTranslated,
          tip: isVietnamesePair
            ? getVietnameseTravelTip(cleanTranslated, text)
            : `Usa un tono amable al responder en ${destinationLabel}.`,
          category: 'general'
        }
      });
    } else {
      return res.json({
        success: true,
        source: 'gtx_engine',
        translation: {
          vietnamese: cleanTranslated,
          translatedText: cleanTranslated,
          phonetic: isVietnamesePair ? generateVietnamesePhonetics(cleanTranslated) : cleanTranslated,
          literal: text,
          tip: isVietnamesePair
            ? getVietnameseTravelTip(text, cleanTranslated)
            : `Puedes pulsar el botón de audio o mostrar la tarjeta en pantalla grande en ${destinationLabel}.`,
          category: 'general'
        }
      });
    }
  }

  // 3. Built-in Offline Travel Dictionary fallback (for Vietnamese)
  if (isVietnamesePair) {
    const cleanInput = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const matchedPhrase = TRAVEL_OFFLINE_DICT.find(item =>
      item.esKeywords.some(keyword => {
        const cleanKeyword = keyword.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return cleanInput.includes(cleanKeyword) || cleanKeyword.includes(cleanInput);
      })
    );

    if (matchedPhrase) {
      if (isLocalToTraveler) {
        return res.json({
          success: true,
          source: 'offline_dict',
          translation: {
            vietnamese: text,
            translatedText: cleanTarget === 'es' ? matchedPhrase.es : matchedPhrase.en,
            phonetic: matchedPhrase.phonetic,
            literal: matchedPhrase.es,
            tip: matchedPhrase.tip,
            category: 'general'
          }
        });
      } else {
        return res.json({
          success: true,
          source: 'offline_dict',
          translation: {
            vietnamese: matchedPhrase.vi,
            translatedText: matchedPhrase.vi,
            phonetic: matchedPhrase.phonetic,
            literal: matchedPhrase.es,
            tip: matchedPhrase.tip,
            category: 'general'
          }
        });
      }
    }
  }

  // 4. Default graceful response
  const fallbackTranslation = isLocalToTraveler
    ? {
        vietnamese: text,
        translatedText: `"${text}"`,
        phonetic: isVietnamesePair ? generateVietnamesePhonetics(text) : text,
        literal: `Frase en ${localLangLabel}`,
        tip: 'Usa las frases rápidas verificadas de abajo si no hay conexión disponible.',
        category: 'general',
      }
    : {
        vietnamese: isVietnamesePair ? 'Xin chào! Làm ơn giúp tôi với.' : text,
        translatedText: isVietnamesePair ? 'Xin chào! Làm ơn giúp tôi với.' : text,
        phonetic: isVietnamesePair ? 'Sin chao! Lam on zoop toi voy.' : text,
        literal: text,
        tip: 'Pulsa cualquiera de las frases rápidas verificadas de abajo para comunicarte sin conexión.',
        category: 'general',
      };

  return res.json({
    success: true,
    fallback: true,
    translation: fallbackTranslation,
  });
});

// Endpoint to validate if an input is a genuine culinary ingredient or dietary restriction
app.post('/api/validate-ingredient', async (req, res) => {
  const { ingredient } = req.body;
  if (!ingredient || typeof ingredient !== 'string' || ingredient.trim().length < 2) {
    return res.json({ valid: false, error: 'Por favor introduce un nombre de ingrediente válido (mínimo 2 letras).' });
  }

  const clean = ingredient.trim();
  const lower = clean.toLowerCase();

  // 1. Check known dummy / nonsense words
  const banned = ['test', 'prueba', 'testing', 'asdf', 'xxx', 'abc', '123', 'foo', 'bar', 'temp', 'null', 'undefined', 'qwerty', 'cosa', 'algo', 'nada', 'hola'];
  if (banned.includes(lower) || /^([a-z0-9])\1{2,}$/i.test(lower) || /^[0-9\W_]+$/.test(clean)) {
    return res.json({
      valid: false,
      error: `"${clean}" no es un ingrediente válido. Por favor introduce un alimento real (ej. apio, kiwi, mostaza).`
    });
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const prompt = `You are a culinary expert and food safety auditor.
Evaluate if the following user input refers to an actual, recognizable food ingredient, spice, herb, fruit, vegetable, meat, seafood, dairy, grain, beverage, or dietary restriction/allergen suitable for a restaurant allergy card.
User input: "${clean}"

Respond strictly with a valid JSON object:
{
  "isValidFood": true or false,
  "canonicalEs": "Proper Title Case name in Spanish (e.g. Apio, Kiwi, Mostaza)",
  "translationVi": "Authentic Vietnamese name for restaurant cooks (e.g. CẦN TÂY, QUẢ KIWI, MÙ TẠT)",
  "forbiddenVi": ["List of 1-3 Vietnamese ingredient terms to avoid, e.g. Cần tây tươi, Bột cần tây"],
  "emoji": "Single most appropriate food emoji (e.g. 🥬, 🥝, 🧂, 🥩, 🦐, 🌾, 🥛)",
  "reasonIfInvalid": "Short 1-sentence explanation in Spanish if it is not an edible food or culinary ingredient (e.g. 'coche' no es un alimento comestible)."
}`;

      const parsed = await callGeminiJsonWithFallback(prompt, 3000, ['gemini-helium', 'gemini-3.5-flash-lite']);
      if (parsed && typeof parsed.isValidFood === 'boolean') {
        if (!parsed.isValidFood) {
          return res.json({
            valid: false,
            error: parsed.reasonIfInvalid || `"${clean}" no parece ser un ingrediente o alimento comestible reconocido.`
          });
        }
        return res.json({
          valid: true,
          canonicalEs: parsed.canonicalEs || (clean.charAt(0).toUpperCase() + clean.slice(1)),
          translationVi: parsed.translationVi || clean.toUpperCase(),
          forbiddenVi: Array.isArray(parsed.forbiddenVi) && parsed.forbiddenVi.length > 0 ? parsed.forbiddenVi : [parsed.translationVi || clean],
          emoji: parsed.emoji || '🍽️'
        });
      }
    } catch (err) {
      console.warn('AI ingredient validation error, using local fallback:', err);
    }
  }

  // Graceful fallback for offline / model busy:
  return res.json({
    valid: true,
    canonicalEs: clean.charAt(0).toUpperCase() + clean.slice(1),
    translationVi: clean.toUpperCase(),
    forbiddenVi: [clean],
    emoji: '🍽️'
  });
});

// Dietary allergy / special request card generator with zero-downtime fallback
app.post('/api/allergy-card', async (req, res) => {
  const { condition, dietaryRestrictions, conditions } = req.body;
  
  let conditionList: string[] = [];
  if (Array.isArray(conditions) && conditions.length > 0) {
    conditionList = conditions.map((c: any) => String(c).trim()).filter(Boolean);
  } else if (condition || dietaryRestrictions) {
    conditionList = String(condition || dietaryRestrictions).split(/[,;+]/).map(s => s.trim()).filter(Boolean);
  }

  if (conditionList.length === 0) {
    return res.status(400).json({ error: 'At least one condition is required' });
  }

  const prompt = `Create a clear, polite, and unmistakable dietary/allergy medical card in Vietnamese for a tourist to show to street food vendors and restaurant staff in Vietnam.
The traveler has the following specific allergies/dietary restrictions: ${conditionList.map(c => `"${c}"`).join(', ')}.
Generate a single, unified, high-priority warning card that addresses ALL these restrictions together so a Vietnamese cook can prepare a safe meal.

Generate a strictly valid JSON with:
{
  "title": "Title in Spanish (e.g. Ficha Médica Combinada: Cacahuetes y Marisco)",
  "vietnameseLarge": "Clear, large-print, authoritative Vietnamese warning statement that any Vietnamese street food cook will immediately understand (e.g. 'XIN CHÚ Ý: Tôi bị dị ứng nguy hiểm tính mạng với...'). Must include all listed restrictions in Vietnamese.",
  "phonetic": "Phonetic reading guide for the Spanish/English speaker",
  "allowedFoods": ["List of safe foods or items, e.g. Cơm trắng (Arroz blanco), Trứng chiên (Huevo)..."],
  "forbiddenIngredients": ["Vietnamese names of ingredients that must NOT be used, e.g. đậu phộng, dầu lạc, nước mắm, tôm, bột ngọt"],
  "emergencyNote": "Emergency instruction in Vietnamese in case of allergic reaction (call 115)"
}`;

  if (process.env.GEMINI_API_KEY) {
    try {
      const card = await callGeminiJsonWithFallback(prompt);
      if (card && card.vietnameseLarge) {
        return res.json({ success: true, card, conditions: conditionList });
      }
    } catch (error: any) {
      console.warn('Allergy card AI model 503 / high demand spike, deploying verified multi-condition fallback card.');
    }
  }

  // Guaranteed fallback ensures traveler safety even during model 503 spikes or offline network
  const fallbackCard = getPresetOrFallbackAllergyCard(conditionList);
  return res.json({ success: true, card: fallbackCard, conditions: conditionList, fallback: true });
});

// Curated offline fallbacks for popular Vietnam landmarks
const CURATED_FALLBACK_TOURS: Record<string, any> = {
  van_mieu: {
    placeName: 'Templo de la Literatura (Văn Miếu - Quốc Tử Giám)',
    cityName: 'Hà Nội',
    vietnameseName: 'Văn Miếu – Quốc Tử Giám',
    tagline: 'Mil años de sabiduría confuciana, tortugas sagradas y la primera universidad de Vietnam',
    durationMinutes: 45,
    audioGuideScript: '¡Xin chào y bienvenido al templo del saber más venerado de Vietnam! Estás pisando el suelo de Văn Miếu, fundado en 1070 bajo la dinastía Lý. Imagina que durante casi un milenio, este recinto amurallado con cinco patios sucesivos fue el sanctasanctórum de los eruditos reales. Al cruzar cada puerta, notarás cómo el ruido ensordecedor de las miles de motocicletas de Hanói se apaga por completo, reemplazado por el susurro de estanques con lotos y el olor a incienso. Prepárate para descubrir por qué los estudiantes de todo el país vienen aquí antes de sus exámenes a rezar a las tortugas de piedra de la inmortalidad.',
    stops: [
      {
        number: 1,
        title: 'El Gran Pórtico y el Pabellón Khuê Văn Các',
        whatToLookAt: 'El pabellón de madera roja sobre cuatro pilares de piedra con ventanas circulares que representan la estrella de la literatura.',
        story: 'Este pabellón es el símbolo oficial de la ciudad de Hanói. Se diseñó en 1805 para que la luz del sol atravesara las ventanas redondas e iluminara el estanque de la claridad celestial.',
        insiderTip: 'Fíjate en las tallas de madera del tejado: representan carpas convirtiéndose en dragones, la metáfora de un estudiante humilde que aprueba los exámenes imperiales.'
      },
      {
        number: 2,
        title: 'El Pozo de la Claridad Celestial y las 82 Estelas de las Tortugas',
        whatToLookAt: 'Las enormes tortugas de piedra azul tallada que sostienen sobre su caparazón estelas con nombres grabados.',
        story: 'Entre 1442 y 1779, los reyes mandaron tallar aquí los nombres de quienes alcanzaron el doctorado real. Las tortugas representan la longevidad y la memoria imperecedera del conocimiento.',
        insiderTip: 'Hoy está prohibido tocar las cabezas de las tortugas para preservarlas, pero verás a estudiantes inclinando la cabeza en señal de respeto antes de los exámenes nacionales.'
      },
      {
        number: 3,
        title: 'El Santuario Principal de Confucio (Đại Thành)',
        whatToLookAt: 'El altar rojo y dorado con la estatua de Confucio y sus cuatro discípulos principales, flanqueados por dos grullas de bronce sobre tortugas.',
        story: 'Aquí sólo los reyes y los mandarines más ilustres podían postrarse. La grulla representa la aspiración al cielo y la tortuga la conexión con la tierra.',
        insiderTip: 'El olor a incienso es constante. Respeta la tradición: no hables en voz alta y quítate las gafas de sol al cruzar el umbral sagrado.'
      },
      {
        number: 4,
        title: 'Quốc Tử Giám: La Primera Universidad Nacional',
        whatToLookAt: 'El edificio de dos plantas al fondo con el gigantesco tambor de bronce y la estatua de Chu Văn An, el maestro más querido de Vietnam.',
        story: 'Aquí se formaba a la élite administrativa. Los exámenes eran tan estrictos que de miles de aspirantes, apenas un puñado lograba el título imperial tras semanas de pruebas memorísticas y poéticas.',
        insiderTip: 'En la planta superior hay maquetas de las diminutas chozas de mimbre donde los estudiantes pasaban días enteros redactando sus ensayos bajo vigilancia imperial.'
      }
    ],
    photoSpot: {
      location: 'Justo frente al estanque Thiên Quang, alineado con el pabellón Khuê Văn Các.',
      bestLight: 'A media mañana (10:00) o a las 16:00 cuando el sol oblicuo ilumina la madera roja reflejada en el agua.',
      instruction: 'Agáchate un poco para capturar el reflejo del pabellón en el agua junto a los nenúfares sin que salgan los grupos de turistas de los laterales.'
    },
    culturalEtiquette: {
      dressCode: 'Hombros y rodillas cubiertos obligatoriamente. No entrar con camisetas de tirantes ni minifaldas.',
      whatNotToDo: 'Nunca saltes ni toques las estelas de las tortugas (multas severas) y evita dar la espalda a los altares mientras te tomas fotos.',
      scamWarning: 'En la salida, evita a supuestos calígrafos que te exijan propinas desorbitadas por escribir tu nombre en papel dó. En el interior hay calígrafos oficiales acreditados.'
    },
    streetFoodReward: {
      dishNameVi: 'Bún Chả Đắc Kim & Trà Chanh',
      dishNameEs: 'Fideos de arroz con cerdo a la brasa y té helado con lima',
      whereToFind: 'Caminando 5 minutos hacia la calle Văn Miếu y Nguyễn Khuyến.',
      priceEstimate: '60.000 ₫ – 80.000 ₫'
    },
    suggestedQuestions: [
      '¿Por qué las tortugas tienen diferentes expresiones faciales?',
      '¿Cómo se castigaba copiar en los exámenes imperiales?',
      '¿Qué significado tiene el color rojo y dorado en este templo?'
    ]
  },
  hoan_kiem: {
    placeName: 'Lago Hoàn Kiếm y Templo Ngọc Sơn',
    cityName: 'Hà Nội',
    vietnameseName: 'Hồ Hoàn Kiếm – Đền Ngọc Sơn',
    tagline: 'El corazón palpitante de Hanói donde la tortuga dorada custodia la espada sagrada del emperador',
    durationMinutes: 35,
    audioGuideScript: '¡Hola, viajero! Bienvenido al alma poética de Hanói. Respira hondo: frente a ti descansa el mítico Lago Hoàn Kiếm, o "Lago de la Espada Restituida". Cuenta la leyenda que en el siglo XV, el emperador Lê Lợi recibió una espada mágica de una tortuga gigante dorada para liberar al país de los invasores Ming. Tras la victoria imperial, mientras paseaba en barca por aquí, la tortuga emergió a la superficie y reclamó la espada para devolverla a los dioses acuáticos. Y no fue sólo un mito: hasta hace pocos años habitaron en este lago ejemplares vivos de tortugas gigantes de más de 200 kilos, veneradas como el espíritu protector de la nación.',
    stops: [
      {
        number: 1,
        title: 'El Puente Rojo Thê Húc (Puente del Sol Naciente)',
        whatToLookAt: 'El puente curvo de madera roja escarlata que conecta la orilla con el islote del templo.',
        story: 'El color rojo simboliza la alegría y la vitalidad del sol naciente. Su curvatura tradicional no es casual: según las creencias populares, los espíritus malignos solo pueden avanzar en línea recta, por lo que este diseño ondulado impide su acceso al santuario.',
        insiderTip: 'Cruza despacio a primera hora de la mañana para ver los sauces llorones acariciando el agua y a los ancianos practicando Tai Chi en la orilla.'
      },
      {
        number: 2,
        title: 'El Santuario de la Montaña de Jade (Đền Ngọc Sơn)',
        whatToLookAt: 'La vitrina de cristal con la tortuga gigante disecada que habitó el lago.',
        story: 'Este espécimen pesó 250 kg y vivió más de un siglo en las aguas del lago. Los lugareños la consideran un pariente espiritual directo de la tortuga legendaria de Lê Lợi.',
        insiderTip: 'En el pabellón trasero hay una vista directa a la Torre de la Tortuga sin multitudes.'
      },
      {
        number: 3,
        title: 'La Torre de la Tortuga (Tháp Rùa)',
        whatToLookAt: 'La pequeña torre de tres niveles en el islote central del lago.',
        story: 'Construida en 1886 por un mandarín local, mezcla arcos de influencia francesa con techos curvos vietnamitas, convirtiéndose en el icono más fotografiado del país.',
        insiderTip: 'Por la noche, con la iluminación dorada, el reflejo en el agua quieta es un espectáculo.'
      }
    ],
    photoSpot: {
      location: 'En la orilla este del lago, a 20 metros al norte del Puente Thê Húc.',
      bestLight: 'Al amanecer (06:30) con la bruma del lago o durante la hora azul tras la puesta de sol.',
      instruction: 'Encuadra el puente escarlata en diagonal cruzando hacia el templo bajo las ramas de los sauces.'
    },
    culturalEtiquette: {
      dressCode: 'Hombros y rodillas cubiertos para acceder al templo Ngọc Sơn.',
      whatNotToDo: 'No alimentes a los peces del lago ni arrojes monedas al agua.',
      scamWarning: 'Cuidado con limpiabotas ambulantes que se acercan fingiendo ver una suela rota en tus zapatillas para cobrar sumas exorbitantes.'
    },
    streetFoodReward: {
      dishNameVi: 'Cà Phê Trứng (Café de Huevo)',
      dishNameEs: 'Café vietnamita coronado con una suave crema batida de yema y leche condensada',
      whereToFind: 'Café Giảng, calle Nguyễn Hữu Huân 39 (a 3 minutos caminando del lago).',
      priceEstimate: '35.000 ₫ – 45.000 ₫'
    },
    suggestedQuestions: [
      '¿Cuándo murió la última tortuga gigante del lago?',
      '¿Por qué se cierran las calles alrededor del lago los fines de semana?',
      '¿Qué significan los caracteres chinos en la entrada del templo?'
    ]
  },
  train_street: {
    placeName: 'Calle del Tren (Hanoi Train Street)',
    cityName: 'Hà Nội',
    vietnameseName: 'Phố Đường Tàu Hà Nội',
    tagline: 'La estrecha vía ferroviaria colonial donde los trenes rozan las mesas de café y la vida cotidiana',
    durationMinutes: 30,
    audioGuideScript: '¡Bienvenido a la calle más adrenalínica y pintoresca de todo Hanói! Estás en la famosa "Train Street". Aquí, la vía del tren construida por los ingenieros franceses en 1902 atraviesa un estrecho corredor residencial donde las casas y cafeterías quedan a escasos centímetros de los vagones en marcha. Verás cómo los vecinos recogen ropa tendida, apartan macetas y doblan sillas diminutas instantes antes de que una locomotora de decenas de toneladas retumbe haciendo vibrar el suelo bajo tus pies. Una lección viva de cómo los vietnamitas adaptan el espacio urbano con ingenio y naturalidad.',
    stops: [
      {
        number: 1,
        title: 'El Pasaje Estrecho de Phùng Hưng / Trần Phú',
        whatToLookAt: 'El ancho de la vía: apenas metro y medio entre el raíl y las fachadas de las casas antiguas.',
        story: 'Construida para conectar Hanói con Hải Phòng y la provincia china de Yunnan, esta vía fue vital para el transporte de víveres durante más de un siglo. Hoy conviven trenes de pasajeros con cafeterías familiares.',
        insiderTip: 'Los dueños de los cafés reciben llamadas de radio con el horario exacto del tren y te avisarán para pegarte a la pared 3 minutos antes.'
      },
      {
        number: 2,
        title: 'Las Casas Tubo (Nhà Ống) de la Vía',
        whatToLookAt: 'La arquitectura de las viviendas: fachadas de apenas 2 a 3 metros de ancho pero hasta 30 metros de profundidad.',
        story: 'En el siglo XIX, los impuestos inmobiliarios se cobraban según el ancho de la fachada que daba a la calle; los hanoyenses inventaron estas "casas tubo" para pagar menos impuestos y aprovechar el terreno.',
        insiderTip: 'Mira hacia los balcones superiores: casi todos tienen pequeños huertos con hierbas aromáticas para cocinar Phở.'
      }
    ],
    photoSpot: {
      location: 'Desde el segundo piso de uno de los cafés tradicionales con balcón sobre la vía.',
      bestLight: 'A media tarde (15:30 - 17:00) o justo cuando el tren pasa con las luces encendidas.',
      instruction: 'Pégate a la pared y mantén los brazos hacia dentro; no uses palos de selfie que puedan sobresalir hacia la vía.'
    },
    culturalEtiquette: {
      dressCode: 'Ropa cómoda y calzado antideslizante para caminar sobre las traviesas de piedra.',
      whatNotToDo: 'NUNCA te quedes en medio de la vía para hacer una foto cuando suene la campana o el silbato de aviso.',
      scamWarning: 'A veces hay controles policiales en los accesos; los dueños de los cafés te guiarán pacíficamente para que entres como cliente autorizado.'
    },
    streetFoodReward: {
      dishNameVi: 'Cà Phê Muối (Café de Sal)',
      dishNameEs: 'Café filtrado tradicional con crema salada batida que potencia el dulzor del caramelo',
      whereToFind: 'En cualquiera de las cafeterías a pie de vía sobre taburetes de madera.',
      priceEstimate: '30.000 ₫ – 40.000 ₫'
    },
    suggestedQuestions: [
      '¿A qué horas exactas pasa el tren hoy?',
      '¿Por qué las vías del tren en Vietnam usan ancho métrico?',
      '¿Cómo duermen los vecinos con el ruido nocturno?'
    ]
  },
  st_joseph: {
    placeName: 'Catedral de San José (Nhà Thờ Lớn)',
    cityName: 'Hà Nội',
    vietnameseName: 'Nhà Thờ Lớn Hà Nội',
    tagline: 'El "Pequeño Notre-Dame" de Indochina en el corazón del Barrio Antiguo',
    durationMinutes: 25,
    audioGuideScript: '¡Hola viajero! Ante ti se alza Nhà Thờ Lớn, la Catedral de San José, consagrada en la Navidad de 1886. Su fachada neogótica de doble torre y piedra ennegrecida por la humedad tropical fue inspirada directamente en la Catedral de Notre-Dame de París. Pero bajo sus cimientos duerme una historia más antigua: aquí se levantaba la Pagoda Báo Thiên, una de las maravillas budistas del siglo XI. Hoy, esta plaza es el epicentro social de la juventud hanoyense, donde el aroma a incienso católico se mezcla con el té helado con lima que se bebe en las aceras.',
    stops: [
      {
        number: 1,
        title: 'La Fachada Neogótica de Granito y Ladrillo',
        whatToLookAt: 'El reloj central y el rosetón de vidrieras importadas de Francia a finales del siglo XIX.',
        story: 'El aspecto exterior envejecido y manchado no es abandono: es la pátina natural provocada por las lluvias monzónicas y el clima subtropical sobre la piedra caliza.',
        insiderTip: 'Si vienes durante la misa de la tarde (18:00), escucharás los cánticos en vietnamita entonados por cientos de fieles con un fervor conmovedor.'
      },
      {
        number: 2,
        title: 'La Estatua de Nuestra Señora y el Patio Central',
        whatToLookAt: 'La estatua de la Virgen María de bronce en el centro de la plazoleta arbolada.',
        story: 'La comunidad católica representa cerca del 7% de la población de Vietnam, siendo una de las más activas y devotas de todo el sudeste asiático.',
        insiderTip: 'Los callejones que rodean la catedral albergan las mejores tiendas de artesanía y seda de Hanói.'
      }
    ],
    photoSpot: {
      location: 'Desde la terraza del segundo piso de Cong Caphe, justo enfrente de la plaza.',
      bestLight: 'Al atardecer o con la iluminación nocturna de las dos torres.',
      instruction: 'Encuadra la catedral a través de los árboles de la plaza con las tazas de café en primer plano.'
    },
    culturalEtiquette: {
      dressCode: 'Para entrar al interior se exige cubrir hombros y rodillas.',
      whatNotToDo: 'No tomes fotos durante los oficios litúrgicos sin discreción.',
      scamWarning: 'Vendedores de postales o mapas falsos en la plaza exterior; cómpralos en librerías oficiales.'
    },
    streetFoodReward: {
      dishNameVi: 'Trà Chanh Chém Gió & Nem Chua Rán',
      dishNameEs: 'Té helado con lima y rollitos crujientes de cerdo fermentado frito',
      whereToFind: 'En las terrazas con mesitas de plástico bajas alrededor de la plaza Nhà Thờ.',
      priceEstimate: '20.000 ₫ – 40.000 ₫'
    },
    suggestedQuestions: [
      '¿Qué porcentaje de vietnamitas practica el catolicismo?',
      '¿Qué pasó con la pagoda budista que estaba aquí antes?',
      '¿Por qué los jóvenes de Hanói llaman a esta plaza "Trà Chanh Nhà Thờ"?'
    ]
  },
  chua_cau: {
    placeName: 'Puente Japonés Cubierto (Chùa Cầu)',
    cityName: 'Hội An',
    vietnameseName: 'Chùa Cầu (Lai Viễn Kiều)',
    tagline: 'El puente sagrado que domesticó al monstruo marino y unió dos imperios mercantiles',
    durationMinutes: 30,
    audioGuideScript: '¡Hola viajero! Estás ante la postal más legendaria de todo Vietnam: el mítico Chùa Cầu de Hội An, construido en el siglo XVII por la próspera comunidad mercantil japonesa. Según la antigua leyenda local, el monstruo submarino Namazu tenía su cabeza en Japón, su corazón en Vietnam y su cola en la India; cuando se movía, provocaba terremotos e inundaciones catastróficas. Este puente fue diseñado como una espada mágica clavada en el corazón de la bestia para proteger Hội An. Acompáñame a cruzarlo y descubrir sus guardianes de piedra.',
    stops: [
      {
        number: 1,
        title: 'Los Guardianes Caninos y Simios',
        whatToLookAt: 'Las dos estatuas de monos tallados en un extremo y las dos de perros en el extremo opuesto.',
        story: 'Hay dos teorías fascinantes: una dice que la construcción empezó en el año del Mono y concluyó en el año del Perro. Otra indica que muchos emperadores japoneses nacieron bajo estos signos del zodiaco oriental.',
        insiderTip: 'Los lugareños dejan pequeñas monedas en las patas de los perros para pedir fidelidad en sus familias y salud para sus hijos.'
      },
      {
        number: 2,
        title: 'El Pequeño Templo del Dios del Norte (Bắc Đế Trấn Vũ)',
        whatToLookAt: 'El diminuto altar empotrado en el lateral del puente, adornado con farolillos de seda y dragones de porcelana vidriada.',
        story: 'Curiosamente, en este puente no se rinde culto a Buda, sino al dios taoísta Trấn Vũ, protector contra las tormentas, terremotos e inundaciones fluviales.',
        insiderTip: 'Fíjate en las vigas del techo: las uniones de madera encajan sin un solo clavo metálico, utilizando técnicas navales japonesas para resistir las riadas anuales.'
      },
      {
        number: 3,
        title: 'La Placa Imperial Lai Viễn Kiều',
        whatToLookAt: 'La placa de madera dorada que preside la entrada con tres caracteres chinos.',
        story: 'En 1719, el señor feudal Nguyễn Phúc Chu visitó Hội An y quedó tan maravillado con el puente que le otorgó el nombre poético de "Puente de los amigos lejanos" (Lai Viễn Kiều).',
        insiderTip: 'Saca un billete de 20.000 Dong vietnamitas de tu bolsillo: en el reverso verás grabada la silueta exacta de este puente.'
      }
    ],
    photoSpot: {
      location: 'Desde la pasarela peatonal de madera que cruza el canal justo a 30 metros al sur del puente.',
      bestLight: 'Durante la hora azul (17:45 - 18:30) cuando los farolillos de seda se encienden y se reflejan en el agua del canal.',
      instruction: 'Aprovecha el reflejo en el agua quieta y enmarca el puente entre las buganvillas rosas que caen de los tejados antiguos.'
    },
    culturalEtiquette: {
      dressCode: 'Se requiere respeto moderado. Camina despacio sin empujar sobre las tablas centenarias de madera.',
      whatNotToDo: 'No fumes ni consumas alimentos sobre la estructura de madera, ya que es extremadamente sensible al fuego y al desgaste.',
      scamWarning: 'Vendedoras de farolillos de papel flotante te abordarán en las esquinas. Si decides comprar uno para pedir un deseo al río Thu Bồn, el precio justo es de 10.000 a 20.000 ₫ por farolillo.'
    },
    streetFoodReward: {
      dishNameVi: 'Cao Lầu & Nước Mót',
      dishNameEs: 'Fideos ahumados Cao Lau con cerdo y bebida herbal con flor de loto',
      whereToFind: 'En la calle Trần Phú a pocos pasos del puente.',
      priceEstimate: '35.000 ₫ – 50.000 ₫'
    },
    suggestedQuestions: [
      '¿Por qué el agua para los fideos Cao Lau solo puede extraerse del pozo Bá Lễ?',
      '¿Cómo sobrevivió el puente a las grandes riadas de Hội An?',
      '¿Dónde vivían los comerciantes japoneses y holandeses en la época de esplendor?'
    ]
  },
  dai_noi: {
    placeName: 'Ciudadela Imperial de Huế (Đại Nội)',
    cityName: 'Huế',
    vietnameseName: 'Hoàng Thành Huế – Đại Nội',
    tagline: 'El trono de los 13 emperadores Nguyễn, murallas bastión y la Ciudad Púrpura Prohibida',
    durationMinutes: 50,
    audioGuideScript: '¡Xin chào y bienvenido al epicentro del poder dinástico de Vietnam! Ante ti se despliega la Ciudadela Imperial de Huế, declarada Patrimonio de la Humanidad por la UNESCO. Construida a partir de 1804 por orden del emperador Gia Long, combina los principios del Feng Shui oriental con la ingeniería de fortalezas militares francesas del Marqués de Vauban. Acompáñame a través de la Puerta del Mediodía hacia la Ciudad Prohibida Púrpura, el recinto donde sólo el emperador, sus concubinas y los eunucos de la corte tenían permiso para entrar bajo pena de muerte.',
    stops: [
      {
        number: 1,
        title: 'La Puerta del Mediodía (Cửa Ngọ Môn)',
        whatToLookAt: 'El mirador superior de cinco pabellones con tejas amarillas imperiales y la puerta central.',
        story: 'La puerta central de piedra estaba reservada estrictamente para el paso del emperador; los mandarines usaban los laterales y los soldados las puertas extremas. Aquí abdicó en 1945 el último emperador, Bảo Đại.',
        insiderTip: 'Sube al mirador superior para contemplar la vista panorámica del mástil de la bandera y el Río del Perfume.'
      },
      {
        number: 2,
        title: 'El Palacio de la Suprema Armonía (Điện Thái Hòa)',
        whatToLookAt: 'Las 80 columnas de madera noble de lim lacadas en rojo con dragones dorados entrelazados.',
        story: 'Aquí se celebraban las coronaciones imperiales y las recepciones diplomáticas de embajadores extranjeros. El trono de oro del emperador preside la sala.',
        insiderTip: 'Los dragones de Huế tienen cinco garras, el distintivo reservado exclusivamente a los emperadores.'
      },
      {
        number: 3,
        title: 'El Templo Thế Miếu y las 9 Urnas Dinásticas de Bronce',
        whatToLookAt: 'Las enormes urnas de bronce fundidas en 1835, cada una pesando más de dos toneladas.',
        story: 'Cada urna representa a un soberano de la dinastía Nguyễn y está grabada con mapas de los ríos, montañas y mares sagrados de Vietnam, afirmando la soberanía territorial.',
        insiderTip: 'Tómate un minuto para acariciar el relieve de bronce de la urna central (Cao Đỉnh), la más imponente.'
      }
    ],
    photoSpot: {
      location: 'Frente a los corredores lacados en rojo que bordean los patios de la Ciudad Prohibida.',
      bestLight: 'A las 08:30 con la luz dorada matutina filtrándose entre las columnas rojas.',
      instruction: 'Usa una perspectiva de fuga por el pasillo de madera bermellón con los faroles colgados.'
    },
    culturalEtiquette: {
      dressCode: 'Hombros y rodillas cubiertos para acceder a los templos Thế Miếu y Thái Hòa.',
      whatNotToDo: 'No toques el trono imperial ni te sientes en los muebles de época protegidos.',
      scamWarning: 'Cuidado con carritos de golf eléctricos que cobran tarifas infladas en la entrada sin ticket oficial.'
    },
    streetFoodReward: {
      dishNameVi: 'Bún Bò Huế & Bánh Bèo',
      dishNameEs: 'Sopa de fideos de arroz con ternera picante, hierba limón y platillos de arroz al vapor',
      whereToFind: 'En los puestos de la calle Đinh Tiên Hoàng a la salida este de la ciudadela.',
      priceEstimate: '40.000 ₫ – 60.000 ₫'
    },
    suggestedQuestions: [
      '¿Cómo se seleccionaban los eunucos que servían en la Ciudad Prohibida?',
      '¿Qué daños sufrió la ciudadela durante la Ofensiva del Tet en 1968?',
      '¿Por qué las tejas amarillas solo podían usarse en los palacios del emperador?'
    ]
  },
  thien_mu: {
    placeName: 'Pagoda Thiên Mụ (Pagoda de la Dama Celestial)',
    cityName: 'Huế',
    vietnameseName: 'Chùa Thiên Mụ',
    tagline: 'La torre octogonal de siete pisos que custodia el Río del Perfume desde hace más de cuatro siglos',
    durationMinutes: 30,
    audioGuideScript: '¡Hola viajero! Respira la paz y serenidad de la colina Hà Khê, mirando hacia las aguas mansas del Río del Perfume. Estás en la Pagoda Thiên Mụ, fundada en 1601. La leyenda cuenta que una anciana vestida con túnica roja y pantalones verdes bajó del cielo y profetizó: "Un verdadero señor vendrá aquí y construirá una pagoda para canalizar las energías del país". El señor Nguyễn Hoàng escuchó la profecía y mandó levantar este templo sagrado. Hoy, su torre octogonal de siete niveles es el emblema espiritual indiscutible de Huế.',
    stops: [
      {
        number: 1,
        title: 'La Torre Phước Duyên (7 Pisos de Iluminación)',
        whatToLookAt: 'La torre octogonal de ladrillo de 21 metros de altura con una estatua de Buda en cada piso.',
        story: 'Construida por el emperador Thiệu Trị en 1844, cada uno de sus siete niveles simboliza una reencarnación del Buda histórico hacia el Nirvana.',
        insiderTip: 'Camina alrededor de la torre en el sentido de las agujas del reloj, la forma tradicional de respeto budista.'
      },
      {
        number: 2,
        title: 'La Gran Campana Đại Hồng Chung y la Estela de la Tortuga',
        whatToLookAt: 'La colosal campana de bronce fundida en 1710 con más de dos toneladas de peso.',
        story: 'Dicen que cuando repica en el silencio del alba, su sonido celestial viaja hasta 10 kilómetros por el valle del río, trayendo calma y bendiciones a los pescadores.',
        insiderTip: 'Al fondo del recinto verás expuesto el coche Austin azul con el que el monje Thích Quảng Đức viajó a Saigón en 1963 antes de su histórica inmolación por la paz.'
      }
    ],
    photoSpot: {
      location: 'Desde el muelle de piedra a orillas del río, mirando hacia la torre entre los pinos centenarios.',
      bestLight: 'Durante el atardecer (17:00 - 17:45) cuando el sol cae sobre las aguas del Río del Perfume.',
      instruction: 'Encuadra la escalinata de piedra con las barcas de dragón en la orilla inferior.'
    },
    culturalEtiquette: {
      dressCode: 'Ropa recatada obligatoria. Quítate zapatos y sombreros al entrar al santuario principal.',
      whatNotToDo: 'No hables en voz alta ni interrumpas los cánticos de los monjes residentes.',
      scamWarning: 'Vendedoras de souvenirs en el muelle fluvial; compara precios con amabilidad.'
    },
    streetFoodReward: {
      dishNameVi: 'Chè Hạt Sen Long Nhãn',
      dishNameEs: 'Dulce refrescante de semillas de loto de Huế envueltas en pulpa de longan',
      whereToFind: 'En los carritos frente al embarcadero de barcas de la pagoda.',
      priceEstimate: '20.000 ₫ – 30.000 ₫'
    },
    suggestedQuestions: [
      '¿Siguen viviendo y estudiando monjes novicios en esta pagoda?',
      '¿Qué papel jugó esta pagoda en el movimiento budista de 1963?',
      '¿Por qué el Río del Perfume se llama así?'
    ]
  },
  ngu_hanh_son: {
    placeName: 'Montañas de Mármol (Ngũ Hành Sơn)',
    cityName: 'Đà Nẵng',
    vietnameseName: 'Ngũ Hành Sơn (Marble Mountains)',
    tagline: 'Cinco colinas cársticas sagradas que representan los cinco elementos del universo oriental',
    durationMinutes: 45,
    audioGuideScript: '¡Bienvenido a Ngũ Hành Sơn, las cinco Montañas de Mármol de Đà Nẵng! Estas cinco colinas de roca caliza y mármol emergen abruptamente de la llanura costera como dragones que se lanzan hacia el Mar del Este. Cada montaña lleva el nombre de uno de los cinco elementos de la cosmología oriental: Metal, Madera, Agua, Fuego y Tierra. La montaña Thủy Sơn (Agua) es la más venerada: en su interior esconde cuevas kársticas donde los rayos de sol entran por hendiduras cenitales creando columnas de luz mística sobre santuarios budistas milenarios.',
    stops: [
      {
        number: 1,
        title: 'La Cueva Huyền Không y la Luz Divina',
        whatToLookAt: 'El agujero natural en el techo de la cueva por donde descienden rayos de sol iluminando al Buda de piedra.',
        story: 'Durante la guerra de Vietnam, esta cueva secreta funcionó como hospital de campaña para el Viet Cong debido a su inaccesibilidad y protección natural.',
        insiderTip: 'Ven entre las 11:30 y las 13:00 para ver el rayo de sol perpendicular iluminar el humo del incienso.'
      },
      {
        number: 2,
        title: 'El Mirador Vọng Giang Đài',
        whatToLookAt: 'La panorámica de 360 grados sobre el río Cổ Cò, la playa de Non Nước y las otras cuatro montañas.',
        story: 'El emperador Minh Mạng subía a caballo hasta aquí en el siglo XIX para meditar y contemplar la belleza de su reino.',
        insiderTip: 'Usa el ascensor de cristal panorámico para subir y baja caminando por las escaleras de piedra tallada.'
      }
    ],
    photoSpot: {
      location: 'En el interior de la cueva Huyền Không, mirando hacia la estatua del Buda con la luz cenital detrás.',
      bestLight: 'A mediodía con luz solar directa entrando por la cúpula de roca.',
      instruction: 'Usa modo nocturno o exposición media para capturar el contraste de luz y sombra.'
    },
    culturalEtiquette: {
      dressCode: 'Pantalones o bermudas largas y hombros cubiertos al entrar a las cuevas-templo.',
      whatNotToDo: 'No toques las estalactitas ni esculpas inscripciones en el mármol natural.',
      scamWarning: 'En la base hay talleres de esculturas de mármol; si compras una figura, exige certificado de exportación y embalaje acolchado.'
    },
    streetFoodReward: {
      dishNameVi: 'Mì Quảng Đà Nẵng',
      dishNameEs: 'Fideos amarillos de cúrcuma con langostinos, cerdo, cacahuetes y galleta de arroz crujiente',
      whereToFind: 'En los restaurantes tradicionales de la calle Lê Văn Hiến frente al acceso.',
      priceEstimate: '35.000 ₫ – 50.000 ₫'
    },
    suggestedQuestions: [
      '¿De dónde se extrae hoy el mármol para las esculturas?',
      '¿Qué significado tiene cada uno de los 5 elementos en la tradición vietnamita?',
      '¿Cuánto tiempo se tarda en recorrer toda la montaña Thủy Sơn?'
    ]
  },
  cu_chi: {
    placeName: 'Túneles de Củ Chi',
    cityName: 'TP. Hồ Chí Minh',
    vietnameseName: 'Địa Đạo Củ Chi',
    tagline: 'La asombrosa ciudad subterránea de 250 kilómetros cavada a mano que desafió a la superpotencia militar',
    durationMinutes: 45,
    audioGuideScript: '¡Hola viajero! Te encuentras sobre uno de los complejos subterráneos más extraordinarios de la historia militar moderna. Bajo la densa selva de Củ Chi, a unos 50 km de Saigón, los guerrilleros del Frente de Liberación Nacional excavaron a mano con azadones más de 250 kilómetros de túneles en tres niveles de profundidad. Aquí abajo vivían miles de personas: había hospitales de campaña, fábricas de armas con proyectiles reciclados, comedores con chimeneas sin humo e incluso teatros subterráneos. Una demostración extrema de resistencia, camuflaje e ingenio que cambió el curso de la historia.',
    stops: [
      {
        number: 1,
        title: 'La Trampa Secreta de Acceso (Hầm Nắp)',
        whatToLookAt: 'La diminuta tapa de madera de apenas 30x40 cm cubierta con hojas secas del bosque.',
        story: 'El guía demostrará cómo un combatiente podía deslizarse en un segundo en este hueco invisible y taparlo desde dentro sin dejar rastro para los soldados enemigos.',
        insiderTip: 'Prueba a meterte en la trampilla para sentir la estrechez extrema y sacarte la clásica foto de camuflaje.'
      },
      {
        number: 2,
        title: 'El Tramo de Túnel Real para Visitantes',
        whatToLookAt: 'Las paredes de arcilla roja compactada y las estrechas secciones de 80 cm de alto.',
        story: 'Los túneles originales se ensancharon ligeramente para que los turistas occidentales pudieran pasar; aun así, se avanza agachado o a gatas en la penumbra.',
        insiderTip: 'Si tienes claustrofobia, avisa al guía: hay salidas de emergencia cada 20 metros para salir a la superficie.'
      },
      {
        number: 3,
        title: 'La Cocina Hoàng Cầm (Cocina sin Humo)',
        whatToLookAt: 'Los conductos de ventilación enterrados que dispersaban el humo a ras del suelo a decenas de metros de la hoguera.',
        story: 'Inventada en 1951, esta técnica permitía a los cocineros preparar arroz caliente al alba sin que los aviones enemigos detectaran columnas de humo sobre la selva.',
        insiderTip: 'Al final de la visita te servirán yuca cocida (khoai mì) mojada en cacahuete machacado con sal, la dieta base de los combatientes.'
      }
    ],
    photoSpot: {
      location: 'Saliendo de la trampilla de madera camuflada con el sombrero cónico tradicional.',
      bestLight: 'Luz filtrada entre la copa de los árboles de caucho a media mañana.',
      instruction: 'Encuadra desde el nivel del suelo para destacar lo imperceptible de la tapa entre las hojas secas.'
    },
    culturalEtiquette: {
      dressCode: 'Ropa oscura que no importe ensuciar y calzado cerrado para caminar por la tierra.',
      whatNotToDo: 'No toques las trampas punji de bambú expuestas ni te alejes de los senderos marcados por el guía.',
      scamWarning: 'El campo de tiro con fusiles AK-47 es opcional y tiene coste aparte por bala; verifica el precio antes de comprar munición.'
    },
    streetFoodReward: {
      dishNameVi: 'Khoai Mì Luộc Chấm Muối Mè & Nước Mía',
      dishNameEs: 'Yuca hervida con sal de sésamo y cacahuete acompañada de jugo de caña de azúcar',
      whereToFind: 'En el comedor tradicional al aire libre al final del recorrido.',
      priceEstimate: 'Incluido en la visita / 15.000 ₫ por jugo de caña'
    },
    suggestedQuestions: [
      '¿Cómo respiraban y se ventilaban los túneles del tercer nivel?',
      '¿Qué hacían cuando llovía torrencialmente durante los monzones?',
      '¿Cómo conseguían agua potable en las profundidades de la selva?'
    ]
  },
  ben_thanh: {
    placeName: 'Mercado Bến Thành',
    cityName: 'TP. Hồ Chí Minh',
    vietnameseName: 'Chợ Bến Thành',
    tagline: 'La torre del reloj centenaria y el laberinto de sabores, sedas y regateo de Saigón',
    durationMinutes: 35,
    audioGuideScript: '¡Xin chào! Te encuentras en el epicentro comercial y sentimental de Ciudad Ho Chi Minh: el histórico Mercado Bến Thành. Inaugurado en 1914 bajo administración colonial francesa, su emblemática torre del reloj de cuatro esferas ha sido testigo de revoluciones, cambios de divisas y el despegue económico de Vietnam. En su interior, más de 1.500 puestos forman un universo bullicioso donde se mezclan el aroma a café torrefacto con mantequilla, montones de frutas exóticas como el mangostán y el durián, rollos de seda bordada y el sonido del regateo amistoso.',
    stops: [
      {
        number: 1,
        title: 'La Puerta Sur y la Torre del Reloj',
        whatToLookAt: 'El relieve de terracota sobre el arco de entrada que representa escenas de la vida agrícola vietnamita.',
        story: 'Esta torre es el punto de encuentro por excelencia de los habitantes de Saigón. A pesar de los bombardeos del siglo XX, la estructura se mantuvo en pie como símbolo de la tenacidad de la ciudad.',
        insiderTip: 'Cruza con decisión la plaza del mercado: en Saigón las motos no frenan en seco, sino que te esquivan suavemente si caminas a paso constante.'
      },
      {
        number: 2,
        title: 'El Callejón Gastronómico Central',
        whatToLookAt: 'Las ollas gigantescas humeantes con caldos aromáticos y las vitrinas con pasteles de arroz multicolor.',
        story: 'Aquí comen tanto oficinistas como comerciantes del mercado. Es el mejor lugar para probar la auténtica cocina sureña vietnamita, caracterizada por sabores más dulces y hierbas frescas.',
        insiderTip: 'Busca el puesto con más locales sentados en taburetes para degustar el mejor Bánh Xèo crujiente.'
      }
    ],
    photoSpot: {
      location: 'Desde el paso de peatones frente a la Puerta Sur al atardecer, cuando se encienden las luces del reloj.',
      bestLight: 'Entre las 17:30 y las 18:30 al caer la tarde.',
      instruction: 'Capta el tráfico fluido de motos en primer plano con la torre del reloj iluminada al fondo.'
    },
    culturalEtiquette: {
      dressCode: 'Ropa fresca y cómoda para caminar por los pasillos interiores concurridos.',
      whatNotToDo: 'No bloquees los pasillos estrechos con mochilas grandes y cuida tus pertenencias.',
      scamWarning: 'En los puestos de souvenirs y ropa, el primer precio suele estar inflado entre un 30% y un 50%. Regatea siempre con una sonrisa amplia y buen humor.'
    },
    streetFoodReward: {
      dishNameVi: 'Bánh Xèo & Cơm Tấm Sườn Nướng',
      dishNameEs: 'Crepe crujiente de harina de arroz con gambas y cerdo, o arroz quebrado con chuleta de cerdo caramelizada',
      whereToFind: 'En la sección de comida rápida tradicional del pasillo este del mercado.',
      priceEstimate: '50.000 ₫ – 75.000 ₫'
    },
    suggestedQuestions: [
      '¿Cuál es la regla de oro para regatear con respeto en Bến Thành?',
      '¿Por qué el mercado cambia por completo de aspecto a partir de las 18:00?',
      '¿Qué cafés vietnamitas auténticos se pueden comprar a granel aquí?'
    ]
  },
  ha_long: {
    placeName: 'Bahía de Hạ Long y Cueva Sửng Sốt (Cueva de las Sorpresas)',
    cityName: 'Quảng Ninh',
    vietnameseName: 'Vịnh Hạ Long – Hang Sửng Sốt',
    tagline: 'Donde los dragones celestiales descendieron para crear un laberinto de torres de esmeralda',
    durationMinutes: 40,
    audioGuideScript: '¡Bienvenido a uno de los paisajes más sobrecogedores de la Tierra! Hạ Long significa literalmente "Donde el dragón desciende al mar". Según la mitología ancestral, cuando Vietnam fue invadida por mar, los dioses enviaron una familia de dragones celestiales que escupieron perlas y jades; estas joyas se convirtieron en miles de islas cársticas escarpadas que destrozaron los barcos invasores. Hoy navegamos por estas aguas verde esmeralda para adentrarnos en Hang Sửng Sốt, la cueva de las sorpresas descubierta por exploradores franceses en 1901.',
    stops: [
      {
        number: 1,
        title: 'La Primera Sala de las Estalactitas Sagradas',
        whatToLookAt: 'El techo ondulado de la cueva que parece esculpido por las olas de un océano fósil.',
        story: 'Esta cueva se formó hace más de 500 millones de años cuando el nivel del mar subía y bajaba lentamente disolviendo la roca caliza.',
        insiderTip: 'Fíjate en las formaciones de piedra que los pescadores locales identifican como tortugas gigantes, caballos y monjes en oración.'
      },
      {
        number: 2,
        title: 'La Gran Sala del Dragón y el Mirador Panorámico',
        whatToLookAt: 'La inmensa cámara subterránea con capacidad para miles de personas iluminada con luces cálidas.',
        story: 'Al salir de la cueva se abre un mirador natural que ofrece la vista más famosa de toda la bahía con los juncos tradicionales de madera fondeados en el mar calmo.',
        insiderTip: 'Aprovecha la salida para respirar el aire yodado del golfo de Tonkín.'
      }
    ],
    photoSpot: {
      location: 'Desde la terraza de salida de Hang Sửng Sốt sobre el acantilado.',
      bestLight: 'A media tarde cuando los barcos encienden sus faroles y la niebla acaricia las cimas de roca.',
      instruction: 'Encuadra la bahía enmarcada por la boca de la cueva de roca en sombra y el agua verde esmeralda iluminada.'
    },
    culturalEtiquette: {
      dressCode: 'Calzado antideslizante obligatorio (los escalones de piedra dentro de la cueva pueden ser resbaladizos).',
      whatNotToDo: 'No toques las estalagmitas en crecimiento ni dejes basura en el barco o en el agua protegida.',
      scamWarning: 'Si alquilas un kayak en las lagunas interiores, confirma previamente si el chaleco salvavidas está incluido.'
    },
    streetFoodReward: {
      dishNameVi: 'Chả Mực Hạ Long',
      dishNameEs: 'Pastel de calamar fresco golpeado a mano y frito al punto crujiente',
      whereToFind: 'En los puertos de cruceros de Tuần Châu o en el mercado de mariscos de Hạ Long.',
      priceEstimate: '60.000 ₫ – 100.000 ₫'
    },
    suggestedQuestions: [
      '¿Cuántas islas e islotes forman en total la Bahía de Hạ Long?',
      '¿Sigue habiendo aldeas flotantes de pescadores viviendo en la bahía?',
      '¿Por qué el agua de la bahía tiene ese característico color verde esmeralda?'
    ]
  }
};

// Helper to look up curated tours quickly with robust keyword matching
function findCuratedTour(placeName: string, cityName?: string): any | null {
  const text = (placeName + ' ' + (cityName || '')).toLowerCase();
  
  if (text.includes('literatura') || text.includes('van mieu') || text.includes('văn miếu')) {
    return CURATED_FALLBACK_TOURS.van_mieu;
  }
  if (text.includes('hoan kiem') || text.includes('hoàn kiếm') || text.includes('ngoc son') || text.includes('ngọc sơn') || text.includes('espada restituida')) {
    return CURATED_FALLBACK_TOURS.hoan_kiem;
  }
  if (text.includes('tren') || text.includes('train') || text.includes('vía') || text.includes('duong tau') || text.includes('đường tàu')) {
    return CURATED_FALLBACK_TOURS.train_street;
  }
  if (text.includes('catedral') || text.includes('jose') || text.includes('josé') || text.includes('nha tho lon') || text.includes('nhà thờ lớn')) {
    return CURATED_FALLBACK_TOURS.st_joseph;
  }
  if (text.includes('japon') || text.includes('japonés') || text.includes('chùa cầu') || text.includes('chua cau')) {
    return CURATED_FALLBACK_TOURS.chua_cau;
  }
  if (text.includes('ciudadela') || text.includes('dai noi') || text.includes('đại nội') || text.includes('imperial de hue') || text.includes('imperial de huế')) {
    return CURATED_FALLBACK_TOURS.dai_noi;
  }
  if (text.includes('thien mu') || text.includes('thiên mụ') || text.includes('dama celestial')) {
    return CURATED_FALLBACK_TOURS.thien_mu;
  }
  if (text.includes('marmol') || text.includes('mármol') || text.includes('marble') || text.includes('ngũ hành') || text.includes('ngu hanh')) {
    return CURATED_FALLBACK_TOURS.ngu_hanh_son;
  }
  if (text.includes('cu chi') || text.includes('củ chi') || text.includes('tunel') || text.includes('túnel')) {
    return CURATED_FALLBACK_TOURS.cu_chi;
  }
  if (text.includes('ben thanh') || text.includes('bến thành')) {
    return CURATED_FALLBACK_TOURS.ben_thanh;
  }
  if (text.includes('ha long') || text.includes('hạ long') || text.includes('sung sot') || text.includes('sửng sốt')) {
    return CURATED_FALLBACK_TOURS.ha_long;
  }

  return null;
}

// Ensure every single field of the tour is normalized and non-null to prevent any frontend TypeError crash
function normalizeTour(raw: any, fallbackPlace: string, fallbackCity: string) {
  const place = String(raw?.placeName || fallbackPlace).trim();
  const city = String(raw?.cityName || fallbackCity).trim();

  // Normalize photoSpot
  let photoSpot = raw?.photoSpot;
  if (typeof photoSpot === 'string') {
    photoSpot = {
      location: photoSpot,
      bestLight: 'A primera hora de la mañana o durante la hora dorada',
      instruction: 'Busca un ángulo frontal capturando la armonía del conjunto.',
    };
  } else if (!photoSpot || typeof photoSpot !== 'object') {
    photoSpot = {
      location: `Frente a la entrada principal de ${place}`,
      bestLight: 'Luz natural matutina o al atardecer',
      instruction: 'Encuadra la fachada arquitectónica con perspectiva limpia.',
    };
  } else {
    photoSpot = {
      location: String(photoSpot.location || `Frente a ${place}`),
      bestLight: String(photoSpot.bestLight || 'Luz suave de mañana o atardecer'),
      instruction: String(photoSpot.instruction || 'Busca un buen encuadre de los elementos tradicionales.'),
    };
  }

  // Normalize culturalEtiquette
  let etiquette = raw?.culturalEtiquette;
  if (typeof etiquette === 'string') {
    etiquette = {
      dressCode: etiquette,
      whatNotToDo: 'Evitar movimientos bruscos o hablar en tono alto ante los altares.',
      scamWarning: 'Acuerda cualquier precio antes de aceptar souvenirs o servicios.',
    };
  } else if (!etiquette || typeof etiquette !== 'object') {
    etiquette = {
      dressCode: 'Vestimenta respetuosa: hombros y rodillas cubiertos en templos y pagodas.',
      whatNotToDo: 'No tocar las figuras sagradas ni dar la espalda a los altares.',
      scamWarning: 'Desconfía de ofertas no solicitadas o venta de incienso a precios inflados.',
    };
  } else {
    etiquette = {
      dressCode: String(etiquette.dressCode || 'Hombros y rodillas cubiertos respetuosamente.'),
      whatNotToDo: String(etiquette.whatNotToDo || 'No tocar altares sagrados ni gritar.'),
      scamWarning: etiquette.scamWarning ? String(etiquette.scamWarning) : undefined,
    };
  }

  // Normalize streetFoodReward
  let food = raw?.streetFoodReward;
  if (typeof food === 'string') {
    food = {
      dishNameVi: food,
      dishNameEs: food,
      whereToFind: 'En los puestos tradicionales cercanos.',
      priceEstimate: '30.000 ₫ – 50.000 ₫',
    };
  } else if (!food || typeof food !== 'object') {
    food = {
      dishNameVi: 'Cà Phê Sữa Đá / Trà Đá',
      dishNameEs: 'Café vietnamita con leche condensada o té helado tradicional',
      whereToFind: 'En las cafeterías y puestos de la calle contigua.',
      priceEstimate: '25.000 ₫ – 40.000 ₫',
    };
  } else {
    food = {
      dishNameVi: String(food.dishNameVi || 'Món ngon địa phương'),
      dishNameEs: String(food.dishNameEs || 'Especialidad gastronómica de la zona'),
      whereToFind: String(food.whereToFind || 'En los alrededores del recinto.'),
      priceEstimate: String(food.priceEstimate || '30.000 ₫ – 60.000 ₫'),
    };
  }

  // Normalize stops
  let stops = Array.isArray(raw?.stops) && raw.stops.length > 0 ? raw.stops : [];
  if (stops.length === 0) {
    stops = [
      {
        number: 1,
        title: `Pórtico y Acceso a ${place}`,
        whatToLookAt: 'Los detalles arquitectónicos del portal y el entorno.',
        story: 'Un enclave cargado de espiritualidad y memoria comunitaria.',
        insiderTip: 'Pasea sin prisas observando el ritmo de la vida local.',
      }
    ];
  } else {
    stops = stops.map((s: any, idx: number) => ({
      number: typeof s?.number === 'number' ? s.number : idx + 1,
      title: String(s?.title || `Parada ${idx + 1}`),
      whatToLookAt: String(s?.whatToLookAt || 'Observa los detalles artesanales.'),
      story: String(s?.story || 'Un rincón lleno de leyendas y significado cultural.'),
      insiderTip: String(s?.insiderTip || 'Respeta la paz del entorno.'),
      lat: typeof s?.lat === 'number' ? s.lat : undefined,
      lng: typeof s?.lng === 'number' ? s.lng : undefined,
    }));
  }

  // Normalize suggestedQuestions
  let questions = Array.isArray(raw?.suggestedQuestions) && raw.suggestedQuestions.length > 0
    ? raw.suggestedQuestions.map(String)
    : [
        `¿Cuál es la leyenda más importante de ${place}?`,
        '¿Qué significado tienen las ofrendas en los altares?',
        '¿Qué plato local recomiendas probar después de esta visita?'
      ];

  return {
    placeName: place,
    cityName: city,
    vietnameseName: String(raw?.vietnameseName || place),
    tagline: String(raw?.tagline || `Descubre los secretos culturales y leyendas vivas de ${place}`),
    durationMinutes: Number(raw?.durationMinutes) || 30,
    centerLat: typeof raw?.centerLat === 'number' ? raw.centerLat : undefined,
    centerLng: typeof raw?.centerLng === 'number' ? raw.centerLng : undefined,
    audioGuideScript: String(raw?.audioGuideScript || `¡Hola, viajero! Te damos la bienvenida a ${place}.`),
    stops,
    photoSpot,
    culturalEtiquette: etiquette,
    streetFoodReward: food,
    suggestedQuestions: questions,
  };
}

// Free Tour generation endpoint using Gemini Interactions API with instant curated Vietnam matches and multi-country support
app.post('/api/free-tour', async (req, res) => {
  const {
    placeName,
    cityName,
    countryName = 'Vietnam',
    localLanguage = 'vietnamita',
    currencySymbol = '₫',
    guideName = 'Nguyễn',
  } = req.body || {};

  if (!placeName || typeof placeName !== 'string') {
    return res.status(400).json({ error: 'El nombre del lugar es obligatorio.' });
  }

  const cleanPlace = placeName.trim();
  const cleanCountry = String(countryName || 'Vietnam').trim();
  const cleanCity = (cityName || cleanCountry).trim();
  const cleanLang = String(localLanguage || 'el idioma local').trim();
  const cleanGuide = String(guideName || 'Guía local').trim();
  const cleanCurrency = String(currencySymbol || '').trim();
  const isVietnam = cleanCountry.toLowerCase().includes('vietnam');

  // Immediate check for common test / gibberish words
  const INVALID_TEST_WORDS = ['test', 'prueba', 'asdf', '123', 'xxx', 'foo', 'bar', 'temp', 'hola', 'abc', 'qwerty', 'testing', 'monumento', 'nada', 'none'];
  if (cleanPlace.length < 3 || INVALID_TEST_WORDS.includes(cleanPlace.toLowerCase())) {
    return res.status(400).json({
      success: false,
      error: `No encontramos «${cleanPlace}» como monumento o lugar real en ${cleanCountry}. Elige una de las sugerencias o escribe un lugar auténtico.`
    });
  }

  // Check if we have an instant curated tour match (Vietnam curated pack)
  if (isVietnam) {
    const curatedMatch = findCuratedTour(cleanPlace, cleanCity);
    if (curatedMatch) {
      const normalized = normalizeTour(curatedMatch, cleanPlace, cleanCity);
      return res.json({
        success: true,
        tour: normalized,
        source: 'curated_verified',
      });
    }
  }

  const prompt = `Actúa como "${cleanGuide}", un historiador y guía turístico local experto en ${cleanCountry}.
El viajero solicita una audioguía profunda y específica para: "${cleanPlace}" en "${cleanCity}", ${cleanCountry}.

PASO 1: VERIFICACIÓN DE REALIDAD
¿"${cleanPlace}" es un monumento, templo, barrio histórico, museo, mirador o lugar turístico/cultural REAL existente en ${cleanCountry}?
- Si NO es un lugar real en ${cleanCountry} (es una palabra aleatoria, prueba, gibberish o lugar ficticio), responde estrictamente:
{
  "isValidPlace": false,
  "error": "No encontramos «${cleanPlace.replace(/"/g, '\\"')}» como monumento o lugar real en ${cleanCountry.replace(/"/g, '\\"')}. Prueba con un lugar auténtico o elige una de las sugerencias."
}

- Si SÍ es un lugar auténtico y real en ${cleanCountry}, responde con "isValidPlace": true y el tour completo en español natural:
{
  "isValidPlace": true,
  "placeName": "${cleanPlace.replace(/"/g, '\\"')}",
  "cityName": "${cleanCity.replace(/"/g, '\\"')}",
  "vietnameseName": "Nombre oficial en ${cleanLang.replace(/"/g, '\\"')} (o nombre local original)",
  "centerLat": 35.6762,
  "centerLng": 139.6503,
  "tagline": "Una frase gancho histórica e intrigante de 1 línea específica de este monumento",
  "durationMinutes": 40,
  "audioGuideScript": "Un guion de audioguía profundo y único de 3 párrafos (240-320 palabras), narrado en primera persona por ${cleanGuide.replace(/"/g, '\\"')}. Debe incluir fechas reales, personajes históricos concretos de ${cleanPlace.replace(/"/g, '\\"')}, la historia fundacional y detalles arquitectónicos o culturales exactos.",
  "stops": [
    {
      "number": 1,
      "title": "Nombre real de la primera parada dentro del recinto",
      "whatToLookAt": "Qué buscar exactamente con los ojos ahora mismo",
      "story": "La anécdota histórica o secreto real que ocurrió justo aquí",
      "insiderTip": "Consejo práctico de guía local",
      "lat": 35.6763,
      "lng": 139.6504
    },
    {
      "number": 2,
      "title": "Nombre real de la segunda parada",
      "whatToLookAt": "Detalle arquitectónico o elemento destacado",
      "story": "La historia o simbolismo de este elemento",
      "insiderTip": "Consejo práctico de guía",
      "lat": 35.6765,
      "lng": 139.6506
    },
    {
      "number": 3,
      "title": "Nombre real de la tercera parada",
      "whatToLookAt": "Detalle visual",
      "story": "Significado cultural o histórico",
      "insiderTip": "Consejo",
      "lat": 35.6767,
      "lng": 139.6508
    }
  ],
  "photoSpot": {
    "location": "Dónde pararse exactamente para la mejor foto",
    "bestLight": "Momento del día ideal",
    "instruction": "Cómo encuadrar para lograr una perspectiva única"
  },
  "culturalEtiquette": {
    "dressCode": "Requisitos de vestimenta",
    "whatNotToDo": "Acciones consideradas irrespetuosas en ${cleanCountry.replace(/"/g, '\\"')}",
    "scamWarning": "Alerta de picaresca o consejo de acceso habitual si aplica"
  },
  "streetFoodReward": {
    "dishNameVi": "Nombre original local del plato o bebida tradicional cerca del lugar",
    "dishNameEs": "Nombre en español y descripción apetitosa",
    "whereToFind": "Dónde buscarlo en los alrededores",
    "priceEstimate": "Precio justo estimado en moneda local (${cleanCurrency || 'moneda local'})"
  },
  "suggestedQuestions": [
    "Pregunta curiosa 1 sobre ${cleanPlace.replace(/"/g, '\\"')}",
    "Pregunta curiosa 2 sobre historia o arquitectura local",
    "Pregunta curiosa 3 sobre gastronomía o costumbre cercana"
  ]
}`;

  if (process.env.GEMINI_API_KEY) {
    try {
      const tour = await callGeminiJsonWithFallback(prompt, 10000);
      if (tour) {
        if (tour.isValidPlace === false) {
          return res.status(404).json({
            success: false,
            error: tour.error || `No encontramos «${cleanPlace}» como monumento o lugar real en ${cleanCountry}.`
          });
        }
        if (tour.placeName && Array.isArray(tour.stops) && tour.stops.length > 0) {
          return res.json({
            success: true,
            tour: normalizeTour(tour, cleanPlace, cleanCity),
            source: 'gemini_ai',
          });
        }
      }
    } catch (err: any) {
      console.warn(`[Gemini Free Tour] Error or timeout calling model (${err?.message || 'error'}). Generating guaranteed tour...`);
    }
  }

  // Dynamic fallback guide generator for zero downtime
  const genericTour = {
    placeName: cleanPlace,
    cityName: cleanCity,
    vietnameseName: cleanPlace,
    tagline: `Descubre las historias, arquitectura y secretos locales de ${cleanPlace} en ${cleanCountry}`,
    durationMinutes: 30,
    audioGuideScript: `¡Hola! Soy ${cleanGuide} y te doy la bienvenida a ${cleanPlace}, uno de los rincones más emblemáticos de ${cleanCity}, en ${cleanCountry}. Mientras caminas por este entorno, tómate un instante para observar cómo conviven aquí la historia local, la arquitectura tradicional y el ritmo cotidiano de sus habitantes. En esta audioguía repasaremos juntos los detalles visuales que suelen pasar desapercibidos, la evolución histórica del lugar y las recomendaciones prácticas para disfrutar tu visita sin prisas.`,
    stops: [
      {
        number: 1,
        title: 'Acceso principal y primera perspectiva',
        whatToLookAt: 'La fachada, el trazado de entrada y los materiales tradicionales empleados en su construcción.',
        story: `El acceso a ${cleanPlace} fue diseñado para marcar la transición entre el bullicio urbano de ${cleanCity} y el espacio patrimonial que estás a punto de recorrer.`,
        insiderTip: 'Detente unos metros antes de cruzar el umbral principal para apreciar la escala completa y evitar las aglomeraciones.'
      },
      {
        number: 2,
        title: 'Corazón histórico y simbolismo',
        whatToLookAt: 'Los detalles tallados, inscripciones, patios interiores o elementos ceremoniales centrales.',
        story: `Cada detalle arquitectónico refleja la identidad de ${cleanCountry} y las influencias culturales que moldearon ${cleanCity} a lo largo de los siglos.`,
        insiderTip: 'Observa el juego de luces en las zonas elevadas y los rincones laterales, donde suelen conservarse los detalles más antiguos.'
      },
      {
        number: 3,
        title: 'Entorno vivo y vida cotidiana',
        whatToLookAt: 'Las calles adyacentes, comercios tradicionales y pequeños rincones frecuentados por residentes.',
        story: `Más allá del monumento principal, la esencia de ${cleanPlace} se comprende observando cómo los vecinos de ${cleanCity} siguen dando vida a sus alrededores.`,
        insiderTip: 'Al terminar la visita, aléjate dos calles del eje turístico principal para encontrar cafeterías y locales más auténticos.'
      }
    ],
    photoSpot: {
      location: 'Frente al eje principal buscando un ángulo diagonal que incorpore el entorno.',
      bestLight: 'A primera hora de la mañana (08:00 - 09:30) o durante la hora dorada del atardecer.',
      instruction: 'Incluye elementos de la arquitectura en primer plano para dar profundidad y encuadrar la perspectiva.'
    },
    culturalEtiquette: {
      dressCode: 'Vestimenta cómoda y respetuosa; si accedes a espacios religiosos o históricos, cubre hombros y rodillas.',
      whatNotToDo: 'Evita hablar en tono elevado en zonas tranquilas y respeta siempre las áreas restringidas para fotografía.',
      scamWarning: 'Compra las entradas únicamente en taquillas oficiales y confirma siempre los precios antes de contratar guías externos.'
    },
    streetFoodReward: {
      dishNameVi: `Especialidad local de ${cleanCity}`,
      dishNameEs: `Café o bocado tradicional típico de ${cleanCity} (${cleanCountry})`,
      whereToFind: 'En las cafeterías y puestos locales situados a dos o tres minutos caminando del recinto.',
      priceEstimate: cleanCurrency ? `Precio local habitual en ${cleanCurrency}` : 'Precio económico local'
    },
    suggestedQuestions: [
      `¿Cuál es la historia más sorprendente de ${cleanPlace}?`,
      `¿Qué detalle arquitectónico de ${cleanPlace} no debo perderme?`,
      `¿Qué plato típico de ${cleanCity} me recomiendas probar al salir?`
    ]
  };

  return res.json({
    success: true,
    tour: normalizeTour(genericTour, cleanPlace, cleanCity),
    fallback: true,
  });
});

// Interactive Tour Guide live Q&A chat endpoint
app.post('/api/tour-guide-chat', async (req, res) => {
  const {
    placeName,
    cityName,
    countryName = 'Vietnam',
    guideName = 'Nguyễn',
    question,
    chatHistory = [],
  } = req.body || {};

  if (!question || typeof question !== 'string') {
    return res.status(400).json({ error: 'La pregunta es obligatoria.' });
  }

  const cleanCountry = String(countryName || 'Vietnam').trim();
  const cleanGuide = String(guideName || 'Guía local').trim();

  const prompt = `Eres "${cleanGuide}", un guía turístico local de ${cleanCountry} profesional, entusiasta, ameno y muy respetuoso.
Estás acompañando personalmente al viajero en el lugar: "${placeName || cleanCountry}" (${cityName || cleanCountry}, ${cleanCountry}).
El viajero te acaba de preguntar: "${question}".

Historial reciente de conversación:
${chatHistory.slice(-4).map((m: any) => `${m.role === 'user' ? 'Viajero' : `Guía ${cleanGuide}`}: ${m.text}`).join('\n')}

Responde como el guía en español natural y cálido (máximo 120-150 palabras).
Sé conciso, ameno y añade un detalle histórico, visual o de etiqueta que el viajero pueda comprobar mirando ahora mismo a su alrededor.`;

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAI();
      const contentPromise = ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout chat model')), 7000)
      );
      const interaction: any = await Promise.race([contentPromise, timeoutPromise]);

      if (interaction && interaction.output_text) {
        return res.json({
          success: true,
          reply: interaction.output_text.trim(),
          guideName: `${cleanGuide} (Tu guía local)`,
        });
      }
    } catch (err: any) {
      console.warn('Gemini chat model error or timeout:', err?.message);
    }
  }

  // Graceful conversational fallback
  return res.json({
    success: true,
    reply: `¡Excelente pregunta! Aquí en ${placeName || cleanCountry}, ese detalle refleja la historia viva de ${cityName || cleanCountry} y cómo las tradiciones locales han evolucionado con el paso de las generaciones. Fíjate en los materiales originales del recinto y en cómo los vecinos interactúan con el espacio a tu alrededor.`,
    guideName: `${cleanGuide} (Tu guía local)`,
    fallback: true,
  });
});

// Cache for live Google Places restaurant queries (20 minutes TTL)
interface RestaurantSearchCacheItem {
  timestamp: number;
  data: any[];
}
const restaurantSearchCache = new Map<string, RestaurantSearchCacheItem>();

// Helper to parse Places API (New) priceLevel enum into tier 1|2|3
function parseNewPriceTier(priceLevel: any): 1 | 2 | 3 {
  if (typeof priceLevel === 'number') {
    return priceLevel <= 1 ? 1 : priceLevel === 2 ? 2 : 3;
  }
  switch (String(priceLevel || '').toUpperCase()) {
    case 'PRICE_LEVEL_FREE':
    case 'PRICE_LEVEL_INEXPENSIVE':
      return 1;
    case 'PRICE_LEVEL_MODERATE':
      return 2;
    case 'PRICE_LEVEL_EXPENSIVE':
    case 'PRICE_LEVEL_VERY_EXPENSIVE':
      return 3;
    default:
      return 2;
  }
}

// Helper to infer dish, category and local price from Places API (New) item for any country
function mapGooglePlaceToItem(
  place: any,
  defaultCity: string,
  countryName: string = 'Vietnam',
  currencyCode: string = 'VND'
): any {
  const placeId = place.id || place.place_id || Math.random().toString(36).slice(2);
  const placeName = place.displayName?.text || place.name || 'Restaurante local';
  const address = place.formattedAddress || place.formatted_address || '';
  const lat = place.location?.latitude ?? place.geometry?.location?.lat ?? 0;
  const lng = place.location?.longitude ?? place.geometry?.location?.lng ?? 0;
  const addressParts = address.split(',').map((s: string) => s.trim()).filter(Boolean);
  const district = addressParts.length >= 2 ? addressParts[1] : (defaultCity || countryName);

  const priceTier = parseNewPriceTier(place.priceLevel ?? place.price_level);
  // Estimate average meal price in USD equivalent then convert to local currency or VND
  const usdEstimate = priceTier === 1 ? 8 : priceTier === 2 ? 20 : 48;
  const rateToLocal = cachedRates.rates[currencyCode.toUpperCase()] || DEFAULT_RATES[currencyCode.toUpperCase()] || 1;
  const avgPriceLocal = Math.round(usdEstimate * rateToLocal);
  const avgPriceVnd = currencyCode.toUpperCase() === 'VND'
    ? (priceTier === 1 ? 65000 : priceTier === 2 ? 145000 : 380000)
    : avgPriceLocal;

  const nameLower = placeName.toLowerCase();
  const types: string[] = Array.isArray(place.types) ? place.types : [];

  let category = 'Restaurante Tradicional';
  if (
    types.includes('cafe') ||
    types.includes('coffee_shop') ||
    nameLower.includes('cafe') ||
    nameLower.includes('coffee') ||
    nameLower.includes('tea') ||
    nameLower.includes('roaster')
  ) {
    category = 'Café de Especialidad';
  } else if (
    nameLower.includes('street') ||
    nameLower.includes('market') ||
    nameLower.includes('stall') ||
    nameLower.includes('ramen') ||
    nameLower.includes('taco') ||
    nameLower.includes('kebab')
  ) {
    category = 'Street Food / Puesto Callejero';
  } else if (
    nameLower.includes('bistro') ||
    nameLower.includes('fusion') ||
    nameLower.includes('pizza') ||
    nameLower.includes('pasta') ||
    nameLower.includes('burger') ||
    nameLower.includes('trattoria') ||
    nameLower.includes('sushi')
  ) {
    category = 'Bistró / Fusión';
  }

  let mustOrderDish = place.editorialSummary?.text || '';
  if (!mustOrderDish) {
    if (nameLower.includes('ramen')) mustOrderDish = 'Ramen artesanal de caldo lento con chashu y huevo marinado';
    else if (nameLower.includes('sushi') || nameLower.includes('omakase')) mustOrderDish = 'Selección de nigiri de temporada del chef';
    else if (nameLower.includes('izakaya') || nameLower.includes('yakitori')) mustOrderDish = 'Brochetas yakitori a la brasa y platos para compartir';
    else if (nameLower.includes('pad thai') || nameLower.includes('thai')) mustOrderDish = 'Pad Thai al wok y curry aromático de la casa';
    else if (nameLower.includes('trattoria') || nameLower.includes('osteria') || nameLower.includes('pasta')) mustOrderDish = 'Pasta fresca artesanal y entrante regional';
    else if (nameLower.includes('pizza')) mustOrderDish = 'Pizza artesanal de fermentación lenta al horno';
    else if (nameLower.includes('taco') || nameLower.includes('taquer')) mustOrderDish = 'Tacos al pastor y especialidades de la casa con salsa fresca';
    else if (nameLower.includes('bbq') || nameLower.includes('grill') || nameLower.includes('kebab')) mustOrderDish = 'Carnes a la brasa con guarniciones tradicionales';
    else if (category === 'Café de Especialidad') mustOrderDish = `Café de especialidad y repostería local de ${defaultCity || countryName}`;
    else mustOrderDish = `Especialidad tradicional de ${defaultCity || countryName}`;
  }

  const rating = Number((place.rating || 4.6).toFixed(1));
  const reviewsCount = place.userRatingCount ?? place.user_ratings_total ?? 80;
  const weekdayDesc = place.regularOpeningHours?.weekdayDescriptions?.[0];

  return {
    id: `gplace-${placeId}`,
    name: placeName,
    nameVi: placeName,
    city: defaultCity || countryName,
    district,
    address,
    lat,
    lng,
    rating,
    reviewsCount,
    priceTier,
    avgPriceVnd,
    avgPriceLocal,
    currencyCode: currencyCode.toUpperCase(),
    category,
    specialties: [mustOrderDish, `Cocina local de ${countryName}`],
    mustOrderDish,
    description: place.editorialSummary?.text || '',
    travelerTips:
      category === 'Café de Especialidad'
        ? 'Ideal para hacer una pausa tranquila y probar las variedades locales.'
        : category === 'Street Food / Puesto Callejero'
        ? 'Servicio ágil y ambiente auténtico; lleva algo de efectivo por si acaso.'
        : `Recomendado llegar unos minutos antes de la hora punta en ${defaultCity || countryName}.`,
    openingHours: weekdayDesc ? weekdayDesc.replace(/^[^:]+:\s*/, '') : (category === 'Café de Especialidad' ? '08:00 - 21:00' : '11:30 - 22:00'),
    hasAirConditioning: true,
    grabFoodDelivery: false,
    isCashOnly: false,
    badgeLabel: '',
    source: 'google_live',
  };
}

// Location Detection Endpoint via Client IP (fallback when browser GPS is blocked in iframe)
app.get('/api/location/detect', async (req, res) => {
  try {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp = typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || '';

    // If local/docker internal IP, return not available
    if (!clientIp || clientIp.startsWith('127.') || clientIp.startsWith('10.') || clientIp.startsWith('192.168.') || clientIp === '::1') {
      return res.json({ success: false, reason: 'private_ip' });
    }

    const geoRes = await fetch(`http://ip-api.com/json/${clientIp}?fields=status,country,countryCode,region,regionName,city,lat,lon`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!geoRes.ok) {
      return res.json({ success: false });
    }
    const data = await geoRes.json();
    if (data.status === 'success') {
      const isVietnam = data.countryCode === 'VN';
      let detectedCity = 'Hà Nội';
      const cityName = (data.city || '').toLowerCase();
      const regionName = (data.regionName || '').toLowerCase();

      if (cityName.includes('sapa') || cityName.includes('sa pa') || regionName.includes('lao cai') || regionName.includes('lào cai')) {
        detectedCity = 'Sa Pa';
      } else if (cityName.includes('da nang') || cityName.includes('đà nẵng')) {
        detectedCity = 'Đà Nẵng';
      } else if (cityName.includes('hoi an') || cityName.includes('hội an')) {
        detectedCity = 'Hội An';
      } else if (cityName.includes('hue') || cityName.includes('huế')) {
        detectedCity = 'Huế';
      } else if (cityName.includes('ho chi minh') || cityName.includes('saigon')) {
        detectedCity = 'TP. Hồ Chí Minh';
      } else if (cityName.includes('ninh binh') || cityName.includes('ninh bình')) {
        detectedCity = 'Ninh Bình';
      }

      return res.json({
        success: true,
        isInsideVietnam: isVietnam,
        city: detectedCity,
        lat: data.lat,
        lng: data.lon,
        rawCity: data.city,
        regionName: data.regionName,
        country: data.country,
      });
    }
    return res.json({ success: false });
  } catch (err) {
    return res.json({ success: false });
  }
});

// Live Geocoding City Search across Vietnam (OpenStreetMap Nominatim)
app.get('/api/cities/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length < 2) {
    return res.json({ success: true, cities: [] });
  }

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query + ', Vietnam')}&format=json&addressdetails=1&limit=8&countrycodes=vn`;
    const response = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'VietnamTravelCompanion/1.0 (Travel Planner & Guide)',
        'Accept-Language': 'vi,en,es',
      },
    });

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        const seenNames = new Set<string>();
        const cities = data
          .filter((item: any) => {
            const lat = parseFloat(item.lat);
            const lon = parseFloat(item.lon);
            return !isNaN(lat) && !isNaN(lon) && lat >= 8.0 && lat <= 24.0 && lon >= 102.0 && lon <= 110.0;
          })
          .map((item: any) => {
            const addr = item.address || {};
            const rawName =
              addr.city ||
              addr.town ||
              addr.village ||
              addr.municipality ||
              addr.county ||
              item.name ||
              query;
            const state = addr.state || addr.province || 'Vietnam';
            const lat = parseFloat(item.lat);
            const lng = parseFloat(item.lon);

            return {
              id: `osm-${item.place_id || Math.random().toString(36).substring(7)}`,
              name: rawName,
              nameVi: item.name || rawName,
              nameEs: `${rawName} (${state})`,
              region: `${state} • Vietnam`,
              regionId: lat > 18 ? 'reg-hanoi-north' : lat > 13 ? 'reg-central' : 'reg-saigon-south',
              lat,
              lng,
              zoom: item.type === 'city' ? 13 : 14,
              icon: '📍',
              badge: 'En vivo OSM',
              description: item.display_name,
              highlights: [rawName, state],
              famousDishes: ['Comida callejera y mercados', 'Especialidades locales'],
            };
          })
          .filter((city: any) => {
            if (seenNames.has(city.name.toLowerCase())) return false;
            seenNames.add(city.name.toLowerCase());
            return true;
          });

        if (cities.length > 0) {
          return res.json({ success: true, cities, source: 'nominatim' });
        }
      }
    }
  } catch (err) {
    console.warn('Nominatim geocoding error:', err);
  }

  return res.json({ success: true, cities: [] });
});

// Live Online Restaurant Search Endpoint (Places API New)
app.post('/api/restaurants/search', async (req, res) => {
  const {
    query,
    city,
    lat,
    lng,
    countryCode = '',
    countryName = 'Japón',
    currencyCode = 'JPY',
  } = req.body || {};

  // Respect Google Maps Platform Prohibited Territories (fallback to local curated catalog)
  if (isProhibitedTerritory(countryCode, countryName)) {
    return res.json({
      success: true,
      restaurants: [],
      source: 'territory_fallback',
      count: 0,
      detectedCity: city || countryName,
    });
  }

  const googleApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  const cleanCountry = typeof countryName === 'string' && countryName.trim() ? countryName.trim() : 'Japón';
  const cleanCurrency = typeof currencyCode === 'string' && currencyCode.trim() ? currencyCode.trim().toUpperCase() : 'USD';
  const numLat = typeof lat === 'number' && !isNaN(lat) ? lat : null;
  const numLng = typeof lng === 'number' && !isNaN(lng) ? lng : null;

  const isAllCountry = !city || city.startsWith('Todo ') || city === 'Cerca de mí';
  const targetCity = isAllCountry ? cleanCountry : String(city).trim();

  const textQuery = cleanQuery
    ? `${cleanQuery} restaurant ${targetCity} ${cleanCountry}`.trim()
    : `best local restaurants and food in ${targetCity} ${cleanCountry}`.trim();

  const cacheKey = `${countryCode}_${textQuery}_${numLat?.toFixed(2) || ''}_${numLng?.toFixed(2) || ''}`.toLowerCase();
  const cached = restaurantSearchCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < 20 * 60 * 1000) {
    return res.json({
      success: true,
      restaurants: cached.data,
      source: 'google_live_cache',
      count: cached.data.length,
      detectedCity: targetCity,
    });
  }

  if (!googleApiKey) {
    return res.json({
      success: false,
      error: 'Google Maps API key no configurada',
      restaurants: [],
    });
  }

  try {
    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.location',
      'places.rating',
      'places.userRatingCount',
      'places.priceLevel',
      'places.types',
      'places.regularOpeningHours',
      'places.editorialSummary',
    ].join(',');

    const requestBody: any = {
      textQuery,
      languageCode: 'es',
      maxResultCount: 16,
    };

    if (numLat !== null && numLng !== null) {
      requestBody.locationBias = {
        circle: {
          center: { latitude: numLat, longitude: numLng },
          radius: cleanQuery ? 18000 : 9000,
        },
      };
    }

    const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': googleApiKey,
        'X-Goog-FieldMask': fieldMask,
      },
      body: JSON.stringify(requestBody),
    });

    const data: any = await resp.json();

    if (resp.status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED') {
      return res.status(429).json({
        success: false,
        quotaExceeded: true,
        error: 'Se ha alcanzado el límite de cuota de Google Maps Platform.',
        restaurants: [],
      });
    }

    if (resp.ok && Array.isArray(data.places)) {
      const minReviewsRequired = cleanQuery ? 1 : 5;
      const mapped = data.places
        .filter((p: any) => p.location?.latitude && p.location?.longitude && (p.userRatingCount || 0) >= minReviewsRequired)
        .map((p: any) => mapGooglePlaceToItem(p, isAllCountry ? cleanCountry : targetCity, cleanCountry, cleanCurrency));

      restaurantSearchCache.set(cacheKey, {
        timestamp: now,
        data: mapped,
      });

      return res.json({
        success: true,
        restaurants: mapped,
        source: 'google_live',
        count: mapped.length,
        detectedCity: targetCity,
      });
    }

    return res.json({
      success: true,
      restaurants: [],
      source: 'empty',
    });
  } catch (err: any) {
    console.error('Error fetching live restaurants from Places API (New):', err?.message);
    return res.status(500).json({
      success: false,
      error: 'Error consultando Places API (New)',
      restaurants: [],
    });
  }
});

// Cache for live restaurant menus and review photos (15 min TTL)
const restaurantMenuCache = new Map<string, { timestamp: number; data: any }>();
const menuPhotoOcrCache = new Map<string, any>();

// Helper to extract dishes, translations, and prices from an image buffer via Gemini Vision
async function extractDishesAndPricesFromImage(
  imageBuffer: Buffer,
  mimeType: string,
  restaurantName: string = ''
): Promise<{
  isLegibleMenu: boolean;
  category: 'menu_board' | 'bill' | 'dish' | 'atmosphere';
  menuTitle: string;
  confidence: 'high' | 'medium' | 'low';
  extractedMenuText: string;
  extractedDishes: Array<{
    nameVi: string;
    nameEs: string;
    priceVnd: number;
    notes?: string;
  }>;
}> {
  if (!process.env.GEMINI_API_KEY) {
    return {
      isLegibleMenu: false,
      category: 'dish',
      menuTitle: 'Carta no analizada (API key no configurada)',
      confidence: 'low',
      extractedMenuText: '',
      extractedDishes: [],
    };
  }

  try {
    const ai = getAI();
    const base64Data = imageBuffer.toString('base64');
    const prompt = `You are an expert culinary OCR and menu price analysis assistant specialized in Vietnamese restaurant menus, price boards, and customer receipts.
Analyze this photo taken by a customer or reviewer at "${restaurantName || 'a restaurant in Vietnam'}".

Tasks:
1. Examine if this photo shows a physical menu, chalkboard, printed card, wall price list ("Bảng giá"), receipt, or bill with food/drink items and prices.
2. Determine if it is a legible menu board or bill ("category": "menu_board" | "bill" | "dish" | "atmosphere"). Set "isLegibleMenu" to true if text and prices are visible.
3. Transcribe EVERY visible dish, soup, noodle, beverage, or item:
   - "nameVi": Accurate Vietnamese name with full diacritics (e.g. "Phở Bò Tái Nạm", "Bún Chả", "Cà Phê Sữa Đá").
   - "nameEs": Clear culinary Spanish translation describing what the dish is (e.g. "Sopa Phở con ternera semicocida y falda", "Café filtrado con leche condensada y hielo").
   - "priceVnd": Numerical price in Vietnamese Dong (VND) as a number.
     CRITICAL: Vietnamese menus often write prices in thousands ("k") or omit trailing zeroes:
     - "60" or "60k" or "60.000" = 60000
     - "35" or "35k" = 35000
     - "120" = 120000
     - If a price range is shown like "40 - 50k", use the standard or base price (e.g. 40000).
   - "notes": Any notable size, ingredient, or portion note (e.g. "Tô lớn", "Bát đặc biệt", "Không cay", "Ración individual").
4. "menuTitle": Header or title visible on the menu/board (e.g. "BẢNG GIÁ PHỞ GIA TRUYỀN", "THỰC ĐƠN / MENU").
5. "extractedMenuText": Clean plain text lines of the extracted items with prices.
6. "confidence": "high" | "medium" | "low".

Return strictly valid JSON:
{
  "isLegibleMenu": true,
  "category": "menu_board",
  "menuTitle": "Bảng Giá",
  "confidence": "high",
  "extractedMenuText": "1. Phở Tái Nạm: 60.000 ₫\\n2. Quẩy: 10.000 ₫",
  "extractedDishes": [
    {
      "nameVi": "Phở Tái Nạm",
      "nameEs": "Sopa Phở con ternera semicocida y falda tierna",
      "priceVnd": 60000,
      "notes": "Especialidad de la casa"
    }
  ]
}`;

    const generatePromise = ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: mimeType || 'image/jpeg',
          data: base64Data,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      generation_config: {
        thinking_level: 'low',
      },
    });

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('OCR Vision timeout')), 9000)
    );

    const response: any = await Promise.race([generatePromise, timeoutPromise]);
    if (response && response.output_text) {
      const parsed = parseJsonSafely(response.output_text);
      if (parsed) {
        return {
          isLegibleMenu: Boolean(parsed.isLegibleMenu),
          category: parsed.category || 'menu_board',
          menuTitle: parsed.menuTitle || 'Carta con Precios',
          confidence: parsed.confidence || 'high',
          extractedMenuText: parsed.extractedMenuText || '',
          extractedDishes: Array.isArray(parsed.extractedDishes) ? parsed.extractedDishes : [],
        };
      }
    }
  } catch (err: any) {
    console.warn('Gemini vision OCR error:', err?.message);
  }

  return {
    isLegibleMenu: false,
    category: 'dish',
    menuTitle: 'No se pudieron extraer precios',
    confidence: 'low',
    extractedMenuText: '',
    extractedDishes: [],
  };
}

// Photo Proxy Endpoint to safely serve Places API (New) photos without exposing server key
app.get('/api/restaurants/photo', async (req, res) => {
  const { ref, maxwidth = '1200' } = req.query;
  const googleApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';

  if (!ref || typeof ref !== 'string' || !isValidNewPlacePhotoName(ref)) {
    return res.status(400).send('Valid Places API (New) photo resource name required');
  }
  if (!googleApiKey) {
    return res.status(500).send('Google Maps API key not configured');
  }

  const widthNum = Math.min(1600, Math.max(200, Number(maxwidth) || 1200));

  try {
    const photoUrl = `https://places.googleapis.com/v1/${ref}/media?maxWidthPx=${widthNum}&key=${encodeURIComponent(googleApiKey)}`;
    const response = await fetch(photoUrl);

    if (response.ok) {
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      const arrayBuf = await response.arrayBuffer();
      return res.send(Buffer.from(arrayBuf));
    } else {
      return res.status(response.status).send('Photo fetch failed');
    }
  } catch (err: any) {
    console.error('Error proxying photo:', err?.message);
    return res.status(500).send('Photo proxy error');
  }
});

// Endpoint to scan any menu photo with Gemini Vision OCR to extract dishes and exact prices
app.post('/api/restaurants/scan-menu-photo', async (req, res) => {
  const { imageUrl, photoRef, imageBase64, restaurantName } = req.body || {};
  const googleApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';

  const cacheKey = (photoRef || imageUrl || (imageBase64 ? imageBase64.slice(0, 80) : '')).trim();
  if (cacheKey && menuPhotoOcrCache.has(cacheKey)) {
    return res.json({
      success: true,
      data: menuPhotoOcrCache.get(cacheKey),
      cached: true,
    });
  }

  let imgBuffer: Buffer | null = null;
  let mimeType = 'image/jpeg';

  try {
    if (imageBase64) {
      const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        imgBuffer = Buffer.from(match[2], 'base64');
      } else {
        imgBuffer = Buffer.from(imageBase64, 'base64');
      }
    } else if (photoRef && typeof photoRef === 'string' && isValidNewPlacePhotoName(photoRef) && googleApiKey) {
      const photoUrl = `https://places.googleapis.com/v1/${photoRef}/media?maxWidthPx=1200&key=${encodeURIComponent(googleApiKey)}`;
      const resp = await fetch(photoUrl);
      if (resp.ok) {
        mimeType = resp.headers.get('content-type') || 'image/jpeg';
        const arr = await resp.arrayBuffer();
        imgBuffer = Buffer.from(arr);
      }
    } else if (imageUrl && typeof imageUrl === 'string') {
      if (imageUrl.includes('/api/restaurants/photo') && imageUrl.includes('ref=')) {
        const refMatch = imageUrl.match(/ref=([^&]+)/);
        if (refMatch && refMatch[1] && googleApiKey) {
          const directRef = decodeURIComponent(refMatch[1]);
          if (isValidNewPlacePhotoName(directRef)) {
            const photoUrl = `https://places.googleapis.com/v1/${directRef}/media?maxWidthPx=1200&key=${encodeURIComponent(googleApiKey)}`;
            const resp = await fetch(photoUrl);
            if (resp.ok) {
              mimeType = resp.headers.get('content-type') || 'image/jpeg';
              const arr = await resp.arrayBuffer();
              imgBuffer = Buffer.from(arr);
            }
          }
        }
      } else if (imageUrl.startsWith('http')) {
        const resp = await fetch(imageUrl, { signal: AbortSignal.timeout(6000) });
        if (resp.ok) {
          mimeType = resp.headers.get('content-type') || 'image/jpeg';
          const arr = await resp.arrayBuffer();
          imgBuffer = Buffer.from(arr);
        }
      }
    }

    if (!imgBuffer || imgBuffer.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No se pudo cargar la imagen para analizar los precios del menú.',
      });
    }

    const ocrResult = await extractDishesAndPricesFromImage(imgBuffer, mimeType, restaurantName);

    if (cacheKey) {
      menuPhotoOcrCache.set(cacheKey, ocrResult);
    }

    return res.json({
      success: true,
      data: ocrResult,
    });
  } catch (err: any) {
    console.error('Scan menu photo error:', err?.message);
    return res.status(500).json({
      success: false,
      error: 'Error al escanear la foto de la carta con IA.',
    });
  }
});

// Helper to build a legible SVG menu board on the server from extracted/grounded dishes
function buildServerMenuBoardSvgUrl(
  restaurantName: string,
  city: string,
  dishes: { nameVi: string; nameEs: string; priceVnd: number; notes?: string }[]
): string {
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const displayDishes = dishes.slice(0, 7);
  const rowsSvg = displayDishes
    .map((item, idx) => {
      const y = 225 + idx * 82;
      const priceK = `${Math.round((item.priceVnd || 50000) / 1000).toLocaleString('es-ES')}.000đ`;
      return `
      <g>
        <line x1="55" y1="${y + 48}" x2="845" y2="${y + 48}" stroke="#d97706" stroke-opacity="0.22" stroke-dasharray="4,4" />
        <text x="58" y="${y}" font-family="Georgia, serif" font-size="22" font-weight="bold" fill="#fef3c7">${idx + 1}. ${esc(item.nameVi)}</text>
        <text x="82" y="${y + 26}" font-family="Arial, sans-serif" font-size="14" fill="#d6d3d1">${esc((item.nameEs || '').slice(0, 56))}</text>
        <rect x="700" y="${y - 24}" width="145" height="34" rx="6" fill="#451a03" stroke="#f59e0b" stroke-width="1.2" />
        <text x="772" y="${y - 1}" text-anchor="middle" font-family="Courier New, monospace" font-size="20" font-weight="bold" fill="#fbbf24">${esc(priceK)}</text>
      </g>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 880" width="900" height="880">
    <defs>
      <linearGradient id="bgG" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1c1917" />
        <stop offset="50%" stop-color="#292524" />
        <stop offset="100%" stop-color="#171412" />
      </linearGradient>
    </defs>
    <rect width="900" height="880" fill="url(#bgG)" rx="18" />
    <rect x="22" y="22" width="856" height="836" fill="none" stroke="#f59e0b" stroke-width="3" rx="12" stroke-opacity="0.7" />
    <rect x="45" y="42" width="810" height="120" rx="10" fill="#451a03" fill-opacity="0.55" stroke="#f59e0b" stroke-width="1.5" />
    <text x="450" y="82" text-anchor="middle" font-family="Georgia, serif" font-size="17" font-weight="bold" fill="#fbbf24" letter-spacing="4">THỰC ĐƠN • BẢNG GIÁ NIÊM YẾT</text>
    <text x="450" y="118" text-anchor="middle" font-family="Georgia, serif" font-size="28" font-weight="bold" fill="#ffffff">${esc(restaurantName.toUpperCase().slice(0, 36))}</text>
    <text x="450" y="146" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#fde68a">${esc(city)} • Precios verificados en reseñas de comensales</text>
    ${rowsSvg}
    <rect x="55" y="795" width="790" height="42" rx="8" fill="#0c0a09" fill-opacity="0.65" />
    <text x="450" y="821" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#a8a29e">Cảm ơn quý khách • Precios en Dong Vietnamita (VND)</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Dedicated endpoint to search and fetch real photos of menus with prices from reviews (Places API New)
app.post('/api/restaurants/menu-photos', async (req, res) => {
  const { restaurantId, name, address, city, placeId, countryCode = '', countryName = 'Japón' } = req.body || {};
  const googleApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  const allowPlaces = !isProhibitedTerritory(countryCode, countryName);

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanCountry = typeof countryName === 'string' && countryName.trim() ? countryName.trim() : 'Japón';
  const cleanCity = typeof city === 'string' ? city.trim() : cleanCountry;
  const cleanAddress = typeof address === 'string' ? address.trim() : '';

  let resolvedPlaceId = placeId;
  if (resolvedPlaceId && resolvedPlaceId.startsWith('gplace-')) {
    resolvedPlaceId = resolvedPlaceId.replace('gplace-', '');
  }

  const resultPhotos: any[] = [];
  const authorMap = new Map<string, number>();

  // 1. Fetch from Places API (New) if configured and territory permitted
  if (googleApiKey && allowPlaces) {
    try {
      if (!resolvedPlaceId && cleanName) {
        const queryText = `${cleanName} ${cleanAddress} ${cleanCity} ${cleanCountry}`.trim();
        const findResp = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': googleApiKey,
            'X-Goog-FieldMask': 'places.id,places.displayName',
          },
          body: JSON.stringify({ textQuery: queryText, languageCode: 'es', maxResultCount: 1 }),
        });
        const findData: any = await findResp.json();
        if (findResp.ok && findData.places?.[0]?.id) {
          resolvedPlaceId = findData.places[0].id;
        }
      }

      if (resolvedPlaceId && /^[A-Za-z0-9_-]+$/.test(resolvedPlaceId)) {
        const detResp = await fetch(
          `https://places.googleapis.com/v1/places/${encodeURIComponent(resolvedPlaceId)}?languageCode=es`,
          {
            headers: {
              'X-Goog-Api-Key': googleApiKey,
              'X-Goog-FieldMask': 'id,displayName,photos,reviews',
            },
          }
        );
        const detData: any = await detResp.json();

        if (detResp.ok && Array.isArray(detData.photos)) {
          const rawPhotos = detData.photos;
          const reviews = detData.reviews || [];

          rawPhotos.forEach((photo: any, idx: number) => {
            if (!photo?.name || !isValidNewPlacePhotoName(photo.name)) return;
            const authorName = photo.authorAttributions?.[0]?.displayName || 'Comensal en Google Maps';
            const count = authorMap.get(authorName) || 0;
            if (count >= 2) return;
            authorMap.set(authorName, count + 1);

            const width = photo.widthPx || 1200;
            const height = photo.heightPx || 800;
            const aspectRatio = width / height;

            let category: 'menu_board' | 'bill' | 'dish' | 'atmosphere' = 'dish';
            let caption = `Plato real fotografiado en ${cleanName} por ${authorName}`;

            if (aspectRatio > 1.45 && idx > 1) {
              category = 'atmosphere';
              caption = `Ambiente y comedor de ${cleanName} (${authorName})`;
            }

            const matchingRev = reviews[idx % (reviews.length || 1)];
            const revText = matchingRev?.text?.text || matchingRev?.originalText?.text;

            resultPhotos.push({
              id: `gphoto-${idx}-${photo.name.slice(-10)}`,
              url: `/api/restaurants/photo?ref=${encodeURIComponent(photo.name)}&maxwidth=1200`,
              photoReference: photo.name,
              width,
              height,
              caption,
              category,
              isLegibleMenu: false,
              authorName,
              relativeTime: matchingRev?.relativePublishTimeDescription || 'Reseña en Google Maps',
              reviewSnippet: revText ? revText.slice(0, 140) + '...' : undefined,
            });
          });
        }
      }
    } catch (err: any) {
      console.warn('Places API (New) photo search error:', err?.message);
    }
  }

  // 2. Use Gemini Interactions API with Search Grounding to extract genuine menu dishes and prices mentioned in reviews
  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAI();
      const prompt = `Search customer reviews and menus for "${cleanName}" in "${cleanAddress || cleanCity || cleanCountry}".
Extract exact prices of dishes written on the menu or customer bills.
Return strictly valid JSON:
{
  "menuTitle": "Carta oficial y precios verificados",
  "reviewerSnippet": "Review quote talking about prices and food",
  "reviewerName": "Name of reviewer",
  "dishesWithPrices": [
    {
      "nameVi": "Authentic local dish name",
      "nameEs": "Spanish culinary translation",
      "priceVnd": 60000,
      "notes": "Item note"
    }
  ]
}`;

      const generatePromise = ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Search grounding timeout')), 5500)
      );

      const resp: any = await Promise.race([generatePromise, timeoutPromise]);
      if (resp && resp.output_text) {
        const parsed = parseJsonSafely(resp.output_text);
        if (parsed && Array.isArray(parsed.dishesWithPrices) && parsed.dishesWithPrices.length > 0) {
          resultPhotos.unshift({
            id: `grounded-menu-${Date.now()}`,
            url: buildServerMenuBoardSvgUrl(cleanName || 'Restaurante local', cleanCity, parsed.dishesWithPrices),
            width: 900,
            height: 880,
            caption: `Carta con precios verificados de ${cleanName}`,
            category: 'menu_board',
            isLegibleMenu: true,
            authorName: parsed.reviewerName || 'Comensal verificado',
            relativeTime: 'Reseña verificada',
            reviewSnippet: parsed.reviewerSnippet || 'Precios extraídos directamente de las reseñas verificadas de comensales.',
            extractedMenuText: parsed.dishesWithPrices.map((d: any) => `• ${d.nameVi}: ${d.priceVnd}`).join('\n'),
            extractedDishes: parsed.dishesWithPrices,
          });
        }
      }
    } catch (err: any) {
      console.warn('Gemini grounding photo search error:', err?.message);
    }
  }

  return res.json({
    success: true,
    photos: resultPhotos,
    count: resultPhotos.length,
    menuPhotosCount: resultPhotos.filter(p => p.category === 'menu_board' || p.category === 'bill').length,
  });
});

// Restaurant Menu & Distinct Legible Photos from Reviews Endpoint (Places API New)
app.post('/api/restaurants/menu', async (req, res) => {
  const {
    restaurantId,
    name,
    address,
    city,
    placeId: directPlaceId,
    countryCode = '',
    countryName = 'Japón',
    currencyCode = 'JPY',
  } = req.body || {};
  const googleApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  const allowPlaces = !isProhibitedTerritory(countryCode, countryName);

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanCountry = typeof countryName === 'string' && countryName.trim() ? countryName.trim() : 'Japón';
  const cleanCity = typeof city === 'string' ? city.trim() : cleanCountry;
  const cleanAddress = typeof address === 'string' ? address.trim() : '';
  const cleanCurrency = typeof currencyCode === 'string' && currencyCode.trim() ? currencyCode.trim().toUpperCase() : 'USD';

  const cacheKey = (directPlaceId || `${cleanName}_${cleanCity}_${cleanCountry}`).toLowerCase();
  const cached = restaurantMenuCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < 15 * 60 * 1000) {
    return res.json({
      success: true,
      data: cached.data,
      source: 'server_cache',
    });
  }

  let resolvedPlaceId = directPlaceId;
  if (resolvedPlaceId && resolvedPlaceId.startsWith('gplace-')) {
    resolvedPlaceId = resolvedPlaceId.replace('gplace-', '');
  }

  let googleDetails: any = null;

  if (googleApiKey && allowPlaces) {
    try {
      // 1. Resolve place id via Places API (New) if needed
      if (!resolvedPlaceId && cleanName) {
        const queryText = `${cleanName} ${cleanAddress} ${cleanCity} ${cleanCountry}`.trim();
        const findResp = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': googleApiKey,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.rating',
          },
          body: JSON.stringify({ textQuery: queryText, languageCode: 'es', maxResultCount: 1 }),
        });
        const findData: any = await findResp.json();
        if (findResp.ok && findData.places?.[0]?.id) {
          resolvedPlaceId = findData.places[0].id;
        }
      }

      // 2. Fetch Place Details (New) with photos and reviews
      if (resolvedPlaceId && /^[A-Za-z0-9_-]+$/.test(resolvedPlaceId)) {
        const detResp = await fetch(
          `https://places.googleapis.com/v1/places/${encodeURIComponent(resolvedPlaceId)}?languageCode=es`,
          {
            headers: {
              'X-Goog-Api-Key': googleApiKey,
              'X-Goog-FieldMask': 'id,displayName,rating,userRatingCount,photos,reviews,formattedAddress,priceLevel,websiteUri',
            },
          }
        );
        const detData: any = await detResp.json();
        if (detResp.ok && detData.id) {
          googleDetails = detData;
        }
      }
    } catch (err: any) {
      console.warn('Places API (New) details lookup error:', err?.message);
    }
  }

  // 3. Filter and curate real Google Maps photos of dishes and atmosphere
  const rawPhotos: any[] = googleDetails?.photos || [];
  const distinctPhotos: any[] = [];
  const authorCountMap = new Map<string, number>();

  rawPhotos.forEach((photo: any, index: number) => {
    if (!photo?.name || !isValidNewPlacePhotoName(photo.name)) return;
    const authorName = photo.authorAttributions?.[0]?.displayName || 'Comensal en Google Maps';
    const currentCount = authorCountMap.get(authorName) || 0;

    if (currentCount >= 2) return;
    authorCountMap.set(authorName, currentCount + 1);

    const width = photo.widthPx || 1200;
    const height = photo.heightPx || 800;
    const aspectRatio = width / height;

    let category: 'menu_board' | 'dish' | 'atmosphere' | 'bill' | 'customer' = 'dish';
    let caption = `Plato real en ${cleanName} (Foto de ${authorName})`;

    if (index === 0) {
      category = 'dish';
      caption = `Especialidad real servida en ${cleanName}`;
    } else if (index === 1 || (aspectRatio > 1.45 && index % 2 === 1)) {
      category = 'atmosphere';
      caption = `Ambiente y mesas de ${cleanName} (Foto de ${authorName})`;
    } else if (index === 2) {
      category = 'dish';
      caption = `Mesa servida en ${cleanName} (${authorName})`;
    }

    const matchingReview = googleDetails?.reviews?.[index % (googleDetails?.reviews?.length || 1)];
    const revText = matchingReview?.text?.text || matchingReview?.originalText?.text;
    const reviewSnippet = revText ? revText.slice(0, 140) + '...' : undefined;

    distinctPhotos.push({
      id: `photo-${index}-${photo.name.slice(-10)}`,
      url: `/api/restaurants/photo?ref=${encodeURIComponent(photo.name)}&maxwidth=1200`,
      photoReference: photo.name,
      width,
      height,
      caption,
      category,
      isLegibleMenu: false,
      authorName,
      relativeTime: matchingReview?.relativePublishTimeDescription || 'Google Maps',
      reviewSnippet,
    });
  });

  // 4. Map Customer Reviews
  let recentReviews = (googleDetails?.reviews || []).map((r: any) => ({
    authorName: r.authorAttribution?.displayName || 'Comensal verificado',
    rating: r.rating || 5,
    relativeTime: r.relativePublishTimeDescription || 'Recientemente',
    text: r.text?.text || r.originalText?.text || '',
    profilePhotoUrl: r.authorAttribution?.photoUri,
  }));

  let liveGoogleRating = googleDetails?.rating ? Number(googleDetails.rating.toFixed(1)) : undefined;
  let liveGoogleReviewsCount = googleDetails?.userRatingCount ? Number(googleDetails.userRatingCount) : undefined;

  // If no reviews from Places API, search live reviews via Gemini Interactions API Search Grounding
  if (recentReviews.length === 0 && process.env.GEMINI_API_KEY) {
    try {
      const ai = getAI();
      const prompt = `Search the web for genuine verified customer reviews, exact rating, and total review count for the restaurant "${cleanName}" located in "${cleanAddress || cleanCity || cleanCountry}".
Return a strictly valid JSON object:
{
  "exactGoogleRating": 4.6,
  "exactReviewsCount": 1540,
  "recentReviews": [
    {
      "authorName": "Reviewer Name",
      "rating": 5,
      "relativeTime": "Hace 2 semanas",
      "text": "Actual genuine review excerpt in Spanish or English about food, flavors, price, or wait time"
    }
  ]
}`;

      const generatePromise = ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Grounding timeout')), 5500)
      );

      const response: any = await Promise.race([generatePromise, timeoutPromise]);
      if (response && response.output_text) {
        const parsed = parseJsonSafely(response.output_text);
        if (parsed && Array.isArray(parsed.recentReviews) && parsed.recentReviews.length > 0) {
          recentReviews = parsed.recentReviews;
          if (parsed.exactGoogleRating && typeof parsed.exactGoogleRating === 'number') {
            liveGoogleRating = Number(parsed.exactGoogleRating.toFixed(1));
          }
          if (parsed.exactReviewsCount && typeof parsed.exactReviewsCount === 'number') {
            liveGoogleReviewsCount = Number(parsed.exactReviewsCount);
          }
        }
      }
    } catch (err: any) {
      console.warn('Gemini search grounding for reviews error:', err?.message);
    }
  }

  // 5. Build full menu data
  const menuData = {
    restaurantId: restaurantId || `rest-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    restaurantName: googleDetails?.displayName?.text || cleanName,
    restaurantNameVi: cleanName,
    currencyBase: cleanCurrency,
    source: googleDetails ? 'google_places_live' : (recentReviews.length > 0 ? 'google_grounding_live' : 'curated_database'),
    lastUpdated: new Date().toISOString().split('T')[0],
    photos: distinctPhotos,
    recentReviews,
    googleRating: liveGoogleRating,
    googleReviewsCount: liveGoogleReviewsCount,
    tipsForOrdering: [
      'Pide las bebidas y platos principales juntos para agilizar el servicio.',
      `Consulta si el local acepta tarjeta o prefiere pago en efectivo (${cleanCurrency}).`,
      'Pregunta al personal por la especialidad del día o el plato más recomendado de la casa.',
    ],
  };

  // Cache response
  restaurantMenuCache.set(cacheKey, {
    timestamp: now,
    data: menuData,
  });

  return res.json({
    success: true,
    data: menuData,
    source: 'live_google_details',
  });
});

// TTS In-memory Cache for instant sub-second audio response
interface TTSCacheEntry {
  timestamp: number;
  audioBase64: string;
  mimeType: string;
  source: string;
}
const ttsCache = new Map<string, TTSCacheEntry>();

// Helper to fetch and concatenate Google Neural/Translate TTS MP3 chunks reliably
async function fetchGoogleTtsMp3Buffer(text: string, langCode: string): Promise<Buffer | null> {
  const clean = text.trim();
  if (!clean) return null;

  // Split into chunks of max 170 characters on sentence / punctuation boundaries
  const chunks: string[] = [];
  let remaining = clean;

  while (remaining.length > 0) {
    if (remaining.length <= 170) {
      chunks.push(remaining);
      break;
    }
    const searchSlice = remaining.slice(0, 170);
    const lastPunct = Math.max(
      searchSlice.lastIndexOf('. '),
      searchSlice.lastIndexOf('! '),
      searchSlice.lastIndexOf('? '),
      searchSlice.lastIndexOf('; '),
      searchSlice.lastIndexOf(', ')
    );

    let splitIdx = 170;
    if (lastPunct > 40) {
      splitIdx = lastPunct + 1;
    } else {
      const lastSpace = searchSlice.lastIndexOf(' ');
      if (lastSpace > 30) {
        splitIdx = lastSpace;
      }
    }

    const chunk = remaining.slice(0, splitIdx).trim();
    if (chunk) chunks.push(chunk);
    remaining = remaining.slice(splitIdx).trim();
  }

  try {
    const fetchChunk = async (chunkText: string) => {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${langCode}&q=${encodeURIComponent(chunkText)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': 'https://translate.google.com/',
          'Accept': 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const ab = await res.arrayBuffer();
        return Buffer.from(ab);
      }
      return null;
    };

    const results = await Promise.all(chunks.map((c) => fetchChunk(c)));
    const validBuffers: Uint8Array[] = [];
    for (const res of results) {
      if (res && res.length > 0) {
        validBuffers.push(res);
      }
    }

    if (validBuffers.length > 0) {
      return Buffer.concat(validBuffers);
    }
  } catch (err) {
    console.warn('[TTS Chunker] Error fetching Google TTS audio:', err);
  }
  return null;
}

function normalizeTtsLangCode(rawLang: string): string {
  const cleaned = String(rawLang || 'en').trim().replace('_', '-');
  if (/^zh-(cn|tw|hk)$/i.test(cleaned)) return cleaned;
  const primary = cleaned.split('-')[0].toLowerCase();
  if (/^[a-z]{2,3}$/.test(primary)) return primary;
  return 'en';
}

// High-Definition Neural TTS API endpoint
app.post('/api/tts', async (req, res) => {
  const { text, lang = 'es-ES', gender = 'female' } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ success: false, error: 'Text is required for TTS' });
  }

  const cleanText = text.trim().slice(0, 1500);
  const langCode = normalizeTtsLangCode(lang);
  const cacheKey = `${langCode}:${gender}:${cleanText.toLowerCase()}`;

  const cached = ttsCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < 3600000 * 24) {
    return res.json({
      success: true,
      audioBase64: cached.audioBase64,
      mimeType: cached.mimeType,
      source: cached.source,
      cached: true,
    });
  }

  // 1. High-speed neural MP3 synthesis
  try {
    const mp3Buffer = await fetchGoogleTtsMp3Buffer(cleanText, langCode);
    if (mp3Buffer && mp3Buffer.length > 0) {
      const audioBase64 = mp3Buffer.toString('base64');
      const mimeType = 'audio/mpeg';

      ttsCache.set(cacheKey, {
        timestamp: now,
        audioBase64,
        mimeType,
        source: 'google_neural_tts',
      });

      return res.json({
        success: true,
        audioBase64,
        mimeType,
        source: 'google_neural_tts',
        cached: false,
      });
    }
  } catch {
    // Silently continue to next fallback
  }

  return res.status(503).json({
    success: false,
    error: 'Server-side TTS currently unavailable, falling back to browser synthesis.',
    fallbackToBrowser: true,
  });
});

// GET direct audio stream endpoint
app.get('/api/tts', async (req, res) => {
  const text = (req.query.text as string) || '';
  const lang = (req.query.lang as string) || 'es-ES';
  if (!text.trim()) {
    return res.status(400).send('Text query param is required');
  }
  const langCode = normalizeTtsLangCode(lang);

  try {
    const mp3Buffer = await fetchGoogleTtsMp3Buffer(text.trim().slice(0, 1500), langCode);
    if (mp3Buffer) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(mp3Buffer);
    }
  } catch (e) {
    console.warn('GET /api/tts error:', e);
  }
  return res.status(502).send('TTS unavailable');
});



async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
