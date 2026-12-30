import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchesRestaurantSearchQuery,
  getRestaurantSearchRelevance,
  normalizeSearchText,
} from './restaurantAlgorithm';
import { RAW_RESTAURANTS_DATA } from '../data/restaurants';
import { RestaurantItem } from '../types';

const makeRestaurant = (overrides: Partial<RestaurantItem>): RestaurantItem => ({
  id: 'test-1',
  name: 'Test Spot',
  nameVi: 'Test Spot',
  city: 'Tokio',
  district: 'Shibuya',
  address: 'Shibuya 1-1',
  lat: 35.66,
  lng: 139.7,
  rating: 4.7,
  reviewsCount: 500,
  priceTier: 2,
  avgPriceVnd: 120000,
  category: 'Restaurante Tradicional',
  specialties: [],
  mustOrderDish: 'Ramen',
  description: 'Restaurante tradicional.',
  travelerTips: '',
  openingHours: '11:00 - 22:00',
  hasAirConditioning: true,
  grabFoodDelivery: false,
  isCashOnly: false,
  ...overrides,
});

test('restaurantAlgorithm search matching', async (t) => {
  await t.test('normalizes accents, case, and punctuation', () => {
    assert.equal(normalizeSearchText('  Cà Phê Trứng · Hanói!  '), 'ca phe trung hanoi');
  });

  await t.test('matches "vegano" against Vegan Food, Chay, and vegetarian cuisine restaurants in Vietnam', () => {
    const hanoiSpots = RAW_RESTAURANTS_DATA.filter((r) => r.city === 'Hà Nội');
    const veganMatches = hanoiSpots.filter((r) => matchesRestaurantSearchQuery(r, 'vegano'));
    const names = veganMatches.map((r) => r.name);

    assert.ok(names.some((n) => n.includes('TÉP')), 'Should match TÉP Vietnamese Restaurant & Vegan Food');
    assert.ok(names.some((n) => n.includes('Ưu Đàm Chay')), 'Should match Ưu Đàm Chay');
    assert.ok(
      !names.some((n) => n.includes('Bún Chả Hương Liên')),
      'Should not match a pork-only Bún Chả spot for "vegano"'
    );

    const tep = hanoiSpots.find((r) => r.name.includes('TÉP'))!;
    const banhMi25 = hanoiSpots.find((r) => r.name.includes('Bánh Mì 25'))!;
    assert.ok(
      getRestaurantSearchRelevance(tep, 'vegano') > getRestaurantSearchRelevance(banhMi25, 'vegano'),
      'Dedicated vegan spot should have higher relevance than general spot with vegan option'
    );
  });

  await t.test('matches Japanese Shojin/Vegan descriptions for "vegano" and "comida vegana"', () => {
    const shojin = makeRestaurant({
      name: 'Ain Soph Journey',
      category: 'Bistró / Fusión',
      description: 'Cocina vegetal 100% plant-based y ramen de miso cremoso.',
      cuisineTypes: ['vegetarian'],
    });
    const yakiniku = makeRestaurant({
      name: 'Yakiniku Jumbo',
      category: 'Restaurante Tradicional',
      mustOrderDish: 'Ternera Wagyu A5',
      description: 'Carne a la brasa japonesa.',
      cuisineTypes: ['local'],
    });

    assert.equal(matchesRestaurantSearchQuery(shojin, 'vegano'), true);
    assert.equal(matchesRestaurantSearchQuery(shojin, 'comida vegana'), true);
    assert.equal(matchesRestaurantSearchQuery(yakiniku, 'vegano'), false);
  });

  await t.test('matches accent-insensitively for café and pho queries', () => {
    const eggCoffee = makeRestaurant({
      name: 'Café Giảng',
      nameVi: 'Cà Phê Giảng',
      category: 'Café de Especialidad',
      mustOrderDish: 'Cà Phê Trứng',
      cuisineTypes: ['cafe'],
    });
    assert.equal(matchesRestaurantSearchQuery(eggCoffee, 'cafe'), true);
    assert.equal(matchesRestaurantSearchQuery(eggCoffee, 'cafetería'), true);
    assert.equal(matchesRestaurantSearchQuery(eggCoffee, 'vegano'), false);
  });
});
