import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMenuPrice,
  normalizeMenuCategory,
  normalizeExtractedMenuItems,
  mergeMenuItems,
  isNonRestaurantVenue,
  extractCleanDistrict,
  buildWaiterOrderSummary,
} from './restaurantMenuUtils';

test('parseMenuPrice parses JPY, EUR, USD, and VND formats accurately', () => {
  assert.equal(parseMenuPrice('¥1,200', 'JPY'), 1200);
  assert.equal(parseMenuPrice('980 JPY', 'JPY'), 980);
  assert.equal(parseMenuPrice('12,50 €', 'EUR'), 12.5);
  assert.equal(parseMenuPrice('$14.95', 'USD'), 14.95);
  assert.equal(parseMenuPrice('60k', 'VND'), 60000);
  assert.equal(parseMenuPrice('65.000đ', 'VND'), 65000);
  assert.equal(parseMenuPrice(55, 'VND'), 55000);
  assert.equal(parseMenuPrice('900-1200', 'JPY'), 900);
  assert.equal(parseMenuPrice('', 'EUR'), 0);
  assert.equal(parseMenuPrice(null, 'JPY'), 0);
});

test('normalizeMenuCategory maps multilingual category labels cleanly', () => {
  assert.equal(normalizeMenuCategory('Drinks & Sake'), 'Bebidas & Cafés');
  assert.equal(normalizeMenuCategory('Postres'), 'Postres & Extras');
  assert.equal(normalizeMenuCategory('Starters & Gyoza'), 'Entrantes & Frituras');
  assert.equal(normalizeMenuCategory('Main Course'), 'Platos Principales');
});

test('normalizeExtractedMenuItems deduplicates, filters junk, and prioritizes signatures', () => {
  const items = normalizeExtractedMenuItems(
    [
      { nameLocal: 'Dish 1', nameEs: 'Placeholder', priceLocal: 100 },
      { nameLocal: 'Gyoza', nameEs: 'Empanadillas a la plancha', priceLocal: '¥680', category: 'Appetizer' },
      { nameLocal: 'gyoza', nameEs: 'Duplicado', priceLocal: 700 },
      {
        nameLocal: 'Gyopao Soup Dumplings',
        nameEs: 'Gyozas jugosas en caldo',
        priceLocal: '¥990',
        isSignature: true,
        dietary: ['Cerdo', 'Caliente'],
      },
    ],
    'JPY',
    'live'
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].nameVi, 'Gyopao Soup Dumplings');
  assert.equal(items[0].priceVnd, 990);
  assert.equal(items[0].isSignature, true);
  assert.equal(items[1].nameVi, 'Gyoza');
  assert.equal(items[1].category, 'Entrantes & Frituras');
});

test('mergeMenuItems promotes newly scanned OCR items to top without duplicates', () => {
  const existing = normalizeExtractedMenuItems(
    [{ nameLocal: 'Ramen Shoyu', nameEs: 'Ramen de soja', priceLocal: 1100 }],
    'JPY'
  );
  const ocrItems = normalizeExtractedMenuItems(
    [
      { nameLocal: 'Ramen Shoyu', nameEs: 'Ramen de soja (foto)', priceLocal: 1150 },
      { nameLocal: 'Karaage', nameEs: 'Pollo frito japonés', priceLocal: 650 },
    ],
    'JPY',
    'ocr'
  );

  const merged = mergeMenuItems(existing, ocrItems);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].priceVnd, 1150);
  assert.equal(merged[1].nameVi, 'Karaage');
});

test('isNonRestaurantVenue filters out cooking classes and tours while keeping real restaurants', () => {
  assert.equal(isNonRestaurantVenue('Sushi Making Tokyo | No1 Cooking Class in Japan', ['point_of_interest']), true);
  assert.equal(isNonRestaurantVenue('Madrid Tapas Walking Tour', ['travel_agency']), true);
  assert.equal(isNonRestaurantVenue('Gyopao Gyoza Shinjuku', ['restaurant', 'food']), false);
  assert.equal(isNonRestaurantVenue('Ichiran Ramen Shibuya', ['ramen_restaurant']), false);
});

test('extractCleanDistrict strips postal codes and extracts readable neighborhood names', () => {
  assert.equal(
    extractCleanDistrict('Japón, 〒111-0032 Tokyo, Taito City, Asakusa, 1-chōme−34−6', 'Tokio', 'Japón'),
    'Asakusa'
  );
  assert.equal(
    extractCleanDistrict('Japón, 〒160-0022 Tokyo, Shinjuku City, Shinjuku, 3-chōme−35−13 3F', 'Tokio', 'Japón'),
    'Shinjuku'
  );
  assert.equal(
    extractCleanDistrict('Calle de Fuencarral 45, 28004 Madrid, España', 'Madrid', 'España'),
    'Madrid'
  );
  assert.equal(
    extractCleanDistrict('Calle de Fuencarral 45, Chueca, 28004 Madrid, España', 'Madrid', 'España'),
    'Chueca'
  );
});

test('buildWaiterOrderSummary calculates totals and detects missing prices', () => {
  const items = normalizeExtractedMenuItems(
    [
      { id: 'd1', nameLocal: 'Tonkotsu Ramen', nameEs: 'Ramen de cerdo', priceLocal: 1200 },
      { id: 'd2', nameLocal: 'Oolong Tea', nameEs: 'Té oolong', priceLocal: 0 },
    ],
    'JPY'
  );

  const summary = buildWaiterOrderSummary(items, { d1: 2, d2: 1 });
  assert.equal(summary.totalItems, 3);
  assert.equal(summary.totalLocal, 2400);
  assert.equal(summary.hasMissingPrices, true);
  assert.equal(summary.lines.length, 2);
});
