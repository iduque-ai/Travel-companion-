import { ContinentRegion, CountryProfile } from '../data/countries';

export type ShoppingCultureKind = 'bargain' | 'tipping' | 'tax_free' | 'fixed';

export interface ShoppingPreset {
  id: string;
  label: string;
  /** Negative for discount/bargain/tax-free (e.g. -10, -30), positive for tip/service (e.g. 18, 12.5) */
  deltaPct: number;
}

export interface ShoppingCultureProfile {
  kind: ShoppingCultureKind;
  bargainExpected: boolean;
  cultureSummary: string;
  title: string;
  collapsedSubtitle: string;
  culturalTip: string;
  inputLabel: string;
  presets: ShoppingPreset[];
  defaultPresetId: string;
  taxFreeMinLocal?: number;
  taxFreeMinLabel?: string;
}

export interface ShoppingCalculationResult {
  primaryLabel: string;
  primaryAmount: number;
  primaryHint: string;
  primaryActionLabel: string;
  bigScreenKicker: string;
  secondaryLabel: string;
  secondaryAmount: number;
  secondaryHint: string;
  secondaryActionLabel?: string;
  belowTaxFreeThreshold: boolean;
}

const SOUK_BARGAIN_CODES = new Set(['MA', 'EG', 'IN', 'TR', 'CN']);
const MARKET_BARGAIN_CODES = new Set(['VN', 'TH', 'ID', 'PH', 'MY', 'MX', 'PE', 'CO', 'AE']);
const TIPPING_CODES = new Set(['US', 'CA']);

interface TaxFreeCountrySpec {
  ratePct: number;
  minLocal?: number;
  minLabel?: string;
  tip: string;
  cultureSummary: string;
}

const TAX_FREE_SPECS: Record<string, TaxFreeCountrySpec> = {
  JP: {
    ratePct: 10,
    minLocal: 5000,
    minLabel: '5.000 ¥',
    cultureSummary: 'Precio fijo · Sin regateo ni propina',
    tip: 'En Japón los precios son siempre fijos y no se regatea ni se deja propina. Como turista puedes pedir Tax-Free (-10%) en compras desde 5.000 ¥ mostrando tu pasaporte.',
  },
  KR: {
    ratePct: 8,
    minLocal: 15000,
    minLabel: '15.000 ₩',
    cultureSummary: 'Precio fijo · Sin regateo ni propina',
    tip: 'En Corea del Sur los precios son fijos y no se deja propina. Puedes pedir devolución Tax-Free (~7–10%) en tiendas adheridas desde 15.000 ₩.',
  },
  SG: {
    ratePct: 9,
    minLocal: 100,
    minLabel: '100 S$',
    cultureSummary: 'Precio fijo · Sin regateo',
    tip: 'En Singapur los precios son fijos y el servicio suele incluirse en la cuenta. Como turista puedes solicitar reembolso del GST (-9%) desde 100 S$.',
  },
  TW: {
    ratePct: 5,
    minLocal: 2000,
    minLabel: '2.000 NT$',
    cultureSummary: 'Precio fijo · Sin regateo',
    tip: 'En Taiwán los precios son fijos en tiendas y mercados nocturnos. Los visitantes pueden pedir devolución de IVA (-5%) en compras desde 2.000 NT$.',
  },
  AU: {
    ratePct: 10,
    minLocal: 300,
    minLabel: '300 A$',
    cultureSummary: 'Precio fijo · Sin regateo',
    tip: 'En Australia los precios son fijos y la propina es opcional. Puedes solicitar reembolso del GST (-10%) en el aeropuerto en compras desde 300 A$.',
  },
  CH: {
    ratePct: 8,
    minLocal: 300,
    minLabel: '300 CHF',
    cultureSummary: 'Precio fijo · Sin regateo',
    tip: 'En Suiza no se regatea y el servicio viene incluido. Puedes pedir Tax-Free (~8%) en compras desde 300 CHF en una misma tienda.',
  },
  NO: {
    ratePct: 12,
    minLocal: 315,
    minLabel: '315 kr',
    cultureSummary: 'Precio fijo · Sin regateo',
    tip: 'En Noruega todos los precios son fijos. Como visitante fuera de Escandinavia puedes pedir Tax-Free en tiendas adheridas desde 315 kr.',
  },
  IS: {
    ratePct: 14,
    minLocal: 12000,
    minLabel: '12.000 kr',
    cultureSummary: 'Precio fijo · Sin regateo',
    tip: 'En Islandia los precios son siempre fijos y no se deja propina. Puedes pedir reembolso de IVA Tax-Free en compras desde 12.000 kr.',
  },
};

