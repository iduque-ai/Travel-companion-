import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchesRestaurantSearchQuery,
  getRestaurantSearchRelevance,
  normalizeSearchText,
  calculateMealMomentAffinity,
  evaluateTouristTrapSignal,
  sortRestaurants,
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

test('restaurantAlgorithm time-of-day meal moment affinity', async (t) => {
  const morningCafe = makeRestaurant({
    id: 'cafe-1',
    name: 'Koffee Mameya',
    category: 'Café de Especialidad',
    mustOrderDish: 'Café de filtro artesanal',
    openingHours: '07:30 - 17:00',
    cuisineTypes: ['cafe'],
    rating: 4.7,
    reviewsCount: 600,
  });

  const nightIzakaya = makeRestaurant({
    id: 'izakaya-1',
    name: 'Torikizoku Yakitori',
    category: 'Restaurante Tradicional',
    mustOrderDish: 'Brochetas yakitori y cerveza',
    description: 'Izakaya de barrio ideal para cenar.',
    openingHours: '17:30 - 23:30',
    cuisineTypes: ['local'],
    rating: 4.7,
    reviewsCount: 600,
  });

  await t.test('promotes cafes over evening izakayas during breakfast hours', () => {
    const cafeScore = calculateMealMomentAffinity(morningCafe, 'breakfast', 8);
    const izakayaScore = calculateMealMomentAffinity(nightIzakaya, 'breakfast', 8);
    assert.equal(cafeScore.match, 'ideal');
    assert.equal(izakayaScore.match, 'off_peak');
    assert.ok(cafeScore.multiplier > izakayaScore.multiplier);

    const ranked = sortRestaurants([nightIzakaya, morningCafe], 'algorithm', 'all', {
      mealMoment: 'breakfast',
      destHour: 8,
    });
    assert.equal(ranked[0].restaurant.id, 'cafe-1');
  });

  await t.test('promotes evening izakayas over daytime cafes during dinner hours', () => {
    const ranked = sortRestaurants([morningCafe, nightIzakaya], 'algorithm', 'all', {
      mealMoment: 'dinner',
      destHour: 20,
    });
    assert.equal(ranked[0].restaurant.id, 'izakaya-1');
    assert.equal(ranked[0].breakdown.mealMomentMatch, 'ideal');
  });

  await t.test('softly penalizes venues explicitly closed right now', () => {
    const openSpot = makeRestaurant({ id: 'open', isOpenNow: true });
    const closedSpot = makeRestaurant({ id: 'closed', isOpenNow: false });
    const openAffinity = calculateMealMomentAffinity(openSpot, 'lunch', 13);
    const closedAffinity = calculateMealMomentAffinity(closedSpot, 'lunch', 13);
    assert.ok(openAffinity.multiplier > closedAffinity.multiplier);
  });
});

test('restaurantAlgorithm tourist-trap detector vs authentic local signal', async (t) => {
  await t.test('flags high-volume mediocre overpriced venues in tourist corridors as tourist_trap_risk', () => {
    const touristTrap = makeRestaurant({
      id: 'trap-1',
      name: 'Grand View Paella y Sangria',
      district: 'Las Ramblas',
      address: 'La Rambla 42',
      category: 'Bistró / Fusión',
      priceTier: 3,
      rating: 4.1,
      reviewsCount: 3800,
      description: 'Menú turístico internacional con terraza.',
    });

    const assessment = evaluateTouristTrapSignal(touristTrap);
    assert.equal(assessment.status, 'tourist_trap_risk');
    assert.ok(assessment.multiplier < 0.9, `Expected tourist trap penalty < 0.9, got ${assessment.multiplier}`);
  });

  await t.test('rewards authentic neighborhood specialist over high-volume tourist magnet', () => {
    const localGem = makeRestaurant({
      id: 'local-1',
      name: 'Ramen Nagi Barrio',
      nameVi: 'ラーメン凪',
      district: 'Shimokitazawa',
      category: 'Restaurante Tradicional',
      priceTier: 1,
      rating: 4.75,
      reviewsCount: 420,
      isCashOnly: true,
      description: 'Caldo tradicional familiar de tres generaciones muy frecuentado por locales.',
    });

    const touristMagnet = makeRestaurant({
      id: 'trap-2',
      name: 'Dotonbori Tourist Buffet Lounge',
      district: 'Dotonbori',
      category: 'Bistró / Fusión',
      priceTier: 3,
      rating: 4.2,
      reviewsCount: 4500,
      description: 'International buffet muy popular entre turistas.',
    });

    const gemSignal = evaluateTouristTrapSignal(localGem);
    const trapSignal = evaluateTouristTrapSignal(touristMagnet);

    assert.equal(gemSignal.status, 'authentic_local');
    assert.ok(gemSignal.multiplier > 1.0);
    assert.equal(trapSignal.status, 'tourist_trap_risk');
    assert.ok(trapSignal.multiplier < 0.85);

    const ranked = sortRestaurants([touristMagnet, localGem], 'algorithm', 'all', {
      mealMoment: 'dinner',
      destHour: 20,
    });
    assert.equal(ranked[0].restaurant.id, 'local-1');
  });

  await t.test('flags mass-volume 4.2 star venues even when description mentions traditional dishes', () => {
    const famousTouristSpot = makeRestaurant({
      id: 'famous-trap',
      name: 'Gonpachi Nishi-Azabu',
      district: 'Minato',
      category: 'Restaurante Tradicional',
      priceTier: 2,
      rating: 4.2,
      reviewsCount: 8830,
      description: 'Storied restaurant with traditional Japanese dishes & live entertainment.',
    });

    const assessment = evaluateTouristTrapSignal(famousTouristSpot);
    assert.equal(assessment.status, 'tourist_trap_risk');
    assert.ok(assessment.multiplier < 0.85);
  });

  await t.test('applies gradual distance decay relative to GPS or hotel coordinates', () => {
    const refCoords = { lat: 35.66, lng: 139.7 };
    const nearby = makeRestaurant({ id: 'near', lat: 35.664, lng: 139.702 }); // ~0.5 km
    const medium = makeRestaurant({ id: 'mid', lat: 35.685, lng: 139.702 });  // ~2.8 km
    const far = makeRestaurant({ id: 'far', lat: 35.75, lng: 139.75 });      // ~11 km

    const ranked = sortRestaurants([far, medium, nearby], 'algorithm', 'all', {
      userCoords: refCoords,
    });
    assert.equal(ranked[0].restaurant.id, 'near');
    assert.equal(ranked[1].restaurant.id, 'mid');
    assert.equal(ranked[2].restaurant.id, 'far');
    assert.ok(ranked[0].breakdown.finalScore > ranked[1].breakdown.finalScore);
    assert.ok(ranked[1].breakdown.finalScore > ranked[2].breakdown.finalScore);
  });
});

