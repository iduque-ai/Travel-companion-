import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  ShieldCheck,
  Plus,
  Trash2,
  Volume2,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  X,
  AlertTriangle,
  CheckCircle2,
  HeartPulse,
  Edit3,
  BookOpen,
  Loader2,
  Search,
  Download,
  Languages,
  RefreshCw,
  Syringe,
  Flame,
  ThumbsUp,
  ThumbsDown,
  Phone,
} from 'lucide-react';
import { AllergyCardData, AllergySeverity } from '../types';
import {
  getSavedAllergyCards,
  saveSingleAllergyCard,
  deleteSavedAllergyCard,
  saveAllergyCards,
  DEFAULT_ALLERGY_CARDS,
  subscribeSpeechState,
  stopAllSpeech,
} from '../utils/storage';
import { speakLocalLanguage } from '../utils/speechSynthesis';
import { CountryProfile } from '../data/countries';
import { getCountryByCode } from '../utils/countryUtils';
import {
  SEVERITY_OPTIONS,
  QUICK_ALLERGY_TEMPLATES,
  QuickAllergyTemplate,
  getSeverityMeta,
  filterAllergenPresets,
  getAllergenEmoji,
  getCountryHiddenTraps,
  getWaiterConfirmationPhrases,
  buildEnglishBackupCard,
  unwrapAllergyApiResponse,
  isCardTranslatedForCountry,
  renderAllergyCardToPngDataUrl,
} from '../utils/allergyUtils';
import { AudioWaveIndicator } from './AudioWaveIndicator';
import { useScrollLock } from '../hooks/useScrollLock';

interface AllergyCardsSectionProps {
  isOnline: boolean;
  selectedCountry?: CountryProfile;
}

export interface PresetRestriction {
  id: string;
  emoji: string;
  labelEs: string;       // Spanish label for traveler UI
  labelVi: string;       // Vietnamese name for the restaurant card
  forbiddenVi: string[]; // Pure Vietnamese items
  forbiddenEs: string[]; // Spanish explanations
  category:
    | 'frecuentes'
    | 'frutos_secos'
    | 'marisco_pescado'
    | 'granos_gluten'
    | 'lacteos_huevos'
    | 'frutas_verduras'
    | 'especias_hierbas'
    | 'carnes'
    | 'dietas';
}

// Clean helper to strip any "Sin " or "sin " prefix
export function cleanAllergenLabel(raw: string): string {
  return raw
    .trim()
    .replace(/^(sin|no)\s+/i, '')
    .trim();
}

// Extensive standard culinary food dictionary (Spanish -> Vietnamese + Emoji)
const KNOWN_CULINARY_ITEMS: Record<string, { vi: string; viForbidden: string; emoji: string }> = {
  // Frutos secos y semillas
  cacahuete: { vi: 'ĐẬU PHỘNG (LẠC)', viForbidden: 'Đậu phộng / Lạc, dầu lạc', emoji: '🥜' },
  cacahuetes: { vi: 'ĐẬU PHỘNG (LẠC)', viForbidden: 'Đậu phộng / Lạc, dầu lạc', emoji: '🥜' },
  mani: { vi: 'ĐẬU PHỘNG (LẠC)', viForbidden: 'Đậu phộng / Lạc', emoji: '🥜' },
  maní: { vi: 'ĐẬU PHỘNG (LẠC)', viForbidden: 'Đậu phộng / Lạc', emoji: '🥜' },
  frutos: { vi: 'CÁC LOẠI HẠT', viForbidden: 'Hạt điều, óc chó, hạnh nhân', emoji: '🥜' },
  nueces: { vi: 'QUẢ ÓC CHÓ & CÁC LOẠI HẠT', viForbidden: 'Hạt óc chó, hạt dẻ', emoji: '🌰' },
  nuez: { vi: 'QUẢ ÓC CHÓ & CÁC LOẠI HẠT', viForbidden: 'Hạt óc chó, hạt dẻ', emoji: '🌰' },
  anacardos: { vi: 'HẠT ĐIỀU', viForbidden: 'Hạt điều', emoji: '🥜' },
  anacardo: { vi: 'HẠT ĐIỀU', viForbidden: 'Hạt điều', emoji: '🥜' },
  almendras: { vi: 'HẠNH NHÂN', viForbidden: 'Hạt hạnh nhân', emoji: '🌰' },
  almendra: { vi: 'HẠNH NHÂN', viForbidden: 'Hạt hạnh nhân', emoji: '🌰' },
  avellanas: { vi: 'HẠT PHỈ', viForbidden: 'Hạt phỉ, hạt dẻ', emoji: '🌰' },
  avellana: { vi: 'HẠT PHỈ', viForbidden: 'Hạt phỉ', emoji: '🌰' },
  pistachos: { vi: 'HẠT DẺ CƯỜI (PISTACHIO)', viForbidden: 'Hạt dẻ cười', emoji: '🥜' },
  pistacho: { vi: 'HẠT DẺ CƯỜI (PISTACHIO)', viForbidden: 'Hạt dẻ cười', emoji: '🥜' },
  sesamo: { vi: 'HẠT MÈ / VỪNG & DẦU MÈ', viForbidden: 'Hạt mè, dầu mè', emoji: '🌱' },
  sésamo: { vi: 'HẠT MÈ / VỪNG & DẦU MÈ', viForbidden: 'Hạt mè, dầu mè', emoji: '🌱' },
  ajonjoli: { vi: 'HẠT MÈ / VỪNG & DẦU MÈ', viForbidden: 'Hạt mè, dầu mè', emoji: '🌱' },
  ajonjolí: { vi: 'HẠT MÈ / VỪNG & DẦU MÈ', viForbidden: 'Hạt mè, dầu mè', emoji: '🌱' },
  amapola: { vi: 'HẠT ANH TÚC', viForbidden: 'Hạt anh túc', emoji: '🌱' },
  girasol: { vi: 'HẠT HƯỚNG DƯƠNG', viForbidden: 'Hạt hướng dương, dầu hướng dương', emoji: '🌻' },
  calabaza: { vi: 'HẠT BÍ & BÍ ĐỎ', viForbidden: 'Hạt bí, bí đỏ', emoji: '🎃' },

  // Marisco y pescado
  marisco: { vi: 'HẢI SẢN (TÔM, CUA, MỰC, SÒ)', viForbidden: 'Tôm, cua, mực, nghêu, sò', emoji: '🦐' },
  mariscos: { vi: 'HẢI SẢN (TÔM, CUA, MỰC, SÒ)', viForbidden: 'Tôm, cua, mực, nghêu, sò', emoji: '🦐' },
  gambas: { vi: 'TÔM / TÉP', viForbidden: 'Tôm tươi, tép khô', emoji: '🦐' },
  gamba: { vi: 'TÔM / TÉP', viForbidden: 'Tôm tươi, tép khô', emoji: '🦐' },
  langostinos: { vi: 'TÔM SÚ / TÔM CÀNG', viForbidden: 'Tôm sú, tôm càng', emoji: '🦐' },
  langostino: { vi: 'TÔM SÚ', viForbidden: 'Tôm sú', emoji: '🦐' },
  camarones: { vi: 'TÔM / TÉP', viForbidden: 'Tôm tươi, tép khô', emoji: '🦐' },
  camaron: { vi: 'TÔM / TÉP', viForbidden: 'Tôm tươi, tép khô', emoji: '🦐' },
  calamar: { vi: 'MỰC TƯƠI & MỰC KHÔ', viForbidden: 'Mực tươi, mực khô', emoji: '🦑' },
  calamares: { vi: 'MỰC TƯƠI & MỰC KHÔ', viForbidden: 'Mực tươi, mực khô', emoji: '🦑' },
  pulpo: { vi: 'BẠCH TUỘC', viForbidden: 'Bạch tuộc tươi', emoji: '🐙' },
  cangrejo: { vi: 'CUA / GHẸ', viForbidden: 'Cua đồng, ghẹ biển', emoji: '🦀' },
  almejas: { vi: 'NGHÊU / NGAO', viForbidden: 'Nghêu, ngao biển', emoji: '🦪' },
  mejillones: { vi: 'VẸM XANH', viForbidden: 'Vẹm xanh, chem chép', emoji: '🦪' },
  ostras: { vi: 'HÀU SỮA', viForbidden: 'Hàu biển', emoji: '🦪' },
  pescado: { vi: 'CÁ & NƯỚC MẮM CÁ', viForbidden: 'Cá tươi, nước mắm cá', emoji: '🐟' },
  pescados: { vi: 'CÁ & NƯỚC MẮM CÁ', viForbidden: 'Cá tươi, nước mắm cá', emoji: '🐟' },
  atun: { vi: 'CÁ NGỪ', viForbidden: 'Cá ngừ', emoji: '🐟' },
  atún: { vi: 'CÁ NGỪ', viForbidden: 'Cá ngừ', emoji: '🐟' },
  salmon: { vi: 'CÁ HỒI', viForbidden: 'Cá hồi', emoji: '🐟' },
  salmón: { vi: 'CÁ HỒI', viForbidden: 'Cá hồi', emoji: '🐟' },
  salsa_pescado: { vi: 'NƯỚC MẮM CÁ TRUYỀN THỐNG', viForbidden: 'Nước mắm cá', emoji: '🐟' },

  // Granos, cereales y gluten
  gluten: { vi: 'GLUTEN & BỘT MÌ', viForbidden: 'Bột mì, bánh mì, mì sợi vàng', emoji: '🌾' },
  trigo: { vi: 'LÚA MÌ & BỘT MÌ', viForbidden: 'Bột mì, bánh mì', emoji: '🌾' },
  celiaco: { vi: 'DỊ ỨNG GLUTEN NGHIÊM NGẶT', viForbidden: 'Bột mì, mì gói, bánh mì', emoji: '🩺' },
  celíaco: { vi: 'DỊ ỨNG GLUTEN NGHIÊM NGẶT', viForbidden: 'Bột mì, mì gói, bánh mì', emoji: '🩺' },
  pan: { vi: 'BÁNH MÌ BỘT MÌ', viForbidden: 'Bánh mì làm từ bột mì', emoji: '🥖' },
  avena: { vi: 'YẾN MẠCH', viForbidden: 'Yến mạch', emoji: '🌾' },
  cebada: { vi: 'LÚA MẠCH', viForbidden: 'Lúa mạch, bia mạch', emoji: '🌾' },
  centeno: { vi: 'LÚA MẠCH ĐEN', viForbidden: 'Lúa mạch đen', emoji: '🌾' },
  maiz: { vi: 'BẮP / NGÔ', viForbidden: 'Bắp ngô, tinh bột bắp', emoji: '🌽' },
  maíz: { vi: 'BẮP / NGÔ', viForbidden: 'Bắp ngô, tinh bột bắp', emoji: '🌽' },
  arroz: { vi: 'GẠO & CƠM', viForbidden: 'Gạo, bột gạo', emoji: '🍚' },
  soja: { vi: 'ĐẬU NÀNH & XÌ DẦU', viForbidden: 'Đậu nành, đậu phụ, xì dầu', emoji: '🫘' },

  // Lácteos y huevos
  lactosa: { vi: 'SỮA BÒ & SỮA ĐẶC', viForbidden: 'Sữa tươi, sữa đặc Ông Thọ, bơ', emoji: '🥛' },
  leche: { vi: 'SỮA BÒ & SỮA ĐẶC', viForbidden: 'Sữa tươi, sữa đặc, phô mai', emoji: '🥛' },
  queso: { vi: 'PHÔ MAI & BƠ', viForbidden: 'Phô mai, kem béo, bơ', emoji: '🧀' },
  mantequilla: { vi: 'BƠ ĐỘNG VẬT', viForbidden: 'Bơ thực vật, bơ động vật', emoji: '🧈' },
  nata: { vi: 'KEM TƯƠI / WHIPPING CREAM', viForbidden: 'Kem béo từ sữa', emoji: '🥛' },
  yogur: { vi: 'SỮA CHUA', viForbidden: 'Sữa chua', emoji: '🥛' },
  huevo: { vi: 'TRỨNG (GÀ, VỊT, CÚT)', viForbidden: 'Trứng gà, trứng vịt, sốt trứng', emoji: '🥚' },
  huevos: { vi: 'TRỨNG (GÀ, VỊT, CÚT)', viForbidden: 'Trứng gà, trứng vịt, sốt trứng', emoji: '🥚' },

  // Especias, hierbas y condimentos
  msg: { vi: 'BỘT NGỌT / MÌ CHÍNH (AJINOMOTO)', viForbidden: 'Bột ngọt, mì chính, hạt nêm Knorr', emoji: '🧂' },
  glutamato: { vi: 'BỘT NGỌT / MÌ CHÍNH (AJINOMOTO)', viForbidden: 'Bột ngọt, mì chính, hạt nêm Knorr', emoji: '🧂' },
  picante: { vi: 'ỚT TƯƠI & VỊ CAY', viForbidden: 'Ớt tươi, tương ớt, sa tế', emoji: '🌶️' },
  chile: { vi: 'ỚT TƯƠI & VỊ CAY', viForbidden: 'Ớt tươi, sa tế ớt', emoji: '🌶️' },
  guindilla: { vi: 'ỚT TƯƠI', viForbidden: 'Ớt tươi thái lát', emoji: '🌶️' },
  cilantro: { vi: 'RAU MÙI / NGÒ RÍ', viForbidden: 'Rau mùi, ngò rí, ngò gai', emoji: '🌿' },
  perejil: { vi: 'NGÒ TÂY (PARSLEY)', viForbidden: 'Ngò tây', emoji: '🌿' },
  albahaca: { vi: 'HÚNG QUẾ', viForbidden: 'Rau húng quế', emoji: '🌿' },
  menta: { vi: 'HÚNG LỦI / BẠC HÀ', viForbidden: 'Rau húng lủi, lá bạc hà', emoji: '🌿' },
  oregano: { vi: 'KINH GIỚI / OREGANO', viForbidden: 'Lá oregano', emoji: '🌿' },
  orégano: { vi: 'KINH GIỚI / OREGANO', viForbidden: 'Lá oregano', emoji: '🌿' },
  tomillo: { vi: 'XẠ HƯƠNG / THYME', viForbidden: 'Cây xạ hương', emoji: '🌿' },
  romero: { vi: 'HƯƠNG THẢO / ROSEMARY', viForbidden: 'Lá hương thảo', emoji: '🌿' },
  ajo: { vi: 'TỎI TƯƠI & HÀNH', viForbidden: 'Tỏi tươi, hành phi', emoji: '🧄' },
  cebolla: { vi: 'HÀNH TÂY & HÀNH LÁ', viForbidden: 'Hành tây, hành lá, hành phi', emoji: '🧅' },
  cebolleta: { vi: 'HÀNH LÁ', viForbidden: 'Hành lá tươi, hành phi', emoji: '🧅' },
  puerro: { vi: 'TỎI TÂY (LEEK)', viForbidden: 'Hành boa-rô / Tỏi tây', emoji: '🥬' },
  jengibre: { vi: 'GỪNG TƯƠI', viForbidden: 'Gừng tươi', emoji: '🫚' },
  curcuma: { vi: 'NGHỆ TƯƠI & BỘT NGHỆ', viForbidden: 'Củ nghệ, bột nghệ', emoji: '🫚' },
  cúrcuma: { vi: 'NGHỆ TƯƠI & BỘT NGHỆ', viForbidden: 'Củ nghệ, bột nghệ', emoji: '🫚' },
  canela: { vi: 'QUẾ & BỘT QUẾ', viForbidden: 'Vỏ quế, bột quế', emoji: '🪵' },
  mostaza: { vi: 'MÙ TẠT', viForbidden: 'Mù tạt vàng, mù tạt xanh', emoji: '🟡' },
  pimienta: { vi: 'TIÊU ĐEN / TIÊU TRẮNG', viForbidden: 'Hạt tiêu, bột tiêu', emoji: '🧂' },
  comino: { vi: 'THÌ LÀ AI CẬP (CUMIN)', viForbidden: 'Hạt thì là Ai Cập', emoji: '🧂' },

  // Verduras y hortalizas
  apio: { vi: 'CẦN TÂY', viForbidden: 'Cần tây tươi, bột cần tây', emoji: '🥬' },
  tomate: { vi: 'CÀ CHUA', viForbidden: 'Cà chua tươi, sốt cà chua', emoji: '🍅' },
  tomates: { vi: 'CÀ CHUA', viForbidden: 'Cà chua tươi', emoji: '🍅' },
  pimiento: { vi: 'ỚT CHUÔNG / ỚT ĐÀ LẠT', viForbidden: 'Ớt chuông ngọt', emoji: '🫑' },
  pimientos: { vi: 'ỚT CHUÔNG', viForbidden: 'Ớt chuông', emoji: '🫑' },
  berenjena: { vi: 'CÀ TÍM', viForbidden: 'Cà tím', emoji: '🍆' },
  pepino: { vi: 'DƯA LEO / DƯA CHUỘT', viForbidden: 'Dưa leo tươi', emoji: '🥒' },
  zanahoria: { vi: 'CÀ RỐT', viForbidden: 'Cà rốt', emoji: '🥕' },
  zanahorias: { vi: 'CÀ RỐT', viForbidden: 'Cà rốt', emoji: '🥕' },
  patata: { vi: 'KHOAI TÂY', viForbidden: 'Khoai tây', emoji: '🥔' },
  patatas: { vi: 'KHOAI TÂY', viForbidden: 'Khoai tây', emoji: '🥔' },
  boniato: { vi: 'KHOAI LANG', viForbidden: 'Khoai lang', emoji: '🍠' },
  setas: { vi: 'NẤM CÁC LOẠI', viForbidden: 'Nấm rơm, nấm đông cô', emoji: '🍄' },
  champiñones: { vi: 'NẤM CÁC LOẠI', viForbidden: 'Nấm rơm, nấm hương', emoji: '🍄' },
  champinones: { vi: 'NẤM CÁC LOẠI', viForbidden: 'Nấm rơm, nấm hương', emoji: '🍄' },
  espinacas: { vi: 'RAU CHÂN VỊT / CẢI BÓ XÔI', viForbidden: 'Cải bó xôi', emoji: '🥬' },
  lechuga: { vi: 'XÀ LÁCH', viForbidden: 'Rau xà lách', emoji: '🥬' },
  aguacate: { vi: 'QUẢ BƠ', viForbidden: 'Quả bơ tươi, sinh tố bơ', emoji: '🥑' },
  remolacha: { vi: 'CỦ DỀN', viForbidden: 'CỦ dền đỏ', emoji: '🍠' },

  // Frutas
  kiwi: { vi: 'QUẢ KIWI', viForbidden: 'Quả kiwi tươi', emoji: '🥝' },
  pina: { vi: 'QUẢ DỨA (THƠM)', viForbidden: 'Quả dứa / thơm', emoji: '🍍' },
  piña: { vi: 'QUẢ DỨA (THƠM)', viForbidden: 'Quả dứa / thơm', emoji: '🍍' },
  fresas: { vi: 'DÂU TÂY', viForbidden: 'Dâu tây', emoji: '🍓' },
  fresa: { vi: 'DÂU TÂY', viForbidden: 'Dâu tây', emoji: '🍓' },
  platano: { vi: 'CHUỐI', viForbidden: 'Quả chuối', emoji: '🍌' },
  plátano: { vi: 'CHUỐI', viForbidden: 'Quả chuối', emoji: '🍌' },
  manzana: { vi: 'TÁO', viForbidden: 'Quả táo', emoji: '🍎' },
  mango: { vi: 'XOÀI', viForbidden: 'Quả xoài', emoji: '🥭' },
  limon: { vi: 'CHANH VÀNG / CHANH TÂY', viForbidden: 'Chanh vàng', emoji: '🍋' },
  limón: { vi: 'CHANH VÀNG', viForbidden: 'Chanh vàng', emoji: '🍋' },
  naranja: { vi: 'CAM', viForbidden: 'Quả cam, nước cam', emoji: '🍊' },
  miel: { vi: 'MẬT ONG', viForbidden: 'Mật ong nguyên chất', emoji: '🍯' },

  // Carnes
  cerdo: { vi: 'THỊT HEO (LỢN) & MỠ HEO', viForbidden: 'Thịt heo, mỡ heo, chả lụa', emoji: '🥩' },
  ternera: { vi: 'THỊT BÒ', viForbidden: 'Thịt bò, nước dùng ninh xương bò', emoji: '🐂' },
  pollo: { vi: 'THỊT GÀ', viForbidden: 'Thịt gà, nước luộc gà', emoji: '🍗' },
  pato: { vi: 'THỊT VỊT', viForbidden: 'Thịt vịt', emoji: '🦆' },
  cordero: { vi: 'THỊT CỪU', viForbidden: 'Thịt cừu', emoji: '🥩' },

  // Dietas
  vegetariano: { vi: 'ĂN CHAY THANH TỊNH (KHÔNG THỊT CÁ)', viForbidden: 'Thịt các loại, cá, hải sản, mỡ động vật', emoji: '🥗' },
  vegano: { vi: 'THUẦN CHAY 100% (KHÔNG TRỨNG SỮA MỠ)', viForbidden: 'Thịt, cá, trứng, sữa, mỡ động vật, mật ong', emoji: '🌱' },
  halal: { vi: 'KHÔNG THỊT HEO & MỠ HEO (HALAL)', viForbidden: 'Thịt heo, mỡ heo, thịt không Halal', emoji: '🕌' },
};

