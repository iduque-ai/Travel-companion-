import {
  RestaurantItem,
  BudgetPreference,
  CuisineFilterType,
  RestaurantSortOption,
  RestaurantScoreBreakdown,
  RestaurantAuthenticityStatus,
} from '../types';
import { calculateDistanceKm } from './geolocation';
import { MealMoment } from './travelIntelligence';

/**
 * Global parameters for Bayesian ranking across verified restaurants.
 * - GLOBAL_AVG_RATING: Global average rating among top-tier spots (4.65)
 * - BAYESIAN_THRESHOLD_WEIGHT (m): Dampening constant (25).
 *   Prevents a 5.0 with only 12 reviews from outranking a 4.8 with 4,000 reviews.
 */
export const GLOBAL_AVG_RATING = 4.65;
export const BAYESIAN_THRESHOLD_WEIGHT = 25;

export interface RestaurantEvaluationContext {
  userCoords?: { lat: number; lng: number } | null;
  mealMoment?: MealMoment;
  destHour?: number;
}

export interface MealMomentAffinityResult {
  multiplier: number;
  match: 'ideal' | 'neutral' | 'off_peak';
}

export interface TouristTrapAssessment {
  multiplier: number;
  status: RestaurantAuthenticityStatus;
  riskScore: number;
  reason?: string;
}

/**
 * Filter criteria strictly requested:
 * 1. Descartar restaurantes con menos de 10 reviews (reviewsCount >= 10)
 * 2. Mostrar restaurantes con puntuación de 4.5 o más (rating >= 4.5)
 */
export function filterStrictRestaurants(
  rawList: RestaurantItem[],
  minRating: number = 4.5,
  minReviews: number = 10
): {
  filtered: RestaurantItem[];
  discarded: RestaurantItem[];
  stats: {
    totalRaw: number;
    approvedCount: number;
    discardedCount: number;
    discardedLowReviews: number;
    discardedLowRating: number;
  };
} {
  let discardedLowReviews = 0;
  let discardedLowRating = 0;
  const discarded: RestaurantItem[] = [];

  const filtered = rawList.filter((restaurant) => {
    // Rule 1: Descartar restaurantes con menos de 10 reviews
    if (restaurant.reviewsCount < minReviews) {
      discardedLowReviews++;
      discarded.push(restaurant);
      return false;
    }

    // Rule 2: Mostrar restaurantes con 4.5 o más de puntuación (rating >= 4.5)
    if (restaurant.rating < minRating) {
      discardedLowRating++;
      discarded.push(restaurant);
      return false;
    }

    return true;
  });

  return {
    filtered,
    discarded,
    stats: {
      totalRaw: rawList.length,
      approvedCount: filtered.length,
      discardedCount: discardedLowReviews + discardedLowRating,
      discardedLowReviews,
      discardedLowRating,
    },
  };
}

/**
 * Bayesian Weighted Rating formula (Wilson/IMDb inspired):
 * WR = (v / (v + m)) * R + (m / (v + m)) * C
 * where:
 *   v = reviewsCount
 *   m = BAYESIAN_THRESHOLD_WEIGHT (25)
 *   R = restaurant rating
 *   C = GLOBAL_AVG_RATING (4.65)
 */
export function calculateBayesianRating(
  rating: number,
  reviewsCount: number,
  globalAvg = GLOBAL_AVG_RATING,
  minWeight = BAYESIAN_THRESHOLD_WEIGHT
): number {
  const v = reviewsCount;
  const m = minWeight;
  const weighted = (v / (v + m)) * rating + (m / (v + m)) * globalAvg;
  return Number(weighted.toFixed(3));
}

/**
 * Volume Confidence Bonus:
 * Reward venues that consistently satisfy thousands of customers over time.
 * Scaled sub-linearly with logarithm base 10:
 * - 10 reviews: 1.00x
 * - 100 reviews: 1.05x
 * - 1,000 reviews: 1.10x
 * - 5,000+ reviews: 1.135x
 */
export function calculateVolumeConfidenceBonus(reviewsCount: number): number {
  if (reviewsCount <= 10) return 1.0;
  const logFactor = Math.log10(reviewsCount / 10);
  return Number((1 + 0.05 * logFactor).toFixed(3));
}

/**
 * Budget Fit Multiplier according to traveler's preference:
 * - 'all': All budgets welcome (multiplier 1.0)
 * - 'budget': Prioritize street food / backpacker spots (tier 1: <65k VND / <2.50€)
 * - 'moderate': Mid-range sit-down with AC & comfort (tier 2: 60k-180k VND / 2.50€-7€)
 * - 'fine': Gourmet, Michelin & experiential dining (tier 3/4: >180k VND / >7€)
 */
