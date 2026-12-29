import type { AccessControlState, PermissionKey, UserAccount } from './types';

export const ADMIN_USER_ID = 'user-admin-1';

export const PERMISSION_META: Array<{
  key: PermissionKey;
  label: string;
  description: string;
  group: 'Operations' | 'Finance & Admin';
}> = [
  {
    key: 'overview',
    label: 'Overview dashboard',
    description: 'View fleet summary, weekly schedule, and vehicle availability.',
    group: 'Operations',
  },
  {
    key: 'fleetView',
    label: 'View fleet',
    description: 'Browse vehicles, rates, coding notes, and availability.',
    group: 'Operations',
  },
  {
    key: 'fleetEdit',
    label: 'Edit fleet',
    description: 'Add, update, or remove vehicles and change unit pricing.',
    group: 'Finance & Admin',
  },
  {
    key: 'bookingsCreateEdit',
    label: 'Create & edit bookings',
    description: 'Add reservations, update details, and open printable agreements.',
    group: 'Operations',
  },
  {
    key: 'bookingsCancelDelete',
    label: 'Cancel & delete bookings',
    description: 'Cancel active/reserved trips, delete records, or clear bookings.',
    group: 'Finance & Admin',
  },
  {
    key: 'gpsTracking',
    label: 'GPS tracking',
    description: 'View tracker map and update manual vehicle locations.',
    group: 'Operations',
  },
  {
    key: 'payments',
    label: 'Payments & revenue',
    description: 'View revenue totals, income by vehicle, and export payment reports.',
    group: 'Finance & Admin',
  },
  {
    key: 'expenses',
    label: 'Expenses & amortization',
    description: 'Manage owned-unit maintenance costs, GPS data load, and bank loans.',
    group: 'Finance & Admin',
  },
  {
    key: 'settings',
    label: 'Settings & permissions',
    description: 'Manage business rates, payment QR, backups, and user access.',
    group: 'Finance & Admin',
  },
];

export const DEFAULT_ADMIN_PERMISSIONS: Record<PermissionKey, boolean> = {
  overview: true,
  fleetView: true,
  fleetEdit: true,
  bookingsCreateEdit: true,
  bookingsCancelDelete: true,
  gpsTracking: true,
  payments: true,
  expenses: true,
  settings: true,
};

export const DEFAULT_EMPLOYEE_PERMISSIONS: Record<PermissionKey, boolean> = {
  overview: true,
  fleetView: true,
  fleetEdit: false,
  bookingsCreateEdit: true,
  bookingsCancelDelete: false,
  gpsTracking: true,
  payments: false,
  expenses: false,
  settings: false,
};

export function createDefaultAccessControl(): AccessControlState {
  const admin: UserAccount = {
    id: ADMIN_USER_ID,
    name: 'Admin (Owner)',
    username: 'admin',
    role: 'admin',
    pinSalt: '',
    pinHash: '',
    hasPin: false,
    active: true,
    permissions: { ...DEFAULT_ADMIN_PERMISSIONS },
    createdAt: new Date().toISOString(),
  };
  return {
    users: [admin],
    activeUserId: admin.id,
  };
}

export function normalizeAccessControl(
  raw?: AccessControlState
): AccessControlState {
  if (!raw || !Array.isArray(raw.users) || raw.users.length === 0) {
    return createDefaultAccessControl();
  }
  const hasAdmin = raw.users.some((u) => u.role === 'admin');
  const users = hasAdmin
    ? raw.users.map((u) =>
        u.role === 'admin'
          ? {
              ...u,
              active: true,
              permissions: { ...DEFAULT_ADMIN_PERMISSIONS },
            }
          : {
              ...u,
              permissions: {
                ...DEFAULT_EMPLOYEE_PERMISSIONS,
                ...(u.permissions || {}),
              },
            }
      )
    : [createDefaultAccessControl().users[0], ...raw.users];

  const activeUser = users.find((u) => u.id === raw.activeUserId && u.active);
  const adminFallback = users.find((u) => u.role === 'admin') || users[0];

  return {
    users,
    activeUserId: activeUser ? activeUser.id : adminFallback.id,
  };
}

export function hasPermission(
  user: UserAccount | undefined,
  permission: PermissionKey
): boolean {
  if (!user) return true;
  if (user.role === 'admin') return true;
  return Boolean(user.permissions?.[permission]);
}

export function countEnabledPermissions(user: UserAccount): number {
  if (user.role === 'admin') return PERMISSION_META.length;
  return PERMISSION_META.filter((p) => Boolean(user.permissions?.[p.key])).length;
}

export function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic mixing when SubtleCrypto is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export async function verifyPin(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  if (!expectedHash) return true;
  const actual = await hashPin(pin, salt);
  return actual === expectedHash;
}
