import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export type UserRole = 'admin' | 'farmer' | 'business' | 'researcher' | 'general';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  district: string;
  location?: string;
  preferredProducts: string[];
  language: 'en' | 'hi';
  theme: 'light' | 'dark';
  alertsEnabled: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface UserProductRecord {
  id: string;
  ownerId: string;
  visibility: 'public' | 'private';
  name: string;
  category: string;
  district: string;
  unit: string;
  currentPrice: number;
  targetPrice?: number;
  quantityKg?: number;
  season?: string;
  isDemo?: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface MarketObservationRecord {
  id: string;
  ownerId: string;
  visibility: 'public' | 'private';
  product: string;
  district: string;
  mandi: string;
  observationDate: string;
  pricePerKg: number;
  demandIndex?: number;
  source?: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface NotificationRecord {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  category: 'price' | 'demand' | 'anomaly' | 'weather' | 'tourism' | 'system';
  severity: 'info' | 'warning' | 'high';
  read: boolean;
  createdAt?: Timestamp | unknown;
}

export interface ChatSessionRecord {
  id: string;
  ownerId: string;
  title: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface ChatMessageRecord {
  id: string;
  ownerId: string;
  sender: 'user' | 'assistant';
  content: string;
  groundedContext?: string;
  createdAt?: Timestamp | unknown;
}

export interface ProfitCalculationRecord {
  id: string;
  ownerId: string;
  product: string;
  district: string;
  quantityKg: number;
  productionCost?: number;
  transportCost?: number;
  packagingCost?: number;
  totalInvestment?: number;
  currentPrice?: number | null;
  currentPriceSource?: string | null;
  currentPriceDate?: string | null;
  forecastPrice?: number | null;
  forecastHorizonDays?: number;
  predictionTimestamp?: string | null;
  modelStatus?: string;
  expectedRevenue?: number | null;
  expectedPrice?: number | null;
  estimatedProfit: number | null;
  profitMarginPct: number | null;
  breakEvenPrice: number;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SavedReportRecord {
  id: string;
  ownerId: string;
  title: string;
  reportType: 'market' | 'demand' | 'price' | 'tourism' | 'comparison';
  district: string;
  summary: string;
  modelSource: string;
  createdAt?: Timestamp | unknown;
}

export interface PredictionLogRecord {
  id: string;
  ownerId: string;
  modelType: 'demand' | 'price' | 'yield' | 'anomaly' | 'seasonal';
  product: string;
  district: string;
  engineMode: string;
  summary: string;
  createdAt?: Timestamp | unknown;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export async function checkIsAdmin(uid: string, email?: string | null, emailVerified?: boolean): Promise<boolean> {
  if (emailVerified && email === 'vanshikagarg.20744@gmail.com') return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createOrSyncUserProfile(params: {
  uid: string;
  fullName: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  district: string;
  isAdminUser: boolean;
  language?: 'en' | 'hi';
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      return existingSnap.data() as UserProfile;
    }

    const safeRole: UserRole = params.isAdminUser
      ? 'admin'
      : params.role === 'admin'
      ? 'farmer'
      : params.role;

    const payload: Record<string, unknown> = {
      uid: params.uid,
      fullName: params.fullName.trim().slice(0, 120) || 'Himalayan User',
      email: params.email.trim().slice(0, 200),
      role: safeRole,
      district: params.district.trim().slice(0, 80) || 'Nainital',
      location: `${params.district}, Uttarakhand`.slice(0, 160),
      preferredProducts: ['Himalayan Apple', 'Raw Forest Honey', 'Mandua (Finger Millet)'],
      language: params.language === 'hi' ? 'hi' : 'en',
      theme: 'light',
      alertsEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.photoUrl) {
      payload.photoUrl = params.photoUrl.slice(0, 500);
    }
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'fullName' | 'photoUrl' | 'role' | 'district' | 'location' | 'preferredProducts' | 'language' | 'theme' | 'alertsEnabled'>>,
  isAdminUser: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.fullName !== undefined) cleanUpdates.fullName = updates.fullName.trim().slice(0, 120);
    if (updates.photoUrl !== undefined) cleanUpdates.photoUrl = updates.photoUrl.trim().slice(0, 500);
    if (updates.district !== undefined) cleanUpdates.district = updates.district.trim().slice(0, 80);
    if (updates.location !== undefined) cleanUpdates.location = updates.location.trim().slice(0, 160);
    if (updates.language !== undefined) cleanUpdates.language = updates.language;
    if (updates.theme !== undefined) cleanUpdates.theme = updates.theme;
    if (updates.alertsEnabled !== undefined) cleanUpdates.alertsEnabled = Boolean(updates.alertsEnabled);
    if (updates.preferredProducts !== undefined) {
      cleanUpdates.preferredProducts = updates.preferredProducts.slice(0, 10).map((p) => String(p).slice(0, 80));
    }
    if (updates.role !== undefined) {
      cleanUpdates.role = isAdminUser ? updates.role : updates.role === 'admin' ? 'farmer' : updates.role;
    }
    await updateDoc(doc(db, 'users', uid), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserProducts(uid: string): Promise<UserProductRecord[]> {
  const path = 'user_products';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProductRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserProduct(
  uid: string,
  input: {
    name: string;
    category: string;
    district: string;
    unit: string;
    currentPrice: number;
    targetPrice?: number;
    quantityKg?: number;
    season?: string;
  }
): Promise<UserProductRecord> {
  const id = makeDocId('prod');
  const path = `user_products/${id}`;
  try {
    const payload = {
      id,
      ownerId: uid,
      visibility: 'private' as const,
      name: input.name.trim().slice(0, 120),
      category: input.category.trim().slice(0, 60),
      district: input.district.trim().slice(0, 80),
      unit: input.unit.trim().slice(0, 30),
      currentPrice: Math.max(0, Number(input.currentPrice) || 0),
      targetPrice: Math.max(0, Number(input.targetPrice) || 0),
      quantityKg: Math.max(0, Number(input.quantityKg) || 0),
      season: (input.season || 'All Year').slice(0, 40),
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'user_products', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserProduct(id: string): Promise<void> {
  const path = `user_products/${id}`;
  try {
    await deleteDoc(doc(db, 'user_products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export class DuplicateObservationError extends Error {
  existing: MarketObservationRecord;
  constructor(existing: MarketObservationRecord, message?: string) {
    super(
      message ||
        `Duplicate observation detected for ${existing.product} at ${existing.mandi} (${existing.district}) on ${existing.observationDate}. You can edit the existing record instead.`
    );
    this.name = 'DuplicateObservationError';
    this.existing = existing;
  }
}

function normalizeCompositePart(value: unknown): string {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function hashPair(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function getObservationCompositeKey(params: {
  ownerId: string;
  product: string;
  district: string;
  mandi: string;
  observationDate: string;
}): string {
  return [
    params.ownerId.trim(),
    normalizeCompositePart(params.product),
    normalizeCompositePart(params.district),
    normalizeCompositePart(params.mandi),
    params.observationDate.trim(),
  ].join('|');
}

export function buildObservationDocId(params: {
  ownerId: string;
  product: string;
  district: string;
  mandi: string;
  observationDate: string;
}): string {
  const key = getObservationCompositeKey(params);
  const sig = hashPair(key);
  const uidPart = params.ownerId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 12) || 'user';
  const datePart = params.observationDate.replace(/[^0-9\-]/g, '').slice(0, 10) || '0000-00-00';
  return `obs_${uidPart}_${datePart}_${sig}`.slice(0, 128);
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeObservationDateValue(rawDate: unknown, createdAt: unknown): string {
  if (typeof rawDate === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawDate)) {
    return rawDate;
  }
  if (createdAt && typeof (createdAt as { toDate?: () => Date }).toDate === 'function') {
    return (createdAt as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  return todayIsoDate();
}

export async function listMarketObservations(uid: string): Promise<MarketObservationRecord[]> {
  const path = 'market_prices';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data() as Omit<MarketObservationRecord, 'id' | 'observationDate'> & { observationDate?: string };
      return {
        id: d.id,
        ...data,
        observationDate: normalizeObservationDateValue(data.observationDate, data.createdAt),
      } as MarketObservationRecord;
    });
    return items.sort((a, b) => {
      const dateCmp = b.observationDate.localeCompare(a.observationDate);
      if (dateCmp !== 0) return dateCmp;
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMarketObservationsForPair(
  uid: string,
  product: string,
  district: string
): Promise<MarketObservationRecord[]> {
  const path = 'market_prices';
  const targetProduct = normalizeCompositePart(product);
  const targetDistrict = normalizeCompositePart(district);
  try {
    const [ownSnap, publicSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, path), where('visibility', '==', 'public'), limit(100))),
    ]);

    const merged = new Map<string, MarketObservationRecord>();
    for (const snap of [ownSnap, publicSnap]) {
      for (const d of snap.docs) {
        const data = d.data() as Omit<MarketObservationRecord, 'id' | 'observationDate'> & { observationDate?: string };
        merged.set(d.id, {
          id: d.id,
          ...data,
          observationDate: normalizeObservationDateValue(data.observationDate, data.createdAt),
        } as MarketObservationRecord);
      }
    }

    return Array.from(merged.values())
      .filter(
        (item) =>
          normalizeCompositePart(item.product) === targetProduct &&
          normalizeCompositePart(item.district) === targetDistrict
      )
      .sort((a, b) => {
        const dateCmp = b.observationDate.localeCompare(a.observationDate);
        if (dateCmp !== 0) return dateCmp;
        const aUpd = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bUpd = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bUpd - aUpd;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMarketObservation(
  uid: string,
  input: {
    product: string;
    district: string;
    mandi: string;
    observationDate?: string;
    pricePerKg: number;
    demandIndex?: number;
    visibility?: 'public' | 'private';
  }
): Promise<MarketObservationRecord> {
  const cleanProduct = input.product.trim().slice(0, 120);
  const cleanDistrict = input.district.trim().slice(0, 80);
  const cleanMandi = input.mandi.trim().slice(0, 120);
  const cleanDate =
    input.observationDate && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.observationDate.trim())
      ? input.observationDate.trim()
      : todayIsoDate();
  const cleanPrice = Math.max(0.5, Number(input.pricePerKg) || 0);
  const cleanDemand = Math.max(0, Math.min(1000, Number(input.demandIndex ?? 70)));

  const compositeId = buildObservationDocId({
    ownerId: uid,
    product: cleanProduct,
    district: cleanDistrict,
    mandi: cleanMandi,
    observationDate: cleanDate,
  });
  const targetCompositeKey = getObservationCompositeKey({
    ownerId: uid,
    product: cleanProduct,
    district: cleanDistrict,
    mandi: cleanMandi,
    observationDate: cleanDate,
  });
  const path = `market_prices/${compositeId}`;

  try {
    // Also detect duplicates against any legacy random-ID observations owned by the same user
    const existingList = await listMarketObservations(uid);
    const legacyDup = existingList.find(
      (item) =>
        getObservationCompositeKey({
          ownerId: item.ownerId,
          product: item.product,
          district: item.district,
          mandi: item.mandi,
          observationDate: item.observationDate,
        }) === targetCompositeKey
    );
    if (legacyDup) {
      throw new DuplicateObservationError(legacyDup);
    }

    const obsRef = doc(db, 'market_prices', compositeId);
    const payloadBase = {
      ownerId: uid,
      visibility: input.visibility ?? ('private' as const),
      product: cleanProduct,
      district: cleanDistrict,
      mandi: cleanMandi,
      observationDate: cleanDate,
      pricePerKg: cleanPrice,
      demandIndex: cleanDemand,
      source: 'User Mandi Observation',
    };

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(obsRef);
      if (snap.exists()) {
        const data = snap.data() as Omit<MarketObservationRecord, 'id'>;
        throw new DuplicateObservationError({
          id: snap.id,
          ...data,
          observationDate: normalizeObservationDateValue(data.observationDate, data.createdAt),
        });
      }
      tx.set(obsRef, {
        ...payloadBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const createdSnap = await getDoc(obsRef);
    const createdData = createdSnap.exists() ? (createdSnap.data() as Omit<MarketObservationRecord, 'id'>) : payloadBase;
    return {
      id: compositeId,
      ...createdData,
      observationDate: cleanDate,
    };
  } catch (error) {
    if (error instanceof DuplicateObservationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMarketObservation(
  uid: string,
  existingRecord: MarketObservationRecord,
  updates: {
    product: string;
    district: string;
    mandi: string;
    observationDate: string;
    pricePerKg: number;
    demandIndex?: number;
  }
): Promise<MarketObservationRecord> {
  const cleanProduct = updates.product.trim().slice(0, 120);
  const cleanDistrict = updates.district.trim().slice(0, 80);
  const cleanMandi = updates.mandi.trim().slice(0, 120);
  const cleanDate =
    updates.observationDate && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(updates.observationDate.trim())
      ? updates.observationDate.trim()
      : existingRecord.observationDate || todayIsoDate();
  const cleanPrice = Math.max(0.5, Number(updates.pricePerKg) || 0);
  const cleanDemand = Math.max(0, Math.min(1000, Number(updates.demandIndex ?? existingRecord.demandIndex ?? 70)));

  const oldKey = getObservationCompositeKey({
    ownerId: uid,
    product: existingRecord.product,
    district: existingRecord.district,
    mandi: existingRecord.mandi,
    observationDate: existingRecord.observationDate,
  });
  const newKey = getObservationCompositeKey({
    ownerId: uid,
    product: cleanProduct,
    district: cleanDistrict,
    mandi: cleanMandi,
    observationDate: cleanDate,
  });
  const nextDocId = buildObservationDocId({
    ownerId: uid,
    product: cleanProduct,
    district: cleanDistrict,
    mandi: cleanMandi,
    observationDate: cleanDate,
  });

  const path = `market_prices/${existingRecord.id}`;

  try {
    if (oldKey === newKey) {
      const ref = doc(db, 'market_prices', existingRecord.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          throw new Error('This observation no longer exists in Firestore.');
        }
        tx.update(ref, {
          product: cleanProduct,
          district: cleanDistrict,
          mandi: cleanMandi,
          observationDate: cleanDate,
          pricePerKg: cleanPrice,
          demandIndex: cleanDemand,
          updatedAt: serverTimestamp(),
        });
      });
      return {
        ...existingRecord,
        product: cleanProduct,
        district: cleanDistrict,
        mandi: cleanMandi,
        observationDate: cleanDate,
        pricePerKg: cleanPrice,
        demandIndex: cleanDemand,
      };
    }

    // Composite key changed — verify no collision with existing records first
    const allMine = await listMarketObservations(uid);
    const collision = allMine.find(
      (item) =>
        item.id !== existingRecord.id &&
        getObservationCompositeKey({
          ownerId: item.ownerId,
          product: item.product,
          district: item.district,
          mandi: item.mandi,
          observationDate: item.observationDate,
        }) === newKey
    );
    if (collision) {
      throw new DuplicateObservationError(collision);
    }

    const oldRef = doc(db, 'market_prices', existingRecord.id);
    const newRef = doc(db, 'market_prices', nextDocId);
    const nextPayload = {
      ownerId: uid,
      visibility: existingRecord.visibility || ('private' as const),
      product: cleanProduct,
      district: cleanDistrict,
      mandi: cleanMandi,
      observationDate: cleanDate,
      pricePerKg: cleanPrice,
      demandIndex: cleanDemand,
      source: existingRecord.source || 'User Mandi Observation',
    };

    await runTransaction(db, async (tx) => {
      const oldSnap = await tx.get(oldRef);
      if (!oldSnap.exists()) {
        throw new Error('This observation no longer exists in Firestore.');
      }
      if (nextDocId !== existingRecord.id) {
        const newSnap = await tx.get(newRef);
        if (newSnap.exists()) {
          const data = newSnap.data() as Omit<MarketObservationRecord, 'id'>;
          throw new DuplicateObservationError({
            id: newSnap.id,
            ...data,
            observationDate: normalizeObservationDateValue(data.observationDate, data.createdAt),
          });
        }
        tx.set(newRef, {
          ...nextPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.delete(oldRef);
      } else {
        tx.update(oldRef, {
          ...nextPayload,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return {
      id: nextDocId,
      ...nextPayload,
    };
  } catch (error) {
    if (error instanceof DuplicateObservationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMarketObservation(id: string): Promise<void> {
  const path = `market_prices/${id}`;
  try {
    await deleteDoc(doc(db, 'market_prices', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listNotifications(uid: string): Promise<NotificationRecord[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNotification(
  uid: string,
  input: Omit<NotificationRecord, 'id' | 'ownerId' | 'createdAt'>
): Promise<NotificationRecord> {
  const id = makeDocId('notif');
  const path = `notifications/${id}`;
  try {
    const payload = {
      ownerId: uid,
      title: input.title.trim().slice(0, 160),
      message: input.message.trim().slice(0, 600),
      category: input.category,
      severity: input.severity,
      read: Boolean(input.read),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'notifications', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listChatSessions(uid: string): Promise<ChatSessionRecord[]> {
  const path = 'chat_sessions';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatSessionRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createChatSession(uid: string, title: string): Promise<ChatSessionRecord> {
  const id = makeDocId('chat');
  const path = `chat_sessions/${id}`;
  try {
    const payload = {
      ownerId: uid,
      title: title.trim().slice(0, 160) || 'Himalayan Market Consultation',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'chat_sessions', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  const path = `chat_sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'chat_sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listChatMessages(sessionId: string): Promise<ChatMessageRecord[]> {
  const path = `chat_sessions/${sessionId}/messages`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessageRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addChatMessage(
  sessionId: string,
  uid: string,
  input: { sender: 'user' | 'assistant'; content: string; groundedContext?: string }
): Promise<ChatMessageRecord> {
  const id = makeDocId('msg');
  const path = `chat_sessions/${sessionId}/messages/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      sender: input.sender,
      content: input.content.slice(0, 8000),
      createdAt: serverTimestamp(),
    };
    if (input.groundedContext) {
      payload.groundedContext = input.groundedContext.slice(0, 1000);
    }
    await setDoc(doc(db, 'chat_sessions', sessionId, 'messages', id), payload);
    return { id, ownerId: uid, sender: input.sender, content: input.content, groundedContext: input.groundedContext };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listProfitCalculations(uid: string): Promise<ProfitCalculationRecord[]> {
  const path = 'profit_calculations';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const prodCost = Number(raw.productionCost ?? 0);
      const transCost = Number(raw.transportCost ?? 0);
      const packCost = Number(raw.packagingCost ?? 0);
      const totalInv = typeof raw.totalInvestment === 'number' ? raw.totalInvestment : prodCost + transCost + packCost;
      const legacyExpectedPrice = typeof raw.expectedPrice === 'number' ? raw.expectedPrice : null;
      const forecastPrice = raw.forecastPrice === null
        ? null
        : typeof raw.forecastPrice === 'number'
        ? raw.forecastPrice
        : legacyExpectedPrice;
      const qty = Math.max(1, Number(raw.quantityKg ?? 1));
      const expectedRevenue = raw.expectedRevenue === null
        ? null
        : typeof raw.expectedRevenue === 'number'
        ? raw.expectedRevenue
        : forecastPrice !== null
        ? Number((qty * forecastPrice).toFixed(2))
        : null;

      return {
        id: d.id,
        ownerId: String(raw.ownerId || uid),
        product: String(raw.product || ''),
        district: String(raw.district || ''),
        quantityKg: qty,
        productionCost: prodCost,
        transportCost: transCost,
        packagingCost: packCost,
        totalInvestment: totalInv,
        currentPrice: raw.currentPrice === null ? null : typeof raw.currentPrice === 'number' ? raw.currentPrice : null,
        currentPriceSource: typeof raw.currentPriceSource === 'string' ? raw.currentPriceSource : null,
        currentPriceDate: typeof raw.currentPriceDate === 'string' ? raw.currentPriceDate : null,
        forecastPrice,
        forecastHorizonDays: typeof raw.forecastHorizonDays === 'number' ? raw.forecastHorizonDays : 30,
        predictionTimestamp: typeof raw.predictionTimestamp === 'string' ? raw.predictionTimestamp : null,
        modelStatus: typeof raw.modelStatus === 'string' ? raw.modelStatus : 'Legacy Saved Record',
        expectedRevenue,
        expectedPrice: legacyExpectedPrice,
        estimatedProfit: raw.estimatedProfit === null ? null : typeof raw.estimatedProfit === 'number' ? raw.estimatedProfit : null,
        profitMarginPct: raw.profitMarginPct === null ? null : typeof raw.profitMarginPct === 'number' ? raw.profitMarginPct : null,
        breakEvenPrice: Number(raw.breakEvenPrice ?? 0),
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      } as ProfitCalculationRecord;
    });

    return rows.sort((a, b) => {
      const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProfitCalculation(
  uid: string,
  input: Omit<ProfitCalculationRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<ProfitCalculationRecord> {
  const id = makeDocId('calc');
  const path = `profit_calculations/${id}`;
  try {
    const qty = Math.max(0.01, Number(input.quantityKg));
    const productionCost = Math.max(0, Number(input.productionCost ?? 0));
    const transportCost = Math.max(0, Number(input.transportCost ?? 0));
    const packagingCost = Math.max(0, Number(input.packagingCost ?? 0));
    const totalInvestment = Math.max(0, Number(input.totalInvestment ?? productionCost + transportCost + packagingCost));

    const payload = {
      ownerId: uid,
      product: input.product.slice(0, 120),
      district: input.district.slice(0, 80),
      quantityKg: qty,
      productionCost,
      transportCost,
      packagingCost,
      totalInvestment,
      currentPrice: input.currentPrice === null || input.currentPrice === undefined ? null : Math.max(0, Number(input.currentPrice)),
      currentPriceSource: input.currentPriceSource ? String(input.currentPriceSource).slice(0, 160) : null,
      currentPriceDate: input.currentPriceDate ? String(input.currentPriceDate).slice(0, 40) : null,
      forecastPrice: input.forecastPrice === null || input.forecastPrice === undefined ? null : Math.max(0, Number(input.forecastPrice)),
      forecastHorizonDays: Number(input.forecastHorizonDays ?? 30),
      predictionTimestamp: input.predictionTimestamp ? String(input.predictionTimestamp).slice(0, 64) : null,
      modelStatus: String(input.modelStatus || 'Unavailable').slice(0, 120),
      expectedRevenue: input.expectedRevenue === null || input.expectedRevenue === undefined ? null : Math.max(0, Number(input.expectedRevenue)),
      estimatedProfit: input.estimatedProfit === null || input.estimatedProfit === undefined ? null : Number(input.estimatedProfit),
      profitMarginPct: input.profitMarginPct === null || input.profitMarginPct === undefined ? null : Number(input.profitMarginPct),
      breakEvenPrice: Number(input.breakEvenPrice),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'profit_calculations', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProfitCalculation(
  id: string,
  input: Omit<ProfitCalculationRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `profit_calculations/${id}`;
  try {
    const qty = Math.max(0.01, Number(input.quantityKg));
    const productionCost = Math.max(0, Number(input.productionCost ?? 0));
    const transportCost = Math.max(0, Number(input.transportCost ?? 0));
    const packagingCost = Math.max(0, Number(input.packagingCost ?? 0));
    const totalInvestment = Math.max(0, Number(input.totalInvestment ?? productionCost + transportCost + packagingCost));

    const payload = {
      product: input.product.slice(0, 120),
      district: input.district.slice(0, 80),
      quantityKg: qty,
      productionCost,
      transportCost,
      packagingCost,
      totalInvestment,
      currentPrice: input.currentPrice === null || input.currentPrice === undefined ? null : Math.max(0, Number(input.currentPrice)),
      currentPriceSource: input.currentPriceSource ? String(input.currentPriceSource).slice(0, 160) : null,
      currentPriceDate: input.currentPriceDate ? String(input.currentPriceDate).slice(0, 40) : null,
      forecastPrice: input.forecastPrice === null || input.forecastPrice === undefined ? null : Math.max(0, Number(input.forecastPrice)),
      forecastHorizonDays: Number(input.forecastHorizonDays ?? 30),
      predictionTimestamp: input.predictionTimestamp ? String(input.predictionTimestamp).slice(0, 64) : null,
      modelStatus: String(input.modelStatus || 'Unavailable').slice(0, 120),
      expectedRevenue: input.expectedRevenue === null || input.expectedRevenue === undefined ? null : Math.max(0, Number(input.expectedRevenue)),
      estimatedProfit: input.estimatedProfit === null || input.estimatedProfit === undefined ? null : Number(input.estimatedProfit),
      profitMarginPct: input.profitMarginPct === null || input.profitMarginPct === undefined ? null : Number(input.profitMarginPct),
      breakEvenPrice: Number(input.breakEvenPrice),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'profit_calculations', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProfitCalculation(id: string): Promise<void> {
  const path = `profit_calculations/${id}`;
  try {
    await deleteDoc(doc(db, 'profit_calculations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSavedReports(uid: string): Promise<SavedReportRecord[]> {
  const path = 'saved_reports';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedReportRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveReportMetadata(
  uid: string,
  input: Omit<SavedReportRecord, 'id' | 'ownerId' | 'createdAt'>
): Promise<SavedReportRecord> {
  const id = makeDocId('rep');
  const path = `saved_reports/${id}`;
  try {
    const payload = {
      ownerId: uid,
      title: input.title.slice(0, 180),
      reportType: input.reportType,
      district: input.district.slice(0, 80),
      summary: input.summary.slice(0, 2000),
      modelSource: input.modelSource.slice(0, 120),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'saved_reports', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSavedReport(id: string): Promise<void> {
  const path = `saved_reports/${id}`;
  try {
    await deleteDoc(doc(db, 'saved_reports', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listPredictionLogs(uid: string, isAdminUser: boolean): Promise<PredictionLogRecord[]> {
  const path = 'prediction_logs';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PredictionLogRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logPredictionRun(
  uid: string,
  input: Omit<PredictionLogRecord, 'id' | 'ownerId' | 'createdAt'>
): Promise<void> {
  const id = makeDocId('log');
  const path = `prediction_logs/${id}`;
  try {
    await setDoc(doc(db, 'prediction_logs', id), {
      ownerId: uid,
      modelType: input.modelType,
      product: input.product.slice(0, 120),
      district: input.district.slice(0, 80),
      engineMode: input.engineMode.slice(0, 80),
      summary: input.summary.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