export function calculateBudgetAffinity(
  restaurant: RestaurantItem,
  budgetPref: BudgetPreference
): number {
  const tier = restaurant.priceTier;

  switch (budgetPref) {
    case 'budget':
      if (tier === 1) return 1.30; // Max bonus for street food authenticity
      if (tier === 2) return 0.85;
      if (tier === 3) return 0.55;
      return 0.35; // tier 4 heavily penalized for tight backpacker budget

    case 'moderate':
      if (tier === 2) return 1.30; // Perfect match
      if (tier === 1) return 1.12; // Inexpensive food is always appreciated
      if (tier === 3) return 0.85;
      return 0.55;

    case 'fine':
      if (tier >= 3) return 1.35; // Michelin, tasting menus & fine dining
      if (tier === 2) return 0.90;
      return 0.65; // tier 1 penalized when explicitly seeking fine dining

    case 'all':
    default:
      return 1.0;
  }
}

/**
 * Extracts earliest opening hour and latest closing hour from simple strings like "07:00 - 15:00" or "18:00 - 23:30".
 */
function parseSimpleHourWindow(openingHours?: string): { openHour: number; closeHour: number } | null {
  if (!openingHours) return null;
  const matches = openingHours.match(/(\d{1,2}):(\d{2})/g);
  if (!matches || matches.length < 2) return null;
  const toDecimal = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h + m / 60;
  };
  const openHour = toDecimal(matches[0]);
  const closeHour = toDecimal(matches[matches.length - 1]);
  if (openHour === null || closeHour === null) return null;
  return { openHour, closeHour };
}

/**
 * Signal: Time of Day / Meal Moment Affinity
 * Boosts spots aligned with the destination's local meal moment (breakfast, lunch, snack, dinner)
 * and softly nudges down off-peak or currently closed venues.
 */
export function calculateMealMomentAffinity(
  restaurant: RestaurantItem,
  mealMoment?: MealMoment,
  destHour?: number
): MealMomentAffinityResult {
  if (!mealMoment) {
    return { multiplier: 1.0, match: 'neutral' };
  }

  const haystack = normalizeSearchText(
    [
      restaurant.name,
      restaurant.nameVi,
      restaurant.category,
      restaurant.mustOrderDish,
      restaurant.description,
      ...(restaurant.specialties || []),
      ...(restaurant.cuisineTypes || []),
    ].join(' ')
  );

  const isCafeOrBakery =
    restaurant.category === 'Café de Especialidad' ||
    Boolean(restaurant.cuisineTypes?.includes('cafe')) ||
    /\b(cafe|coffee|ca phe|bakery|panaderia|pasteleria|churreria|matcha|brunch|desayuno|croissant|tea|kissaten|postre|helado)\b/.test(
      haystack
    );

  const isMorningLocal =
    /\b(pho|banh mi|banh cuon|xoi|onigiri|desayuno|brunch|churro|tostada|dim sum|congee)\b/.test(
      haystack
    );

  const isLunchStaple =
    restaurant.category === 'Street Food / Puesto Callejero' ||
    restaurant.category === 'Bocadillos & Bánh Mì' ||
    restaurant.category === 'Restaurante Tradicional' ||
    Boolean(restaurant.cuisineTypes?.includes('street_food')) ||
    /\b(ramen|bun cha|com|bento|udon|soba|menu del dia|bocadillo|tapas|tacos|noodle|fideos|cao lau|mi quang)\b/.test(
      haystack
    );

  const isSnackSpot =
    isCafeOrBakery ||
    /\b(takoyaki|banh mi|che|street food|merienda|churro|crepe|gelato|helado|dulce|te|boba|snack)\b/.test(
      haystack
    );

  const isDinnerFocused =
    restaurant.category === 'Alta Cocina / Michelin' ||
    restaurant.priceTier >= 3 ||
    Boolean(restaurant.cuisineTypes?.includes('seafood')) ||
    /\b(izakaya|yakitori|yakiniku|kaiseki|omakase|michelin|hotpot|lau|asador|brasa|parrilla|bistro|vino|wine|cocktail|bar de tapas|cena|dinner|steak|marisco|seafood|sushi|bar)\b/.test(
      haystack
    );

  const hours = parseSimpleHourWindow(restaurant.openingHours);
  let multiplier = 1.0;
  let match: 'ideal' | 'neutral' | 'off_peak' = 'neutral';

  switch (mealMoment) {
    case 'breakfast':
      if (isCafeOrBakery || isMorningLocal) {
        multiplier = 1.16;
        match = 'ideal';
      } else if (hours && hours.openHour <= 9.5) {
        multiplier = 1.08;
        match = 'ideal';
      } else if (isDinnerFocused || (hours && hours.openHour >= 16)) {
        multiplier = 0.82;
        match = 'off_peak';
      }
      break;

    case 'lunch':
      if (hours && hours.openHour >= 17) {
        multiplier = 0.82;
        match = 'off_peak';
      } else if (isLunchStaple) {
        multiplier = 1.10;
        match = 'ideal';
      } else if (isCafeOrBakery && !isLunchStaple) {
        multiplier = 0.94;
      }
      break;

    case 'snack':
      if (isSnackSpot) {
        multiplier = 1.15;
        match = 'ideal';
      } else if (restaurant.priceTier >= 3 || (hours && hours.openHour >= 19)) {
        multiplier = 0.90;
        match = 'off_peak';
      }
      break;

    case 'dinner':
      if (hours && hours.closeHour > hours.openHour && hours.closeHour <= 18.5) {
        multiplier = 0.82;
        match = 'off_peak';
      } else if (isDinnerFocused) {
        multiplier = 1.13;
        match = 'ideal';
      } else if (isCafeOrBakery && !isDinnerFocused) {
        multiplier = 0.86;
        match = 'off_peak';
      } else if (restaurant.category === 'Restaurante Tradicional') {
        multiplier = 1.06;
        match = 'ideal';
      }
      break;
  }

  // Meaningful nudge if venue is explicitly known to be closed right now
  if (restaurant.isOpenNow === false) {
    multiplier *= 0.84;
    if (match === 'ideal') match = 'neutral';
  } else if (
    restaurant.isOpenNow === undefined &&
    typeof destHour === 'number' &&
    hours
  ) {
    const isOvernight = hours.closeHour < hours.openHour;
    const isCurrentlyOpen = isOvernight
      ? destHour >= hours.openHour || destHour < hours.closeHour
      : destHour >= hours.openHour && destHour < hours.closeHour;
    if (!isCurrentlyOpen) {
      multiplier *= 0.84;
      if (match === 'ideal') match = 'neutral';
    }
  }

  return {
    multiplier: Number(multiplier.toFixed(3)),
    match,
  };
}

