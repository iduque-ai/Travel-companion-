import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PREDEFINED_COUNTRIES, CURATED_COUNTRIES, DEFAULT_COUNTRY_CODE } from '../data/countries';
import {
  buildDefaultItinerariesForCountry,
  calculateHomeToLocalRate,
  createCustomCountryProfile,
  dedupeLandmarkNames,
  filterCountries,
  findNearestCityInCountry,
  formatLocalCurrency,
  getCountryByCode,
  haversineDistanceKm,
  isGoogleMapsAllowedForCountry,
  normalizeSearchText,
} from './countryUtils';

describe('countryUtils multi-country logic', () => {
  it('defaults to Japan when code is missing or unknown', () => {
    const fallback = getCountryByCode(undefined);
    assert.equal(fallback.code, DEFAULT_COUNTRY_CODE);
    assert.equal(fallback.code, 'JP');
    assert.equal(getCountryByCode('UNKNOWN_99').code, 'JP');
  });

  it('finds curated and extended world countries case-insensitively', () => {
    assert.equal(getCountryByCode('vn').nameEs, 'Vietnam');
    assert.equal(getCountryByCode('th').currency.code, 'THB');
    assert.equal(getCountryByCode('it').language.code, 'it');
    assert.equal(getCountryByCode('is').nameEs, 'Islandia');
  });

  it('enforces Google Maps Prohibited Territories accurately', () => {
    const vn = getCountryByCode('VN');
    const cn = getCountryByCode('CN');
    const jp = getCountryByCode('JP');
    const th = getCountryByCode('TH');
    const mx = getCountryByCode('MX');

    assert.equal(isGoogleMapsAllowedForCountry(vn), false);
    assert.equal(isGoogleMapsAllowedForCountry(cn), false);
    assert.equal(isGoogleMapsAllowedForCountry(jp), true);
    assert.equal(isGoogleMapsAllowedForCountry(th), true);
    assert.equal(isGoogleMapsAllowedForCountry(mx), true);
  });

  it('filters countries by accent-insensitive name, city, currency, and continent', () => {
    assert.equal(normalizeSearchText('Japón'), 'japon');

    const byCity = filterCountries(ALL_PREDEFINED_COUNTRIES, 'kioto');
    assert.ok(byCity.some((c) => c.code === 'JP'));

    const byCurrency = filterCountries(ALL_PREDEFINED_COUNTRIES, 'baht');
    assert.ok(byCurrency.some((c) => c.code === 'TH'));

    const europeOnly = filterCountries(CURATED_COUNTRIES, '', 'Europa');
    assert.ok(europeOnly.length >= 4);
    assert.ok(europeOnly.every((c) => c.continent === 'Europa'));
  });

  it('calculates cross-currency home-to-local rates accurately', () => {
    const rates = { USD: 1, EUR: 0.9, JPY: 153, VND: 25400 };
    const eurToJpy = calculateHomeToLocalRate(rates, 'EUR', 'JPY', 150);
    assert.equal(Math.round(eurToJpy), 170);

    const usdToVnd = calculateHomeToLocalRate(rates, 'USD', 'VND', 25000);
    assert.equal(usdToVnd, 25400);

    const fallbackRate = calculateHomeToLocalRate({ USD: 1, EUR: 0.9 }, 'EUR', 'XYZ', 90);
    assert.equal(Math.round(fallbackRate), 100);
  });

  it('formats local currency cleanly for high-denomination and standard currencies', () => {
    const vn = getCountryByCode('VN');
    const jp = getCountryByCode('JP');
    const th = getCountryByCode('TH');

    assert.equal(formatLocalCurrency(50000, vn, { compact: true }), '50k ₫');
    assert.equal(formatLocalCurrency(1500, jp), '1500 ¥'.replace('1500', (1500).toLocaleString('es-ES')));
    assert.equal(formatLocalCurrency(12.5, th), `${(12.5).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿`);
  });

  it('creates valid custom country profiles and starter itineraries', () => {
    const custom = createCustomCountryProfile({
      nameEs: 'Costa Rica',
      capital: 'San José',
      currencyCode: 'CRC',
      currencySymbol: '₡',
      languageNameEs: 'Español',
      languageCode: 'es',
    });

    assert.equal(custom.nameEs, 'Costa Rica');
    assert.equal(custom.currency.code, 'CRC');
    assert.equal(custom.currency.symbol, '₡');
    assert.equal(custom.isCustom, true);
    assert.equal(isGoogleMapsAllowedForCountry(custom), true);

    const jp = getCountryByCode('JP');
    const plans = buildDefaultItinerariesForCountry(jp);
    assert.equal(plans.length, 1);
    assert.ok(plans[0].days.length >= 2);
    assert.ok(plans[0].days[0].stops.length >= 1);
  });

  it('deduplicates overlapping landmark names using normalized substring matching', () => {
    const deduped = dedupeLandmarkNames(
      ['Templo Sensō-ji (Asakusa)', 'Cruce de Shibuya y Hachikō'],
      ['Templo Senso-ji', 'Cruce de Shibuya', 'Santuario Meiji']
    );
    assert.deepEqual(deduped, [
      'Templo Sensō-ji (Asakusa)',
      'Cruce de Shibuya y Hachikō',
      'Santuario Meiji',
    ]);
  });

  it('finds nearest city and detects inside vs outside country via haversine distance', () => {
    const jp = getCountryByCode('JP');
    assert.equal(haversineDistanceKm(35.6762, 139.6503, 35.6762, 139.6503), 0);

    const nearKyoto = findNearestCityInCountry(jp, 35.01, 135.77);
    assert.equal(nearKyoto.cityName, 'Kioto');
    assert.equal(nearKyoto.isLikelyInsideCountry, true);

    const fromMadrid = findNearestCityInCountry(jp, 40.4168, -3.7038);
    assert.equal(fromMadrid.isLikelyInsideCountry, false);
    assert.ok(fromMadrid.distanceKm > 9000);
  });
});