// Rich preset catalog with strictly separated Spanish UI and pure Vietnamese translations
export const BASE_PRESET_RESTRICTIONS: PresetRestriction[] = [
  // 1. Frecuentes (Top most common)
  {
    id: 'peanuts',
    emoji: '🥜',
    labelEs: 'Cacahuetes y frutos secos',
    labelVi: 'Đậu phộng (lạc) & các loại hạt',
    forbiddenVi: ['Đậu phộng / Lạc', 'Dầu lạc', 'Hạt điều', 'Bơ đậu phộng'],
    forbiddenEs: ['Cacahuetes / Maní', 'Aceite de cacahuete', 'Anacardos', 'Mantequilla de cacahuete'],
    category: 'frecuentes',
  },
  {
    id: 'seafood',
    emoji: '🦐',
    labelEs: 'Marisco, gambas y calamar',
    labelVi: 'Hải sản (tôm, cua, mực, sò)',
    forbiddenVi: ['Tôm / Tép', 'Mực tươi', 'Cua / Ghẹ', 'Nước luộc hải sản'],
    forbiddenEs: ['Gambas / Camarones', 'Calamar', 'Cangrejo', 'Caldos de marisco'],
    category: 'frecuentes',
  },
  {
    id: 'gluten',
    emoji: '🌾',
    labelEs: 'Gluten / Trigo / Celíaco',
    labelVi: 'Gluten & bột mì',
    forbiddenVi: ['Bột mì', 'Bánh mì', 'Mì gói / Mì sợi vàng', 'Bột chiên xù'],
    forbiddenEs: ['Harina de trigo', 'Pan (Bánh mì)', 'Fideos amarillos de trigo', 'Rebozados'],
    category: 'frecuentes',
  },
  {
    id: 'lactose',
    emoji: '🥛',
    labelEs: 'Lactosa y leche de vaca',
    labelVi: 'Sữa bò & sữa đặc',
    forbiddenVi: ['Sữa tươi bò', 'Sữa đặc Ông Thọ', 'Bơ động vật', 'Phô mai'],
    forbiddenEs: ['Leche de vaca', 'Leche condensada', 'Mantequilla', 'Queso'],
    category: 'frecuentes',
  },
  {
    id: 'egg',
    emoji: '🥚',
    labelEs: 'Huevo (gallina, pato, codorniz)',
    labelVi: 'Trứng các loại (gà, vịt, cút)',
    forbiddenVi: ['Trứng gà / Trứng vịt', 'Sốt trứng mayonesa', 'Trứng cút'],
    forbiddenEs: ['Huevo de gallina / pato', 'Mayonesa con huevo', 'Huevos de codorniz'],
    category: 'frecuentes',
  },
  {
    id: 'soy',
    emoji: '🫘',
    labelEs: 'Soja y salsa de soja',
    labelVi: 'Đậu nành & xì dầu',
    forbiddenVi: ['Hạt đậu nành', 'Đậu phụ / Đậu hũ', 'Xì dầu / Nước tương'],
    forbiddenEs: ['Habas de soja', 'Tofu (si es alérgico)', 'Salsa de soja'],
    category: 'frecuentes',
  },
  {
    id: 'sesame',
    emoji: '🌱',
    labelEs: 'Sésamo y aceite de sésamo',
    labelVi: 'Hạt mè (vừng) & dầu mè',
    forbiddenVi: ['Hạt mè / Vừng', 'Dầu mè', 'Muối vừng'],
    forbiddenEs: ['Semillas de sésamo', 'Aceite de sésamo', 'Condimento de sésamo'],
    category: 'frecuentes',
  },
  {
    id: 'celery_freq',
    emoji: '🥬',
    labelEs: 'Apio',
    labelVi: 'Cần tây tươi & bột cần tây',
    forbiddenVi: ['Cần tây tươi', 'Bột cần tây', 'Nước ép cần tây'],
    forbiddenEs: ['Apio fresco', 'Polvo de apio', 'Caldos con apio'],
    category: 'frecuentes',
  },
  {
    id: 'mustard_freq',
    emoji: '🟡',
    labelEs: 'Mostaza',
    labelVi: 'Mù tạt (Mustard)',
    forbiddenVi: ['Mù tạt vàng', 'Mù tạt xanh', 'Sốt mù tạt'],
    forbiddenEs: ['Mostaza', 'Granos de mostaza', 'Salsas de mostaza'],
    category: 'frecuentes',
  },
  {
    id: 'msg_freq',
    emoji: '🧂',
    labelEs: 'Glutamato / MSG (Mì chính)',
    labelVi: 'Bột ngọt / Mì chính (Ajinomoto)',
    forbiddenVi: ['Bột ngọt (Ajinomoto)', 'Mì chính', 'Hạt nêm Knorr'],
    forbiddenEs: ['Glutamato monosódico', 'Potenciador de sabor Ajinomoto', 'Pastillas de caldo'],
    category: 'frecuentes',
  },

  // 2. Frutos Secos y Semillas
  {
    id: 'cashews',
    emoji: '🥜',
    labelEs: 'Anacardos (Hạt điều)',
    labelVi: 'Hạt điều',
    forbiddenVi: ['Hạt điều', 'Dầu hạt điều', 'Bơ hạt điều'],
    forbiddenEs: ['Anacardos', 'Aceite de anacardo'],
    category: 'frutos_secos',
  },
  {
    id: 'walnuts',
    emoji: '🌰',
    labelEs: 'Nueces (Óc chó)',
    labelVi: 'Quả óc chó',
    forbiddenVi: ['Hạt óc chó', 'Dầu óc chó'],
    forbiddenEs: ['Nueces', 'Aceite de nuez'],
    category: 'frutos_secos',
  },
  {
    id: 'almonds',
    emoji: '🌰',
    labelEs: 'Almendras (Hạnh nhân)',
    labelVi: 'Hạnh nhân',
    forbiddenVi: ['Hạt hạnh nhân', 'Sữa hạnh nhân', 'Bột hạnh nhân'],
    forbiddenEs: ['Almendras', 'Leche de almendras'],
    category: 'frutos_secos',
  },
  {
    id: 'hazelnuts',
    emoji: '🌰',
    labelEs: 'Avellanas (Hạt phỉ)',
    labelVi: 'Hạt phỉ',
    forbiddenVi: ['Hạt phỉ', 'Kem hạt phỉ'],
    forbiddenEs: ['Avellanas', 'Crema de avellana'],
    category: 'frutos_secos',
  },
  {
    id: 'pistachios',
    emoji: '🥜',
    labelEs: 'Pistachos (Dẻ cười)',
    labelVi: 'Hạt dẻ cười',
    forbiddenVi: ['Hạt dẻ cười (Pistachio)'],
    forbiddenEs: ['Pistachos'],
    category: 'frutos_secos',
  },
  {
    id: 'sesame_nuts',
    emoji: '🌱',
    labelEs: 'Sésamo y semillas de sésamo',
    labelVi: 'Hạt mè / Vừng & dầu mè',
    forbiddenVi: ['Hạt mè / Vừng', 'Dầu mè', 'Muối vừng'],
    forbiddenEs: ['Semillas de sésamo', 'Aceite de sésamo'],
    category: 'frutos_secos',
  },
  {
    id: 'sunflower_seeds',
    emoji: '🌻',
    labelEs: 'Semillas de girasol y calabaza',
    labelVi: 'Hạt hướng dương & hạt bí',
    forbiddenVi: ['Hạt hướng dương', 'Hạt bí đỏ'],
    forbiddenEs: ['Pipás de girasol', 'Semillas de calabaza'],
    category: 'frutos_secos',
  },

  // 3. Marisco y Pescado
  {
    id: 'shrimp_prawns',
    emoji: '🦐',
    labelEs: 'Gambas, langostinos y camarones',
    labelVi: 'Tôm, tép, tôm sú',
    forbiddenVi: ['Tôm tươi', 'Tép khô', 'Tôm sú', 'Tôm càng'],
    forbiddenEs: ['Gambas', 'Langostinos', 'Camarones secos'],
    category: 'marisco_pescado',
  },
  {
    id: 'squid_octopus',
    emoji: '🦑',
    labelEs: 'Calamar, sepia y pulpo',
    labelVi: 'Mực & bạch tuộc',
    forbiddenVi: ['Mực tươi', 'Mực khô', 'Bạch tuộc'],
    forbiddenEs: ['Calamar fresco', 'Calamar seco', 'Pulpo'],
    category: 'marisco_pescado',
  },
  {
    id: 'crab',
    emoji: '🦀',
    labelEs: 'Cangrejo (Cua / Ghẹ)',
    labelVi: 'Cua đồng & ghẹ biển',
    forbiddenVi: ['Cua đồng', 'Ghẹ biển', 'Thịt cua'],
    forbiddenEs: ['Cangrejo de río', 'Cangrejo de mar', 'Carne de cangrejo'],
    category: 'marisco_pescado',
  },
  {
    id: 'clams_mussels',
    emoji: '🦪',
    labelEs: 'Almejas, mejillones y ostras',
    labelVi: 'Nghêu, sò, vẹm xanh, hàu',
    forbiddenVi: ['Nghêu / Ngao', 'Sò huyết', 'Vẹm xanh', 'Hàu sữa'],
    forbiddenEs: ['Almejas', 'Mejillones', 'Ostras', 'Berberechos'],
    category: 'marisco_pescado',
  },
  {
    id: 'fish_fresh',
    emoji: '🐟',
    labelEs: 'Pescado fresco y caldos de pescado',
    labelVi: 'Cá tươi & nước dùng cá',
    forbiddenVi: ['Cá tươi các loại', 'Nước ninh xương cá', 'Chả cá'],
    forbiddenEs: ['Pescado fresco', 'Caldo de pescado', 'Pasteles de pescado'],
    category: 'marisco_pescado',
  },
  {
    id: 'fish_sauce',
    emoji: '🍶',
    labelEs: 'Salsa de pescado tradicional (Nước mắm)',
    labelVi: 'Nước mắm cá truyền thống',
    forbiddenVi: ['Nước mắm cá', 'Cá khô', 'Mắm tép'],
    forbiddenEs: ['Salsa de pescado vietnamita', 'Pescado seco', 'Pasta de pescado'],
    category: 'marisco_pescado',
  },
  {
    id: 'shrimp_paste',
    emoji: '🟣',
    labelEs: 'Pasta de gamba fermentada (Mắm tôm)',
    labelVi: 'Mắm tôm & mắm ruốc',
    forbiddenVi: ['Mắm tôm', 'Mắm ruốc', 'Mắm tép'],
    forbiddenEs: ['Pasta morada de gamba (Mắm tôm)', 'Pasta de camarón'],
    category: 'marisco_pescado',
  },
  {
    id: 'tuna_salmon',
    emoji: '🐠',
    labelEs: 'Atún y Salmón',
    labelVi: 'Cá ngừ & cá hồi',
    forbiddenVi: ['Cá ngừ', 'Cá hồi'],
    forbiddenEs: ['Atún', 'Salmón'],
    category: 'marisco_pescado',
  },

  // 4. Granos, Cereales y Gluten
  {
    id: 'wheat_bread',
    emoji: '🥖',
    labelEs: 'Pan tradicional de trigo (Bánh mì)',
    labelVi: 'Bánh mì làm từ bột mì',
    forbiddenVi: ['Bánh mì bột mì', 'Vỏ bánh bao', 'Bánh ngọt bột mì'],
    forbiddenEs: ['Pan de bocadillo (Bánh mì)', 'Masa de pan al vapor'],
    category: 'granos_gluten',
  },
  {
    id: 'egg_noodles',
    emoji: '🍜',
    labelEs: 'Fideos amarillos de trigo (Mì sợi / Mì gói)',
    labelVi: 'Mì sợi vàng & mì gói',
    forbiddenVi: ['Mì trứng bột mì', 'Mì gói / Mì tôm', 'Mì hoành thánh'],
    forbiddenEs: ['Fideos de trigo amarillos', 'Fideos instantáneos', 'Pasta wonton'],
    category: 'granos_gluten',
  },
  {
    id: 'soy_gluten_cat',
    emoji: '🫘',
    labelEs: 'Soja, tofu y salsa de soja',
    labelVi: 'Đậu nành, đậu phụ & xì dầu',
    forbiddenVi: ['Hạt đậu nành', 'Đậu phụ', 'Nước tương / Xì dầu'],
    forbiddenEs: ['Soja', 'Tofu', 'Salsa de soja'],
    category: 'granos_gluten',
  },
  {
    id: 'oats_barley',
    emoji: '🌾',
    labelEs: 'Avena, cebada y centeno',
    labelVi: 'Yến mạch & lúa mạch',
    forbiddenVi: ['Yến mạch', 'Lúa mạch', 'Lúa mạch đen'],
    forbiddenEs: ['Avena', 'Cebada', 'Centeno'],
    category: 'granos_gluten',
  },
  {
    id: 'corn',
    emoji: '🌽',
    labelEs: 'Maíz y almidón de maíz',
    labelVi: 'Bắp ngô & tinh bột bắp',
    forbiddenVi: ['Bắp ngô tươi', 'Bột bắp ngô'],
    forbiddenEs: ['Maíz dulce', 'Almidón de maíz'],
    category: 'granos_gluten',
  },

  // 5. Lácteos y Huevos
  {
    id: 'condensed_milk',
    emoji: '🥫',
    labelEs: 'Leche condensada (en café vietnamita)',
    labelVi: 'Sữa đặc Ông Thọ',
    forbiddenVi: ['Sữa đặc có đường', 'Sữa đặc pha cà phê'],
    forbiddenEs: ['Leche condensada dulce', 'Café con leche condensada'],
    category: 'lacteos_huevos',
  },
  {
    id: 'milk_cow',
    emoji: '🥛',
    labelEs: 'Leche de vaca y derivados lácteos',
    labelVi: 'Sữa tươi bò & chế phẩm sữa',
    forbiddenVi: ['Sữa tươi bò', 'Váng sữa', 'Kem sữa tươi'],
    forbiddenEs: ['Leche de vaca', 'Nata', 'Crema de leche'],
    category: 'lacteos_huevos',
  },
  {
    id: 'cheese_dairy',
    emoji: '🧀',
    labelEs: 'Queso y nata',
    labelVi: 'Phô mai & kem béo',
    forbiddenVi: ['Phô mai các loại', 'Kem tươi whipping'],
    forbiddenEs: ['Queso', 'Nata para cocinar'],
    category: 'lacteos_huevos',
  },
  {
    id: 'butter',
    emoji: '🧈',
    labelEs: 'Mantequilla y margarina',
    labelVi: 'Bơ thực vật & bơ động vật',
    forbiddenVi: ['Bơ thực vật', 'Bơ động vật', 'Sốt bơ tỏi'],
    forbiddenEs: ['Mantequilla', 'Margarina', 'Salsa de mantequilla'],
    category: 'lacteos_huevos',
  },
  {
    id: 'egg_poultry',
    emoji: '🥚',
    labelEs: 'Huevos de gallina, pato y codorniz',
    labelVi: 'Trứng gà, vịt, cút',
    forbiddenVi: ['Trứng gà', 'Trứng vịt', 'Trứng cút', 'Mayonesa trứng'],
    forbiddenEs: ['Huevos de gallina', 'Huevos de pato', 'Huevos de codorniz'],
    category: 'lacteos_huevos',
  },

  // 6. Verduras y Frutas
  {
    id: 'celery_veg',
    emoji: '🥬',
    labelEs: 'Apio (Cần tây)',
    labelVi: 'Cần tây',
    forbiddenVi: ['Cần tây tươi', 'Bột cần tây'],
    forbiddenEs: ['Apio'],
    category: 'frutas_verduras',
  },
  {
    id: 'tomato',
    emoji: '🍅',
    labelEs: 'Tomate y salsa de tomate',
    labelVi: 'Cà chua tươi & sốt cà chua',
    forbiddenVi: ['Cà chua tươi', 'Sốt cà chua'],
    forbiddenEs: ['Tomate fresco', 'Salsa de tomate'],
    category: 'frutas_verduras',
  },
  {
    id: 'peppers',
    emoji: '🫑',
    labelEs: 'Pimientos y pimiento dulce',
    labelVi: 'Ớt chuông ngọt',
    forbiddenVi: ['Ớt chuông ngọt Đà Lạt'],
    forbiddenEs: ['Pimiento rojo/verde'],
    category: 'frutas_verduras',
  },
  {
    id: 'eggplant',
    emoji: '🍆',
    labelEs: 'Berenjena (Cà tím)',
    labelVi: 'Cà tím',
    forbiddenVi: ['Cà tím'],
    forbiddenEs: ['Berenjena'],
    category: 'frutas_verduras',
  },
  {
    id: 'cucumber',
    emoji: '🥒',
    labelEs: 'Pepino (Dưa leo)',
    labelVi: 'Dưa leo / Dưa chuột',
    forbiddenVi: ['Dưa leo tươi'],
    forbiddenEs: ['Pepino fresco'],
    category: 'frutas_verduras',
  },
  {
    id: 'carrot',
    emoji: '🥕',
    labelEs: 'Zanahoria (Cà rốt)',
    labelVi: 'Cà rốt',
    forbiddenVi: ['Cà rốt tươi', 'Cà rốt chua'],
    forbiddenEs: ['Zanahoria'],
    category: 'frutas_verduras',
  },
  {
    id: 'potato',
    emoji: '🥔',
    labelEs: 'Patata y boniato',
    labelVi: 'Khoai tây & khoai lang',
    forbiddenVi: ['Khoai tây', 'Khoai lang'],
    forbiddenEs: ['Patata', 'Boniato'],
    category: 'frutas_verduras',
  },
  {
    id: 'mushrooms',
    emoji: '🍄',
    labelEs: 'Setas y champiñones (Nấm)',
    labelVi: 'Nấm các loại',
    forbiddenVi: ['Nấm rơm', 'Nấm hương / đông cô', 'Nấm kim châm'],
    forbiddenEs: ['Champiñones', 'Setas shiitake', 'Setas de paja'],
    category: 'frutas_verduras',
  },
  {
    id: 'avocado',
    emoji: '🥑',
    labelEs: 'Aguacate (Quả bơ)',
    labelVi: 'Quả bơ tươi & sinh tố bơ',
    forbiddenVi: ['Quả bơ tươi', 'Sinh tố bơ'],
    forbiddenEs: ['Aguacate fresco', 'Batido de aguacate'],
    category: 'frutas_verduras',
  },
  {
    id: 'kiwi_fruit',
    emoji: '🥝',
    labelEs: 'Kiwi (Quả kiwi)',
    labelVi: 'Quả kiwi',
    forbiddenVi: ['Quả kiwi tươi'],
    forbiddenEs: ['Kiwi'],
    category: 'frutas_verduras',
  },
  {
    id: 'pineapple',
    emoji: '🍍',
    labelEs: 'Piña (Quả dứa / thơm)',
    labelVi: 'Quả dứa / thơm',
    forbiddenVi: ['Quả dứa tươi', 'Canh chua dứa'],
    forbiddenEs: ['Piña fresca', 'Sopa agridulce con piña'],
    category: 'frutas_verduras',
  },
  {
    id: 'strawberries',
    emoji: '🍓',
    labelEs: 'Fresas (Dâu tây)',
    labelVi: 'Dâu tây',
    forbiddenVi: ['Dâu tây tươi'],
    forbiddenEs: ['Fresas'],
    category: 'frutas_verduras',
  },
  {
    id: 'banana',
    emoji: '🍌',
    labelEs: 'Plátano (Chuối)',
    labelVi: 'Quả chuối',
    forbiddenVi: ['Quả chuối tươi', 'Chuối chiên'],
    forbiddenEs: ['Plátano fresco', 'Plátano frito'],
    category: 'frutas_verduras',
  },
  {
    id: 'mango_fruit',
    emoji: '🥭',
    labelEs: 'Mango (Quả xoài)',
    labelVi: 'Quả xoài',
    forbiddenVi: ['Xoài chín', 'Xoài xanh làm gỏi'],
    forbiddenEs: ['Mango maduro', 'Mango verde en ensalada'],
    category: 'frutas_verduras',
  },

  // 7. Hierbas y Especias
  {
    id: 'msg_spice',
    emoji: '🧂',
    labelEs: 'Glutamato / MSG (Bột ngọt / Ajinomoto)',
    labelVi: 'Bột ngọt / Mì chính (Ajinomoto)',
    forbiddenVi: ['Bột ngọt (Ajinomoto)', 'Mì chính', 'Hạt nêm Knorr'],
    forbiddenEs: ['Glutamato monosódico', 'Potenciador de sabor Ajinomoto', 'Pastillas de caldo'],
    category: 'especias_hierbas',
  },
  {
    id: 'spicy',
    emoji: '🌶️',
    labelEs: 'Picante / Guindilla fresca (Ớt tươi)',
    labelVi: 'Ớt tươi & vị cay',
    forbiddenVi: ['Ớt tươi cắt lát', 'Tương ớt cay', 'Sa tế ớt'],
    forbiddenEs: ['Guindilla fresca cortada', 'Salsa picante', 'Aceite con chile (Saté)'],
    category: 'especias_hierbas',
  },
  {
    id: 'cilantro',
    emoji: '🌿',
    labelEs: 'Cilantro y hierbas vietnamitas (Rau mùi)',
    labelVi: 'Rau mùi / Ngò rí / Rau thơm',
    forbiddenVi: ['Rau mùi (ngò rí)', 'Ngò gai', 'Rau răm', 'Húng quế'],
    forbiddenEs: ['Cilantro fresco', 'Cilantro espinoso', 'Hierbas aromáticas'],
    category: 'especias_hierbas',
  },
  {
    id: 'garlic_onion',
    emoji: '🧄',
    labelEs: 'Ajo y cebolleta frita (Tỏi & hành)',
    labelVi: 'Tỏi tươi & hành lá',
    forbiddenVi: ['Tỏi tươi', 'Hành lá', 'Hành phi giòn', 'Hành tây'],
    forbiddenEs: ['Ajo fresco', 'Cebolleta verde', 'Cebolla frita crujiente'],
    category: 'especias_hierbas',
  },
  {
    id: 'mustard_spice',
    emoji: '🟡',
    labelEs: 'Mostaza y semillas de mostaza',
    labelVi: 'Mù tạt (Mustard)',
    forbiddenVi: ['Mù tạt vàng', 'Mù tạt xanh'],
    forbiddenEs: ['Mostaza', 'Granos de mostaza'],
    category: 'especias_hierbas',
  },
  {
    id: 'cinnamon',
    emoji: '🪵',
    labelEs: 'Canela y anís estrellado (Quế & hoa hồi)',
    labelVi: 'Quế & hoa hồi',
    forbiddenVi: ['Vỏ quế', 'Bột quế', 'Hoa hồi ninh nước dùng'],
    forbiddenEs: ['Canela en rama', 'Anís estrellado del caldo Phở'],
    category: 'especias_hierbas',
  },
  {
    id: 'ginger_turmeric',
    emoji: '🫚',
    labelEs: 'Jengibre y cúrcuma (Gừng & nghệ)',
    labelVi: 'Gừng tươi & nghệ',
    forbiddenVi: ['Gừng tươi thái sợi', 'Củ nghệ tươi', 'Bột nghệ vàng'],
    forbiddenEs: ['Jengibre fresco', 'Cúrcuma amarilla'],
    category: 'especias_hierbas',
  },

  // 8. Carnes
  {
    id: 'pork',
    emoji: '🥩',
    labelEs: 'Carne de cerdo y manteca (Mỡ heo)',
    labelVi: 'Thịt heo (lợn) & mỡ heo',
    forbiddenVi: ['Thịt heo / lợn', 'Mỡ heo', 'Chả lụa heo', 'Nước dùng ninh xương heo'],
    forbiddenEs: ['Carne de cerdo', 'Manteca de cerdo', 'Embutido de cerdo', 'Caldo con huesos de cerdo'],
    category: 'carnes',
  },
  {
    id: 'beef',
    emoji: '🐂',
    labelEs: 'Carne de ternera y caldo de res',
    labelVi: 'Thịt bò & nước dùng ninh xương bò',
    forbiddenVi: ['Thịt bò', 'Nước dùng phở bò ninh xương'],
    forbiddenEs: ['Carne de ternera', 'Caldo tradicional de ternera'],
    category: 'carnes',
  },
  {
    id: 'chicken',
    emoji: '🍗',
    labelEs: 'Pollo y caldo de ave',
    labelVi: 'Thịt gà & nước luộc gà',
    forbiddenVi: ['Thịt gà', 'Nước luộc gà'],
    forbiddenEs: ['Carne de pollo', 'Caldo de pollo'],
    category: 'carnes',
  },
  {
    id: 'duck',
    emoji: '🦆',
    labelEs: 'Pato (Thịt vịt)',
    labelVi: 'Thịt vịt',
    forbiddenVi: ['Thịt vịt quay', 'Tiết canh vịt'],
    forbiddenEs: ['Carne de pato'],
    category: 'carnes',
  },
  {
    id: 'lamb',
    emoji: '🥩',
    labelEs: 'Cordero (Thịt cừu)',
    labelVi: 'Thịt cừu',
    forbiddenVi: ['Thịt cừu'],
    forbiddenEs: ['Carne de cordero'],
    category: 'carnes',
  },

  // 9. Dietas
  {
    id: 'vegetarian',
    emoji: '🥗',
    labelEs: 'Vegetariano (Ăn chay - Sin carne ni pescado)',
    labelVi: 'Ăn chay thanh tịnh (không thịt cá mỡ)',
    forbiddenVi: ['Thịt các loại', 'Cá & hải sản', 'Mỡ động vật', 'Nước mắm cá'],
    forbiddenEs: ['Cualquier carne', 'Pescado y marisco', 'Grasa animal', 'Salsa de pescado tradicional'],
    category: 'dietas',
  },
  {
    id: 'vegan',
    emoji: '🌱',
    labelEs: 'Vegano estricto (Thuần chay 100%)',
    labelVi: 'Thuần chay 100% (không trứng, sữa, mỡ)',
    forbiddenVi: ['Thịt, cá, hải sản', 'Trứng các loại', 'Sữa & bơ', 'Nước mắm cá', 'Mật ong'],
    forbiddenEs: ['Carnes y pescados', 'Huevos', 'Lácteos y mantequilla', 'Salsa de pescado', 'Miel'],
    category: 'dietas',
  },
  {
    id: 'halal',
    emoji: '🕌',
    labelEs: 'Halal (Sin cerdo ni manteca)',
    labelVi: 'Không thịt heo & mỡ heo (Halal)',
    forbiddenVi: ['Thịt heo (lợn)', 'Mỡ heo', 'Thịt không có chứng nhận Halal'],
    forbiddenEs: ['Carne de cerdo', 'Manteca de cerdo', 'Carne no certificada Halal'],
    category: 'dietas',
  },
  {
    id: 'celiac_strict',
    emoji: '🩺',
    labelEs: 'Celíaco estricto (Sin trazas de trigo)',
    labelVi: 'Dị ứng Gluten nghiêm ngặt',
    forbiddenVi: ['Bánh mì', 'Mì gói', 'Bột mì chiên', 'Nước tương có lúa mì'],
    forbiddenEs: ['Pan', 'Fideos de trigo', 'Rebozados con harina', 'Salsas con trigo'],
    category: 'dietas',
  },
];

