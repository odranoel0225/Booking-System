import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_EMPLOYEE_PERMISSIONS, normalizeAccessControl } from './authUtils';
import { normalizeSafeProofUrl } from './blockListUtils';
import {
  DEFAULT_CATEGORY_RATES,
  DEFAULT_SERVICE_FEES,
  PREVIOUS_STORAGE_KEY,
  RESERVATION_FEE_AMOUNT,
  STORAGE_KEY,
  normalizeHeroBanner,
} from './constants';
import {
  BOOTSTRAPPED_ADMIN_EMAILS,
  OperationType,
  db,
  handleFirestoreError,
  normalizePortalUsername,
} from './firebase';
import type {
  AccessControlState,
  BlockListEntry,
  BlockListReason,
  BlockListSeverity,
  Booking,
  BookingSource,
  BookingStatus,
  CategoryRatesMap,
  ExpenseCategory,
  HeroBannerConfig,
  PaymentQrConfig,
  PermissionKey,
  ServiceFees,
  StaffAccount,
  SubconAccount,
  SubconExpense,
  TraccarConfig,
  Vehicle,
  VehicleExpense,
  VehicleUnavailableRange,
  WorkspaceState,
} from './types';
import {
  extractBookingSeqByYear,
  generateBookingReference,
  getManilaNowInput,
  getNorthBicolRate,
  renumberBookingsChronologically,
  syncBookingStatusesByTime,
} from './utils';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const MAX_DATA_URL_CHARS = 480_000;

export function sanitizeId(raw: string | undefined, prefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  if (cleaned && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampNum(val: unknown, max: number, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(max, n));
}

function sanitizeSeqByYear(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}$/.test(k)) {
      const n = Math.floor(clampNum(v, 999_999, 0));
      if (n > 0) out[k] = n;
    }
  }
  return out;
}