const TOURIST_BAIT_PATTERNS = [
  'tourist',
  'turistic',
  'trampa',
  'all you can eat',
  'buffet internacional',
  'international buffet',
  'hard rock',
  'planet hollywood',
  'rooftop lounge',
  'paella y sangria',
  'photo menu',
  'menu turistico',
];

const HIGH_TOURIST_CORRIDORS = [
  'ramblas',
  'las ramblas',
  'plaza mayor',
  'san marco',
  'piazza navona',
  'fontana di trevi',
  'champs elysees',
  'times square',
  'khao san',
  'bui vien',
  'dotonbori',
  'leicester square',
  'piccadilly',
];

const AUTHENTIC_LOCAL_SIGNALS = [
  'local',
  'locales',
  'tradicional',
  'traditional',
  'familiar',
  'family',
  'barrio',
  'autentic',
  'authentic',
  'generaciones',
  'michelin',
  'bib gourmand',
  'callejero',
  'joya oculta',
  'artesanal',
  'casero',
  'casera',
  'de toda la vida',
  'especialidad',
  'izakaya',
  'omakase',
  'kaiseki',
  'pho',
  'bun cha',
];

/**
 * Signal: Tourist Trap Detector vs. Authentic Local Gem
 * Combines review-volume/rating divergence ("mass footfall, mediocre food"),
 * price-to-quality mismatch, tourist-corridor heuristics, and authenticity cues.
 */