// Helper to translate any arbitrary Spanish condition into Vietnamese
function findVietnameseTranslation(raw: string): { viTitle: string; viForbidden: string; emoji: string } {
  const clean = cleanAllergenLabel(raw).toLowerCase();

  // 1. Direct match in preset catalog
  const presetMatch = BASE_PRESET_RESTRICTIONS.find(
    (p) => p.labelEs.toLowerCase().includes(clean) || clean.includes(p.labelEs.toLowerCase())
  );
  if (presetMatch) {
    return {
      viTitle: presetMatch.labelVi.toUpperCase(),
      viForbidden: presetMatch.forbiddenVi.join(', '),
      emoji: presetMatch.emoji,
    };
  }

  // 2. Direct dictionary match
  for (const [key, val] of Object.entries(KNOWN_CULINARY_ITEMS)) {
    if (clean.includes(key) || key.includes(clean)) {
      return {
        viTitle: val.vi,
        viForbidden: val.viForbidden,
        emoji: val.emoji,
      };
    }
  }

  // 3. Fallback: clean title casing
  return {
    viTitle: clean.toUpperCase(),
    viForbidden: clean,
    emoji: '🍽️',
  };
}

// Banned non-food keywords for client-side validation
const BANNED_NON_FOOD_TERMS = new Set([
  'test', 'prueba', 'testing', 'asdf', 'asdfgh', 'xxx', 'abc', '123', 'foo',
  'bar', 'temp', 'null', 'undefined', 'qwerty', 'cosa', 'algo', 'nada', 'hola',
  'coche', 'auto', 'carro', 'moto', 'bicicleta', 'telefono', 'teléfono', 'movil',
  'móvil', 'ordenador', 'computadora', 'casa', 'edificio', 'ropa', 'pantalon',
  'pantalón', 'camisa', 'zapato', 'zapatos', 'perro', 'gato', 'mesa', 'silla',
  'puerta', 'ventana', 'futbol', 'fútbol', 'musica', 'música', 'pelicula', 'película',
  'dinero', 'moneda', 'tarjeta', 'avion', 'avión', 'tren', 'hotel', 'playa', 'montaña',
  'ciudad', 'pais', 'país', 'viaje', 'maleta', 'lapiz', 'lápiz', 'papel', 'libro'
]);