const SOUK_TIPS: Record<string, string> = {
  MA: 'En los zocos de Marruecos el regateo cordial es parte de la cultura; empieza con calma y sonriendo. En supermercados y tiendas etiquetadas el precio es fijo.',
  EG: 'En bazares y mercados de Egipto el precio inicial suele estar inflado para negociar. En comercios modernos con etiqueta el precio es fijo.',
  IN: 'En bazares y puestos callejeros de India es habitual negociar con buen humor. En tiendas con etiqueta MRP el precio máximo está fijado por ley.',
  TR: 'En el Gran Bazar y mercados turísticos de Turquía se negocia de forma amistosa. En cafeterías, restaurantes y cadenas el precio es fijo.',
  CN: 'En mercados tradicionales y de recuerdos en China suele haber margen para negociar. En centros comerciales y supermercados el precio es fijo.',
};

const MARKET_TIPS: Record<string, string> = {
  VN: 'En mercados y puestos callejeros de Vietnam es habitual regatear de forma amable. En restaurantes con carta, cafés y tiendas modernas el precio es fijo.',
  TH: 'En mercados nocturnos y puestos de Tailandia se negocia con una sonrisa. En centros comerciales, 7-Eleven y restaurantes el precio es fijo.',
  ID: 'En mercados artesanales de Indonesia (como Bali) el regateo tranquilo es costumbre. En tiendas con precio marcado y restaurantes no se negocia.',
  MX: 'En mercados de artesanía de México se puede pedir un descuento amable (sobre todo al llevar varias piezas). En restaurantes la propina habitual es del 10–15%.',
  PE: 'En mercados artesanales de Perú suele haber margen para un descuento cordial. En tiendas establecidas y restaurantes los precios son fijos.',
  AE: 'En los zocos tradicionales (oro, especias, telas) de Emiratos es habitual negociar. En centros comerciales y restaurantes los precios son fijos.',
};

function getFallbackKindByContinent(continent: ContinentRegion): ShoppingCultureKind {
  if (continent === 'África') return 'bargain';
  return 'fixed';
}