export function evaluateTouristTrapSignal(
  restaurant: RestaurantItem
): TouristTrapAssessment {
  let riskScore = 0;
  let primaryRiskReason: string | undefined;

  const fullText = normalizeSearchText(
    [
      restaurant.name,
      restaurant.district,
      restaurant.address || '',
      restaurant.category,
      restaurant.mustOrderDish,
      restaurant.description,
      restaurant.travelerTips,
      restaurant.badgeLabel || '',
    ].join(' ')
  );

  const locationText = normalizeSearchText(
    `${restaurant.district || ''} ${restaurant.address || ''}`
  );

  // 1. Classic tourist-trap signature: huge review volume but mediocre rating ("mass footfall, average food")
  if (restaurant.reviewsCount >= 4000 && restaurant.rating < 4.35) {
    riskScore += 54;
    primaryRiskReason = 'Muy masificado con nota justa';
  } else if (restaurant.reviewsCount >= 1500 && restaurant.rating < 4.35) {
    riskScore += 44;
    primaryRiskReason = 'Muchas reseñas con nota justa';
  } else if (restaurant.reviewsCount >= 800 && restaurant.rating < 4.25) {
    riskScore += 36;
    primaryRiskReason = 'Muchas reseñas con nota justa';
  } else if (restaurant.reviewsCount >= 3000 && restaurant.rating < 4.45) {
    riskScore += 24;
    primaryRiskReason = 'Muy masificado';
  }

  // 2. Price vs quality mismatch (expensive venue with sub-par rating)
  if (restaurant.priceTier >= 3 && restaurant.rating < 4.4) {
    riskScore += 26;
    primaryRiskReason = primaryRiskReason || 'Precio alto para su valoración';
  } else if (restaurant.priceTier >= 3 && restaurant.reviewsCount >= 1200 && restaurant.rating < 4.5) {
    riskScore += 15;
  }

  // 3. Explicit tourist-bait cues in name / description / tips
  if (TOURIST_BAIT_PATTERNS.some((p) => fullText.includes(p))) {
    riskScore += 30;
    primaryRiskReason = primaryRiskReason || 'Perfil muy turístico';
  }

  // 4. Hyper-tourist corridor + below-excellence rating
  if (
    HIGH_TOURIST_CORRIDORS.some((zone) => locationText.includes(zone)) &&
    restaurant.rating < 4.45 &&
    restaurant.reviewsCount >= 300
  ) {
    riskScore += 22;
    primaryRiskReason = primaryRiskReason || 'Zona muy turística';
  }

  // 5. Authenticity & local-favorite counter-signals (selective, not triggered by default category alone)
  let authenticityPoints = 0;

  if (
    restaurant.category === 'Street Food / Puesto Callejero' ||
    restaurant.category === 'Bocadillos & Bánh Mì' ||
    restaurant.category === 'Café de Especialidad'
  ) {
    authenticityPoints += 12;
  } else if (restaurant.category === 'Restaurante Tradicional') {
    authenticityPoints += 6;
  }

  if (restaurant.isCashOnly && restaurant.rating >= 4.5) {
    // Cash-only high-rated venues are strongly correlated with authentic neighborhood spots
    authenticityPoints += 14;
  }

  if (
    restaurant.nameVi &&
    normalizeSearchText(restaurant.nameVi) !== normalizeSearchText(restaurant.name)
  ) {
    authenticityPoints += 10;
  }

  const descriptionText = normalizeSearchText(
    [restaurant.description, restaurant.travelerTips, restaurant.badgeLabel || ''].join(' ')
  );
  if (AUTHENTIC_LOCAL_SIGNALS.some((cue) => descriptionText.includes(cue))) {
    authenticityPoints += 14;
  }

  if (restaurant.rating >= 4.65 && restaurant.reviewsCount >= 50) {
    authenticityPoints += 10;
  }

  // Do not let generic wording erase strong volume-vs-rating tourist-trap evidence
  const maxOffset = riskScore >= 44 ? 8 : 32;
  const netRisk = riskScore - Math.min(authenticityPoints, maxOffset);

  if (netRisk >= 60) {
    return {
      multiplier: 0.74,
      status: 'tourist_trap_risk',
      riskScore: netRisk,
      reason: primaryRiskReason || 'Posible trampa turística',
    };
  }

  if (netRisk >= 36) {
    return {
      multiplier: 0.82,
      status: 'tourist_trap_risk',
      riskScore: netRisk,
      reason: primaryRiskReason || 'Posible zona turística',
    };
  }

  if (riskScore === 0 && authenticityPoints >= 28 && restaurant.rating >= 4.55) {
    return {
      multiplier: 1.07,
      status: 'authentic_local',
      riskScore: 0,
      reason: 'Muy local',
    };
  }

  return {
    multiplier: 1.0,
    status: 'neutral',
    riskScore: Math.max(0, netRisk),
  };
}

/**
 * Value For Money Score ("Calidad por Đồng invertido"):
 * Evaluates how much gastronomic excellence the traveler receives per unit spent.
 */
export function calculateValueForMoneyScore(
  bayesianRating: number,
  avgPriceVnd: number
): number {
  const priceInThousands = Math.max(15, avgPriceVnd / 1000);
  // Diminishing sensitivity to price: price^0.35
  const valueRatio = (bayesianRating * 100) / Math.pow(priceInThousands, 0.35);
  return Number(valueRatio.toFixed(1));
}

/**
 * Master Restaurant Scoring Function:
 * Integrates Bayesian quality, volume trust, budget affinity,
 * time-of-day meal fit, tourist-trap vs local authenticity, and proximity.
 */