function validateIngredientLocally(input: string): {
  isDefinitelyFood: boolean;
  isDefinitelyInvalid: boolean;
  cleanName: string;
  error?: string;
  matchedTranslation?: { vi: string; viForbidden: string; emoji: string };
} {
  const clean = cleanAllergenLabel(input).trim();
  if (!clean || clean.length < 2) {
    return { isDefinitelyFood: false, isDefinitelyInvalid: true, cleanName: '', error: 'Escribe un nombre de ingrediente válido (mínimo 2 letras).' };
  }

  const lower = clean.toLowerCase();

  // 1. Check known non-food and dummy words
  if (BANNED_NON_FOOD_TERMS.has(lower) || /^([a-z0-9])\1{2,}$/i.test(lower) || /^[0-9\W_]+$/.test(clean)) {
    return {
      isDefinitelyFood: false,
      isDefinitelyInvalid: true,
      cleanName: '',
      error: `"${clean}" no parece ser un ingrediente o alimento comestible reconocido.`,
    };
  }

  // 2. Check if it matches existing presets or the culinary dictionary
  const inPreset = BASE_PRESET_RESTRICTIONS.find(
    (p) => p.labelEs.toLowerCase().includes(lower) || lower.includes(p.labelEs.toLowerCase())
  );
  if (inPreset) {
    return {
      isDefinitelyFood: true,
      isDefinitelyInvalid: false,
      cleanName: inPreset.labelEs,
      matchedTranslation: { vi: inPreset.labelVi.toUpperCase(), viForbidden: inPreset.forbiddenVi.join(', '), emoji: inPreset.emoji }
    };
  }

  for (const [key, val] of Object.entries(KNOWN_CULINARY_ITEMS)) {
    if (lower.includes(key) || key.includes(lower)) {
      const formatted = clean.charAt(0).toUpperCase() + clean.slice(1);
      return {
        isDefinitelyFood: true,
        isDefinitelyInvalid: false,
        cleanName: formatted,
        matchedTranslation: val
      };
    }
  }

  // If not immediately recognized locally, mark for AI validation if online
  const formatted = clean.charAt(0).toUpperCase() + clean.slice(1);
  return {
    isDefinitelyFood: false,
    isDefinitelyInvalid: false,
    cleanName: formatted,
  };
}

// Generate the card content with pure Vietnamese for the chef and pure Spanish for traveler
export function generateClientFallbackCard(rawConditions: string[], personName?: string): AllergyCardData {
  const cleanList = rawConditions.length > 0
    ? rawConditions.map(cleanAllergenLabel)
    : ['Cacahuetes y frutos secos'];

  const vietnameseWarningLines: string[] = [];
  const pureForbiddenVi = new Set<string>();
  const safeFoodsVi = new Set<string>();

  cleanList.forEach((cond) => {
    const translation = findVietnameseTranslation(cond);
    vietnameseWarningLines.push(translation.viTitle);

    // Look up presets for forbidden & safe items
    const preset = BASE_PRESET_RESTRICTIONS.find(
      (p) => p.labelEs.toLowerCase() === cond.toLowerCase() || p.labelEs.toLowerCase().includes(cond.toLowerCase())
    );

    if (preset) {
      preset.forbiddenVi.forEach((item) => pureForbiddenVi.add(item));
    } else {
      pureForbiddenVi.add(translation.viForbidden);
    }
  });

  // Standard safe food items in Vietnamese
  const lowerAll = cleanList.join(' ').toLowerCase();
  if (lowerAll.includes('vegetar') || lowerAll.includes('vegan') || lowerAll.includes('chay')) {
    safeFoodsVi.add('Cơm trắng (Arroz blanco)');
    safeFoodsVi.add('Đậu hũ chiên xì dầu (Tofu)');
    safeFoodsVi.add('Rau muống xào tỏi (Espinaca de agua)');
    safeFoodsVi.add('Nấm xào chay (Setas salteadas)');
  } else if (lowerAll.includes('gluten') || lowerAll.includes('celíac') || lowerAll.includes('trigo')) {
    safeFoodsVi.add('Phở bò / Phở gà (bánh phở 100% gạo)');
    safeFoodsVi.add('Bún tươi (sợi bún từ gạo)');
    safeFoodsVi.add('Cơm trắng (Arroz blanco)');
    safeFoodsVi.add('Bánh tráng cuốn');
  } else {
    safeFoodsVi.add('Cơm trắng (Arroz blanco)');
    safeFoodsVi.add('Trứng chiên (Tortilla simple)');
    safeFoodsVi.add('Thịt luộc thanh đạm (Carne hervida)');
    safeFoodsVi.add('Rau luộc (Verduras hervidas)');
  }

  const warningListFormatted = Array.from(new Set(vietnameseWarningLines))
    .map((line) => `⛔ ${line}`)
    .join('\n');

  // Pure authentic Vietnamese statement for the restaurant staff
  const vietnameseLarge = `XIN CHÀO NHÀ HÀNG!
TÔI BỊ DỊ ỨNG & KHÔNG THỂ ĂN CÁC THỨ SAU:

${warningListFormatted}

XIN VUI LÒNG:
1. TUYỆT ĐỐI KHÔNG CHO các nguyên liệu trên vào món ăn của tôi.
2. KHÔNG DÙNG dầu đã chiên qua các món trên.
3. KHÔNG DÙNG nước dùng ninh từ các nguyên liệu này.

Ăn phải sẽ rất nguy hiểm đến tính mạng. Xin chân thành cảm ơn nhà hàng!`;

  return {
    id: 'card-' + Date.now(),
    title: `Aviso: ${cleanList.slice(0, 3).join(' + ')}`,
    personName: personName || 'Mi Tarjeta',
    conditions: cleanList,
    vietnameseLarge,
    phonetic: 'Sin chao! Toi bi di ung: Tuyet doi khong an ' + Array.from(pureForbiddenVi).slice(0, 4).join(', ') + '. Xin cam on!',
    allowedFoods: Array.from(safeFoodsVi),
    forbiddenIngredients: Array.from(pureForbiddenVi),
    emergencyNote: 'Nếu tôi có dấu hiệu khó thở hoặc sốc phản vệ, vui lòng gọi cấp cứu 115 ngay lập tức.',
    createdAt: Date.now(),
  };
}