export function getShoppingCultureProfile(
  country: Pick<CountryProfile, 'code' | 'nameEs' | 'continent'> & {
    currency: Pick<CountryProfile['currency'], 'code' | 'symbol'>;
  }
): ShoppingCultureProfile {
  const code = country.code.toUpperCase();

  // 1. Intense souk / bazaar bargaining countries
  if (SOUK_BARGAIN_CODES.has(code)) {
    return {
      kind: 'bargain',
      bargainExpected: true,
      cultureSummary: 'Regateo habitual en zocos y bazares',
      title: 'Calculadora de regateo en mercados',
      collapsedSubtitle: `Regateo habitual en mercados de ${country.nameEs} · Calcula contraofertas en ${country.currency.code}`,
      culturalTip:
        SOUK_TIPS[code] ||
        `En los mercados y bazares de ${country.nameEs} el regateo cordial es habitual. En tiendas con precio etiquetado no se negocia.`,
      inputLabel: 'Precio inicial que te piden',
      presets: [
        { id: 'soft', label: 'Suave -25%', deltaPct: -25 },
        { id: 'standard', label: 'Estándar -40%', deltaPct: -40 },
        { id: 'souk', label: 'Zoco -55%', deltaPct: -55 },
      ],
      defaultPresetId: 'standard',
    };
  }

  // 2. Standard street-market bargaining countries
  if (MARKET_BARGAIN_CODES.has(code)) {
    return {
      kind: 'bargain',
      bargainExpected: true,
      cultureSummary: 'Regateo amable en mercados',
      title: 'Calculadora de regateo en mercados',
      collapsedSubtitle: `Regateo habitual en puestos y mercados de ${country.nameEs} · Contraofertas en ${country.currency.code}`,
      culturalTip:
        MARKET_TIPS[code] ||
        `En mercados locales y puestos de artesanía de ${country.nameEs} es habitual negociar con amabilidad. En tiendas y restaurantes el precio es fijo.`,
      inputLabel: 'Precio inicial que te piden',
      presets: [
        { id: 'soft', label: 'Suave -15%', deltaPct: -15 },
        { id: 'standard', label: 'Estándar -30%', deltaPct: -30 },
        { id: 'market', label: 'Mercado -45%', deltaPct: -45 },
      ],
      defaultPresetId: 'standard',
    };
  }

  // 3. Fixed-price + mandatory/expected tipping countries (US, CA)
  if (TIPPING_CODES.has(code)) {
    return {
      kind: 'tipping',
      bargainExpected: false,
      cultureSummary: 'Precio fijo · Propina habitual (15–20%)',
      title: 'Calculadora de propina y total',
      collapsedSubtitle: `En ${country.nameEs} no se regatea · Calcula propina (15–20%) y total en ${country.currency.code}`,
      culturalTip: `En ${country.nameEs} los precios son fijos y no se regatea. En restaurantes, bares y taxis es costumbre añadir entre un 15% y un 20% de propina (además de impuestos locales).`,
      inputLabel: 'Importe de la cuenta',
      presets: [
        { id: 'tip15', label: 'Correcto +15%', deltaPct: 15 },
        { id: 'tip18', label: 'Habitual +18%', deltaPct: 18 },
        { id: 'tip20', label: 'Excelente +20%', deltaPct: 20 },
      ],
      defaultPresetId: 'tip18',
    };
  }

  // 4. Fixed-price + tourist Tax-Free countries (JP, KR, SG, TW, AU, CH, NO, IS)
  const taxFree = TAX_FREE_SPECS[code];
  if (taxFree) {
    return {
      kind: 'tax_free',
      bargainExpected: false,
      cultureSummary: taxFree.cultureSummary,
      title: 'Calculadora Tax-Free y descuentos',
      collapsedSubtitle: `En ${country.nameEs} no se regatea · Calcula Tax-Free (-${taxFree.ratePct}%) o rebajas en ${country.currency.code}`,
      culturalTip: taxFree.tip,
      inputLabel: 'Precio de etiqueta',
      presets: [
        { id: 'taxfree', label: `Tax-Free -${taxFree.ratePct}%`, deltaPct: -taxFree.ratePct },
        { id: 'sale20', label: 'Rebaja -20%', deltaPct: -20 },
        { id: 'outlet30', label: 'Outlet -30%', deltaPct: -30 },
      ],
      defaultPresetId: 'taxfree',
      taxFreeMinLocal: taxFree.minLocal,
      taxFreeMinLabel: taxFree.minLabel,
    };
  }

  // 5. UK special fixed-price + 12.5% service charge
  if (code === 'GB') {
    return {
      kind: 'fixed',
      bargainExpected: false,
      cultureSummary: 'Precio fijo · Servicio opcional +12,5%',
      title: 'Calculadora de descuentos y servicio',
      collapsedSubtitle: `En Reino Unido no se regatea · Calcula servicio (+12,5%) o rebajas en ${country.currency.code}`,
      culturalTip:
        'En Reino Unido los precios son fijos y no se regatea. En muchos restaurantes se sugiere un 12,5% de servicio opcional sobre la cuenta.',
      inputLabel: 'Precio o cuenta',
      presets: [
        { id: 'service', label: 'Servicio +12,5%', deltaPct: 12.5 },
        { id: 'sale15', label: 'Rebaja -15%', deltaPct: -15 },
        { id: 'sale30', label: 'Rebaja -30%', deltaPct: -30 },
      ],
      defaultPresetId: 'service',
    };
  }

  // 6. Fallback by continent (for custom countries) or standard fixed-price (EU, LATAM, etc.)
  const fallbackKind = getFallbackKindByContinent(country.continent);
  if (fallbackKind === 'bargain') {
    return {
      kind: 'bargain',
      bargainExpected: true,
      cultureSummary: 'Regateo amable en mercados locales',
      title: 'Calculadora de regateo en mercados',
      collapsedSubtitle: `Calcula contraofertas en mercados locales de ${country.nameEs} en ${country.currency.code}`,
      culturalTip: `En mercados locales y puestos de artesanía de ${country.nameEs} suele haber margen para negociar con amabilidad. En tiendas con etiqueta el precio es fijo.`,
      inputLabel: 'Precio inicial que te piden',
      presets: [
        { id: 'soft', label: 'Suave -15%', deltaPct: -15 },
        { id: 'standard', label: 'Estándar -30%', deltaPct: -30 },
        { id: 'market', label: 'Mercado -45%', deltaPct: -45 },
      ],
      defaultPresetId: 'standard',
    };
  }

  return {
    kind: 'fixed',
    bargainExpected: false,
    cultureSummary: 'Precio fijo · Sin regateo habitual',
    title: 'Calculadora de descuentos y propina',
    collapsedSubtitle: `En ${country.nameEs} el precio es fijo · Calcula rebajas en tienda o propinas en ${country.currency.code}`,
    culturalTip: `En ${country.nameEs} los precios son fijos y el regateo no es habitual. Úsala para calcular rebajas en tienda o añadir una propina rápida en restaurantes.`,
    inputLabel: 'Precio o importe de la cuenta',
    presets: [
      { id: 'tip10', label: 'Propina +10%', deltaPct: 10 },
      { id: 'sale15', label: 'Rebaja -15%', deltaPct: -15 },
      { id: 'sale30', label: 'Rebaja -30%', deltaPct: -30 },
    ],
    defaultPresetId: 'sale15',
  };
}