export function evaluateRestaurant(
  restaurant: RestaurantItem,
  budgetPref: BudgetPreference,
  coordsOrContext?: { lat: number; lng: number } | RestaurantEvaluationContext | null
): RestaurantScoreBreakdown {
  const isContextObj =
    coordsOrContext !== null &&
    coordsOrContext !== undefined &&
    ('mealMoment' in coordsOrContext ||
      'destHour' in coordsOrContext ||
      'userCoords' in coordsOrContext);

  const userCoords = isContextObj
    ? (coordsOrContext as RestaurantEvaluationContext).userCoords
    : (coordsOrContext as { lat: number; lng: number } | null | undefined);
  const mealMoment = isContextObj
    ? (coordsOrContext as RestaurantEvaluationContext).mealMoment
    : undefined;
  const destHour = isContextObj
    ? (coordsOrContext as RestaurantEvaluationContext).destHour
    : undefined;

  const bayesianRating = calculateBayesianRating(restaurant.rating, restaurant.reviewsCount);
  const volumeBonus = calculateVolumeConfidenceBonus(restaurant.reviewsCount);
  const budgetMatchMultiplier = calculateBudgetAffinity(restaurant, budgetPref);
  const mealAffinity = calculateMealMomentAffinity(restaurant, mealMoment, destHour);
  const trapAssessment = evaluateTouristTrapSignal(restaurant);
  const valueScore = calculateValueForMoneyScore(bayesianRating, restaurant.avgPriceVnd);

  let distanceKm: number | undefined;
  let proximityMultiplier = 1.0;

  if (userCoords) {
    distanceKm = calculateDistanceKm(
      userCoords.lat,
      userCoords.lng,
      restaurant.lat,
      restaurant.lng
    );
    // Gradual proximity curve: walking distance boost, smooth decay when far away
    if (distanceKm <= 1.5) {
      proximityMultiplier = 1.03;
    } else if (distanceKm <= 4.0) {
      proximityMultiplier = 1.0;
    } else if (distanceKm <= 8.0) {
      proximityMultiplier = 0.96;
    } else {
      proximityMultiplier = 0.91;
    }
  }

  // Final Composite Score formula:
  // Base Score = BayesianRating * VolumeBonus
  // Adjusted Score = Base Score * Budget * MealMoment * Authenticity * Proximity
  const baseScore = bayesianRating * volumeBonus;
  const finalScore = Number(
    (
      baseScore *
      budgetMatchMultiplier *
      mealAffinity.multiplier *
      trapAssessment.multiplier *
      proximityMultiplier
    ).toFixed(3)
  );

  return {
    bayesianRating,
    volumeBonus,
    budgetMatchMultiplier,
    mealMomentMultiplier: mealAffinity.multiplier,
    mealMomentMatch: mealAffinity.match,
    authenticityMultiplier: trapAssessment.multiplier,
    authenticityStatus: trapAssessment.status,
    authenticityReason: trapAssessment.reason,
    valueScore,
    distanceKm: distanceKm !== undefined ? Number(distanceKm.toFixed(2)) : undefined,
    finalScore,
  };
}

/**
 * Sorts restaurants according to user choice and dining context.
 */
export function sortRestaurants(
  restaurants: RestaurantItem[],
  sortOption: RestaurantSortOption,
  budgetPref: BudgetPreference,
  coordsOrContext?: { lat: number; lng: number } | RestaurantEvaluationContext | null
): Array<{
  restaurant: RestaurantItem;
  breakdown: RestaurantScoreBreakdown;
}> {
  // Pre-calculate breakdown for all
  const scoredList = restaurants.map((r) => ({
    restaurant: r,
    breakdown: evaluateRestaurant(r, budgetPref, coordsOrContext),
  }));

  scoredList.sort((a, b) => {
    switch (sortOption) {
      case 'algorithm':
        // Primary: Algorithm composite score
        return b.breakdown.finalScore - a.breakdown.finalScore;

      case 'rating':
        // Prioritize Bayesian rating, tiebreaker review count
        if (b.breakdown.bayesianRating !== a.breakdown.bayesianRating) {
          return b.breakdown.bayesianRating - a.breakdown.bayesianRating;
        }
        return b.restaurant.reviewsCount - a.restaurant.reviewsCount;

      case 'reviews':
        // Total verified reviews volume
        if (b.restaurant.reviewsCount !== a.restaurant.reviewsCount) {
          return b.restaurant.reviewsCount - a.restaurant.reviewsCount;
        }
        return b.restaurant.rating - a.restaurant.rating;

      case 'distance':
        // Distance ascending
        if (a.breakdown.distanceKm !== undefined && b.breakdown.distanceKm !== undefined) {
          return a.breakdown.distanceKm - b.breakdown.distanceKm;
        }
        if (a.breakdown.distanceKm !== undefined) return -1;
        if (b.breakdown.distanceKm !== undefined) return 1;
        return b.breakdown.finalScore - a.breakdown.finalScore;

      case 'value':
        // Value for money score
        return b.breakdown.valueScore - a.breakdown.valueScore;

      case 'price_asc':
        // Lowest average price in VND first
        if (a.restaurant.avgPriceVnd !== b.restaurant.avgPriceVnd) {
          return a.restaurant.avgPriceVnd - b.restaurant.avgPriceVnd;
        }
        return b.breakdown.finalScore - a.breakdown.finalScore;

      default:
        return b.breakdown.finalScore - a.breakdown.finalScore;
    }
  });

  return scoredList;
}

