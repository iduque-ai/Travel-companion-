import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildCountrySnapshotPayload,
  buildSharedExpensePayload,
  buildSharedStopPayload,
  CountrySnapshotInput,
  generateInviteCode,
  normalizeInviteCode,
  SharedExpenseCategory,
  SharedExpenseInput,
  SharedStopInput,
} from './cloudSyncHelpers';

export interface CloudCountrySnapshot {
  countryCode: string;
  ownerId: string;
  hotelName?: string;
  hotelAddress?: string;
  hotelLocalAddress?: string;
  hotelCity?: string;
  hotelLat?: number;
  hotelLng?: number;
  allergyIds: string[];
  checklistDoneIds: string[];
  customChecklistLabels: string[];
  favoriteRestaurantIds: string[];
  updatedAtMs: number;
}

export interface UserTripRefDoc {
  tripId: string;
  title: string;
  countryCode: string;
  role: 'owner' | 'member';
  joinedAtMs: number;
}

export interface SharedTripDoc {
  tripId: string;
  title: string;
  countryCode: string;
  ownerId: string;
  ownerName: string;
  hotelName?: string;
  hotelAddress?: string;
}

export interface SharedTripMemberDoc {
  uid: string;
  displayName: string;
  role: 'owner' | 'member';
}

export interface SharedTripExpenseDoc {
  id: string;
  label: string;
  category: SharedExpenseCategory;
  amountLocal: number;
  amountHome: number;
  currencyCode: string;
  paidByUid: string;
  paidByName: string;
  createdAtMs: number;
}