function sanitizeUnavailableDates(
  raw: unknown,
  includeReason: boolean
): VehicleUnavailableRange[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: VehicleUnavailableRange[] = [];
  for (let i = 0; i < raw.length && cleaned.length < 50; i += 1) {
    const item = raw[i] as Partial<VehicleUnavailableRange> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const start = clampStr(item.start?.trim(), 32);
    const end = clampStr(item.end?.trim(), 32);
    if (start.length < 10 || end.length < 10 || !(end > start)) continue;
    const entry: VehicleUnavailableRange = {
      id: sanitizeId(item.id, `blk-${i + 1}`),
      start,
      end,
    };
    if (includeReason && item.reason?.trim()) {
      entry.reason = clampStr(item.reason.trim(), 160);
    }
    cleaned.push(entry);
  }
  cleaned.sort((a, b) => a.start.localeCompare(b.start));
  return cleaned;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Automatically shrinks large base64 data URLs using an offscreen canvas so
 * documents always stay comfortably below Firestore's 1 MB document size limit.
 */
export async function compressDataUrlIfNeeded(
  dataUrl: string | undefined,
  maxChars = MAX_DATA_URL_CHARS
): Promise<string | undefined> {
  if (!dataUrl || typeof dataUrl !== 'string') return undefined;
  if (dataUrl.length <= maxChars) return dataUrl;
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return undefined;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 1280;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        for (const quality of [0.8, 0.65, 0.5, 0.35]) {
          const out = canvas.toDataURL('image/jpeg', quality);
          if (out.length <= maxChars) {
            resolve(out);
            return;
          }
        }
        // Final smaller resize fallback
        canvas.width = Math.max(1, Math.round(canvas.width * 0.65));
        canvas.height = Math.max(1, Math.round(canvas.height * 0.65));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const finalOut = canvas.toDataURL('image/jpeg', 0.5);
        resolve(finalOut.length <= maxChars ? finalOut : undefined);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

export async function sanitizeVehicle(v: Vehicle): Promise<Vehicle> {
  const id = sanitizeId(v.id, 'veh');
  const photoDataUrl = await compressDataUrlIfNeeded(v.photoDataUrl);
  const cleaned: Vehicle = {
    id,
    name: clampStr(v.name?.trim(), 120) || 'Unnamed vehicle',
    plate: clampStr(v.plate?.trim(), 40),
    type: clampStr(v.type?.trim(), 40) || 'Sedan',
    ownership: v.ownership === 'subcon' ? 'subcon' : 'owned',
    rate12: clampNum(v.rate12, 1_000_000, 0),
    rate: clampNum(v.rate, 1_000_000, 0),
    condition: v.condition === 'Maintenance' ? 'Maintenance' : 'Ready',
    draft: Boolean(v.draft),
    onlineBooking: Boolean(v.onlineBooking),
    imei: clampStr(v.imei, 64),
    traccarId: clampStr(v.traccarId, 64),
    location: clampStr(v.location, 200),
    locationUpdated: clampStr(v.locationUpdated, 40) || getManilaNowInput(),
    notes: clampStr(v.notes, 1000),
  };

  if (v.year) cleaned.year = clampStr(v.year, 10);
  if (v.color) cleaned.color = clampStr(v.color, 60);
  if (v.seats) cleaned.seats = clampStr(v.seats, 20);
  const nb = getNorthBicolRate(v);
  if (Number.isFinite(nb)) cleaned.rateNorthBicol = clampNum(nb, 1_000_000, 0);
  if (v.maintenanceStart) cleaned.maintenanceStart = clampStr(v.maintenanceStart, 32);
  if (v.maintenanceEnd) cleaned.maintenanceEnd = clampStr(v.maintenanceEnd, 32);
  if (v.maintenanceNote) cleaned.maintenanceNote = clampStr(v.maintenanceNote, 300);
  const unavailableDates = sanitizeUnavailableDates(v.unavailableDates, true);
  if (unavailableDates.length > 0) cleaned.unavailableDates = unavailableDates;
  if (v.sampleImage) cleaned.sampleImage = clampStr(v.sampleImage, 40) as Vehicle['sampleImage'];
  if (photoDataUrl) cleaned.photoDataUrl = photoDataUrl;
  if (typeof v.lat === 'number' && Number.isFinite(v.lat)) cleaned.lat = v.lat;
  if (typeof v.lng === 'number' && Number.isFinite(v.lng)) cleaned.lng = v.lng;
  if (typeof v.speedKph === 'number' && Number.isFinite(v.speedKph)) {
    cleaned.speedKph = v.speedKph;
  }
  if (
    typeof v.monthlyAmortization === 'number' &&
    Number.isFinite(v.monthlyAmortization) &&
    v.monthlyAmortization > 0
  ) {
    cleaned.monthlyAmortization = clampNum(v.monthlyAmortization, 1_000_000, 0);
  }
  if (v.loanBank?.trim()) {
    cleaned.loanBank = clampStr(v.loanBank.trim(), 100);
  }
  if (
    typeof v.loanDueDay === 'number' &&
    Number.isFinite(v.loanDueDay) &&
    v.loanDueDay >= 1
  ) {
    cleaned.loanDueDay = Math.min(31, Math.max(1, Math.round(v.loanDueDay)));
  }
  if (v.loanStartMonth && /^\d{4}-\d{2}$/.test(v.loanStartMonth.trim())) {
    cleaned.loanStartMonth = v.loanStartMonth.trim();
  }
  if (v.loanEndMonth && /^\d{4}-\d{2}$/.test(v.loanEndMonth.trim())) {
    cleaned.loanEndMonth = v.loanEndMonth.trim();
  }
  if (
    typeof v.monthlyGpsLoad === 'number' &&
    Number.isFinite(v.monthlyGpsLoad) &&
    v.monthlyGpsLoad > 0
  ) {
    cleaned.monthlyGpsLoad = clampNum(v.monthlyGpsLoad, 100_000, 0);
  }

  return cleaned;
}

function toVehicleFirestoreDoc(v: Vehicle) {
  return {
    ...stripUndefinedDeep(v),
    updatedAt: serverTimestamp(),
  };
}

function toPublicVehicleFirestoreDoc(v: Vehicle) {
  const pub: Record<string, unknown> = {
    id: v.id,
    name: v.name,
    plate: v.plate,
    type: v.type,
    rate12: v.rate12,
    rate: v.rate,
    condition: v.condition,
    draft: v.draft,
    onlineBooking: v.onlineBooking,
    updatedAt: serverTimestamp(),
  };
  if (v.year !== undefined) pub.year = v.year;
  if (v.color !== undefined) pub.color = v.color;
  if (v.seats !== undefined) pub.seats = v.seats;
  if (v.rateNorthBicol !== undefined) pub.rateNorthBicol = v.rateNorthBicol;
  if (v.maintenanceStart !== undefined) pub.maintenanceStart = v.maintenanceStart;
  if (v.maintenanceEnd !== undefined) pub.maintenanceEnd = v.maintenanceEnd;
  if (v.maintenanceNote !== undefined) pub.maintenanceNote = v.maintenanceNote;
  const publicUnavailable = sanitizeUnavailableDates(v.unavailableDates, false);
  if (publicUnavailable.length > 0) pub.unavailableDates = publicUnavailable;
  if (v.sampleImage !== undefined) pub.sampleImage = v.sampleImage;
  if (v.photoDataUrl !== undefined) pub.photoDataUrl = v.photoDataUrl;
  return pub;
}

export function sanitizeBooking(b: Booking): Booking {
  const id = sanitizeId(b.id, 'bk');
  const vehicleId = sanitizeId(b.vehicleId, 'veh');
  const rawStart = clampStr(b.start, 32);
  const start = rawStart.length >= 10 ? rawStart : getManilaNowInput();
  const rawEnd = clampStr(b.end, 32);
  let end = rawEnd.length >= 10 ? rawEnd : start;
  if (!(end > start)) {
    // Guarantee end > start invariant
    const parsed = new Date(`${start.slice(0, 16)}:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      parsed.setUTCHours(parsed.getUTCHours() + 12);
      end = parsed.toISOString().slice(0, 16);
    } else {
      end = `${start}Z`;
    }
  }

  const validStatuses: BookingStatus[] = ['Reserved', 'Active', 'Completed', 'Cancelled'];
  const status: BookingStatus = validStatuses.includes(b.status) ? b.status : 'Reserved';
  const validVerifications = ['None', 'Pending', 'Verified', 'Rejected'] as const;
  const verification = validVerifications.includes(b.verification)
    ? b.verification
    : 'None';

  const options: Booking['options'] = {
    drive: b.options?.drive === 'driver' ? 'driver' : 'self',
    alternateDriver: Boolean(b.options?.alternateDriver),
    destination:
      b.options?.destination === 'bicol' || b.options?.destination === 'north'
        ? b.options.destination
        : 'standard',
  };
  if (b.options?.handoff === 'pickup' || b.options?.handoff === 'delivery') {
    options.handoff = b.options.handoff;
  }
  if (b.options?.pinLabel) options.pinLabel = clampStr(b.options.pinLabel, 240);
  if (b.options?.locationNote) {
    options.locationNote = clampStr(b.options.locationNote, 300);
  }

  const cleaned: Booking = {
    id,
    reference: clampStr(b.reference?.trim(), 40) || generateBookingReference(start),
    vehicleId,
    customer: clampStr(b.customer?.trim(), 160) || 'Customer',
    phone: clampStr(b.phone, 40),
    address: clampStr(b.address, 300),
    start,
    end,
    status,
    options,
    baseRate: clampNum(b.baseRate, 5_000_000, 0),
    driverFee: clampNum(b.driverFee, 5_000_000, 0),
    deliveryFee: clampNum(b.deliveryFee, 5_000_000, 0),
    northLuzonFee: clampNum(b.northLuzonFee, 5_000_000, 0),
    total: clampNum(b.total, 5_000_000, 0),
    paid: clampNum(b.paid, 5_000_000, 0),
    verification,
    reservationFeePaid: Boolean(b.reservationFeePaid),
    notes: clampStr(b.notes, 2000),
    createdAt:
      clampStr(b.createdAt, 40).length >= 10
        ? clampStr(b.createdAt, 40)
        : getManilaNowInput(),
  };

  if (typeof b.priceOverride === 'number' && Number.isFinite(b.priceOverride)) {
    cleaned.priceOverride = clampNum(b.priceOverride, 5_000_000, 0);
  }
  if (
    options.drive === 'driver' &&
    typeof b.driverFeeOverride === 'number' &&
    Number.isFinite(b.driverFeeOverride)
  ) {
    cleaned.driverFeeOverride = clampNum(b.driverFeeOverride, 5_000_000, 0);
  }
  if (b.receiptName) cleaned.receiptName = clampStr(b.receiptName, 200);
  if (b.agreement && typeof b.agreement === 'object') {
    cleaned.agreement = stripUndefinedDeep(b.agreement);
  }
  const validSources: BookingSource[] = ['rjey', 'online', 'subcon'];
  if (b.bookingSource && validSources.includes(b.bookingSource)) {
    cleaned.bookingSource = b.bookingSource;
  }
  if (b.createdByUid?.trim()) {
    cleaned.createdByUid = clampStr(b.createdByUid.trim(), 128);
  }

  return cleaned;
}

function toBookingFirestoreDoc(b: Booking) {
  return {
    ...stripUndefinedDeep(b),
    updatedAt: serverTimestamp(),
  };
}

function toAvailabilityFirestoreDoc(b: Booking) {
  const ref = clampStr(b.reference?.trim(), 40);
  return {
    id: b.id,
    vehicleId: b.vehicleId,
    start: b.start,
    end: b.end,
    status: b.status,
    ...(ref ? { reference: ref } : {}),
    updatedAt: serverTimestamp(),
  };
}

const VALID_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'maintenance',
  'gps_load',
  'car_wash',
  'registration_insurance',
  'fuel_toll',
  'other',
];

export function sanitizeExpense(e: VehicleExpense): VehicleExpense {
  const id = sanitizeId(e.id, 'exp');
  const vehicleId =
    e.vehicleId === 'fleet' ? 'fleet' : sanitizeId(e.vehicleId, 'veh');
  const category: ExpenseCategory = VALID_EXPENSE_CATEGORIES.includes(e.category)
    ? e.category
    : 'maintenance';
  const rawDate = clampStr(e.date?.trim(), 20);
  const date =
    rawDate.length >= 10 ? rawDate.slice(0, 10) : getManilaNowInput().slice(0, 10);

  const cleaned: VehicleExpense = {
    id,
    vehicleId,
    category,
    date,
    amount: clampNum(e.amount, 5_000_000, 0),
    title: clampStr(e.title?.trim(), 160) || 'Expense',
    notes: clampStr(e.notes, 1000),
    createdAt:
      clampStr(e.createdAt, 40).length >= 10
        ? clampStr(e.createdAt, 40)
        : getManilaNowInput(),
  };

  if (e.vendor?.trim()) {
    cleaned.vendor = clampStr(e.vendor.trim(), 120);
  }
  if (
    typeof e.odometerKm === 'number' &&
    Number.isFinite(e.odometerKm) &&
    e.odometerKm >= 0
  ) {
    cleaned.odometerKm = clampNum(Math.round(e.odometerKm), 5_000_000, 0);
  }

  return cleaned;
}

function toExpenseFirestoreDoc(e: VehicleExpense) {
  return {
    ...stripUndefinedDeep(e),
    updatedAt: serverTimestamp(),
  };
}

export function sanitizeSubconExpense(
  subconUid: string,
  e: VehicleExpense | SubconExpense
): SubconExpense {
  const base = sanitizeExpense(e);
  return {
    ...base,
    vehicleId: sanitizeId(e.vehicleId, 'veh'),
    subconUid: sanitizeId(subconUid, 'sub'),
  };
}

function toSubconExpenseFirestoreDoc(e: SubconExpense) {
  return {
    ...stripUndefinedDeep(e),
    updatedAt: serverTimestamp(),
  };
}

function normalizePermissionMap(
  raw: Partial<Record<PermissionKey, unknown>> | undefined
): Record<PermissionKey, boolean> {
  const out = { ...DEFAULT_EMPLOYEE_PERMISSIONS };
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(DEFAULT_EMPLOYEE_PERMISSIONS) as PermissionKey[]) {
      if (typeof raw[key] === 'boolean') {
        out[key] = raw[key] as boolean;
      }
    }
  }
  return out;
}

export function sanitizeStaffAccount(account: StaffAccount): StaffAccount {
  const id = sanitizeId(account.id, 'stf');
  const username = clampStr(normalizePortalUsername(account.username), 120) || id;
  return {
    id,
    username,
    name: clampStr(account.name?.trim(), 120) || 'Employee',
    active: Boolean(account.active),
    permissions: normalizePermissionMap(account.permissions),
    createdAt:
      clampStr(account.createdAt, 40).length >= 10
        ? clampStr(account.createdAt, 40)
        : getManilaNowInput(),
  };
}

function toStaffAccountFirestoreDoc(s: StaffAccount) {
  return {
    uid: s.id,
    username: s.username,
    name: s.name,
    active: s.active,
    permissions: s.permissions,
    createdAt: s.createdAt,
    updatedAt: serverTimestamp(),
  };
}

export function sanitizeSubconAccount(account: SubconAccount): SubconAccount {
  const id = sanitizeId(account.id, 'sub');
  const username = clampStr(normalizePortalUsername(account.username), 120) || id;
  const vehicleIds = Array.from(
    new Set(
      (Array.isArray(account.vehicleIds) ? account.vehicleIds : [])
        .map((vid) => String(vid || '').trim())
        .filter((vid) => vid.length > 0 && ID_PATTERN.test(vid))
    )
  ).slice(0, 30);

  const cleaned: SubconAccount = {
    id,
    username,
    name: clampStr(account.name?.trim(), 120) || 'Subcon Partner',
    vehicleIds,
    active: Boolean(account.active),
    createdAt:
      clampStr(account.createdAt, 40).length >= 10
        ? clampStr(account.createdAt, 40)
        : getManilaNowInput(),
  };
  if (account.notes?.trim()) {
    cleaned.notes = clampStr(account.notes.trim(), 500);
  }
  return cleaned;
}

function toSubconAccountFirestoreDoc(s: SubconAccount) {
  return {
    uid: s.id,
    username: s.username,
    name: s.name,
    vehicleIds: s.vehicleIds,
    active: s.active,
    ...(s.notes ? { notes: s.notes } : {}),
    createdAt: s.createdAt,
    updatedAt: serverTimestamp(),
  };
}

export async function checkIsCloudAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  const email = user.email?.toLowerCase() || '';
  if (BOOTSTRAPPED_ADMIN_EMAILS.some((allowed) => allowed.toLowerCase() === email)) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getStaffAccountForUser(user: User | null): Promise<StaffAccount | null> {
  if (!user) return null;
  try {
    const snap = await getDoc(doc(db, 'staffAccounts', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<StaffAccount> & { uid?: string };
    return sanitizeStaffAccount({
      id: data.uid || snap.id,
      username: data.username || '',
      name: data.name || 'Employee',
      active: Boolean(data.active),
      permissions: normalizePermissionMap(data.permissions),
      createdAt: data.createdAt || getManilaNowInput(),
    });
  } catch {
    return null;
  }
}

export async function getSubconAccountForUser(user: User | null): Promise<SubconAccount | null> {
  if (!user) return null;
  try {
    const snap = await getDoc(doc(db, 'subconAccounts', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<SubconAccount> & { uid?: string };
    return sanitizeSubconAccount({
      id: data.uid || snap.id,
      username: data.username || '',
      name: data.name || 'Subcon Partner',
      vehicleIds: Array.isArray(data.vehicleIds) ? data.vehicleIds : [],
      active: Boolean(data.active),
      notes: data.notes,
      createdAt: data.createdAt || getManilaNowInput(),
    });
  } catch {
    return null;
  }
}

export async function saveStaffAccountToCloud(account: StaffAccount): Promise<StaffAccount> {
  const clean = sanitizeStaffAccount(account);
  const path = `staffAccounts/${clean.id}`;
  try {
    await setDoc(doc(db, 'staffAccounts', clean.id), toStaffAccountFirestoreDoc(clean));
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffAccountFromCloud(uid: string): Promise<void> {
  const id = sanitizeId(uid, 'stf');
  const path = `staffAccounts/${id}`;
  try {
    await deleteDoc(doc(db, 'staffAccounts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSubconAccountToCloud(account: SubconAccount): Promise<SubconAccount> {
  const clean = sanitizeSubconAccount(account);
  if (clean.vehicleIds.length === 0) {
    throw new Error('Assign at least one vehicle to this subcon partner.');
  }
  const path = `subconAccounts/${clean.id}`;
  try {
    await setDoc(doc(db, 'subconAccounts', clean.id), toSubconAccountFirestoreDoc(clean));
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSubconAccountFromCloud(uid: string): Promise<void> {
  const id = sanitizeId(uid, 'sub');
  const path = `subconAccounts/${id}`;
  try {
    await deleteDoc(doc(db, 'subconAccounts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_BLOCK_LIST_REASONS: BlockListReason[] = [
  'rent_tangay',
  'rent_sangla',
  'unpaid_rental',
  'scam_fake_id',
  'unit_damage',
  'late_return',
  'other',
];

export function sanitizeBlockListEntry(entry: BlockListEntry): BlockListEntry {
  const id = sanitizeId(entry.id, 'blk');
  const reason: BlockListReason = VALID_BLOCK_LIST_REASONS.includes(entry.reason)
    ? entry.reason
    : 'other';
  const severity: BlockListSeverity = entry.severity === 'medium' ? 'medium' : 'high';
  const rawLinks = Array.isArray(entry.proofLinks) ? entry.proofLinks : [];
  const proofLinks = Array.from(
    new Set(
      rawLinks
        .map((url) => (typeof url === 'string' ? normalizeSafeProofUrl(url) : null))
        .filter((u): u is string => Boolean(u))
    )
  ).slice(0, 10);

  const cleaned: BlockListEntry = {
    id,
    fullName: clampStr(entry.fullName?.trim(), 160) || 'Unnamed renter',
    reason,
    severity,
    notes: clampStr(entry.notes?.trim() || '', 2000),
    createdAt:
      clampStr(entry.createdAt, 40).length >= 10
        ? clampStr(entry.createdAt, 40)
        : getManilaNowInput(),
  };

  if (entry.aliases?.trim()) cleaned.aliases = clampStr(entry.aliases.trim(), 200);
  if (entry.phone?.trim()) cleaned.phone = clampStr(entry.phone.trim(), 40);
  if (entry.idNumber?.trim()) cleaned.idNumber = clampStr(entry.idNumber.trim(), 80);
  if (entry.address?.trim()) cleaned.address = clampStr(entry.address.trim(), 240);
  if (entry.incidentDate?.trim()) cleaned.incidentDate = clampStr(entry.incidentDate.trim(), 20);
  if (entry.sourceLabel?.trim()) cleaned.sourceLabel = clampStr(entry.sourceLabel.trim(), 120);
  if (proofLinks.length > 0) cleaned.proofLinks = proofLinks;
  if (entry.createdBy?.trim()) cleaned.createdBy = clampStr(entry.createdBy.trim(), 120);

  return cleaned;
}

function toBlockListFirestoreDoc(entry: BlockListEntry) {
  return {
    ...stripUndefinedDeep(entry),
    updatedAt: serverTimestamp(),
  };
}

export async function saveBlockListEntryToCloud(
  entry: BlockListEntry
): Promise<BlockListEntry> {
  const clean = sanitizeBlockListEntry(entry);
  const path = `blockList/${clean.id}`;
  try {
    await setDoc(doc(db, 'blockList', clean.id), toBlockListFirestoreDoc(clean));
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBlockListEntryFromCloud(entryId: string): Promise<void> {
  const id = sanitizeId(entryId, 'blk');
  const path = `blockList/${id}`;
  try {
    await deleteDoc(doc(db, 'blockList', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateSubconVehicleBlockedDatesInCloud(
  vehicleId: string,
  ranges: VehicleUnavailableRange[]
): Promise<VehicleUnavailableRange[]> {
  const id = sanitizeId(vehicleId, 'veh');
  const cleanPrivate = sanitizeUnavailableDates(ranges, true);
  const cleanPublic = sanitizeUnavailableDates(ranges, false);
  const path = `vehicles/${id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'vehicles', id), {
      unavailableDates: cleanPrivate,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'publicVehicles', id), {
      unavailableDates: cleanPublic,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return cleanPrivate;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Updates only partner-editable fields on an assigned vehicle while preserving
 * all RJEY-managed fields (ownership, GPS tracker, draft, onlineBooking, condition)
 * verbatim so Firestore security rules pass cleanly.
 */
export async function saveSubconVehicleUpdateToCloud(
  existingVehicle: Vehicle,
  updates: Partial<
    Pick<
      Vehicle,
      | 'name'
      | 'plate'
      | 'year'
      | 'color'
      | 'type'
      | 'seats'
      | 'rate12'
      | 'rate'
      | 'rateNorthBicol'
      | 'unavailableDates'
      | 'photoDataUrl'
      | 'sampleImage'
      | 'notes'
      | 'monthlyAmortization'
      | 'loanBank'
      | 'loanDueDay'
      | 'loanStartMonth'
      | 'loanEndMonth'
      | 'monthlyGpsLoad'
    >
  >
): Promise<Vehicle> {
  const merged: Vehicle = {
    ...existingVehicle,
    name: updates.name !== undefined ? updates.name : existingVehicle.name,
    plate: updates.plate !== undefined ? updates.plate : existingVehicle.plate,
    year: updates.year !== undefined ? updates.year : existingVehicle.year,
    color: updates.color !== undefined ? updates.color : existingVehicle.color,
    type: updates.type !== undefined ? updates.type : existingVehicle.type,
    seats: updates.seats !== undefined ? updates.seats : existingVehicle.seats,
    rate12: updates.rate12 !== undefined ? updates.rate12 : existingVehicle.rate12,
    rate: updates.rate !== undefined ? updates.rate : existingVehicle.rate,
    rateNorthBicol:
      updates.rateNorthBicol !== undefined
        ? updates.rateNorthBicol
        : existingVehicle.rateNorthBicol,
    unavailableDates:
      updates.unavailableDates !== undefined
        ? updates.unavailableDates
        : existingVehicle.unavailableDates,
    photoDataUrl:
      'photoDataUrl' in updates ? updates.photoDataUrl : existingVehicle.photoDataUrl,
    sampleImage:
      'sampleImage' in updates ? updates.sampleImage : existingVehicle.sampleImage,
    notes: updates.notes !== undefined ? updates.notes : existingVehicle.notes,
    monthlyAmortization:
      'monthlyAmortization' in updates
        ? updates.monthlyAmortization
        : existingVehicle.monthlyAmortization,
    loanBank: 'loanBank' in updates ? updates.loanBank : existingVehicle.loanBank,
    loanDueDay:
      'loanDueDay' in updates ? updates.loanDueDay : existingVehicle.loanDueDay,
    loanStartMonth:
      'loanStartMonth' in updates
        ? updates.loanStartMonth
        : existingVehicle.loanStartMonth,
    loanEndMonth:
      'loanEndMonth' in updates ? updates.loanEndMonth : existingVehicle.loanEndMonth,
    monthlyGpsLoad:
      'monthlyGpsLoad' in updates
        ? updates.monthlyGpsLoad
        : existingVehicle.monthlyGpsLoad,
  };

  const clean = await sanitizeVehicle(merged);
  // Preserve RJEY-managed fields verbatim so they never enter affectedKeys()
  clean.id = existingVehicle.id;
  clean.ownership = existingVehicle.ownership;
  clean.condition = existingVehicle.condition;
  clean.draft = existingVehicle.draft;
  clean.onlineBooking = existingVehicle.onlineBooking;
  clean.imei = existingVehicle.imei;
  clean.traccarId = existingVehicle.traccarId;
  clean.location = existingVehicle.location;
  clean.locationUpdated = existingVehicle.locationUpdated;
  if (existingVehicle.maintenanceStart !== undefined) {
    clean.maintenanceStart = existingVehicle.maintenanceStart;
  } else {
    delete clean.maintenanceStart;
  }
  if (existingVehicle.maintenanceEnd !== undefined) {
    clean.maintenanceEnd = existingVehicle.maintenanceEnd;
  } else {
    delete clean.maintenanceEnd;
  }
  if (existingVehicle.maintenanceNote !== undefined) {
    clean.maintenanceNote = existingVehicle.maintenanceNote;
  } else {
    delete clean.maintenanceNote;
  }
  if (existingVehicle.lat !== undefined) clean.lat = existingVehicle.lat;
  else delete clean.lat;
  if (existingVehicle.lng !== undefined) clean.lng = existingVehicle.lng;
  else delete clean.lng;
  if (existingVehicle.speedKph !== undefined) clean.speedKph = existingVehicle.speedKph;
  else delete clean.speedKph;

  const path = `vehicles/${clean.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'vehicles', clean.id), toVehicleFirestoreDoc(clean));
    batch.set(doc(db, 'publicVehicles', clean.id), toPublicVehicleFirestoreDoc(clean));
    await batch.commit();
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStaffVehicleLocationInCloud(
  vehicleId: string,
  location: string
): Promise<void> {
  const id = sanitizeId(vehicleId, 'veh');
  const path = `vehicles/${id}`;
  try {
    await updateDoc(doc(db, 'vehicles', id), {
      location: clampStr(location, 200),
      locationUpdated: getManilaNowInput(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveVehicleToCloud(vehicle: Vehicle): Promise<Vehicle> {
  const clean = await sanitizeVehicle(vehicle);
  const path = `vehicles/${clean.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'vehicles', clean.id), toVehicleFirestoreDoc(clean));
    batch.set(doc(db, 'publicVehicles', clean.id), toPublicVehicleFirestoreDoc(clean));
    await batch.commit();
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVehicleFromCloud(vehicleId: string): Promise<void> {
  const id = sanitizeId(vehicleId, 'veh');
  const path = `vehicles/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'vehicles', id));
    batch.delete(doc(db, 'publicVehicles', id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBookingToCloud(booking: Booking): Promise<Booking> {
  const clean = sanitizeBooking(booking);
  const path = `bookings/${clean.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', clean.id), toBookingFirestoreDoc(clean));
    batch.set(doc(db, 'availability', clean.id), toAvailabilityFirestoreDoc(clean));
    await batch.commit();
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitPublicReservationToCloud(booking: Booking): Promise<Booking> {
  const { createdByUid: _ignoredUid, ...rest } = booking;
  const clean = sanitizeBooking({
    ...rest,
    status: 'Reserved',
    verification: 'Pending',
    bookingSource: 'online',
  });
  const path = `bookings/${clean.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', clean.id), toBookingFirestoreDoc(clean));
    batch.set(doc(db, 'availability', clean.id), toAvailabilityFirestoreDoc(clean));
    await batch.commit();
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBookingFromCloud(bookingId: string): Promise<void> {
  const id = sanitizeId(bookingId, 'bk');
  const path = `bookings/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'bookings', id));
    batch.delete(doc(db, 'availability', id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearBookingsInCloud(bookingIds: string[]): Promise<void> {
  const chunkSize = 200; // 2 deletes per booking = 400 ops (< 500 Firestore batch limit)
  try {
    for (let i = 0; i < bookingIds.length; i += chunkSize) {
      const slice = bookingIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const rawId of slice) {
        const id = sanitizeId(rawId, 'bk');
        batch.delete(doc(db, 'bookings', id));
        batch.delete(doc(db, 'availability', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'bookings');
  }
}

export async function saveExpenseToCloud(expense: VehicleExpense): Promise<VehicleExpense> {
  const clean = sanitizeExpense(expense);
  const path = `expenses/${clean.id}`;
  try {
    await setDoc(doc(db, 'expenses', clean.id), toExpenseFirestoreDoc(clean));
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteExpenseFromCloud(expenseId: string): Promise<void> {
  const id = sanitizeId(expenseId, 'exp');
  const path = `expenses/${id}`;
  try {
    await deleteDoc(doc(db, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSubconExpenseToCloud(
  subconUid: string,
  expense: VehicleExpense | SubconExpense
): Promise<SubconExpense> {
  const clean = sanitizeSubconExpense(subconUid, expense);
  const path = `subconExpenses/${clean.id}`;
  try {
    await setDoc(doc(db, 'subconExpenses', clean.id), toSubconExpenseFirestoreDoc(clean));
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSubconExpenseFromCloud(expenseId: string): Promise<void> {
  const id = sanitizeId(expenseId, 'exp');
  const path = `subconExpenses/${id}`;
  try {
    await deleteDoc(doc(db, 'subconExpenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStorefrontConfigToCloud(params: {
  serviceFees: ServiceFees;
  onlineBookingEnabled: boolean;
  paymentQr: PaymentQrConfig;
  heroBanner: HeroBannerConfig;
  lastBookingSeqByYear?: Record<string, number>;
}): Promise<void> {
  const path = 'publicConfig/storefront';
  try {
    const normalizedBanner = normalizeHeroBanner(params.heroBanner);
    const compressedBannerImg = await compressDataUrlIfNeeded(
      normalizedBanner.customImageDataUrl,
      400_000
    );
    const compressedQrImg = await compressDataUrlIfNeeded(
      params.paymentQr.imageDataUrl,
      300_000
    );
    const cleanSeq =
      params.lastBookingSeqByYear !== undefined
        ? sanitizeSeqByYear(params.lastBookingSeqByYear)
        : undefined;

    const payload = {
      ...stripUndefinedDeep({
        serviceFees: {
          driver: clampNum(params.serviceFees.driver, 500_000, DEFAULT_SERVICE_FEES.driver),
          delivery: clampNum(params.serviceFees.delivery, 500_000, DEFAULT_SERVICE_FEES.delivery),
          northLuzon: clampNum(params.serviceFees.northLuzon, 500_000, 0),
        },
        onlineBookingEnabled: Boolean(params.onlineBookingEnabled),
        paymentQr: {
          configured: Boolean(params.paymentQr.configured && compressedQrImg),
          ...(compressedQrImg ? { imageDataUrl: compressedQrImg } : {}),
          ...(params.paymentQr.updatedAt ? { updatedAt: params.paymentQr.updatedAt } : {}),
        },
        heroBanner: {
          ...normalizedBanner,
          ...(compressedBannerImg
            ? { customImageDataUrl: compressedBannerImg }
            : { customImageDataUrl: undefined }),
        },
        ...(cleanSeq !== undefined ? { lastBookingSeqByYear: cleanSeq } : {}),
      }),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'publicConfig', 'storefront'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAdminConfigToCloud(params: {
  categoryRates: CategoryRatesMap;
  traccar: TraccarConfig;
  accessControl: AccessControlState;
  usingSampleData: boolean;
  seeded?: boolean;
  appliedPatches?: string[];
}): Promise<void> {
  const path = 'adminConfig/workspace';
  try {
    const cleanPatches = Array.isArray(params.appliedPatches)
      ? params.appliedPatches.filter((p): p is string => typeof p === 'string').slice(0, 20)
      : undefined;
    const payload = {
      ...stripUndefinedDeep({
        categoryRates: params.categoryRates || { ...DEFAULT_CATEGORY_RATES },
        traccar: params.traccar || { serverUrl: '', connected: false },
        accessControl: normalizeAccessControl(params.accessControl),
        usingSampleData: Boolean(params.usingSampleData),
        seeded: params.seeded ?? true,
        ...(cleanPatches ? { appliedPatches: cleanPatches } : {}),
      }),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'adminConfig', 'workspace'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const FUTURE_PARTIAL_0016_PATCH_ID = 'future_partial_500_and_rf2612_0016_paid_v1';

/**
 * One-time idempotent cloud update:
 * - Marks all future (Reserved) bookings as Partial paid with ₱500 reservation fee,
 *   leaving currently Active, Completed, and Cancelled bookings untouched.
 * - Marks booking RF-2612-0016 as Paid (syncing total to paid amount if total was 0).
 */
export async function applyFuturePartialAnd0016PaidPatch(
  state: WorkspaceState,
  existingPatches: string[]
): Promise<{ futureUpdated: number; updated0016: boolean }> {
  const synced = syncBookingStatusesByTime(state.bookings);
  const bookingsToUpdate: Booking[] = [];
  let futureUpdated = 0;
  let updated0016 = false;

  for (const b of synced.bookings) {
    const is0016 =
      b.reference?.trim().toUpperCase() === 'RF-2612-0016' || b.id === 'dec26-0016';

    if (is0016) {
      const resolvedAmount =
        b.total > 0 ? b.total : b.paid > 0 ? b.paid : 47000;
      const next0016: Booking = {
        ...b,
        baseRate: b.total > 0 ? b.baseRate : resolvedAmount,
        priceOverride: b.total > 0 ? b.priceOverride : resolvedAmount,
        total: resolvedAmount,
        paid: resolvedAmount,
        reservationFeePaid: true,
      };
      bookingsToUpdate.push(next0016);
      updated0016 = true;
      continue;
    }

    // Only future bookings (Reserved) — skip Active, Completed, and Cancelled
    if (b.status === 'Reserved') {
      const targetPaid =
        b.total > 0 ? Math.min(RESERVATION_FEE_AMOUNT, b.total) : RESERVATION_FEE_AMOUNT;
      if (b.paid !== targetPaid || !b.reservationFeePaid) {
        bookingsToUpdate.push({
          ...b,
          paid: targetPaid,
          reservationFeePaid: true,
        });
        futureUpdated += 1;
      }
    }
  }

  try {
    const chunkSize = 180;
    for (let i = 0; i < bookingsToUpdate.length; i += chunkSize) {
      const slice = bookingsToUpdate.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const rawBooking of slice) {
        const clean = sanitizeBooking(rawBooking);
        batch.set(doc(db, 'bookings', clean.id), toBookingFirestoreDoc(clean));
        batch.set(doc(db, 'availability', clean.id), toAvailabilityFirestoreDoc(clean));
      }
      await batch.commit();
    }

    const nextPatches = Array.from(
      new Set([...existingPatches, FUTURE_PARTIAL_0016_PATCH_ID])
    ).slice(0, 20);
    await saveAdminConfigToCloud({
      categoryRates: state.categoryRates || { ...DEFAULT_CATEGORY_RATES },
      traccar: state.traccar || { serverUrl: '', connected: false },
      accessControl: normalizeAccessControl(state.accessControl),
      usingSampleData: Boolean(state.usingSampleData),
      seeded: true,
      appliedPatches: nextPatches,
    });

    return { futureUpdated, updated0016 };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'bookings');
  }
}

export const RENUMBER_REFS_RJ_PATCH_ID = 'renumber_refs_rj_yyyy_mmdd_seq_v1';

/**
 * One-time idempotent cloud migration:
 * Renumbers all existing cloud bookings chronologically (by pickup start date)
 * into RJ-YYYY-MMDD-NNNN with sequence numbers continuing across each year,
 * and stores the latest per-year sequence in publicConfig/storefront for #book.
 */
export async function applyRenumberBookingReferencesPatch(
  state: WorkspaceState,
  existingPatches: string[]
): Promise<{ updatedCount: number; seqByYear: Record<string, number> }> {
  const result = renumberBookingsChronologically(state.bookings);
  const prevRefById = new Map(state.bookings.map((b) => [b.id, b.reference]));
  let updatedCount = 0;
  for (const b of result.bookings) {
    if (prevRefById.get(b.id) !== b.reference) {
      updatedCount += 1;
    }
  }

  try {
    const chunkSize = 180;
    for (let i = 0; i < result.bookings.length; i += chunkSize) {
      const slice = result.bookings.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const rawBooking of slice) {
        const clean = sanitizeBooking(rawBooking);
        batch.set(doc(db, 'bookings', clean.id), toBookingFirestoreDoc(clean));
        batch.set(doc(db, 'availability', clean.id), toAvailabilityFirestoreDoc(clean));
      }
      await batch.commit();
    }

    await saveStorefrontConfigToCloud({
      serviceFees: state.serviceFees || { ...DEFAULT_SERVICE_FEES },
      onlineBookingEnabled:
        typeof state.onlineBookingEnabled === 'boolean' ? state.onlineBookingEnabled : true,
      paymentQr: state.paymentQr || { configured: false },
      heroBanner: normalizeHeroBanner(state.heroBanner),
      lastBookingSeqByYear: result.seqByYear,
    });

    const nextPatches = Array.from(
      new Set([...existingPatches, RENUMBER_REFS_RJ_PATCH_ID])
    ).slice(0, 20);
    await saveAdminConfigToCloud({
      categoryRates: state.categoryRates || { ...DEFAULT_CATEGORY_RATES },
      traccar: state.traccar || { serverUrl: '', connected: false },
      accessControl: normalizeAccessControl(state.accessControl),
      usingSampleData: Boolean(state.usingSampleData),
      seeded: true,
      appliedPatches: nextPatches,
    });

    return { updatedCount, seqByYear: result.seqByYear };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'bookings');
  }
}

/**
 * Replaces the entire cloud workspace (used for JSON backup import, local-to-cloud
 * migration, loading sample fleet, or clearing workspace). Uses chunked writeBatches.
 */
export async function replaceEntireWorkspaceInCloud(
  nextState: WorkspaceState,
  existingVehicleIds: string[],
  existingBookingIds: string[],
  existingExpenseIds: string[] = []
): Promise<void> {
  const cleanVehicles: Vehicle[] = [];
  const vehicleIdMap = new Map<string, string>();
  for (const v of nextState.vehicles || []) {
    const clean = await sanitizeVehicle(v);
    vehicleIdMap.set(v.id, clean.id);
    cleanVehicles.push(clean);
  }

  const cleanBookings: Booking[] = (nextState.bookings || []).map((b) =>
    sanitizeBooking({
      ...b,
      vehicleId: vehicleIdMap.get(b.vehicleId) || b.vehicleId,
    })
  );

  const cleanExpenses: VehicleExpense[] = (nextState.expenses || []).map((e) =>
    sanitizeExpense({
      ...e,
      vehicleId:
        e.vehicleId === 'fleet'
          ? 'fleet'
          : vehicleIdMap.get(e.vehicleId) || e.vehicleId,
    })
  );

  const nextVehicleIdSet = new Set(cleanVehicles.map((v) => v.id));
  const nextBookingIdSet = new Set(cleanBookings.map((b) => b.id));
  const nextExpenseIdSet = new Set(cleanExpenses.map((e) => e.id));
  const staleVehicleIds = existingVehicleIds.filter((id) => !nextVehicleIdSet.has(id));
  const staleBookingIds = existingBookingIds.filter((id) => !nextBookingIdSet.has(id));
  const staleExpenseIds = existingExpenseIds.filter((id) => !nextExpenseIdSet.has(id));

  type BatchOp =
    | { kind: 'setVehicle'; v: Vehicle }
    | { kind: 'delVehicle'; id: string }
    | { kind: 'setBooking'; b: Booking }
    | { kind: 'delBooking'; id: string }
    | { kind: 'setExpense'; e: VehicleExpense }
    | { kind: 'delExpense'; id: string };

  const ops: BatchOp[] = [
    ...staleVehicleIds.map((id) => ({ kind: 'delVehicle' as const, id })),
    ...staleBookingIds.map((id) => ({ kind: 'delBooking' as const, id })),
    ...staleExpenseIds.map((id) => ({ kind: 'delExpense' as const, id })),
    ...cleanVehicles.map((v) => ({ kind: 'setVehicle' as const, v })),
    ...cleanBookings.map((b) => ({ kind: 'setBooking' as const, b })),
    ...cleanExpenses.map((e) => ({ kind: 'setExpense' as const, e })),
  ];

  // Each vehicle/booking op writes/deletes 2 docs (private + public), so chunk at 180 ops (<= 360 writes < 500)
  const chunkSize = 180;
  try {
    for (let i = 0; i < ops.length; i += chunkSize) {
      const slice = ops.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const op of slice) {
        if (op.kind === 'setVehicle') {
          batch.set(doc(db, 'vehicles', op.v.id), toVehicleFirestoreDoc(op.v));
          batch.set(doc(db, 'publicVehicles', op.v.id), toPublicVehicleFirestoreDoc(op.v));
        } else if (op.kind === 'delVehicle') {
          batch.delete(doc(db, 'vehicles', op.id));
          batch.delete(doc(db, 'publicVehicles', op.id));
        } else if (op.kind === 'setBooking') {
          batch.set(doc(db, 'bookings', op.b.id), toBookingFirestoreDoc(op.b));
          batch.set(doc(db, 'availability', op.b.id), toAvailabilityFirestoreDoc(op.b));
        } else if (op.kind === 'delBooking') {
          batch.delete(doc(db, 'bookings', op.id));
          batch.delete(doc(db, 'availability', op.id));
        } else if (op.kind === 'setExpense') {
          batch.set(doc(db, 'expenses', op.e.id), toExpenseFirestoreDoc(op.e));
        } else if (op.kind === 'delExpense') {
          batch.delete(doc(db, 'expenses', op.id));
        }
      }
      await batch.commit();
    }

    await saveStorefrontConfigToCloud({
      serviceFees: nextState.serviceFees || { ...DEFAULT_SERVICE_FEES },
      onlineBookingEnabled:
        typeof nextState.onlineBookingEnabled === 'boolean'
          ? nextState.onlineBookingEnabled
          : true,
      paymentQr: nextState.paymentQr || { configured: false },
      heroBanner: normalizeHeroBanner(nextState.heroBanner),
      lastBookingSeqByYear: extractBookingSeqByYear(cleanBookings),
    });

    await saveAdminConfigToCloud({
      categoryRates: nextState.categoryRates || { ...DEFAULT_CATEGORY_RATES },
      traccar: nextState.traccar || { serverUrl: '', connected: false },
      accessControl: normalizeAccessControl(nextState.accessControl),
      usingSampleData: Boolean(nextState.usingSampleData),
      seeded: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspace');
  }
}

export interface PublicStorefrontSnapshot {
  vehicles: Vehicle[];
  bookings: Booking[]; // Minimal schedule-only Booking stubs built from /availability
  serviceFees: ServiceFees;
  onlineBookingEnabled: boolean;
  paymentQr: PaymentQrConfig;
  heroBanner: HeroBannerConfig;
  lastBookingSeqByYear: Record<string, number>;
  loaded: boolean;
}

export function subscribePublicStorefront(
  onChange: (snap: PublicStorefrontSnapshot) => void,
  onError: (err: unknown) => void
): () => void {
  let vehicles: Vehicle[] = [];
  let bookings: Booking[] = [];
  let serviceFees: ServiceFees = { ...DEFAULT_SERVICE_FEES };
  let onlineBookingEnabled = true;
  let paymentQr: PaymentQrConfig = { configured: false };
  let heroBanner: HeroBannerConfig = normalizeHeroBanner();
  let lastBookingSeqByYear: Record<string, number> = {};

  let vehiclesReady = false;
  let availReady = false;
  let configReady = false;

  const emit = () => {
    onChange({
      vehicles,
      bookings,
      serviceFees,
      onlineBookingEnabled,
      paymentQr,
      heroBanner,
      lastBookingSeqByYear,
      loaded: vehiclesReady && availReady && configReady,
    });
  };

  const vehiclesQ = query(
    collection(db, 'publicVehicles'),
    where('draft', '==', false),
    where('onlineBooking', '==', true),
    limit(100)
  );
  const unsubVehicles = onSnapshot(
    vehiclesQ,
    (qs) => {
      vehicles = qs.docs.map((d) => {
        const data = d.data() as Partial<Vehicle>;
        return {
          id: data.id || d.id,
          name: data.name || 'Vehicle',
          plate: data.plate || '',
          year: data.year,
          color: data.color,
          type: data.type || 'Sedan',
          ownership: 'owned',
          seats: data.seats,
          rate12: Number(data.rate12) || 0,
          rate: Number(data.rate) || 0,
          rateNorthBicol:
            typeof data.rateNorthBicol === 'number' ? data.rateNorthBicol : undefined,
          condition: data.condition === 'Maintenance' ? 'Maintenance' : 'Ready',
          maintenanceStart: data.maintenanceStart,
          maintenanceEnd: data.maintenanceEnd,
          maintenanceNote: data.maintenanceNote,
          unavailableDates: sanitizeUnavailableDates(data.unavailableDates, false),
          draft: Boolean(data.draft),
          onlineBooking: Boolean(data.onlineBooking),
          sampleImage: data.sampleImage,
          photoDataUrl: data.photoDataUrl,
          imei: '',
          traccarId: '',
          location: '',
          locationUpdated: '',
          notes: '',
        };
      });
      vehicles.sort((a, b) => a.name.localeCompare(b.name));
      vehiclesReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const availQ = query(
    collection(db, 'availability'),
    where('status', 'in', ['Reserved', 'Active']),
    limit(300)
  );
  const unsubAvail = onSnapshot(
    availQ,
    (qs) => {
      bookings = qs.docs.map((d) => {
        const data = d.data() as {
          id?: string;
          vehicleId: string;
          start: string;
          end: string;
          status: BookingStatus;
          reference?: string;
        };
        return {
          id: data.id || d.id,
          reference: data.reference || '',
          vehicleId: data.vehicleId,
          customer: '',
          phone: '',
          address: '',
          start: data.start,
          end: data.end,
          status: data.status,
          options: { drive: 'self', alternateDriver: false, destination: 'standard' },
          baseRate: 0,
          driverFee: 0,
          deliveryFee: 0,
          northLuzonFee: 0,
          total: 0,
          paid: 0,
          verification: 'None',
          reservationFeePaid: false,
          notes: '',
          createdAt: '',
        };
      });
      availReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubConfig = onSnapshot(
    doc(db, 'publicConfig', 'storefront'),
    (ds) => {
      if (ds.exists()) {
        const data = ds.data() as {
          serviceFees?: ServiceFees;
          onlineBookingEnabled?: boolean;
          paymentQr?: PaymentQrConfig;
          heroBanner?: Partial<HeroBannerConfig>;
          lastBookingSeqByYear?: Record<string, number>;
        };
        serviceFees = { ...DEFAULT_SERVICE_FEES, ...(data.serviceFees || {}) };
        onlineBookingEnabled =
          typeof data.onlineBookingEnabled === 'boolean'
            ? data.onlineBookingEnabled
            : true;
        paymentQr = data.paymentQr || { configured: false };
        heroBanner = normalizeHeroBanner(data.heroBanner);
        lastBookingSeqByYear = sanitizeSeqByYear(data.lastBookingSeqByYear);
      }
      configReady = true;
      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsubVehicles();
    unsubAvail();
    unsubConfig();
  };
}

export interface AdminCloudSnapshot {
  state: WorkspaceState;
  loaded: boolean;
  isCloudEmpty: boolean;
  appliedPatches: string[];
}

export function subscribeAdminWorkspace(
  onChange: (snap: AdminCloudSnapshot) => void,
  onError: (err: unknown) => void
): () => void {
  let vehicles: Vehicle[] = [];
  let bookings: Booking[] = [];
  let expenses: VehicleExpense[] = [];
  let blockList: BlockListEntry[] = [];
  let staffAccounts: StaffAccount[] = [];
  let subconAccounts: SubconAccount[] = [];
  let serviceFees: ServiceFees = { ...DEFAULT_SERVICE_FEES };
  let onlineBookingEnabled = true;
  let paymentQr: PaymentQrConfig = { configured: false };
  let heroBanner: HeroBannerConfig = normalizeHeroBanner();
  let categoryRates: CategoryRatesMap = { ...DEFAULT_CATEGORY_RATES };
  let traccar: TraccarConfig = { serverUrl: '', connected: false };
  let accessControl: AccessControlState = normalizeAccessControl();
  let usingSampleData = false;
  let adminConfigExists = false;
  let appliedPatches: string[] = [];

  let vehiclesReady = false;
  let bookingsReady = false;
  let expensesReady = false;
  let blockListReady = false;
  let staffReady = false;
  let subconReady = false;
  let pubConfigReady = false;
  let adminConfigReady = false;

  const emit = () => {
    const loaded =
      vehiclesReady &&
      bookingsReady &&
      expensesReady &&
      blockListReady &&
      staffReady &&
      subconReady &&
      pubConfigReady &&
      adminConfigReady;
    onChange({
      state: {
        vehicles,
        bookings,
        expenses,
        blockList,
        categoryRates,
        serviceFees,
        onlineBookingEnabled,
        traccar,
        paymentQr,
        heroBanner,
        accessControl,
        staffAccounts,
        subconAccounts,
        usingSampleData,
      },
      loaded,
      isCloudEmpty:
        loaded && !adminConfigExists && vehicles.length === 0 && bookings.length === 0,
      appliedPatches,
    });
  };

  const unsubVehicles = onSnapshot(
    query(collection(db, 'vehicles'), limit(200)),
    (qs) => {
      vehicles = qs.docs.map((d) => {
        const data = d.data() as Vehicle;
        return { ...data, id: data.id || d.id };
      });
      vehicles.sort((a, b) => a.name.localeCompare(b.name));
      vehiclesReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubBookings = onSnapshot(
    query(collection(db, 'bookings'), limit(500)),
    (qs) => {
      bookings = qs.docs.map((d) => {
        const data = d.data() as Booking;
        return { ...data, id: data.id || d.id };
      });
      bookings.sort((a, b) => (b.start || '').localeCompare(a.start || ''));
      bookingsReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubExpenses = onSnapshot(
    query(collection(db, 'expenses'), limit(500)),
    (qs) => {
      expenses = qs.docs.map((d) => {
        const data = d.data() as VehicleExpense;
        return { ...data, id: data.id || d.id };
      });
      expenses.sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      expensesReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubBlockList = onSnapshot(
    query(collection(db, 'blockList'), limit(500)),
    (qs) => {
      blockList = qs.docs.map((d) => {
        const data = d.data() as BlockListEntry;
        return sanitizeBlockListEntry({ ...data, id: data.id || d.id });
      });
      blockList.sort(
        (a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || '') ||
          a.fullName.localeCompare(b.fullName)
      );
      blockListReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubStaff = onSnapshot(
    query(collection(db, 'staffAccounts'), limit(200)),
    (qs) => {
      staffAccounts = qs.docs.map((d) => {
        const data = d.data() as Partial<StaffAccount> & { uid?: string };
        return sanitizeStaffAccount({
          id: data.uid || d.id,
          username: data.username || '',
          name: data.name || 'Employee',
          active: Boolean(data.active),
          permissions: normalizePermissionMap(data.permissions),
          createdAt: data.createdAt || getManilaNowInput(),
        });
      });
      staffAccounts.sort((a, b) => a.name.localeCompare(b.name));
      staffReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubSubcon = onSnapshot(
    query(collection(db, 'subconAccounts'), limit(200)),
    (qs) => {
      subconAccounts = qs.docs.map((d) => {
        const data = d.data() as Partial<SubconAccount> & { uid?: string };
        return sanitizeSubconAccount({
          id: data.uid || d.id,
          username: data.username || '',
          name: data.name || 'Subcon Partner',
          vehicleIds: Array.isArray(data.vehicleIds) ? data.vehicleIds : [],
          active: Boolean(data.active),
          notes: data.notes,
          createdAt: data.createdAt || getManilaNowInput(),
        });
      });
      subconAccounts.sort((a, b) => a.name.localeCompare(b.name));
      subconReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubPubConfig = onSnapshot(
    doc(db, 'publicConfig', 'storefront'),
    (ds) => {
      if (ds.exists()) {
        const data = ds.data() as {
          serviceFees?: ServiceFees;
          onlineBookingEnabled?: boolean;
          paymentQr?: PaymentQrConfig;
          heroBanner?: Partial<HeroBannerConfig>;
        };
        serviceFees = { ...DEFAULT_SERVICE_FEES, ...(data.serviceFees || {}) };
        onlineBookingEnabled =
          typeof data.onlineBookingEnabled === 'boolean'
            ? data.onlineBookingEnabled
            : true;
        paymentQr = data.paymentQr || { configured: false };
        heroBanner = normalizeHeroBanner(data.heroBanner);
      }
      pubConfigReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubAdminConfig = onSnapshot(
    doc(db, 'adminConfig', 'workspace'),
    (ds) => {
      adminConfigExists = ds.exists();
      if (ds.exists()) {
        const data = ds.data() as {
          categoryRates?: CategoryRatesMap;
          traccar?: TraccarConfig;
          accessControl?: AccessControlState;
          usingSampleData?: boolean;
          appliedPatches?: string[];
        };
        categoryRates = data.categoryRates || { ...DEFAULT_CATEGORY_RATES };
        traccar = data.traccar || { serverUrl: '', connected: false };
        accessControl = normalizeAccessControl(data.accessControl);
        usingSampleData = Boolean(data.usingSampleData);
        appliedPatches = Array.isArray(data.appliedPatches)
          ? data.appliedPatches.filter((p): p is string => typeof p === 'string')
          : [];
      }
      adminConfigReady = true;
      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsubVehicles();
    unsubBookings();
    unsubExpenses();
    unsubBlockList();
    unsubStaff();
    unsubSubcon();
    unsubPubConfig();
    unsubAdminConfig();
  };
}

export interface StaffWorkspaceSnapshot {
  account: StaffAccount | null;
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: VehicleExpense[];
  blockList: BlockListEntry[];
  serviceFees: ServiceFees;
  onlineBookingEnabled: boolean;
  paymentQr: PaymentQrConfig;
  heroBanner: HeroBannerConfig;
  loaded: boolean;
}

export function subscribeStaffWorkspace(
  uid: string,
  onChange: (snap: StaffWorkspaceSnapshot) => void,
  onError: (err: unknown) => void
): () => void {
  let account: StaffAccount | null = null;
  let vehicles: Vehicle[] = [];
  let bookings: Booking[] = [];
  let expenses: VehicleExpense[] = [];
  let blockList: BlockListEntry[] = [];
  let serviceFees: ServiceFees = { ...DEFAULT_SERVICE_FEES };
  let onlineBookingEnabled = true;
  let paymentQr: PaymentQrConfig = { configured: false };
  let heroBanner: HeroBannerConfig = normalizeHeroBanner();

  let accountReady = false;
  let vehiclesReady = false;
  let bookingsReady = false;
  let blockListReady = false;
  let expensesReady = true;
  let pubConfigReady = false;

  let unsubVehicles: (() => void) | null = null;
  let unsubBookings: (() => void) | null = null;
  let unsubBlockList: (() => void) | null = null;
  let unsubExpenses: (() => void) | null = null;
  let coreSubscribed = false;
  let expensesSubscribed = false;

  const emit = () => {
    const isActive = Boolean(account?.active);
    const loaded =
      accountReady &&
      pubConfigReady &&
      (!isActive || (vehiclesReady && bookingsReady && blockListReady && expensesReady));
    onChange({
      account,
      vehicles,
      bookings,
      expenses,
      blockList,
      serviceFees,
      onlineBookingEnabled,
      paymentQr,
      heroBanner,
      loaded,
    });
  };

  const stopCoreListeners = () => {
    if (unsubVehicles) {
      unsubVehicles();
      unsubVehicles = null;
    }
    if (unsubBookings) {
      unsubBookings();
      unsubBookings = null;
    }
    if (unsubBlockList) {
      unsubBlockList();
      unsubBlockList = null;
    }
    coreSubscribed = false;
  };

  const stopExpensesListener = () => {
    if (unsubExpenses) {
      unsubExpenses();
      unsubExpenses = null;
    }
    expensesSubscribed = false;
  };

  const unsubPubConfig = onSnapshot(
    doc(db, 'publicConfig', 'storefront'),
    (ds) => {
      if (ds.exists()) {
        const data = ds.data() as {
          serviceFees?: ServiceFees;
          onlineBookingEnabled?: boolean;
          paymentQr?: PaymentQrConfig;
          heroBanner?: Partial<HeroBannerConfig>;
        };
        serviceFees = { ...DEFAULT_SERVICE_FEES, ...(data.serviceFees || {}) };
        onlineBookingEnabled =
          typeof data.onlineBookingEnabled === 'boolean'
            ? data.onlineBookingEnabled
            : true;
        paymentQr = data.paymentQr || { configured: false };
        heroBanner = normalizeHeroBanner(data.heroBanner);
      }
      pubConfigReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubAccount = onSnapshot(
    doc(db, 'staffAccounts', uid),
    (ds) => {
      if (!ds.exists()) {
        account = null;
        vehicles = [];
        bookings = [];
        expenses = [];
        blockList = [];
        stopCoreListeners();
        stopExpensesListener();
        accountReady = true;
        emit();
        return;
      }
      const data = ds.data() as Partial<StaffAccount> & { uid?: string };
      account = sanitizeStaffAccount({
        id: data.uid || ds.id,
        username: data.username || '',
        name: data.name || 'Employee',
        active: Boolean(data.active),
        permissions: normalizePermissionMap(data.permissions),
        createdAt: data.createdAt || getManilaNowInput(),
      });
      accountReady = true;

      if (!account.active) {
        vehicles = [];
        bookings = [];
        expenses = [];
        blockList = [];
        stopCoreListeners();
        stopExpensesListener();
        emit();
        return;
      }

      if (!coreSubscribed) {
        coreSubscribed = true;
        vehiclesReady = false;
        bookingsReady = false;
        blockListReady = false;
        unsubVehicles = onSnapshot(
          query(collection(db, 'vehicles'), limit(200)),
          (qs) => {
            vehicles = qs.docs.map((d) => {
              const v = d.data() as Vehicle;
              return { ...v, id: v.id || d.id };
            });
            vehicles.sort((a, b) => a.name.localeCompare(b.name));
            vehiclesReady = true;
            emit();
          },
          (err) => onError(err)
        );
        unsubBookings = onSnapshot(
          query(collection(db, 'bookings'), limit(500)),
          (qs) => {
            bookings = qs.docs.map((d) => {
              const b = d.data() as Booking;
              return { ...b, id: b.id || d.id };
            });
            bookings.sort((a, b) => (b.start || '').localeCompare(a.start || ''));
            bookingsReady = true;
            emit();
          },
          (err) => onError(err)
        );
        unsubBlockList = onSnapshot(
          query(collection(db, 'blockList'), limit(500)),
          (qs) => {
            blockList = qs.docs.map((d) => {
              const bl = d.data() as BlockListEntry;
              return sanitizeBlockListEntry({ ...bl, id: bl.id || d.id });
            });
            blockList.sort(
              (a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '') ||
                a.fullName.localeCompare(b.fullName)
            );
            blockListReady = true;
            emit();
          },
          (err) => onError(err)
        );
      }

      const canReadExpenses = Boolean(
        account.permissions.expenses || account.permissions.overview
      );
      if (canReadExpenses && !expensesSubscribed) {
        expensesSubscribed = true;
        expensesReady = false;
        unsubExpenses = onSnapshot(
          query(collection(db, 'expenses'), limit(500)),
          (qs) => {
            expenses = qs.docs.map((d) => {
              const ex = d.data() as VehicleExpense;
              return { ...ex, id: ex.id || d.id };
            });
            expenses.sort(
              (a, b) =>
                (b.date || '').localeCompare(a.date || '') ||
                (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            expensesReady = true;
            emit();
          },
          (err) => onError(err)
        );
      } else if (!canReadExpenses && expensesSubscribed) {
        expenses = [];
        expensesReady = true;
        stopExpensesListener();
      }

      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsubAccount();
    unsubPubConfig();
    stopCoreListeners();
    stopExpensesListener();
  };
}

export interface SubconWorkspaceSnapshot {
  account: SubconAccount | null;
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: SubconExpense[];
  serviceFees: ServiceFees;
  lastBookingSeqByYear: Record<string, number>;
  loaded: boolean;
}

export function subscribeSubconWorkspace(
  uid: string,
  onChange: (snap: SubconWorkspaceSnapshot) => void,
  onError: (err: unknown) => void
): () => void {
  let account: SubconAccount | null = null;
  let vehicles: Vehicle[] = [];
  let bookings: Booking[] = [];
  let expenses: SubconExpense[] = [];
  let serviceFees: ServiceFees = { ...DEFAULT_SERVICE_FEES };
  let lastBookingSeqByYear: Record<string, number> = {};

  let accountReady = false;
  let configReady = false;
  let vehiclesReady = true;
  let bookingsReady = true;
  let expensesReady = true;

  let currentKey = '';
  let unsubVehicles: (() => void) | null = null;
  let unsubBookings: (() => void) | null = null;
  let unsubExpenses: (() => void) | null = null;

  const stopScopedListeners = () => {
    if (unsubVehicles) {
      unsubVehicles();
      unsubVehicles = null;
    }
    if (unsubBookings) {
      unsubBookings();
      unsubBookings = null;
    }
    if (unsubExpenses) {
      unsubExpenses();
      unsubExpenses = null;
    }
    currentKey = '';
  };

  const emit = () => {
    const loaded =
      accountReady && configReady && vehiclesReady && bookingsReady && expensesReady;
    onChange({
      account,
      vehicles,
      bookings,
      expenses,
      serviceFees,
      lastBookingSeqByYear,
      loaded,
    });
  };

  const unsubConfig = onSnapshot(
    doc(db, 'publicConfig', 'storefront'),
    (ds) => {
      if (ds.exists()) {
        const data = ds.data() as {
          serviceFees?: ServiceFees;
          lastBookingSeqByYear?: Record<string, number>;
        };
        serviceFees = { ...DEFAULT_SERVICE_FEES, ...(data.serviceFees || {}) };
        lastBookingSeqByYear = sanitizeSeqByYear(data.lastBookingSeqByYear);
      }
      configReady = true;
      emit();
    },
    (err) => onError(err)
  );

  const unsubAccount = onSnapshot(
    doc(db, 'subconAccounts', uid),
    (ds) => {
      if (!ds.exists()) {
        account = null;
        vehicles = [];
        bookings = [];
        expenses = [];
        vehiclesReady = true;
        bookingsReady = true;
        expensesReady = true;
        stopScopedListeners();
        accountReady = true;
        emit();
        return;
      }

      const data = ds.data() as Partial<SubconAccount> & { uid?: string };
      account = sanitizeSubconAccount({
        id: data.uid || ds.id,
        username: data.username || '',
        name: data.name || 'Subcon Partner',
        vehicleIds: Array.isArray(data.vehicleIds) ? data.vehicleIds : [],
        active: Boolean(data.active),
        notes: data.notes,
        createdAt: data.createdAt || getManilaNowInput(),
      });
      accountReady = true;

      const assignedIds = account.active ? account.vehicleIds.slice(0, 30) : [];
      const nextKey = assignedIds.join(',');

      if (assignedIds.length === 0) {
        vehicles = [];
        bookings = [];
        expenses = [];
        vehiclesReady = true;
        bookingsReady = true;
        expensesReady = true;
        stopScopedListeners();
        emit();
        return;
      }

      if (nextKey !== currentKey) {
        stopScopedListeners();
        currentKey = nextKey;
        vehiclesReady = false;
        bookingsReady = false;
        expensesReady = false;

        unsubVehicles = onSnapshot(
          query(collection(db, 'vehicles'), where('id', 'in', assignedIds), limit(30)),
          (qs) => {
            vehicles = qs.docs.map((d) => {
              const v = d.data() as Vehicle;
              return { ...v, id: v.id || d.id };
            });
            vehicles.sort((a, b) => a.name.localeCompare(b.name));
            vehiclesReady = true;
            emit();
          },
          (err) => onError(err)
        );

        unsubBookings = onSnapshot(
          query(
            collection(db, 'bookings'),
            where('vehicleId', 'in', assignedIds),
            limit(300)
          ),
          (qs) => {
            bookings = qs.docs.map((d) => {
              const b = d.data() as Booking;
              return { ...b, id: b.id || d.id };
            });
            bookings.sort((a, b) => (b.start || '').localeCompare(a.start || ''));
            bookingsReady = true;
            emit();
          },
          (err) => onError(err)
        );

        const assignedSet = new Set(assignedIds);
        unsubExpenses = onSnapshot(
          query(
            collection(db, 'subconExpenses'),
            where('subconUid', '==', uid),
            limit(300)
          ),
          (qs) => {
            expenses = qs.docs
              .map((d) => {
                const ex = d.data() as SubconExpense;
                return { ...ex, id: ex.id || d.id, subconUid: ex.subconUid || uid };
              })
              .filter((ex) => assignedSet.has(ex.vehicleId));
            expenses.sort(
              (a, b) =>
                (b.date || '').localeCompare(a.date || '') ||
                (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            expensesReady = true;
            emit();
          },
          (err) => onError(err)
        );
      }

      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsubAccount();
    unsubConfig();
    stopScopedListeners();
  };
}

/**
 * Reads any pre-existing workspace saved in this browser's localStorage so the
 * owner can push their existing fleet & bookings straight to Firestore in 1 click.
 */
export function readLegacyLocalWorkspace(): WorkspaceState | null {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(PREVIOUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!Array.isArray(parsed.vehicles) || !Array.isArray(parsed.bookings)) {
      return null;
    }
    if (parsed.vehicles.length === 0 && parsed.bookings.length === 0) {
      return null;
    }
    return {
      vehicles: parsed.vehicles,
      bookings: parsed.bookings,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      categoryRates: parsed.categoryRates || { ...DEFAULT_CATEGORY_RATES },
      serviceFees: { ...DEFAULT_SERVICE_FEES, ...(parsed.serviceFees || {}) },
      onlineBookingEnabled:
        typeof parsed.onlineBookingEnabled === 'boolean'
          ? parsed.onlineBookingEnabled
          : true,
      traccar: parsed.traccar || { serverUrl: '', connected: false },
      paymentQr: parsed.paymentQr || { configured: false },
      heroBanner: normalizeHeroBanner(parsed.heroBanner),
      accessControl: normalizeAccessControl(parsed.accessControl),
      usingSampleData: Boolean(parsed.usingSampleData),
    };
  } catch {
    return null;
  }
}

/**
 * Validates and parses an uploaded rjey-workspace-backup.json file.
 */
export function parseWorkspaceBackupJson(rawText: string): WorkspaceState {
  const parsed = JSON.parse(rawText) as Partial<WorkspaceState>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  if (!Array.isArray(parsed.vehicles) || !Array.isArray(parsed.bookings)) {
    throw new Error('Backup JSON must include vehicles and bookings arrays.');
  }
  return {
    vehicles: parsed.vehicles,
    bookings: parsed.bookings,
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    categoryRates: parsed.categoryRates || { ...DEFAULT_CATEGORY_RATES },
    serviceFees: { ...DEFAULT_SERVICE_FEES, ...(parsed.serviceFees || {}) },
    onlineBookingEnabled:
      typeof parsed.onlineBookingEnabled === 'boolean'
        ? parsed.onlineBookingEnabled
        : true,
    traccar: parsed.traccar || { serverUrl: '', connected: false },
    paymentQr: parsed.paymentQr || { configured: false },
    heroBanner: normalizeHeroBanner(parsed.heroBanner),
    accessControl: normalizeAccessControl(parsed.accessControl),
    usingSampleData: false,
  };
}