/**
 * Budget preset labels and price boundaries
 */
export const BUDGET_TIER_CONFIG = {
  all: {
    label: 'Todos los presupuestos',
    shortLabel: 'Cualquier precio',
    description: 'Mejor restaurante global sin restricción de gasto',
    icon: '🌏',
  },
  budget: {
    label: 'Económico / Mochilero / Street Food',
    shortLabel: 'Económico (10k - 60k ₫)',
    description: 'Puestos callejeros legendarios, comida auténtica por menos de 3 €',
    icon: '🍜',
    maxVnd: 65000,
  },
  moderate: {
    label: 'Medio / Confort & Bistró',
    shortLabel: 'Medio (60k - 180k ₫)',
    description: 'Restaurantes con aire acondicionado, higiene y platos entre 3 € y 7 €',
    icon: '🥢',
    minVnd: 60000,
    maxVnd: 180000,
  },
  fine: {
    label: 'Gourmet / Experiencia & Michelin',
    shortLabel: 'Gourmet (> 180k ₫)',
    description: 'Estrellas Michelin, mansiones coloniales y degustación desde 7 €',
    icon: '⭐',
    minVnd: 180000,
  },
} as const;

export const CUISINE_OPTIONS_CONFIG: Array<{
  id: CuisineFilterType;
  label: string;
  icon: string;
  shortDescription: string;
}> = [
  { id: 'all', label: 'Todas', icon: '🍽️', shortDescription: 'Todo tipo de comida' },
  { id: 'local', label: 'Local & Típica', icon: '🥢', shortDescription: 'Phở, Bún Chả, Cơm Tấm, Cao Lầu' },
  { id: 'street_food', label: 'Street Food', icon: '🍜', shortDescription: 'Puestos callejeros & Bánh Mì' },
  { id: 'vegetarian', label: 'Vegetariana & Vegana', icon: '🌱', shortDescription: 'Comida Chay, Tofu & Plant-based' },
  { id: 'western', label: 'Occidental & Fusión', icon: '🍕', shortDescription: 'Pizza artesanal, Burger, Bistro' },
  { id: 'seafood', label: 'Marisco & Pescado', icon: '🦐', shortDescription: 'Hải Sản, Pescado a la brasa' },
  { id: 'cafe', label: 'Café & Postres', icon: '☕', shortDescription: 'Café de Huevo, Coco, Matcha & Dulces' },
];

/**
 * Robust Cuisine Filter matching function:
 * Works seamlessly with both curated offline catalog and live Google Places results!
 */
