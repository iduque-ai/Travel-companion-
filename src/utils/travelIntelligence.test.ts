import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDestinationTimeContext,
  getCountrySurvivalGuide,
  getCurrencyPaymentInsight,
  getTimeGreetingForCountry,
  getCountryContextualPhrases,
  getRestaurantDietaryAlert,
} from './travelIntelligence';

test('getDestinationTimeContext computes Japan vs Spain diff, call status, and meal moment', () => {
  // 2026-01-15 12:00 UTC -> Spain (CET UTC+1) is 13:00, Japan (JST UTC+9) is 21:00
  const winterNoonUtc = new Date('2026-01-15T12:00:00Z');
  const ctx = getDestinationTimeContext('Asia/Tokyo', winterNoonUtc);

  assert.equal(ctx.destHour, 21);
  assert.equal(ctx.spainHour, 13);
  assert.equal(ctx.diffHours, 8);
  assert.equal(ctx.diffLabel, '+8 h respecto a España');
  assert.equal(ctx.spainCallStatus, 'good');
  assert.equal(ctx.mealMoment, 'dinner');
  assert.equal(ctx.greetingMoment, 'evening');
});

test('getDestinationTimeContext detects sleeping hours in Spain and morning breakfast in destination', () => {
  // 2026-01-15 01:00 UTC -> Spain is 02:00 (sleeping), Japan is 10:00 (breakfast)
  const nightInSpainUtc = new Date('2026-01-15T01:00:00Z');
  const ctx = getDestinationTimeContext('Asia/Tokyo', nightInSpainUtc);

  assert.equal(ctx.destHour, 10);
  assert.equal(ctx.spainHour, 2);
  assert.equal(ctx.spainCallStatus, 'sleeping');
  assert.equal(ctx.mealMoment, 'breakfast');
  assert.equal(ctx.greetingMoment, 'morning');
});

test('getCountrySurvivalGuide returns accurate water, payment, transport, and Spanish plug adapter info', () => {
  const jp = getCountrySurvivalGuide({
    code: 'JP',
    nameEs: 'Japón',
    continent: 'Asia',
    language: { rideAppName: 'GO / Uber' },
  });
  assert.equal(jp.tapWater.status, 'safe');
  assert.equal(jp.plugFromSpain.requirement, 'yes');
  assert.match(jp.transport.headline, /Suica/i);

  const vn = getCountrySurvivalGuide({
    code: 'VN',
    nameEs: 'Vietnam',
    continent: 'Asia',
    language: { rideAppName: 'Grab' },
  });
  assert.equal(vn.tapWater.status, 'avoid');
  assert.equal(vn.transport.headline, 'Grab');

  const it = getCountrySurvivalGuide({
    code: 'IT',
    nameEs: 'Italia',
    continent: 'Europa',
    language: { rideAppName: 'FreeNow' },
  });
  assert.equal(it.tapWater.status, 'safe');
  assert.equal(it.plugFromSpain.requirement, 'no');
});

test('getCurrencyPaymentInsight surfaces zero-trap warnings and DCC tips outside EUR', () => {
  const vn = getCurrencyPaymentInsight(
    { code: 'VN', nameEs: 'Vietnam', currency: { code: 'VND', symbol: '₫' } },
    'EUR'
  );
  assert.ok(vn.zeroTrapWarning && vn.zeroTrapWarning.includes('500.000'));
  assert.ok(vn.dccCardTip && vn.dccCardTip.includes('VND'));

  const it = getCurrencyPaymentInsight(
    { code: 'IT', nameEs: 'Italia', currency: { code: 'EUR', symbol: '€' } },
    'EUR'
  );
  assert.equal(it.zeroTrapWarning, null);
  assert.equal(it.dccCardTip, null);
});

test('getTimeGreetingForCountry and getCountryContextualPhrases adapt to destination and hour', () => {
  const morningTokyo = new Date('2026-01-15T00:30:00Z'); // 09:30 JST
  const greeting = getTimeGreetingForCountry(
    { code: 'JP', nameEs: 'Japón', timeZone: 'Asia/Tokyo', language: { bcp47: 'ja-JP' } },
    morningTokyo
  );
  assert.ok(greeting);
  assert.equal(greeting.spanish, 'Buenos días');
  assert.equal(greeting.local, 'おはようございます');

  const jpPhrases = getCountryContextualPhrases('JP');
  assert.ok(jpPhrases.some((p) => p.spanish.includes('Tax-Free')));
});

test('getRestaurantDietaryAlert triggers Japan dashi alert when filtering vegan', () => {
  const alert = getRestaurantDietaryAlert('JP', 'vegetarian', '');
  assert.ok(alert);
  assert.ok(alert.traps.some((t) => /dashi/i.test(t)));

  const neutral = getRestaurantDietaryAlert('JP', 'all', 'ramen');
  assert.equal(neutral, null);
});