function roundCurrencyValue(value: number, useDecimals: boolean): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return useDecimals ? Math.round(value * 100) / 100 : Math.round(value);
}

export function computeShoppingCalculation(
  quotedLocal: number,
  preset: ShoppingPreset,
  profile: ShoppingCultureProfile,
  options: { useDecimals: boolean; localCurrencyNameEs: string }
): ShoppingCalculationResult {
  const { useDecimals, localCurrencyNameEs } = options;
  const safeQuote = Number.isFinite(quotedLocal) && quotedLocal > 0 ? quotedLocal : 0;
  const absPct = Math.abs(preset.deltaPct);
  const pctLabel = Number.isInteger(absPct)
    ? String(absPct)
    : absPct.toLocaleString('es-ES', { maximumFractionDigits: 1 });

  // Case A: Market bargaining mode
  if (profile.kind === 'bargain') {
    const counterOffer = roundCurrencyValue(safeQuote * (1 - absPct / 100), useDecimals);
    // Fair closing price sits roughly 60% of the way toward the target discount
    const fairDiscountPct = Math.max(5, Math.round(absPct * 0.6));
    const fairDeal = roundCurrencyValue(safeQuote * (1 - fairDiscountPct / 100), useDecimals);

    return {
      primaryLabel: `Primera contraoferta (-${pctLabel}%)`,
      primaryAmount: counterOffer,
      primaryHint: 'Empieza ofreciendo este importe con calma.',
      primaryActionLabel: 'Enseñar oferta',
      bigScreenKicker: `Mi oferta en ${localCurrencyNameEs}`,
      secondaryLabel: `Precio justo de cierre (-${fairDiscountPct}%)`,
      secondaryAmount: fairDeal,
      secondaryHint: 'Punto intermedio habitual para cerrar la compra.',
      secondaryActionLabel: 'Cargar cierre arriba',
      belowTaxFreeThreshold: false,
    };
  }

  // Case B: Tip / service charge mode (positive deltaPct)
  if (preset.deltaPct > 0) {
    const tipAmount = roundCurrencyValue(safeQuote * (absPct / 100), useDecimals);
    const totalWithTip = roundCurrencyValue(safeQuote + tipAmount, useDecimals);

    return {
      primaryLabel: `Total con propina (+${pctLabel}%)`,
      primaryAmount: totalWithTip,
      primaryHint: 'Importe final sumando la propina elegida.',
      primaryActionLabel: 'Enseñar total',
      bigScreenKicker: `Total con propina en ${localCurrencyNameEs}`,
      secondaryLabel: `Propina (+${pctLabel}%)`,
      secondaryAmount: tipAmount,
      secondaryHint: 'Cantidad extra que dejas por el servicio.',
      belowTaxFreeThreshold: false,
    };
  }

  // Case C: Fixed-price discount / Tax-Free mode (negative deltaPct)
  const finalPrice = roundCurrencyValue(safeQuote * (1 - absPct / 100), useDecimals);
  const savings = roundCurrencyValue(Math.max(0, safeQuote - finalPrice), useDecimals);
  const isTaxFreePreset = preset.id === 'taxfree';
  const belowTaxFreeThreshold = Boolean(
    isTaxFreePreset &&
      profile.taxFreeMinLocal &&
      safeQuote > 0 &&
      safeQuote < profile.taxFreeMinLocal
  );

  return {
    primaryLabel: isTaxFreePreset
      ? `Precio Tax-Free (-${pctLabel}%)`
      : `Precio final (-${pctLabel}%)`,
    primaryAmount: finalPrice,
    primaryHint: isTaxFreePreset
      ? 'Precio estimado tras descontar el impuesto turístico.'
      : 'Importe final aplicando el descuento.',
    primaryActionLabel: 'Enseñar importe',
    bigScreenKicker: `Precio final en ${localCurrencyNameEs}`,
    secondaryLabel: 'Te ahorras',
    secondaryAmount: savings,
    secondaryHint: isTaxFreePreset
      ? 'Recuerda presentar tu pasaporte físico en caja.'
      : 'Diferencia frente al precio original.',
    belowTaxFreeThreshold,
  };
}
