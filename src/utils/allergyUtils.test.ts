import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  dedupePresetsByCanonicalName,
  filterAllergenPresets,
  getAllergenEmoji,
  getCountryHiddenTraps,
  getWaiterConfirmationPhrases,
  buildEnglishBackupCard,
  unwrapAllergyApiResponse,
  isCardTranslatedForCountry,
} from './allergyUtils';
import { getCountryByCode } from './countryUtils';

describe('allergyUtils pure domain logic', () => {
  it('deduplicates and searches allergen presets accent-insensitively', () => {
    const sample = [
      { id: '1', emoji: '🌱', labelEs: 'Sésamo y aceite', labelVi: 'Mè', forbiddenEs: ['Semillas de sésamo'], category: 'frecuentes' },
      { id: '2', emoji: '🌱', labelEs: 'Sésamo y aceite', labelVi: 'Mè', forbiddenEs: ['Semillas de sésamo'], category: 'frutos_secos' },
      { id: '3', emoji: '🥬', labelEs: 'Apio', labelVi: 'Cần tây', forbiddenEs: ['Apio fresco'], category: 'frecuentes' },
    ];
    const deduped = dedupePresetsByCanonicalName(sample, (s) => s);
    assert.equal(deduped.length, 2);

    const search = filterAllergenPresets(sample, 'sesamo', 'todos', (s) => s);
    assert.equal(search.length, 1);
    assert.equal(search[0].id, '1');
  });

  it('returns relevant country-specific hidden culinary traps', () => {
    const jpTraps = getCountryHiddenTraps('JP', ['Marisco, gambas y calamar', 'Gluten / Trigo']);
    assert.ok(jpTraps.some((t) => /dashi/i.test(t)));
    assert.ok(jpTraps.some((t) => /shoyu|soja/i.test(t)));

    const thTraps = getCountryHiddenTraps('TH', ['Cacahuetes y frutos secos']);
    assert.ok(thTraps.some((t) => /Pad Thai/i.test(t)));
  });

  it('returns localized waiter Yes/No phrases with safe fallback', () => {
    const ja = getWaiterConfirmationPhrases('ja');
    assert.ok(ja.questionLocal.includes('安全'));
    assert.ok(ja.yesLocal.includes('はい'));

    const unknown = getWaiterConfirmationPhrases('xx');
    assert.ok(unknown.yesLocal.includes('YES'));
  });

  it('builds severity-aware English backup cards including EpiPen notice', () => {
    const severeCard = buildEnglishBackupCard(['Peanuts'], 'severe', true, true, '119');
    assert.ok(severeCard.includes('SEVERE FOOD ALLERGY'));
    assert.ok(severeCard.includes('EpiPen'));
    assert.ok(severeCard.includes('119'));

    const dietCard = buildEnglishBackupCard(['Vegetarian'], 'diet', false, false, '119');
    assert.ok(dietCard.includes('DIETARY PREFERENCE'));
    assert.ok(!dietCard.includes('EpiPen'));
  });

  it('unwraps both nested { card } and flat /api/allergy-card payloads', () => {
    const nested = unwrapAllergyApiResponse({
      success: true,
      card: {
        title: 'Aviso: Cacahuetes',
        vietnameseLarge: 'ピーナッツアレルギーがあります',
        hiddenTraps: ['Aceite de sésamo'],
      },
    });
    assert.equal(nested?.vietnameseLarge, 'ピーナッツアレルギーがあります');
    assert.deepEqual(nested?.hiddenTraps, ['Aceite de sésamo']);

    const flat = unwrapAllergyApiResponse({ vietnameseLarge: 'Direct text' });
    assert.equal(flat?.vietnameseLarge, 'Direct text');
    assert.equal(unwrapAllergyApiResponse({ success: true }), null);
  });

  it('detects whether a card matches the selected country language and maps allergen emojis', () => {
    const jp = getCountryByCode('JP');
    const th = getCountryByCode('TH');
    const jpCard = {
      id: 'c1',
      title: 'Test',
      vietnameseLarge: '日本語',
      conditions: ['Cacahuetes'],
      createdAt: Date.now(),
      countryCode: 'JP',
      languageCode: 'ja',
    };
    assert.equal(isCardTranslatedForCountry(jpCard, jp), true);
    assert.equal(isCardTranslatedForCountry(jpCard, th), false);
    assert.equal(getAllergenEmoji('Cacahuetes y frutos secos'), '🥜');
    assert.equal(getAllergenEmoji('Gluten / Celíaco'), '🌾');
  });
});