export function matchesCuisineFilter(
  restaurant: RestaurantItem,
  filter: CuisineFilterType
): boolean {
  if (filter === 'all') return true;

  // If explicit cuisine types array is defined
  if (restaurant.cuisineTypes && restaurant.cuisineTypes.includes(filter)) {
    return true;
  }

  const textToScan = [
    restaurant.name,
    restaurant.nameVi,
    restaurant.category,
    restaurant.mustOrderDish,
    restaurant.description,
    restaurant.travelerTips,
    restaurant.badgeLabel || '',
    ...(restaurant.specialties || []),
  ]
    .join(' ')
    .toLowerCase();

  switch (filter) {
    case 'vegetarian':
      return (
        textToScan.includes('chay') ||
        textToScan.includes('vegan') ||
        textToScan.includes('vegetar') ||
        textToScan.includes('tofu') ||
        textToScan.includes('đậu phụ') ||
        textToScan.includes('chickpea') ||
        textToScan.includes('plant-based') ||
        textToScan.includes('nấm')
      );

    case 'western':
      return (
        restaurant.category === 'Bistró / Fusión' ||
        textToScan.includes('pizza') ||
        textToScan.includes('4p') ||
        textToScan.includes('burger') ||
        textToScan.includes('pasta') ||
        textToScan.includes('bistró') ||
        textToScan.includes('bistro') ||
        textToScan.includes('fusión') ||
        textToScan.includes('fusion') ||
        textToScan.includes('occidental') ||
        textToScan.includes('italo') ||
        textToScan.includes('italiano') ||
        textToScan.includes('frances') ||
        textToScan.includes('francés') ||
        textToScan.includes('french') ||
        textToScan.includes('european') ||
        textToScan.includes('europeo') ||
        textToScan.includes('tapas') ||
        textToScan.includes('burrata') ||
        textToScan.includes('queso') ||
        textToScan.includes('cheese') ||
        textToScan.includes('truffle') ||
        textToScan.includes('steak')
      );

    case 'street_food':
      return (
        restaurant.category === 'Street Food / Puesto Callejero' ||
        restaurant.category === 'Bocadillos & Bánh Mì' ||
        textToScan.includes('bánh mì') ||
        textToScan.includes('banh mi') ||
        textToScan.includes('callejero') ||
        textToScan.includes('street food') ||
        textToScan.includes('vỉa hè') ||
        textToScan.includes('puesto') ||
        textToScan.includes('quẩy') ||
        textToScan.includes('bánh xèo') ||
        textToScan.includes('nem nướng') ||
        textToScan.includes('chả giò')
      );

    case 'seafood':
      return (
        textToScan.includes('hải sản') ||
        textToScan.includes('marisco') ||
        textToScan.includes('seafood') ||
        textToScan.includes('pescado') ||
        textToScan.includes('chả cá') ||
        textToScan.includes('cá hồi') ||
        textToScan.includes('cá tầm') ||
        textToScan.includes('cá lăng') ||
        textToScan.includes('tôm') ||
        textToScan.includes('cua') ||
        textToScan.includes('ghẹ') ||
        textToScan.includes('mực') ||
        textToScan.includes('ốc') ||
        textToScan.includes('sò') ||
        textToScan.includes('vieira') ||
        textToScan.includes('almeja') ||
        textToScan.includes('cangrejo') ||
        textToScan.includes('gamba') ||
        textToScan.includes('calamar')
      );

    case 'cafe':
      return (
        restaurant.category === 'Café de Especialidad' ||
        textToScan.includes('cà phê') ||
        textToScan.includes('café') ||
        textToScan.includes('cafe') ||
        textToScan.includes('coffee') ||
        textToScan.includes('trứng') ||
        textToScan.includes('egg coffee') ||
        textToScan.includes('chè') ||
        textToScan.includes('postre') ||
        textToScan.includes('tea') ||
        textToScan.includes('trà') ||
        textToScan.includes('smoothie') ||
        textToScan.includes('bakery')
      );

    case 'local':
      // Not exclusively western pizza/burger, includes typical Vietnamese cuisine
      return (
        !textToScan.includes('pizza') &&
        !textToScan.includes('burger') &&
        (restaurant.category === 'Restaurante Tradicional' ||
          restaurant.category === 'Street Food / Puesto Callejero' ||
          restaurant.category === 'Alta Cocina / Michelin' ||
          restaurant.category === 'Bocadillos & Bánh Mì' ||
          textToScan.includes('vietnam') ||
          textToScan.includes('phở') ||
          textToScan.includes('bún') ||
          textToScan.includes('cơm') ||
          textToScan.includes('cao lầu') ||
          textToScan.includes('mì quảng') ||
          textToScan.includes('lẩu') ||
          textToScan.includes('thịt'))
      );

    default:
      return true;
  }
}

/**
 * Normalizes text for accent-insensitive, punctuation-free search matching.
 */
export function normalizeSearchText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SEARCH_STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'en',
  'con',
  'para',
  'por',
  'un',
  'una',
  'y',
  'o',
  'comida',
  'restaurante',
  'restaurantes',
  'sitio',
  'sitios',
  'lugar',
  'comer',
]);

interface SearchSynonymGroup {
  triggers: string[];
  matches: string[];
  cuisineTypes?: CuisineFilterType[];
  maxPriceTier?: number;
}

