import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getShoppingCultureProfile,
  computeShoppingCalculation,
} from './shoppingCulture';

test('Japan switches to Tax-Free & fixed-price mode (no bargaining)', () => {
  const jp = getShoppingCultureProfile({
    code: 'JP',
    nameEs: 'Japón',
    continent: 'Asia',
    currency: { code: 'JPY', symbol: '¥' },
  });

  assert.equal(jp.kind, 'tax_free');
  assert.equal(jp.bargainExpected, false);
  assert.equal(jp.taxFreeMinLocal, 5000);
  assert.equal(jp.presets[0].deltaPct, -10);

  const above = computeShoppingCalculation(10000, jp.presets[0], jp, {
    useDecimals: false,
    localCurrencyNameEs: 'Yen japonés',
  });
  assert.equal(above.primaryAmount, 9000);
  assert.equal(above.secondaryAmount, 1000);
  assert.equal(above.belowTaxFreeThreshold, false);

  const below = computeShoppingCalculation(3000, jp.presets[0], jp, {
    useDecimals: false,
    localCurrencyNameEs: 'Yen japonés',
  });
  assert.equal(below.belowTaxFreeThreshold, true);
});

test('United States switches to tipping calculator (15/18/20%)', () => {
  const us = getShoppingCultureProfile({
    code: 'US',
    nameEs: 'Estados Unidos',
    continent: 'América',
    currency: { code: 'USD', symbol: '$' },
  });

  assert.equal(us.kind, 'tipping');
  assert.equal(us.bargainExpected, false);
  const defaultPreset = us.presets.find((p) => p.id === us.defaultPresetId)!;
  assert.equal(defaultPreset.deltaPct, 18);

  const calc = computeShoppingCalculation(50, defaultPreset, us, {
    useDecimals: true,
    localCurrencyNameEs: 'Dólar estadounidense',
  });
  assert.equal(calc.primaryAmount, 59);
  assert.equal(calc.secondaryAmount, 9);
});

test('Morocco enables souk bargaining with stronger presets (-25/-40/-55%)', () => {
  const ma = getShoppingCultureProfile({
    code: 'MA',
    nameEs: 'Marruecos',
    continent: 'África',
    currency: { code: 'MAD', symbol: 'DH' },
  });

  assert.equal(ma.kind, 'bargain');
  assert.equal(ma.bargainExpected, true);
  const defaultPreset = ma.presets.find((p) => p.id === ma.defaultPresetId)!;
  assert.equal(defaultPreset.deltaPct, -40);

  const calc = computeShoppingCalculation(500, defaultPreset, ma, {
    useDecimals: false,
    localCurrencyNameEs: 'Dírham marroquí',
  });
  assert.equal(calc.primaryAmount, 300);
  assert.equal(calc.secondaryAmount, 380); // 40% * 0.6 = 24% off -> 380
});

test('Vietnam enables street-market bargaining (-15/-30/-45%)', () => {
  const vn = getShoppingCultureProfile({
    code: 'VN',
    nameEs: 'Vietnam',
    continent: 'Asia',
    currency: { code: 'VND', symbol: '₫' },
  });

  assert.equal(vn.kind, 'bargain');
  assert.equal(vn.bargainExpected, true);
  const defaultPreset = vn.presets.find((p) => p.id === vn.defaultPresetId)!;
  assert.equal(defaultPreset.deltaPct, -30);

  const calc = computeShoppingCalculation(300000, defaultPreset, vn, {
    useDecimals: false,
    localCurrencyNameEs: 'Dong vietnamita',
  });
  assert.equal(calc.primaryAmount, 210000);
  assert.equal(calc.secondaryAmount, 246000);
});

test('Italy & UK use fixed-price discount/tipping mode without bargaining', () => {
  const it = getShoppingCultureProfile({
    code: 'IT',
    nameEs: 'Italia',
    continent: 'Europa',
    currency: { code: 'EUR', symbol: '€' },
  });
  assert.equal(it.kind, 'fixed');
  assert.equal(it.bargainExpected, false);

  const gb = getShoppingCultureProfile({
    code: 'GB',
    nameEs: 'Reino Unido',
    continent: 'Europa',
    currency: { code: 'GBP', symbol: '£' },
  });
  assert.equal(gb.kind, 'fixed');
  const servicePreset = gb.presets[0];
  assert.equal(servicePreset.deltaPct, 12.5);
  const gbCalc = computeShoppingCalculation(40, servicePreset, gb, {
    useDecimals: true,
    localCurrencyNameEs: 'Libra esterlina',
  });
  assert.equal(gbCalc.primaryAmount, 45);
  assert.equal(gbCalc.secondaryAmount, 5);
});