function cleanPresetLabelForCountry(labelEs: string, isVietnam: boolean): string {
  if (isVietnam) return labelEs;
  return labelEs
    .replace(/\s*\([^)]*(?:Bánh mì|Mì sợi|Mì gói|Nước mắm|Mắm tôm|Hạt điều|Óc chó|Hạnh nhân|Hạt phỉ|Dẻ cười|Cua|Ghẹ|Cần tây|Cà tím|Dưa leo|Cà rốt|Nấm|Quả bơ|Quả kiwi|Quả dứa|Dâu tây|Chuối|Quả xoài|Bột ngọt|Mì chính|Ớt tươi|Rau mùi|Tỏi|Quế|Gừng|Mỡ heo|Thịt vịt|Thịt cừu|Ăn chay|Thuần chay|en café vietnamita)[^)]*\)/gi, '')
    .replace(/\s+y hierbas vietnamitas/gi, ' y hierbas frescas')
    .trim();
}

export function generateCountryFallbackCard(
  rawConditions: string[],
  country: CountryProfile,
  personName?: string,
  options?: {
    severity?: AllergySeverity;
    crossContamination?: boolean;
    carriesEpiPen?: boolean;
  }
): AllergyCardData {
  const severity: AllergySeverity = options?.severity || 'severe';
  const crossContamination = options?.crossContamination ?? severity !== 'diet';
  const carriesEpiPen = Boolean(options?.carriesEpiPen && severity === 'severe');
  const waiterPhrases = getWaiterConfirmationPhrases(country.language.code);

  if (country.isVietnamLegacy) {
    const vnCard = generateClientFallbackCard(rawConditions, personName);
    return {
      ...vnCard,
      severity,
      crossContamination,
      carriesEpiPen,
      hiddenTraps: getCountryHiddenTraps('VN', vnCard.conditions),
      englishBackup: buildEnglishBackupCard(
        vnCard.conditions,
        severity,
        crossContamination,
        carriesEpiPen,
        country.emergency.ambulance
      ),
      countryCode: country.code,
      languageCode: country.language.code,
      languageNameEs: country.language.nameEs,
      waiterQuestionLocal: waiterPhrases.questionLocal,
      waiterYesLocal: waiterPhrases.yesLocal,
      waiterNoLocal: waiterPhrases.noLocal,
      source: 'fallback',
    };
  }

  const cleanList =
    rawConditions.length > 0
      ? rawConditions.map((c) => cleanPresetLabelForCountry(cleanAllergenLabel(c), false))
      : ['Cacahuetes y frutos secos'];

  const englishBackup = buildEnglishBackupCard(
    cleanList,
    severity,
    crossContamination,
    carriesEpiPen,
    country.emergency.ambulance
  );

  const localLarge = `${country.language.greeting.toUpperCase()}!\n${englishBackup}`;

  return {
    id: 'card-' + Date.now(),
    title: `Aviso: ${cleanList.slice(0, 3).join(' + ')}`,
    personName: personName || 'Mi Ficha',
    conditions: cleanList,
    vietnameseLarge: localLarge,
    phonetic: `${country.language.greeting} — ${cleanList.slice(0, 3).join(', ')}.`,
    allowedFoods: [
      'Arroz blanco simple / Plain steamed rice',
      'Verduras al vapor sin salsas / Steamed vegetables without sauces',
      'Proteína a la plancha sin aderezos / Plain grilled protein',
    ],
    forbiddenIngredients: cleanList,
    hiddenTraps: getCountryHiddenTraps(country.code, cleanList),
    englishBackup,
    emergencyNote:
      severity === 'diet'
        ? `Gracias por ayudarme a comer según mi dieta en ${country.nameEs}.`
        : `En caso de reacción alérgica o dificultad respiratoria, llama a emergencias (${country.emergency.ambulance}) en ${country.nameEs}.${carriesEpiPen ? ' Llevo autoinyector de adrenalina (EpiPen).' : ''}`,
    severity,
    crossContamination,
    carriesEpiPen,
    countryCode: country.code,
    languageCode: country.language.code,
    languageNameEs: country.language.nameEs,
    waiterQuestionLocal: waiterPhrases.questionLocal,
    waiterYesLocal: waiterPhrases.yesLocal,
    waiterNoLocal: waiterPhrases.noLocal,
    source: 'fallback',
    createdAt: Date.now(),
  };
}