export interface SharedTripStopDoc {
  id: string;
  dayNumber: number;
  title: string;
  notes?: string;
  timeSlot?: string;
  isVisited: boolean;
  addedByUid: string;
}

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function backupCountryToCloud(
  uid: string,
  countryCode: string,
  input: CountrySnapshotInput
): Promise<void> {
  const cleanCode = countryCode.trim().toUpperCase();
  const path = `users/${uid}/countrySnapshots/${cleanCode}`;
  const payload = buildCountrySnapshotPayload(uid, cleanCode, input);
  try {
    await setDoc(doc(db, 'users', uid, 'countrySnapshots', cleanCode), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function restoreCountryFromCloud(
  uid: string,
  countryCode: string
): Promise<CloudCountrySnapshot | null> {
  const cleanCode = countryCode.trim().toUpperCase();
  const path = `users/${uid}/countrySnapshots/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'countrySnapshots', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      countryCode: String(data.countryCode || cleanCode),
      ownerId: String(data.ownerId || uid),
      hotelName: typeof data.hotelName === 'string' ? data.hotelName : undefined,
      hotelAddress: typeof data.hotelAddress === 'string' ? data.hotelAddress : undefined,
      hotelLocalAddress: typeof data.hotelLocalAddress === 'string' ? data.hotelLocalAddress : undefined,
      hotelCity: typeof data.hotelCity === 'string' ? data.hotelCity : undefined,
      hotelLat: typeof data.hotelLat === 'number' ? data.hotelLat : undefined,
      hotelLng: typeof data.hotelLng === 'number' ? data.hotelLng : undefined,
      allergyIds: Array.isArray(data.allergyIds) ? data.allergyIds.filter((s): s is string => typeof s === 'string') : [],
      checklistDoneIds: Array.isArray(data.checklistDoneIds) ? data.checklistDoneIds.filter((s): s is string => typeof s === 'string') : [],
      customChecklistLabels: Array.isArray(data.customChecklistLabels) ? data.customChecklistLabels.filter((s): s is string => typeof s === 'string') : [],
      favoriteRestaurantIds: Array.isArray(data.favoriteRestaurantIds) ? data.favoriteRestaurantIds.filter((s): s is string => typeof s === 'string') : [],
      updatedAtMs: timestampToMs(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createSharedTrip(
  uid: string,
  displayName: string,
  title: string,
  countryCode: string,
  hotel?: { name?: string; address?: string }
): Promise<SharedTripDoc> {
  const cleanTitle = title.trim().slice(0, 120);
  if (!cleanTitle) {
    throw new Error('Escribe un nombre para el viaje compartido.');
  }
  const cleanCode = countryCode.trim().toUpperCase().slice(0, 8);
  const cleanName = (displayName || 'Viajero').trim().slice(0, 120) || 'Viajero';
  const tripId = generateInviteCode(cleanCode);
  const path = `sharedTrips/${tripId}`;

  const tripPayload: Record<string, unknown> = {
    title: cleanTitle,
    countryCode: cleanCode,
    ownerId: uid,
    ownerName: cleanName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (hotel?.name?.trim()) {
    tripPayload.hotelName = hotel.name.trim().slice(0, 160);
  }
  if (hotel?.address?.trim()) {
    tripPayload.hotelAddress = hotel.address.trim().slice(0, 300);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'sharedTrips', tripId), tripPayload);
    batch.set(doc(db, 'sharedTrips', tripId, 'members', uid), {
      uid,
      displayName: cleanName,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'tripRefs', tripId), {
      tripId,
      title: cleanTitle,
      countryCode: cleanCode,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      tripId,
      title: cleanTitle,
      countryCode: cleanCode,
      ownerId: uid,
      ownerName: cleanName,
      hotelName: hotel?.name?.trim() || undefined,
      hotelAddress: hotel?.address?.trim() || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinSharedTrip(
  uid: string,
  displayName: string,
  rawInviteCode: string
): Promise<SharedTripDoc> {
  const tripId = normalizeInviteCode(rawInviteCode);
  if (!tripId) {
    throw new Error('Introduce un código de viaje válido (ejemplo: JP-7K3M9A).');
  }
  const cleanName = (displayName || 'Viajero').trim().slice(0, 120) || 'Viajero';
  const tripPath = `sharedTrips/${tripId}`;

  let tripSnap;
  try {
    tripSnap = await getDoc(doc(db, 'sharedTrips', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, tripPath);
  }

  if (!tripSnap.exists()) {
    throw new Error(`No encontramos ningún viaje con el código ${tripId}. Comprueba las letras y vuelve a probar.`);
  }

  const tripData = tripSnap.data();
  const isOwner = tripData.ownerId === uid;
  const role: 'owner' | 'member' = isOwner ? 'owner' : 'member';
  const tripTitle = String(tripData.title || `Viaje ${tripId}`).slice(0, 120);
  const countryCode = String(tripData.countryCode || 'VN').slice(0, 8);

  // Check if user already has a tripRef so we don't try to overwrite immutable membership doc
  let alreadyHasRef = false;
  try {
    const existingRef = await getDoc(doc(db, 'users', uid, 'tripRefs', tripId));
    alreadyHasRef = existingRef.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/tripRefs/${tripId}`);
  }

  if (!alreadyHasRef) {
    try {
      const batch = writeBatch(db);
      if (!isOwner) {
        batch.set(doc(db, 'sharedTrips', tripId, 'members', uid), {
          uid,
          displayName: cleanName,
          role: 'member',
          joinedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'users', uid, 'tripRefs', tripId), {
        tripId,
        title: tripTitle,
        countryCode,
        role,
        joinedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${tripPath}/members/${uid}`);
    }
  }

  return {
    tripId,
    title: tripTitle,
    countryCode,
    ownerId: String(tripData.ownerId || ''),
    ownerName: String(tripData.ownerName || 'Organizador'),
    hotelName: typeof tripData.hotelName === 'string' ? tripData.hotelName : undefined,
    hotelAddress: typeof tripData.hotelAddress === 'string' ? tripData.hotelAddress : undefined,
  };
}

export async function leaveSharedTrip(uid: string, tripId: string, isOwner: boolean): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'tripRefs', tripId));
    if (!isOwner) {
      await deleteDoc(doc(db, 'sharedTrips', tripId, 'members', uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/tripRefs/${tripId}`);
  }
}

export async function addSharedExpense(
  tripId: string,
  uid: string,
  paidByName: string,
  input: SharedExpenseInput
): Promise<void> {
  const path = `sharedTrips/${tripId}/expenses`;
  const payload = buildSharedExpensePayload(uid, paidByName, input);
  try {
    await addDoc(collection(db, 'sharedTrips', tripId, 'expenses'), {
      ...payload,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSharedExpense(tripId: string, expenseId: string): Promise<void> {
  const path = `sharedTrips/${tripId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'sharedTrips', tripId, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addSharedStop(
  tripId: string,
  uid: string,
  input: SharedStopInput
): Promise<void> {
  const path = `sharedTrips/${tripId}/stops`;
  const payload = buildSharedStopPayload(uid, input);
  try {
    await addDoc(collection(db, 'sharedTrips', tripId, 'stops'), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleSharedStop(
  tripId: string,
  stopId: string,
  nextVisited: boolean
): Promise<void> {
  const path = `sharedTrips/${tripId}/stops/${stopId}`;
  try {
    await updateDoc(doc(db, 'sharedTrips', tripId, 'stops', stopId), {
      isVisited: nextVisited,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedStop(tripId: string, stopId: string): Promise<void> {
  const path = `sharedTrips/${tripId}/stops/${stopId}`;
  try {
    await deleteDoc(doc(db, 'sharedTrips', tripId, 'stops', stopId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserTripRefs(
  uid: string,
  onData: (refs: UserTripRefDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/tripRefs`;
  const q = query(collection(db, 'users', uid, 'tripRefs'), orderBy('joinedAt', 'desc'), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: UserTripRefDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          tripId: String(data.tripId || d.id),
          title: String(data.title || 'Viaje compartido'),
          countryCode: String(data.countryCode || 'VN'),
          role: data.role === 'owner' ? 'owner' : 'member',
          joinedAtMs: timestampToMs(data.joinedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export function subscribeSharedTripExpenses(
  tripId: string,
  onData: (expenses: SharedTripExpenseDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `sharedTrips/${tripId}/expenses`;
  const q = query(
    collection(db, 'sharedTrips', tripId, 'expenses'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SharedTripExpenseDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          label: String(data.label || ''),
          category: (data.category as SharedExpenseCategory) || 'other',
          amountLocal: Number(data.amountLocal || 0),
          amountHome: Number(data.amountHome || 0),
          currencyCode: String(data.currencyCode || 'EUR'),
          paidByUid: String(data.paidByUid || ''),
          paidByName: String(data.paidByName || 'Viajero'),
          createdAtMs: timestampToMs(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export function subscribeSharedTripStops(
  tripId: string,
  onData: (stops: SharedTripStopDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `sharedTrips/${tripId}/stops`;
  const q = query(
    collection(db, 'sharedTrips', tripId, 'stops'),
    orderBy('dayNumber', 'asc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SharedTripStopDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          dayNumber: Number(data.dayNumber || 1),
          title: String(data.title || ''),
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          timeSlot: typeof data.timeSlot === 'string' ? data.timeSlot : undefined,
          isVisited: Boolean(data.isVisited),
          addedByUid: String(data.addedByUid || ''),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export function subscribeSharedTripMembers(
  tripId: string,
  onData: (members: SharedTripMemberDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `sharedTrips/${tripId}/members`;
  const q = query(collection(db, 'sharedTrips', tripId, 'members'), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SharedTripMemberDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Viajero'),
          role: data.role === 'owner' ? 'owner' : 'member',
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}