const CULINARY_SYNONYM_GROUPS: SearchSynonymGroup[] = [
  {
    triggers: ['vegano', 'vegana', 'veganos', 'veganas', 'vegan', 'plant', 'plantbased', 'vegetal'],
    matches: ['vegan', 'vegano', 'vegana', 'veganos', 'veganas', 'chay', 'shojin', 'plant based', 'plantbased', 'tofu', 'vegetar', 'sin carne'],
    cuisineTypes: ['vegetarian'],
  },
  {
    triggers: ['vegetariano', 'vegetariana', 'vegetarianos', 'vegetarianas', 'vegetarian', 'veggie', 'chay'],
    matches: ['vegetar', 'vegan', 'chay', 'tofu', 'shojin', 'plant based', 'veggie', 'verdura', 'setas', 'nam'],
    cuisineTypes: ['vegetarian'],
  },
  {
    triggers: ['celiaco', 'celiaca', 'celiac', 'gluten'],
    matches: ['gluten', 'celiac', 'arroz', 'rice', 'pho', 'bun', 'sin gluten'],
  },
  {
    triggers: ['cafe', 'cafeteria', 'coffee', 'desayuno', 'merienda', 'postre', 'postres', 'dulce', 'matcha', 'te'],
    matches: ['cafe', 'coffee', 'ca phe', 'matcha', 'bakery', 'postre', 'te', 'tea', 'trung', 'che', 'smoothie', 'pastel'],
    cuisineTypes: ['cafe'],
  },
  {
    triggers: ['marisco', 'mariscos', 'pescado', 'seafood', 'sushi', 'sashimi'],
    matches: ['marisco', 'seafood', 'pescado', 'sushi', 'sashimi', 'hai san', 'gamba', 'cangrejo', 'calamar', 'atun', 'salmon', 'cha ca'],
    cuisineTypes: ['seafood'],
  },
  {
    triggers: ['callejero', 'callejera', 'street', 'barato', 'barata', 'economico', 'economica', 'mochilero'],
    matches: ['callejero', 'street food', 'banh mi', 'puesto', 'via he', 'economico', 'tapas', 'izakaya'],
    cuisineTypes: ['street_food'],
    maxPriceTier: 1,
  },
  {
    triggers: ['occidental', 'pizza', 'burger', 'hamburguesa', 'italiano', 'italiana', 'pasta', 'bistro', 'fusion'],
    matches: ['pizza', 'burger', 'hamburguesa', 'pasta', 'bistro', 'fusion', 'occidental', 'italo', 'italiano', 'burrata', 'queso'],
    cuisineTypes: ['western'],
  },
];

/**
 * Scores how directly a restaurant matches a search query:
 * - 2: Strong match in restaurant name, local name, category, or badge
 * - 1: Secondary match in description, specialties, tips, or cuisineTypes
 * - 0: No match
 */
export function getRestaurantSearchRelevance(
  restaurant: RestaurantItem,
  rawQuery: string
): number {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) return 1;

  const primaryHaystack = normalizeSearchText(
    [
      restaurant.name,
      restaurant.nameVi,
      restaurant.category,
      restaurant.badgeLabel || '',
    ].join(' ')
  );

  const fullHaystack = normalizeSearchText(
    [
      restaurant.name,
      restaurant.nameVi,
      restaurant.city,
      restaurant.district,
      restaurant.address || '',
      restaurant.category,
      restaurant.mustOrderDish,
      restaurant.description,
      restaurant.travelerTips,
      restaurant.badgeLabel || '',
      ...(restaurant.specialties || []),
      ...(restaurant.cuisineTypes || []),
    ].join(' ')
  );

  const matchesInText = (haystack: string, includeMetadata: boolean): boolean => {
    if (haystack.includes(normalizedQuery)) {
      return true;
    }

    const rawTokens = normalizedQuery.split(' ').filter((t) => t.length > 0);
    const meaningfulTokens = rawTokens.filter((t) => !SEARCH_STOP_WORDS.has(t));
    const tokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;

    return tokens.every((token) => {
      if (haystack.includes(token)) {
        return true;
      }

      for (const group of CULINARY_SYNONYM_GROUPS) {
        const triggered = group.triggers.some(
          (trig) => trig === token || (token.length >= 4 && (trig.startsWith(token) || token.startsWith(trig)))
        );
        if (!triggered) continue;

        if (
          includeMetadata &&
          group.cuisineTypes &&
          restaurant.cuisineTypes &&
          group.cuisineTypes.some((ct) => restaurant.cuisineTypes?.includes(ct))
        ) {
          return true;
        }

        if (
          includeMetadata &&
          typeof group.maxPriceTier === 'number' &&
          restaurant.priceTier <= group.maxPriceTier
        ) {
          return true;
        }

        if (group.matches.some((m) => haystack.includes(m))) {
          return true;
        }
      }

      if (token.length >= 5) {
        const stem = token.replace(/(es|os|as|o|a|s)$/, '');
        if (stem.length >= 4 && haystack.includes(stem)) {
          return true;
        }
      }

      return false;
    });
  };

  if (matchesInText(primaryHaystack, false)) return 2;
  if (matchesInText(fullHaystack, true)) return 1;
  return 0;
}

/**
 * Matches a restaurant against a free-text user search query (e.g. "vegano", "sin gluten", "café", "ramen").
 * Checks all rich fields with accent normalization and Spanish/English/local synonym expansion.
 */
export function matchesRestaurantSearchQuery(
  restaurant: RestaurantItem,
  rawQuery: string
): boolean {
  return getRestaurantSearchRelevance(restaurant, rawQuery) > 0;
}