export const AllergyCardsSection: React.FC<AllergyCardsSectionProps> = ({
  isOnline,
  selectedCountry,
}) => {
  const country = selectedCountry || getCountryByCode('VN');
  const isVietnam = Boolean(country.isVietnamLegacy);

  const [savedCards, setSavedCards] = useState<AllergyCardData[]>(() => {
    return getSavedAllergyCards(country.code);
  });

  const [activeCardId, setActiveCardId] = useState<string>(() => {
    return savedCards[0]?.id || '';
  });

  const [currentCard, setCurrentCard] = useState<AllergyCardData | null>(() => {
    return savedCards[0] || null;
  });

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isGeneratingCard, setIsGeneratingCard] = useState<boolean>(false);
  const [generatingLabel, setGeneratingLabel] = useState<string>('');
  const [personName, setPersonName] = useState<string>(() => currentCard?.personName || 'Mi Ficha');
  const [selectedConditions, setSelectedConditions] = useState<string[]>(() => {
    return (currentCard?.conditions || ['Cacahuetes y frutos secos']).map(cleanAllergenLabel);
  });
  const [severity, setSeverity] = useState<AllergySeverity>(() => currentCard?.severity || 'severe');
  const [crossContamination, setCrossContamination] = useState<boolean>(
    () => currentCard?.crossContamination ?? true
  );
  const [carriesEpiPen, setCarriesEpiPen] = useState<boolean>(
    () => Boolean(currentCard?.carriesEpiPen)
  );

  // Dynamic list of custom restrictions added by user
  const [customPresets, setCustomPresets] = useState<PresetRestriction[]>([]);
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>('todos');
  const [presetSearch, setPresetSearch] = useState<string>('');
  const [customInput, setCustomInput] = useState<string>('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [showBilingualOnCard, setShowBilingualOnCard] = useState<boolean>(false);
  const [isFullscreenMode, setIsFullscreenMode] = useState<boolean>(false);
  const [fullscreenZoom, setFullscreenZoom] = useState<0 | 1 | 2>(1);
  const [fullscreenShowEnglish, setFullscreenShowEnglish] = useState<boolean>(false);
  const [waiterConfirmation, setWaiterConfirmation] = useState<'yes' | 'no' | null>(null);
  const [deleteConfirmCardId, setDeleteConfirmCardId] = useState<string | null>(null);
  useScrollLock(isFullscreenMode || Boolean(deleteConfirmCardId));

  // Audio speech synthesis state
  const [speakingState, setSpeakingState] = useState<{ isSpeaking: boolean; speakingId: string | null }>({
    isSpeaking: false,
    speakingId: null,
  });

  React.useEffect(() => {
    const unsub = subscribeSpeechState((state) => {
      setSpeakingState({
        isSpeaking: state.isSpeaking,
        speakingId: state.speakingId,
      });
    });
    return unsub;
  }, []);

  // Reload cards (including universal profiles carried over from previous countries)
  React.useEffect(() => {
    const nextSaved = getSavedAllergyCards(country.code);
    setSavedCards(nextSaved);
    const first = nextSaved[0] || null;
    setActiveCardId(first?.id || '');
    setCurrentCard(first);
    setPersonName(first?.personName || 'Mi Ficha');
    setSelectedConditions((first?.conditions || ['Cacahuetes y frutos secos']).map(cleanAllergenLabel));
    setSeverity(first?.severity || 'severe');
    setCrossContamination(first?.crossContamination ?? true);
    setCarriesEpiPen(Boolean(first?.carriesEpiPen));
    setIsEditing(false);
    setCustomError(null);
    setWaiterConfirmation(null);
  }, [country.code]);

  const showNotice = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 3500);
  };

  // Core helper: request localized card from /api/allergy-card and unwrap safely
  const fetchLocalizedAllergyCard = async (
    conditions: string[],
    profileName: string,
    opts: {
      severity: AllergySeverity;
      crossContamination: boolean;
      carriesEpiPen: boolean;
      existingId?: string;
    }
  ): Promise<AllergyCardData> => {
    let baseCard = generateCountryFallbackCard(conditions, country, profileName, opts);
    if (opts.existingId) baseCard.id = opts.existingId;

    if (isOnline && (!isVietnam || opts.severity !== 'severe' || opts.carriesEpiPen)) {
      try {
        const resp = await fetch('/api/allergy-card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conditions,
            personName: profileName,
            countryName: country.nameEs,
            targetLanguageName: country.language.nameEs,
            targetLangCode: country.language.code,
            emergencyAmbulance: country.emergency.ambulance,
            severity: opts.severity,
            crossContamination: opts.crossContamination,
            carriesEpiPen: opts.carriesEpiPen,
          }),
        });
        if (resp.ok) {
          const raw = await resp.json();
          const parsed = unwrapAllergyApiResponse(raw);
          if (parsed && parsed.vietnameseLarge) {
            baseCard = {
              ...baseCard,
              title: parsed.title || baseCard.title,
              vietnameseLarge: parsed.vietnameseLarge,
              phonetic: parsed.phonetic || baseCard.phonetic,
              allowedFoods:
                parsed.allowedFoods && parsed.allowedFoods.length > 0
                  ? parsed.allowedFoods
                  : baseCard.allowedFoods,
              forbiddenIngredients:
                parsed.forbiddenIngredients && parsed.forbiddenIngredients.length > 0
                  ? parsed.forbiddenIngredients
                  : baseCard.forbiddenIngredients,
              hiddenTraps:
                parsed.hiddenTraps && parsed.hiddenTraps.length > 0
                  ? parsed.hiddenTraps
                  : baseCard.hiddenTraps,
              emergencyNote: parsed.emergencyNote || baseCard.emergencyNote,
              waiterQuestionLocal: parsed.waiterQuestionLocal || baseCard.waiterQuestionLocal,
              waiterYesLocal: parsed.waiterYesLocal || baseCard.waiterYesLocal,
              waiterNoLocal: parsed.waiterNoLocal || baseCard.waiterNoLocal,
              source: raw?.source === 'gemini_ai' ? 'gemini_ai' : 'translated',
            };
          }
        }
      } catch (err) {
        console.warn('Allergy card translation fallback used:', err);
      }
    }

    return {
      ...baseCard,
      id: opts.existingId || baseCard.id,
      title: `Aviso: ${conditions.slice(0, 2).join(' + ')}`,
      personName: profileName,
      conditions,
      severity: opts.severity,
      crossContamination: opts.crossContamination,
      carriesEpiPen: opts.carriesEpiPen,
      countryCode: country.code,
      languageCode: country.language.code,
      languageNameEs: country.language.nameEs,
      createdAt: Date.now(),
    };
  };

  // Sync active card
  const handleSelectCard = (card: AllergyCardData) => {
    setActiveCardId(card.id);
    setCurrentCard(card);
    setSelectedConditions((card.conditions || []).map(cleanAllergenLabel));
    setPersonName(card.personName || card.title);
    setSeverity(card.severity || 'severe');
    setCrossContamination(card.crossContamination ?? true);
    setCarriesEpiPen(Boolean(card.carriesEpiPen));
    setIsEditing(false);
    setWaiterConfirmation(null);
  };

  // Start creating new card
  const handleStartNewCard = () => {
    setActiveCardId('new');
    setSelectedConditions([]);
    const defaultName = savedCards.length === 0 ? 'Mi Ficha' : `Ficha ${savedCards.length + 1}`;
    setPersonName(defaultName);
    setSeverity('severe');
    setCrossContamination(true);
    setCarriesEpiPen(false);
    setPresetSearch('');
    const draft = generateCountryFallbackCard([], country, defaultName, {
      severity: 'severe',
      crossContamination: true,
      carriesEpiPen: false,
    });
    setCurrentCard(draft);
    setIsEditing(true);
    setSelectedCategoryTab('todos');
    setCustomError(null);
  };

  // 1-tap quick template creation right from empty state
  const handleCreateFromTemplate = async (tpl: QuickAllergyTemplate) => {
    setIsGeneratingCard(true);
    setGeneratingLabel(`Creando «${tpl.personName}» en ${country.language.nameEs}...`);
    try {
      const cleanedConds = tpl.conditions.map((c) => cleanPresetLabelForCountry(c, isVietnam));
      const newCard = await fetchLocalizedAllergyCard(cleanedConds, tpl.personName, {
        severity: tpl.severity,
        crossContamination: tpl.crossContamination,
        carriesEpiPen: tpl.carriesEpiPen,
      });
      const updated = saveSingleAllergyCard(newCard, country.code);
      setSavedCards(updated);
      handleSelectCard(newCard);
      showNotice(`Ficha «${newCard.personName}» lista en ${country.language.nameEs.toLowerCase()}.`);
    } finally {
      setIsGeneratingCard(false);
      setGeneratingLabel('');
    }
  };

  // Adapt an existing card from another country into the currently selected country's language
  const handleAdaptCurrentCardToCountry = async () => {
    if (!currentCard) return;
    setIsGeneratingCard(true);
    setGeneratingLabel(`Traduciendo a ${country.language.nameEs}...`);
    try {
      const adapted = await fetchLocalizedAllergyCard(
        currentCard.conditions || [],
        currentCard.personName || 'Mi Ficha',
        {
          severity: currentCard.severity || 'severe',
          crossContamination: currentCard.crossContamination ?? true,
          carriesEpiPen: Boolean(currentCard.carriesEpiPen),
          existingId: currentCard.id,
        }
      );
      const updated = saveSingleAllergyCard(adapted, country.code);
      setSavedCards(updated);
      handleSelectCard(adapted);
      showNotice(`Ficha adaptada a ${country.language.nameEs.toLowerCase()} para ${country.nameEs}.`);
    } finally {
      setIsGeneratingCard(false);
      setGeneratingLabel('');
    }
  };

  // Start editing current card
  const handleStartEditCurrentCard = () => {
    if (!currentCard) return;
    setPersonName(currentCard.personName || currentCard.title);
    setSelectedConditions((currentCard.conditions || []).map(cleanAllergenLabel));
    setSeverity(currentCard.severity || 'severe');
    setCrossContamination(currentCard.crossContamination ?? true);
    setCarriesEpiPen(Boolean(currentCard.carriesEpiPen));
    setPresetSearch('');
    setIsEditing(true);
    setCustomError(null);
  };

  // Toggle condition chip
  const handleToggleCondition = (rawCondition: string) => {
    const clean = cleanPresetLabelForCountry(cleanAllergenLabel(rawCondition), isVietnam);
    const next = selectedConditions.includes(clean)
      ? selectedConditions.filter((c) => c !== clean)
      : [...selectedConditions, clean];

    setSelectedConditions(next);
    if (next.length > 0) {
      const updated = generateCountryFallbackCard(next, country, personName, {
        severity,
        crossContamination,
        carriesEpiPen,
      });
      if (currentCard && activeCardId !== 'new') updated.id = currentCard.id;
      setCurrentCard(updated);
    }
  };

  // Add validated custom ingredient
  const handleAddCustom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setCustomError(null);

    const rawInput = customInput.trim();
    if (!rawInput) return;

    const localResult = validateIngredientLocally(rawInput);
    if (localResult.isDefinitelyInvalid) {
      setCustomError(localResult.error || 'Por favor introduce un nombre de alimento o ingrediente real.');
      return;
    }

    let finalName = localResult.cleanName;
    let translationVi = localResult.matchedTranslation?.vi || '';
    let forbiddenVi = localResult.matchedTranslation?.viForbidden ? [localResult.matchedTranslation.viForbidden] : [];
    let emoji = localResult.matchedTranslation?.emoji || '🍽️';

    if (!localResult.isDefinitelyFood && isOnline) {
      setIsValidating(true);
      try {
        const res = await fetch('/api/validate-ingredient', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ingredient: rawInput,
            countryName: country.nameEs,
            targetLanguageName: country.language.nameEs,
          }),
        });
        const data = await res.json();
        if (data && data.valid === false) {
          setCustomError(data.error || `"${rawInput}" no parece ser un ingrediente o alimento real.`);
          setIsValidating(false);
          return;
        } else if (data && data.valid === true) {
          finalName = data.canonicalEs || finalName;
          translationVi = data.translationVi || translationVi;
          forbiddenVi = data.forbiddenVi || forbiddenVi;
          emoji = data.emoji || emoji;
        }
      } catch (err) {
        console.warn('Network ingredient validation error, proceeding with normalized text:', err);
      } finally {
        setIsValidating(false);
      }
    }

    if (!translationVi) {
      const fallbackTrans = findVietnameseTranslation(finalName);
      translationVi = isVietnam ? fallbackTrans.viTitle : finalName;
      forbiddenVi = isVietnam ? [fallbackTrans.viForbidden] : [finalName];
      emoji = fallbackTrans.emoji;
    }

    const displayFinalName = cleanPresetLabelForCountry(finalName, isVietnam);

    if (!selectedConditions.includes(displayFinalName)) {
      const next = [...selectedConditions, displayFinalName];
      setSelectedConditions(next);
      const updated = generateCountryFallbackCard(next, country, personName, {
        severity,
        crossContamination,
        carriesEpiPen,
      });
      if (currentCard && activeCardId !== 'new') updated.id = currentCard.id;
      setCurrentCard(updated);
    }

    const existsInBase = BASE_PRESET_RESTRICTIONS.some(
      (p) => p.labelEs.toLowerCase() === finalName.toLowerCase()
    );
    const existsInCustom = customPresets.some(
      (p) => p.labelEs.toLowerCase() === finalName.toLowerCase()
    );

    if (!existsInBase && !existsInCustom) {
      const newCustomItem: PresetRestriction = {
        id: 'custom-' + Date.now(),
        emoji,
        labelEs: finalName,
        labelVi: translationVi,
        forbiddenVi: forbiddenVi.length > 0 ? forbiddenVi : [translationVi],
        forbiddenEs: [finalName],
        category: 'frecuentes',
      };
      setCustomPresets((prev) => [newCustomItem, ...prev]);
    }

    setCustomInput('');
    setCustomError(null);
  };

  const handleRemoveCondition = (cond: string) => {
    const next = selectedConditions.filter((c) => c !== cond);
    setSelectedConditions(next);
    if (next.length > 0) {
      const updated = generateCountryFallbackCard(next, country, personName, {
        severity,
        crossContamination,
        carriesEpiPen,
      });
      if (currentCard && activeCardId !== 'new') updated.id = currentCard.id;
      setCurrentCard(updated);
    }
  };

  // Save current card (generates authentic localized translation when online)
  const handleSaveCard = async () => {
    if (selectedConditions.length === 0) {
      setCustomError('Selecciona al menos un alérgeno o restricción alimentaria.');
      return;
    }

    const existingId =
      activeCardId !== 'new' && currentCard && !currentCard.id.startsWith('draft')
        ? currentCard.id
        : 'card-' + Date.now();
    const finalName = personName.trim() || currentCard?.personName || 'Mi Ficha';

    setIsGeneratingCard(true);
    setGeneratingLabel(`Generando ficha en ${country.language.nameEs}...`);
    try {
      const cardToSave = await fetchLocalizedAllergyCard(selectedConditions, finalName, {
        severity,
        crossContamination,
        carriesEpiPen,
        existingId,
      });
      const updatedList = saveSingleAllergyCard(cardToSave, country.code);
      setSavedCards(updatedList);
      setActiveCardId(cardToSave.id);
      setCurrentCard(cardToSave);
      setIsEditing(false);
      showNotice(`Ficha «${cardToSave.personName}» guardada en ${country.language.nameEs.toLowerCase()}.`);
    } finally {
      setIsGeneratingCard(false);
      setGeneratingLabel('');
    }
  };

  // Confirm delete card
  const handleConfirmDelete = (cardId: string) => {
    const targetIdx = savedCards.findIndex((c) => c.id === cardId);
    const updated = deleteSavedAllergyCard(cardId, country.code);
    setSavedCards(updated);
    setDeleteConfirmCardId(null);

    if (updated.length > 0) {
      const nextIdx = targetIdx < updated.length ? targetIdx : updated.length - 1;
      const nextCard = updated[nextIdx] || updated[0];
      handleSelectCard(nextCard);
    } else {
      saveAllergyCards([], country.code);
      setActiveCardId('');
      setCurrentCard(null);
      setIsEditing(false);
    }

    showNotice('Ficha eliminada.');
  };

  // Explicit reset to sample cards
  const handleResetDefaults = async () => {
    if (isVietnam) {
      const enriched = DEFAULT_ALLERGY_CARDS.map((c) => ({
        ...c,
        severity: (c.id.includes('vegetarian') ? 'diet' : 'severe') as AllergySeverity,
        crossContamination: !c.id.includes('vegetarian'),
        countryCode: 'VN',
        languageCode: 'vi',
        languageNameEs: 'Vietnamita',
        hiddenTraps: getCountryHiddenTraps('VN', c.conditions),
      }));
      saveAllergyCards(enriched, country.code);
      setSavedCards(enriched);
      handleSelectCard(enriched[0]);
      showNotice('Fichas de ejemplo cargadas.');
      return;
    }

    setIsGeneratingCard(true);
    setGeneratingLabel(`Preparando ejemplos en ${country.language.nameEs}...`);
    try {
      const sampleSpecs = QUICK_ALLERGY_TEMPLATES.slice(0, 2);
      const builtCards: AllergyCardData[] = [];
      for (let i = 0; i < sampleSpecs.length; i++) {
        const spec = sampleSpecs[i];
        const card = await fetchLocalizedAllergyCard(spec.conditions, spec.personName, {
          severity: spec.severity,
          crossContamination: spec.crossContamination,
          carriesEpiPen: spec.carriesEpiPen,
          existingId: `card-${country.code.toLowerCase()}-sample-${i + 1}`,
        });
        builtCards.push(card);
      }
      saveAllergyCards(builtCards, country.code);
      setSavedCards(builtCards);
      handleSelectCard(builtCards[0]);
      showNotice(`Fichas de ejemplo listas en ${country.language.nameEs.toLowerCase()}.`);
    } finally {
      setIsGeneratingCard(false);
      setGeneratingLabel('');
    }
  };

  const handleCopyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPng = () => {
    if (!currentCard) return;
    const dataUrl = renderAllergyCardToPngDataUrl(currentCard, country);
    if (!dataUrl) return;
    const link = document.createElement('a');
    const safeName = (currentCard.personName || 'alergia')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-');
    link.download = `ficha-alergia-${country.code.toLowerCase()}-${safeName}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotice('Imagen guardada para llevar en tu galería sin conexión.');
  };

  const handleToggleAudio = (text: string) => {
    const audioId = `allergy-${currentCard?.id || 'main'}`;
    if (speakingState.isSpeaking && speakingState.speakingId === audioId) {
      stopAllSpeech();
      return;
    }
    speakLocalLanguage(text, country.language.bcp47, audioId);
  };

  // Combined list of base presets + dynamically added custom items
  const allAvailablePresets = useMemo(() => {
    return [...customPresets, ...BASE_PRESET_RESTRICTIONS];
  }, [customPresets]);

  const labelTransform = React.useCallback(
    (label: string) => cleanPresetLabelForCountry(label, isVietnam),
    [isVietnam]
  );

  const filteredPresets = useMemo(() => {
    return filterAllergenPresets(allAvailablePresets, presetSearch, selectedCategoryTab, labelTransform);
  }, [allAvailablePresets, presetSearch, selectedCategoryTab, labelTransform]);

  const CATEGORY_TABS = [
    { id: 'todos', label: 'Todos' },
    { id: 'frecuentes', label: 'Frecuentes' },
    { id: 'frutos_secos', label: 'Frutos secos' },
    { id: 'marisco_pescado', label: 'Marisco y pescado' },
    { id: 'granos_gluten', label: 'Gluten y granos' },
    { id: 'lacteos_huevos', label: 'Lácteos y huevos' },
    { id: 'frutas_verduras', label: 'Frutas y verduras' },
    { id: 'especias_hierbas', label: 'Especias y MSG' },
    { id: 'carnes', label: 'Carnes' },
    { id: 'dietas', label: 'Dietas' },
  ];

  const activeSeverityMeta = getSeverityMeta(currentCard?.severity);
  const cardMatchesCountry = currentCard ? isCardTranslatedForCountry(currentCard, country) : true;
  const activeHiddenTraps = useMemo(() => {
    if (!currentCard) return [];
    if (cardMatchesCountry && currentCard.hiddenTraps && currentCard.hiddenTraps.length > 0) {
      return currentCard.hiddenTraps;
    }
    return getCountryHiddenTraps(country.code, currentCard.conditions || []);
  }, [currentCard, cardMatchesCountry, country.code]);

  const waiterPhrases = useMemo(() => {
    const base = getWaiterConfirmationPhrases(country.language.code);
    if (currentCard && cardMatchesCountry) {
      return {
        questionLocal: currentCard.waiterQuestionLocal || base.questionLocal,
        questionEs: base.questionEs,
        yesLocal: currentCard.waiterYesLocal || base.yesLocal,
        noLocal: currentCard.waiterNoLocal || base.noLocal,
      };
    }
    return base;
  }, [country.language.code, currentCard, cardMatchesCountry]);

  const englishBackupText = useMemo(() => {
    if (!currentCard) return '';
    return (
      currentCard.englishBackup ||
      buildEnglishBackupCard(
        currentCard.conditions || [],
        currentCard.severity || 'severe',
        currentCard.crossContamination ?? true,
        Boolean(currentCard.carriesEpiPen),
        country.emergency.ambulance
      )
    );
  }, [currentCard, country.emergency.ambulance]);

  const fullscreenFontClass =
    fullscreenZoom === 0
      ? 'text-lg sm:text-2xl leading-relaxed'
      : fullscreenZoom === 2
      ? 'text-2xl sm:text-4xl leading-snug'
      : 'text-xl sm:text-3xl leading-snug';

  return (
    <div className="space-y-5 w-full min-w-0">
      {/* 1. Saved Traveler Profiles Switcher & New Card Action */}
      {savedCards.length > 0 && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar touch-pan-x flex-1 min-w-0">
            {savedCards.map((card) => {
              const isActive = activeCardId === card.id && !isEditing;
              const sev = getSeverityMeta(card.severity);
              return (
                <button
                  type="button"
                  key={card.id}
                  onClick={() => handleSelectCard(card)}
                  className={`min-h-[38px] flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#1A1A1E] hover:bg-[#F5F5F7] dark:hover:bg-[#232329] text-[#18181B] dark:text-[#F4F4F5] border-[#ECECF0] dark:border-[#2B2B33]'
                  }`}
                >
                  <span>{getAllergenEmoji((card.conditions || [])[0] || '')}</span>
                  <span>{card.personName || card.title}</span>
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      isActive
                        ? 'text-white/75 dark:text-[#111113]/70'
                        : sev.toneClass
                    }`}
                  >
                    · {card.conditions?.length || 1}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={isGeneratingCard}
              className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] underline underline-offset-2 cursor-pointer shrink-0 disabled:opacity-50"
            >
              Cargar ejemplos
            </button>
            {!isEditing && (
              <button
                type="button"
                onClick={handleStartNewCard}
                className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#E5484D] hover:bg-[#D1383D] active:scale-95 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Nueva ficha</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {saveToast && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-xs font-semibold animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{saveToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveToast(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 p-1 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Cross-Country Portability Banner */}
      {currentCard && !isEditing && !cardMatchesCountry && (
        <div className="bg-[#FFFBEB] dark:bg-[#241B0B] border border-[#F3D590] dark:border-[#5C4415] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Languages className="w-5 h-5 text-[#B45309] dark:text-[#FCD34D] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-[#4E3810] dark:text-[#FDE68A]">
              <p className="font-semibold text-[#18181B] dark:text-[#FEF3C7]">
                Esta ficha está en {currentCard.languageNameEs || 'otro idioma'} y ahora viajas a {country.nameEs}.
              </p>
              <p className="mt-0.5 opacity-90">
                Puedes adaptarla con un toque a {country.language.nameEs.toLowerCase()} manteniendo tus alérgenos, gravedad y avisos locales.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAdaptCurrentCardToCountry}
            disabled={isGeneratingCard}
            className="min-h-[38px] px-4 py-2 rounded-full bg-[#18181B] dark:bg-[#FCD34D] hover:bg-[#E5484D] dark:hover:bg-[#FBBF24] text-white dark:text-[#111113] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-60"
          >
            {isGeneratingCard ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>
              {isGeneratingCard
                ? generatingLabel || `Traduciendo...`
                : `Traducir a ${country.language.nameEs}`}
            </span>
          </button>
        </div>
      )}

      {/* EMPTY STATE WITH 1-TAP QUICK-START TEMPLATES */}
      {savedCards.length === 0 && !isEditing && (
        <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-6 sm:p-8 border border-[#ECECF0] dark:border-[#2B2B33] shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-none space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0F0F4] dark:border-[#25252C] pb-5">
            <div className="space-y-1 max-w-xl">
              <h4 className="font-display font-bold text-lg sm:text-xl text-[#18181B] dark:text-[#F4F4F5]">
                Crea tu ficha médica para {country.nameEs}
              </h4>
              <p className="text-xs sm:text-sm text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                Elige una plantilla rápida en {country.language.nameEs.toLowerCase()} o configura tus alérgenos exactos, nivel de gravedad y aviso de contaminación cruzada.
              </p>
            </div>

            <button
              type="button"
              onClick={handleStartNewCard}
              disabled={isGeneratingCard}
              className="min-h-[42px] px-5 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] active:scale-95 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>Crear ficha personalizada</span>
            </button>
          </div>

          {isGeneratingCard && (
            <div className="p-4 rounded-xl bg-[#F5F5F7] dark:bg-[#232329] border border-[#ECECF0] dark:border-[#2B2B33] flex items-center gap-3 text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              <Loader2 className="w-4 h-4 animate-spin text-[#E5484D] dark:text-[#F06469] shrink-0" />
              <span>{generatingLabel || `Generando ficha en ${country.language.nameEs}...`}</span>
            </div>
          )}

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
              Inicio rápido en 1 toque ({country.flag} {country.language.nameEs})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {QUICK_ALLERGY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={isGeneratingCard}
                  onClick={() => handleCreateFromTemplate(tpl)}
                  className="text-left p-4 rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFB] dark:bg-[#202026] hover:border-[#E5484D]/60 hover:bg-white dark:hover:bg-[#26262E] transition-colors cursor-pointer flex items-start gap-3 disabled:opacity-50"
                >
                  <span className="text-2xl shrink-0 leading-none mt-0.5">{tpl.emoji}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5] leading-snug">
                      {tpl.label}
                    </div>
                    <div className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-1">
                      {tpl.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. MAIN RESTAURANT CARD VIEW */}
      {currentCard && !isEditing && (
        <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-5 sm:p-6 border border-[#ECECF0] dark:border-[#2B2B33] shadow-[0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-none space-y-5">
          {/* Card Top Header + Action Bar */}
          <div className="flex flex-col gap-3.5 border-b border-[#F0F0F4] dark:border-[#25252C] pb-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs">
                <span className={`font-bold ${activeSeverityMeta.toneClass}`}>
                  {activeSeverityMeta.shortLabel}
                </span>
                <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {currentCard.personName || 'Mi Ficha'}
                </span>
                {currentCard.crossContamination && (
                  <>
                    <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                    <span className="text-[#63636B] dark:text-[#A1A1AA]">Sin contaminación cruzada</span>
                  </>
                )}
                {currentCard.carriesEpiPen && (
                  <>
                    <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                    <span className="font-semibold text-[#E5484D] dark:text-[#F06469]">Lleva EpiPen</span>
                  </>
                )}
              </div>

              <h3 className="text-lg sm:text-xl font-display font-bold text-[#18181B] dark:text-[#F4F4F5]">
                {currentCard.title || 'Aviso de Alergia Alimentaria'}
              </h3>

              {/* Visual Allergen Pictogram Summary */}
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 pt-1 text-xs text-[#63636B] dark:text-[#A1A1AA]">
                {(currentCard.conditions || []).map((cond) => (
                  <span key={cond} className="inline-flex items-center gap-1 font-medium text-[#18181B] dark:text-[#F4F4F5]">
                    <span>{getAllergenEmoji(cond)}</span>
                    <span>{cond}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Quick Actions Bar */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={() => {
                  setWaiterConfirmation(null);
                  setIsFullscreenMode(true);
                }}
                className="min-h-[40px] flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113] hover:bg-[#E5484D] dark:hover:bg-[#E5484D] dark:hover:text-white active:scale-95 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Modo camarero</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleAudio(currentCard.vietnameseLarge)}
                className={`min-h-[40px] flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full border transition-colors cursor-pointer active:scale-95 whitespace-nowrap ${
                  speakingState.isSpeaking && speakingState.speakingId === `allergy-${currentCard.id}`
                    ? 'bg-[#E5484D] text-white border-[#E5484D]'
                    : 'bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#3A1A1E] text-[#E5484D] dark:text-[#F06469] border-[#FECDD3] dark:border-[#542228]'
                }`}
                title={`Escuchar en ${country.language.nameEs.toLowerCase()}`}
              >
                <AudioWaveIndicator
                  isPlaying={speakingState.isSpeaking && speakingState.speakingId === `allergy-${currentCard.id}`}
                  size="sm"
                  colorClass={
                    speakingState.isSpeaking && speakingState.speakingId === `allergy-${currentCard.id}`
                      ? 'text-white'
                      : 'text-[#E5484D] dark:text-[#F06469]'
                  }
                />
                <span>
                  {speakingState.isSpeaking && speakingState.speakingId === `allergy-${currentCard.id}`
                    ? 'Hablando...'
                    : 'Escuchar'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="min-h-[40px] flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] transition-colors cursor-pointer whitespace-nowrap"
                title="Descargar imagen PNG para llevar en tu galería sin conexión"
              >
                <Download className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                <span>Guardar PNG</span>
              </button>

              <button
                type="button"
                onClick={handleStartEditCurrentCard}
                className="min-h-[40px] flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#63636B] dark:text-[#A1A1AA]" />
                <span>Editar</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleCopyText(`${currentCard.vietnameseLarge}\n\n${currentCard.emergencyNote || ''}`)
                }
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] transition-colors cursor-pointer"
                title="Copiar texto"
                aria-label="Copiar texto"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4 text-[#63636B] dark:text-[#A1A1AA]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setDeleteConfirmCardId(currentCard.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#71717A] hover:text-[#E5484D] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] transition-colors cursor-pointer"
                title="Eliminar ficha"
                aria-label="Eliminar ficha"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Section A: Local Language Card for Kitchen & Waiter */}
          <div
            className={`${activeSeverityMeta.bannerBg} rounded-2xl p-5 sm:p-6 border ${activeSeverityMeta.borderAccent}/35 space-y-3.5`}
          >
            <div className="flex items-center justify-between gap-3 flex-wrap border-b border-black/10 dark:border-white/10 pb-3">
              <div className={`flex items-center gap-2 text-xs font-bold ${activeSeverityMeta.toneClass}`}>
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Para enseñar en el restaurante · {currentCard.languageNameEs || country.language.nameEs}
                </span>
              </div>

              {country.language.code !== 'en' && (
                <button
                  type="button"
                  onClick={() => setShowBilingualOnCard((v) => !v)}
                  className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] bg-white/80 dark:bg-black/25 hover:bg-white dark:hover:bg-black/40 border border-black/10 dark:border-white/15 px-3 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  {showBilingualOnCard ? 'Ocultar inglés' : '+ Mostrar respaldo en inglés'}
                </button>
              )}
            </div>

            <div className="text-base sm:text-lg font-bold text-[#18181B] dark:text-[#F4F4F5] leading-relaxed font-sans whitespace-pre-line">
              {currentCard.vietnameseLarge}
            </div>

            {showBilingualOnCard && country.language.code !== 'en' && (
              <div className="pt-3.5 border-t border-black/10 dark:border-white/10 space-y-1.5">
                <div className="text-xs font-semibold text-[#63636B] dark:text-[#A1A1AA]">
                  Respaldo en inglés (English backup)
                </div>
                <div className="text-xs sm:text-sm text-[#18181B] dark:text-[#E4E4E7] leading-relaxed whitespace-pre-line">
                  {englishBackupText}
                </div>
              </div>
            )}
          </div>

          {/* Section B: Hidden Local Culinary Traps */}
          {activeHiddenTraps.length > 0 && (
            <div className="bg-[#FFFBEB] dark:bg-[#231B0C] rounded-2xl p-4 sm:p-5 border border-[#F3D590] dark:border-[#5C4415] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#92400E] dark:text-[#FCD34D]">
                <Flame className="w-4 h-4 shrink-0" />
                <span>Ojo en {country.nameEs}: dónde suelen esconderse estos ingredientes</span>
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-[#4E3810] dark:text-[#FDE68A] leading-relaxed list-disc pl-5">
                {activeHiddenTraps.map((trap) => (
                  <li key={trap}>{trap}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Section C: Phonetic Guide + Spanish Meaning */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#F5F5F7] dark:bg-[#232329] rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                <BookOpen className="w-4 h-4 text-[#E5484D] dark:text-[#F06469]" />
                <span>Resumen en español</span>
              </div>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                Indicas {currentCard.severity === 'diet' ? 'tu preferencia dietética' : currentCard.severity === 'intolerance' ? 'tu intolerancia médica' : 'una alergia alimentaria grave'} respecto a{' '}
                <strong className="text-[#18181B] dark:text-[#F4F4F5] font-semibold">
                  {currentCard.conditions?.join(', ')}
                </strong>
                {currentCard.crossContamination
                  ? ', pidiendo no reutilizar aceites ni utensilios y revisar salsas y caldos.'
                  : ', pidiendo excluirlos de ingredientes y salsas.'}
              </p>
            </div>

            {currentCard.phonetic && (
              <div className="bg-[#F5F5F7] dark:bg-[#232329] rounded-2xl p-4 space-y-1.5">
                <div className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
                  Cómo decirlo en voz alta
                </div>
                <p className="text-[#18181B] dark:text-[#F4F4F5] text-xs sm:text-sm font-medium leading-relaxed">
                  «{currentCard.phonetic}»
                </p>
              </div>
            )}
          </div>

          {/* Section D: Forbidden Ingredients vs Safe Local Dishes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#FFF1F2]/75 dark:bg-[#241315] rounded-2xl p-4 border border-[#FECDD3] dark:border-[#542228] space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#9F1239] dark:text-[#FDA4AF]">
                <span>Ingredientes prohibidos ({currentCard.forbiddenIngredients?.length || 0})</span>
                <span className="font-medium opacity-80">
                  {currentCard.languageNameEs || country.language.nameEs}
                </span>
              </div>
              <ul className="space-y-1.5">
                {(currentCard.forbiddenIngredients || []).map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#18181B] dark:text-[#FDE8E8] bg-white/85 dark:bg-black/25 border border-[#FECDD3]/70 dark:border-[#542228] rounded-xl px-3 py-2"
                  >
                    <span className="shrink-0">{getAllergenEmoji(item)}</span>
                    <span className="break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-emerald-50/75 dark:bg-emerald-950/25 rounded-2xl p-4 border border-emerald-200 dark:border-emerald-900/60 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <span>Opciones habitualmente seguras</span>
                <span className="font-medium opacity-80">Consultar siempre</span>
              </div>
              <ul className="space-y-1.5">
                {(currentCard.allowedFoods && currentCard.allowedFoods.length > 0
                  ? currentCard.allowedFoods
                  : ['Arroz blanco simple', 'Verduras al vapor sin salsas', 'Pescado o carne a la plancha sin aderezos']
                ).map((food) => (
                  <li
                    key={food}
                    className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#18181B] dark:text-emerald-100 bg-white/85 dark:bg-black/25 border border-emerald-200/70 dark:border-emerald-900/60 rounded-xl px-3 py-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="break-words">{food}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Section E: Emergency Medical Footer with Tap-to-Call */}
          <div className="bg-[#F5F5F7] dark:bg-[#232329] p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <HeartPulse className="w-5 h-5 text-[#E5484D] dark:text-[#F06469] shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-[#18181B] dark:text-[#F4F4F5] space-y-0.5">
                <p className="font-semibold">{currentCard.emergencyNote}</p>
                <p className="text-[#63636B] dark:text-[#A1A1AA]">
                  Emergencias médicas en {country.nameEs}: {country.emergency.ambulance}
                </p>
              </div>
            </div>
            <a
              href={`tel:${country.emergency.ambulance}`}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Llamar {country.emergency.ambulance}</span>
            </a>
          </div>
        </div>
      )}

      {/* 4. CREATOR & EDITOR PANEL */}
      {isEditing && (
        <div className="bg-white dark:bg-[#1A1A1E] rounded-2xl p-5 sm:p-6 border border-[#ECECF0] dark:border-[#2B2B33] space-y-6">
          {/* Editor Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0F0F4] dark:border-[#25252C] pb-4">
            <div>
              <h4 className="font-display font-bold text-lg text-[#18181B] dark:text-[#F4F4F5]">
                {activeCardId === 'new' ? 'Crear ficha médica' : `Editar ficha: ${personName}`}
              </h4>
              <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
                Se traducirá automáticamente a {country.language.nameEs.toLowerCase()} y viajará contigo si cambias de país.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="card-person-name"
                className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] whitespace-nowrap"
              >
                Nombre:
              </label>
              <input
                id="card-person-name"
                type="text"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="Ej. Ana, Niños, Mi ficha..."
                className="min-h-[40px] text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#E7E7EC] dark:border-[#2B2B33] bg-[#F5F5F7] dark:bg-[#232329] focus:bg-white dark:focus:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D] w-44"
              />
            </div>
          </div>

          {/* Step A: Severity & Safety Switches */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              1. Nivel de gravedad y protocolo en cocina
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SEVERITY_OPTIONS.map((opt) => {
                const active = severity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSeverity(opt.id);
                      if (opt.id === 'diet') {
                        setCarriesEpiPen(false);
                      }
                    }}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? `${opt.bannerBg} ${opt.borderAccent} ring-1 ring-current/15`
                        : 'bg-[#FAFAFB] dark:bg-[#202026] border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#D4D4DC]'
                    }`}
                  >
                    <div className={`text-xs font-bold ${active ? opt.toneClass : 'text-[#18181B] dark:text-[#F4F4F5]'}`}>
                      {opt.label}
                    </div>
                    <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] mt-1 leading-snug">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="min-h-[40px] inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[#ECECF0] dark:border-[#2B2B33] bg-[#FAFAFB] dark:bg-[#202026] text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={crossContamination}
                  onChange={(e) => setCrossContamination(e.target.checked)}
                  className="accent-[#E5484D] w-4 h-4 rounded"
                />
                <span>Evitar contaminación cruzada (aceite, plancha y utensilios)</span>
              </label>

              {severity === 'severe' && (
                <label className="min-h-[40px] inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[#FECDD3] dark:border-[#542228] bg-[#FFF1F2]/70 dark:bg-[#2A1619] text-xs font-medium text-[#9F1239] dark:text-[#FDA4AF] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={carriesEpiPen}
                    onChange={(e) => setCarriesEpiPen(e.target.checked)}
                    className="accent-[#E5484D] w-4 h-4 rounded"
                  />
                  <Syringe className="w-3.5 h-3.5 shrink-0" />
                  <span>Llevo autoinyector de adrenalina (EpiPen)</span>
                </label>
              )}
            </div>
          </div>

          {/* Step B: Selected Restrictions Tray */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              <span>2. Ingredientes o restricciones seleccionados ({selectedConditions.length})</span>
              {selectedConditions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedConditions([])}
                  className="text-[#63636B] dark:text-[#A1A1AA] hover:text-[#E5484D] text-xs font-medium cursor-pointer"
                >
                  Limpiar todos
                </button>
              )}
            </div>

            {selectedConditions.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#FECDD3] dark:border-[#542228] bg-[#FFF1F2]/40 dark:bg-[#2A1619]/40 text-center text-xs text-[#9F1239] dark:text-[#FDA4AF]">
                Marca uno o varios alérgenos en el catálogo inferior o escribe un ingrediente propio.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-[#FFF1F2] dark:bg-[#241315] border border-[#FECDD3] dark:border-[#542228]">
                {selectedConditions.map((cond) => (
                  <span
                    key={cond}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E5484D] text-white font-semibold text-xs"
                  >
                    <span>{getAllergenEmoji(cond)}</span>
                    <span>{cond}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCondition(cond)}
                      className="p-0.5 rounded-full hover:bg-white/20 transition-colors cursor-pointer text-white/85 hover:text-white ml-0.5"
                      title="Quitar alérgeno"
                      aria-label={`Quitar ${cond}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Step C: Searchable Allergen Catalog */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={presetSearch}
                onChange={(e) => setPresetSearch(e.target.value)}
                placeholder="Buscar alérgeno (ej. cacahuete, sésamo, apio, soja, huevo, vegano...)"
                className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-full border border-[#E7E7EC] dark:border-[#2B2B33] bg-[#F5F5F7] dark:bg-[#232329] focus:bg-white dark:focus:bg-[#1A1A1E] text-xs sm:text-sm text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#E5484D]"
              />
              {presetSearch && (
                <button
                  type="button"
                  onClick={() => setPresetSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!presetSearch && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs touch-pan-x">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedCategoryTab(tab.id)}
                    className={`min-h-[34px] px-3 py-1.5 rounded-full whitespace-nowrap font-semibold transition-colors cursor-pointer shrink-0 ${
                      selectedCategoryTab === tab.id
                        ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                        : 'bg-[#F5F5F7] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#63636B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto overscroll-contain pr-1">
              {filteredPresets.map((preset) => {
                const displayLabel = cleanPresetLabelForCountry(preset.labelEs, isVietnam);
                const isSelected = selectedConditions.includes(displayLabel);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleToggleCondition(displayLabel)}
                    className={`min-h-[52px] text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start gap-2.5 select-none ${
                      isSelected
                        ? 'bg-[#FFF1F2] dark:bg-[#2A1619] border-[#E5484D] text-[#9F1239] dark:text-[#FDA4AF]'
                        : 'bg-white dark:bg-[#202026] border-[#ECECF0] dark:border-[#2B2B33] hover:border-[#D4D4DC] hover:bg-[#FAFAFB] dark:hover:bg-[#26262E] text-[#18181B] dark:text-[#F4F4F5]'
                    }`}
                  >
                    <span className="text-lg shrink-0 mt-0.5">{preset.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="text-xs font-semibold leading-snug break-words">
                          {displayLabel}
                        </span>
                        {isSelected ? (
                          <CheckCircle2 className="w-4 h-4 text-[#E5484D] dark:text-[#F06469] shrink-0 mt-0.5" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-[#D4D4DC] dark:border-[#3A3A44] shrink-0 mt-0.5" />
                        )}
                      </div>
                      {isVietnam && (
                        <span className="text-[11px] text-[#63636B] dark:text-[#A1A1AA] block leading-tight break-words mt-0.5">
                          {preset.labelVi}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {filteredPresets.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-[#63636B] dark:text-[#A1A1AA]">
                  Sin coincidencias para «{presetSearch}». Puedes añadirlo justo abajo como ingrediente personalizado.
                </div>
              )}
            </div>
          </div>

          {/* Add Custom Ingredient Form */}
          <div className="pt-3 border-t border-[#F0F0F4] dark:border-[#25252C] space-y-2">
            <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] block">
              ¿No está en la lista? Añade cualquier otro ingrediente:
            </span>
            <form onSubmit={handleAddCustom} className="flex items-center gap-2">
              <input
                type="text"
                value={customInput}
                disabled={isValidating}
                onChange={(e) => {
                  setCustomInput(e.target.value);
                  if (customError) setCustomError(null);
                }}
                placeholder="Ej. sulfitos, altramuz, moluscos, melocotón..."
                className={`flex-1 min-h-[42px] text-xs sm:text-sm px-3.5 py-2 rounded-xl border bg-[#F5F5F7] dark:bg-[#232329] focus:bg-white dark:focus:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none disabled:opacity-60 ${
                  customError
                    ? 'border-[#E5484D]'
                    : 'border-[#E7E7EC] dark:border-[#2B2B33] focus:border-[#E5484D]'
                }`}
              />
              <button
                type="submit"
                disabled={!customInput.trim() || isValidating}
                className="min-h-[42px] px-4 py-2 rounded-full bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#E5484D] dark:hover:bg-[#E5484D] active:scale-95 disabled:opacity-40 text-white dark:text-[#111113] dark:hover:text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 whitespace-nowrap"
              >
                {isValidating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verificando...</span>
                  </>
                ) : (
                  <span>+ Añadir</span>
                )}
              </button>
            </form>

            {customError && (
              <p className="text-xs text-[#E5484D] dark:text-[#F06469] font-semibold flex items-center gap-1.5 pl-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{customError}</span>
              </p>
            )}
          </div>

          {/* Editor Action Buttons */}
          <div className="pt-4 border-t border-[#F0F0F4] dark:border-[#25252C] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setIsEditing(false);
                if (activeCardId === 'new') {
                  if (savedCards.length > 0) {
                    handleSelectCard(savedCards[0]);
                  } else {
                    setActiveCardId('');
                    setCurrentCard(null);
                  }
                }
              }}
              className="min-h-[42px] px-4 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] font-semibold text-xs transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={handleSaveCard}
              disabled={selectedConditions.length === 0 || isGeneratingCard}
              className="min-h-[42px] px-5 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] disabled:opacity-40 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1.5 active:scale-95 whitespace-nowrap"
            >
              {isGeneratingCard ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{generatingLabel || `Generando en ${country.language.nameEs}...`}</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Guardar ficha en {country.language.nameEs}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* 5. FULLSCREEN HIGH-CONTRAST INTERACTIVE WAITER MODE */}
      {isFullscreenMode &&
        currentCard &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] h-[100dvh] bg-black/90 backdrop-blur-md flex flex-col overflow-hidden animate-fade-in"
            style={{
              paddingTop: 'env(safe-area-inset-top, 0px)',
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            }}
          >
            {/* Fixed Top Toolbar */}
            <div className="px-4 sm:px-8 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 max-w-3xl w-full mx-auto">
              <div className="flex items-center gap-2 text-white font-semibold text-xs sm:text-sm min-w-0">
                <ShieldAlert className="w-5 h-5 text-[#F06469] shrink-0" />
                <span className="truncate">
                  {country.flag} {currentCard.languageNameEs || country.language.nameEs}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFullscreenZoom((z) => (z > 0 ? ((z - 1) as 0 | 1 | 2) : 0))}
                  disabled={fullscreenZoom === 0}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white text-xs font-bold cursor-pointer"
                  aria-label="Reducir tamaño de letra"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenZoom((z) => (z < 2 ? ((z + 1) as 0 | 1 | 2) : 2))}
                  disabled={fullscreenZoom === 2}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white text-xs font-bold cursor-pointer"
                  aria-label="Aumentar tamaño de letra"
                >
                  A+
                </button>

                {country.language.code !== 'en' && (
                  <button
                    type="button"
                    onClick={() => setFullscreenShowEnglish((v) => !v)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      fullscreenShowEnglish
                        ? 'bg-white text-[#18181B]'
                        : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    EN
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsFullscreenMode(false)}
                  className="min-h-[38px] flex items-center gap-1.5 px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>Cerrar</span>
                </button>
              </div>
            </div>

            {/* Scrollable High-Contrast Sheet */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5">
              <div className="max-w-3xl w-full mx-auto space-y-4">
                <div
                  className={`bg-white rounded-3xl p-5 sm:p-8 border-4 ${activeSeverityMeta.borderAccent} shadow-2xl text-[#18181B] space-y-5`}
                >
                  {/* Sheet Top Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#ECECF0] pb-4">
                    <div className="flex items-center gap-2 text-[#E5484D] font-bold text-xs sm:text-sm">
                      <AlertTriangle className="w-5 h-5 shrink-0" />
                      <span>
                        {currentCard.severity === 'diet'
                          ? 'PREFERENCIA DIETÉTICA · DIETARY REQUEST'
                          : 'AVISO MÉDICO · PLEASE READ BEFORE COOKING'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleAudio(currentCard.vietnameseLarge)}
                      className="min-h-[42px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 whitespace-nowrap"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>Escuchar ({currentCard.languageNameEs || country.language.nameEs})</span>
                    </button>
                  </div>

                  {/* Visual Pictogram Strip */}
                  <div className="flex items-center flex-wrap gap-2">
                    {(currentCard.conditions || []).map((cond) => (
                      <span
                        key={cond}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239] font-bold text-xs sm:text-sm"
                      >
                        <span className="text-base">{getAllergenEmoji(cond)}</span>
                        <span>{cond}</span>
                      </span>
                    ))}
                  </div>

                  {/* Large Local Warning Text */}
                  <div
                    className={`${fullscreenFontClass} font-bold text-[#18181B] font-sans whitespace-pre-line tracking-tight`}
                  >
                    {currentCard.vietnameseLarge}
                  </div>

                  {fullscreenShowEnglish && country.language.code !== 'en' && (
                    <div className="p-4 rounded-2xl bg-[#F5F5F7] border border-[#ECECF0] space-y-1.5">
                      <div className="text-xs font-bold text-[#63636B]">ENGLISH BACKUP</div>
                      <div className="text-sm sm:text-base font-semibold text-[#18181B] whitespace-pre-line leading-relaxed">
                        {englishBackupText}
                      </div>
                    </div>
                  )}

                  {/* Forbidden Items Box */}
                  {(currentCard.forbiddenIngredients || []).length > 0 && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#FFF1F2] border-2 border-[#FECDD3] space-y-2.5">
                      <span className="text-xs sm:text-sm font-bold text-[#9F1239] block">
                        ⛔ INGREDIENTES PROHIBIDOS / STRICTLY FORBIDDEN:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(currentCard.forbiddenIngredients || []).map((item) => (
                          <span
                            key={item}
                            className="bg-[#E5484D] text-white font-bold text-sm sm:text-base px-3.5 py-2 rounded-xl"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Interactive Waiter Yes/No Confirmation Pad */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-[#F5F5F7] border border-[#ECECF0] space-y-3">
                    <div className="space-y-0.5">
                      <div className="text-base sm:text-lg font-bold text-[#18181B]">
                        {waiterPhrases.questionLocal}
                      </div>
                      <div className="text-xs text-[#63636B]">
                        {waiterPhrases.questionEs} — Pide al camarero que toque una opción:
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setWaiterConfirmation('yes')}
                        className={`min-h-[58px] px-4 py-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer border-2 ${
                          waiterConfirmation === 'yes'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-lg'
                            : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                        }`}
                      >
                        <ThumbsUp className="w-5 h-5 shrink-0" />
                        <span className="text-center leading-tight">{waiterPhrases.yesLocal}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWaiterConfirmation('no')}
                        className={`min-h-[58px] px-4 py-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer border-2 ${
                          waiterConfirmation === 'no'
                            ? 'bg-[#E5484D] text-white border-[#E5484D] shadow-lg'
                            : 'bg-white text-[#E5484D] border-[#FECDD3] hover:bg-[#FFF1F2]'
                        }`}
                      >
                        <ThumbsDown className="w-5 h-5 shrink-0" />
                        <span className="text-center leading-tight">{waiterPhrases.noLocal}</span>
                      </button>
                    </div>

                    {waiterConfirmation && (
                      <div
                        className={`p-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
                          waiterConfirmation === 'yes'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-[#FFF1F2] text-[#E5484D] border border-[#FECDD3]'
                        }`}
                      >
                        <span>
                          {waiterConfirmation === 'yes'
                            ? '✓ El personal confirma que este plato es seguro.'
                            : '✕ El personal indica que este plato NO es seguro. Elige otra opción.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setWaiterConfirmation(null)}
                          className="underline text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Reiniciar
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Emergency Footer */}
                  <div className="text-xs sm:text-sm font-semibold text-[#9F1239] bg-[#FFF1F2] p-4 rounded-2xl border border-[#FECDD3] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Emergencias médicas ({country.nameEs}):{' '}
                      <strong className="text-[#E5484D]">{country.emergency.ambulance}</strong>
                      {currentCard.carriesEpiPen ? ' · Llevo EpiPen' : ''}
                    </span>
                    <span className="text-[#63636B] font-medium text-xs">{currentCard.personName}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 6. DELETE CONFIRMATION MODAL */}
      {deleteConfirmCardId &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-overlay"
            onClick={() => setDeleteConfirmCardId(null)}
          >
            <div
              className="bg-white dark:bg-[#1A1A1E] rounded-2xl max-w-sm w-full max-h-[88dvh] flex flex-col border border-[#ECECF0] dark:border-[#2B2B33] shadow-2xl overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3">
                <div className="flex items-center gap-3 text-[#E5484D] font-bold text-base">
                  <div className="w-10 h-10 rounded-full bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <span className="font-display text-[#18181B] dark:text-[#F4F4F5]">¿Eliminar ficha?</span>
                </div>
                <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] leading-relaxed">
                  Esta acción eliminará la ficha seleccionada de tus perfiles guardados.
                </p>
              </div>
              <div className="px-5 py-3.5 bg-[#FAFAFB] dark:bg-[#151519] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmCardId(null)}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(deleteConfirmCardId)}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Sí, eliminar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
