const EVENT_NAME = 'travel-fav-restaurants-changed';

function storageKeyFor(countryCode: string): string {
  return `travel_fav_restaurants_v1_${(countryCode || 'VN').trim().toUpperCase()}`;
}

export function getFavoriteRestaurantIds(countryCode: string): string[] {
  try {
    const raw = localStorage.getItem(storageKeyFor(countryCode));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveFavoriteRestaurantIds(countryCode: string, ids: string[]): string[] {
  const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean))).slice(0, 60);
  try {
    localStorage.setItem(storageKeyFor(countryCode), JSON.stringify(unique));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { countryCode, ids: unique } }));
    }
  } catch {
    // ignore storage errors
  }
  return unique;
}

export function toggleFavoriteRestaurantId(countryCode: string, restaurantId: string): string[] {
  const cleanId = restaurantId.trim();
  if (!cleanId) return getFavoriteRestaurantIds(countryCode);
  const current = getFavoriteRestaurantIds(countryCode);
  const exists = current.includes(cleanId);
  const next = exists ? current.filter((id) => id !== cleanId) : [cleanId, ...current];
  return saveFavoriteRestaurantIds(countryCode, next);
}

export function subscribeFavoriteRestaurants(
  countryCode: string,
  cb: (ids: string[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(getFavoriteRestaurantIds(countryCode));
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}
