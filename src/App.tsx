import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeftRight,
  CalendarDays,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudUpload,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Radio,
  Receipt,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldBan,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { isSubconDirectBooking } from './analyticsUtils';
import { hasPermission, normalizeAccessControl } from './authUtils';
import { AdminAuthGate } from './components/AdminAuthGate';
import { AgreementModal } from './components/AgreementModal';
import { BlockListView } from './components/BlockListView';
import { BookingModal } from './components/BookingModal';
import { BookingsView } from './components/BookingsView';
import { CustomerBookingSite } from './components/CustomerBookingSite';
import { ExpensesView } from './components/ExpensesView';
import { FleetView } from './components/FleetView';
import { GpsTrackingView } from './components/GpsTrackingView';
import { OverviewView } from './components/OverviewView';
import { PaymentsView } from './components/PaymentsView';
import { SettingsView } from './components/SettingsView';
import { SubconPortalView } from './components/SubconPortalView';
import { SwitchUserModal } from './components/SwitchUserModal';
import { VehicleModal } from './components/VehicleModal';
import {
  DEFAULT_CATEGORY_RATES,
  DEFAULT_SERVICE_FEES,
  createEmptyWorkspace,
  createSampleWorkspace,
  normalizeHeroBanner,
} from './constants';
import {
  auth,
  getFriendlyPortalAuthError,
  isEmailPasswordDisabledError,
  signInAdminWithGoogle,
  signInPortalWithUsername,
  signOutAdmin,
} from './firebase';
import {
  FUTURE_PARTIAL_0016_PATCH_ID,
  type PublicStorefrontSnapshot,
  RENUMBER_REFS_RJ_PATCH_ID,
  type SubconWorkspaceSnapshot,
  applyFuturePartialAnd0016PaidPatch,
  applyRenumberBookingReferencesPatch,
  checkIsCloudAdmin,
  clearBookingsInCloud,
  deleteBlockListEntryFromCloud,
  deleteBookingFromCloud,
  deleteExpenseFromCloud,
  deleteStaffAccountFromCloud,
  deleteSubconAccountFromCloud,
  deleteSubconExpenseFromCloud,
  deleteVehicleFromCloud,
  getStaffAccountForUser,
  getSubconAccountForUser,
  parseWorkspaceBackupJson,
  readLegacyLocalWorkspace,
  replaceEntireWorkspaceInCloud,
  saveAdminConfigToCloud,
  saveBlockListEntryToCloud,
  saveBookingToCloud,
  saveExpenseToCloud,
  saveStaffAccountToCloud,
  saveStorefrontConfigToCloud,
  saveSubconAccountToCloud,
  saveSubconExpenseToCloud,
  saveSubconVehicleUpdateToCloud,
  saveVehicleToCloud,
  submitPublicReservationToCloud,
  subscribeAdminWorkspace,
  subscribePublicStorefront,
  subscribeStaffWorkspace,
  subscribeSubconWorkspace,
  updateStaffVehicleLocationInCloud,
  updateSubconVehicleBlockedDatesInCloud,
} from './firebaseSync';
import type {
  AccessControlState,
  AgreementRecord,
  BlockListEntry,
  Booking,
  CategoryRatesMap,
  HeroBannerConfig,
  NavTab,
  PaymentQrConfig,
  ServiceFees,
  StaffAccount,
  SubconAccount,
  TraccarConfig,
  Vehicle,
  VehicleExpense,
  VehicleUnavailableRange,
  WorkspaceState,
} from './types';
import {
  extractBookingSeqByYear,
  getManilaNowInput,
  syncBookingStatusesByTime,
} from './utils';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard; tag?: string }> = [
  { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'Fleet', label: 'Fleet', icon: CarFront },
  { id: 'Bookings', label: 'Bookings', icon: CalendarDays },
  { id: 'Block list', label: 'Block list', icon: ShieldBan },
  { id: 'GPS tracking', label: 'GPS tracking', icon: MapPin, tag: 'GPS' },
  { id: 'Payments', label: 'Payments', icon: Wallet },
  { id: 'Expenses', label: 'Expenses', icon: Receipt },
  { id: 'Settings', label: 'Settings', icon: Settings },
];

const INITIAL_PUBLIC_STOREFRONT: PublicStorefrontSnapshot = {
  vehicles: [],
  bookings: [],
  serviceFees: { ...DEFAULT_SERVICE_FEES },
  onlineBookingEnabled: true,
  paymentQr: { configured: false },
  heroBanner: normalizeHeroBanner(),
  lastBookingSeqByYear: {},
  loaded: false,
};

const PORTAL_TAB_AUTH_KEY = 'rjey_portal_tab_authenticated';

function isAdminPortalHash(hash: string): boolean {
  const normalized = (hash || '').toLowerCase();
  return normalized === '#admin' || normalized === '#login' || normalized === '#portal';
}

export default function App() {
  const [mode, setMode] = useState<'owner' | 'customer'>(() =>
    isAdminPortalHash(window.location.hash) ? 'owner' : 'customer'
  );
  const [portalSessionUnlocked, setPortalSessionUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(PORTAL_TAB_AUTH_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [cloudStaffAccount, setCloudStaffAccount] = useState<StaffAccount | null>(null);
  const [cloudSubconAccount, setCloudSubconAccount] = useState<SubconAccount | null>(null);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNeedsSetup, setAuthNeedsSetup] = useState(false);

  // Cloud state
  const [state, setState] = useState<WorkspaceState>(createEmptyWorkspace);
  const [adminLoaded, setAdminLoaded] = useState(false);
  const [isCloudEmpty, setIsCloudEmpty] = useState(false);
  const [appliedPatches, setAppliedPatches] = useState<string[]>([]);
  const [subconSnapshot, setSubconSnapshot] = useState<SubconWorkspaceSnapshot>({
    account: null,
    vehicles: [],
    bookings: [],
    expenses: [],
    serviceFees: { ...DEFAULT_SERVICE_FEES },
    lastBookingSeqByYear: {},
    loaded: false,
  });
  const [publicStorefront, setPublicStorefront] = useState<PublicStorefrontSnapshot>(
    INITIAL_PUBLIC_STOREFRONT
  );
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<Error | null>(null);

  // Detect any pre-existing localStorage backup in this browser for 1-click migration
  const [legacyLocalBackup] = useState<WorkspaceState | null>(() =>
    readLegacyLocalWorkspace()
  );

  const [activeTab, setActiveTab] = useState<NavTab>('Overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState('');

  // Modal states
  const [vehicleModal, setVehicleModal] = useState<{ open: boolean; item?: Vehicle }>({
    open: false,
  });
  const [bookingModal, setBookingModal] = useState<{
    open: boolean;
    item?: Booking;
    preselectedVehicleId?: string;
  }>({ open: false });
  const [agreementBookingId, setAgreementBookingId] = useState<string | null>(null);
  const [switchUserModal, setSwitchUserModal] = useState<{
    open: boolean;
    targetUserId?: string;
  }>({ open: false });

  const stateRef = useRef(state);
  stateRef.current = state;
  const subconSnapshotRef = useRef(subconSnapshot);
  subconSnapshotRef.current = subconSnapshot;
  const appliedPatchesRef = useRef(appliedPatches);
  appliedPatchesRef.current = appliedPatches;
  const paymentPatchAttemptedRef = useRef(false);
  const renumberPatchAttemptedRef = useRef(false);

  // Propagate fatal Firestore listener errors into ErrorBoundary
  if (cloudError) {
    throw cloudError;
  }

  // Subscribe to Firebase Auth
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        try {
          window.sessionStorage.removeItem(PORTAL_TAB_AUTH_KEY);
        } catch {
          // ignore storage access errors
        }
        setPortalSessionUnlocked(false);
        setIsCloudAdmin(false);
        setCloudStaffAccount(null);
        setCloudSubconAccount(null);
        setAdminCheckDone(true);
        setAdminLoaded(false);
        return;
      }
      setAdminCheckDone(false);
      const allowedAdmin = await checkIsCloudAdmin(user);
      if (!active) return;
      if (allowedAdmin) {
        setIsCloudAdmin(true);
        setCloudStaffAccount(null);
        setCloudSubconAccount(null);
        setAdminCheckDone(true);
        return;
      }
      const [staffAcc, subconAcc] = await Promise.all([
        getStaffAccountForUser(user),
        getSubconAccountForUser(user),
      ]);
      if (!active) return;
      setIsCloudAdmin(false);
      setCloudStaffAccount(staffAcc);
      setCloudSubconAccount(subconAcc);
      setAdminCheckDone(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Subscribe to public storefront collections when in customer mode (#book)
  useEffect(() => {
    if (mode !== 'customer') return;
    const unsubscribe = subscribePublicStorefront(
      (snap) => setPublicStorefront(snap),
      (err) => {
        console.error('Public storefront sync error:', err);
      }
    );
    return unsubscribe;
  }, [mode]);

  const authUid = authUser?.uid || '';
  const isCloudStaff = Boolean(!isCloudAdmin && cloudStaffAccount);
  const isCloudSubcon = Boolean(!isCloudAdmin && !cloudStaffAccount && cloudSubconAccount);

  // Subscribe to private admin workspace when signed in as verified admin
  useEffect(() => {
    if (
      mode !== 'owner' ||
      !portalSessionUnlocked ||
      !authReady ||
      !adminCheckDone ||
      !isCloudAdmin ||
      !authUid
    ) {
      return;
    }
    const unsubscribe = subscribeAdminWorkspace(
      (snap) => {
        setState(snap.state);
        setAdminLoaded(snap.loaded);
        setIsCloudEmpty(snap.isCloudEmpty);
        setAppliedPatches(snap.appliedPatches);
      },
      (err) => {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
    );
    return unsubscribe;
  }, [mode, portalSessionUnlocked, authReady, adminCheckDone, isCloudAdmin, authUid]);

  // Subscribe to permission-scoped employee workspace when signed in as staff
  useEffect(() => {
    if (
      mode !== 'owner' ||
      !portalSessionUnlocked ||
      !authReady ||
      !adminCheckDone ||
      !isCloudStaff ||
      !authUid
    ) {
      return;
    }
    const unsubscribe = subscribeStaffWorkspace(
      authUid,
      (snap) => {
        setCloudStaffAccount(snap.account);
        setState({
          ...createEmptyWorkspace(),
          vehicles: snap.vehicles,
          bookings: snap.bookings,
          expenses: snap.expenses,
          blockList: snap.blockList,
          serviceFees: snap.serviceFees,
          onlineBookingEnabled: snap.onlineBookingEnabled,
          paymentQr: snap.paymentQr,
          heroBanner: snap.heroBanner,
          usingSampleData: false,
        });
        setAdminLoaded(snap.loaded);
        setIsCloudEmpty(false);
      },
      (err) => {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
    );
    return unsubscribe;
  }, [mode, portalSessionUnlocked, authReady, adminCheckDone, isCloudStaff, authUid]);

  // Subscribe to vehicle-scoped subcon partner workspace
  useEffect(() => {
    if (
      mode !== 'owner' ||
      !portalSessionUnlocked ||
      !authReady ||
      !adminCheckDone ||
      !isCloudSubcon ||
      !authUid
    ) {
      return;
    }
    const unsubscribe = subscribeSubconWorkspace(
      authUid,
      (snap) => {
        setSubconSnapshot(snap);
        if (snap.account) {
          setCloudSubconAccount(snap.account);
        }
      },
      (err) => {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
    );
    return unsubscribe;
  }, [mode, portalSessionUnlocked, authReady, adminCheckDone, isCloudSubcon, authUid]);

  // One-time cloud patch: mark future (Reserved) bookings Partial (₱500) & RF-2612-0016 Paid
  useEffect(() => {
    if (
      mode !== 'owner' ||
      !isCloudAdmin ||
      !adminLoaded ||
      isCloudEmpty ||
      paymentPatchAttemptedRef.current
    ) {
      return;
    }
    if (appliedPatches.includes(FUTURE_PARTIAL_0016_PATCH_ID)) {
      paymentPatchAttemptedRef.current = true;
      return;
    }
    paymentPatchAttemptedRef.current = true;
    void (async () => {
      try {
        const res = await applyFuturePartialAnd0016PaidPatch(
          stateRef.current,
          appliedPatchesRef.current
        );
        if (res.futureUpdated > 0 || res.updated0016) {
          setToast(
            `Updated ${res.futureUpdated} future booking${
              res.futureUpdated === 1 ? '' : 's'
            } to Partial (₱500)${res.updated0016 ? ' and marked RF-2612-0016 as Paid' : ''}.`
          );
        }
      } catch (err) {
        paymentPatchAttemptedRef.current = false;
        console.error('Failed to apply booking payment update:', err);
      }
    })();
  }, [mode, isCloudAdmin, adminLoaded, isCloudEmpty, appliedPatches]);

  // One-time cloud migration: renumber existing bookings chronologically to RJ-YYYY-MMDD-NNNN
  useEffect(() => {
    if (
      mode !== 'owner' ||
      !isCloudAdmin ||
      !adminLoaded ||
      isCloudEmpty ||
      renumberPatchAttemptedRef.current
    ) {
      return;
    }
    // Wait for the payment patch first so RF-2612-0016 is matched before renumbering
    // and both patches never race on adminConfig/workspace.appliedPatches
    if (!appliedPatches.includes(FUTURE_PARTIAL_0016_PATCH_ID)) {
      return;
    }
    if (appliedPatches.includes(RENUMBER_REFS_RJ_PATCH_ID)) {
      renumberPatchAttemptedRef.current = true;
      return;
    }
    renumberPatchAttemptedRef.current = true;
    void (async () => {
      try {
        const res = await applyRenumberBookingReferencesPatch(
          stateRef.current,
          appliedPatchesRef.current
        );
        if (res.updatedCount > 0) {
          setToast(
            `Updated ${res.updatedCount} booking${
              res.updatedCount === 1 ? '' : 's'
            } to the new RJ-YYYY-MMDD-NNNN reference format.`
          );
        }
      } catch (err) {
        renumberPatchAttemptedRef.current = false;
        console.error('Failed to renumber booking references:', err);
      }
    })();
  }, [mode, isCloudAdmin, adminLoaded, isCloudEmpty, appliedPatches]);

  // Automatically advance booking statuses based on Philippine time (UTC+8)
  useEffect(() => {
    if (mode !== 'owner' || !isCloudAdmin || !adminLoaded) return;
    const syncStatuses = async () => {
      const current = stateRef.current.bookings;
      const result = syncBookingStatusesByTime(current);
      if (!result.changed) return;
      const changedBookings = result.bookings.filter((next, idx) => {
        const prev = current[idx];
        return !prev || prev.status !== next.status;
      });
      for (const b of changedBookings) {
        try {
          await saveBookingToCloud(b);
        } catch (err) {
          console.error('Failed to auto-advance booking status:', err);
        }
      }
    };
    const initialTimer = window.setTimeout(() => void syncStatuses(), 3000);
    const interval = window.setInterval(() => void syncStatuses(), 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [mode, isCloudAdmin, adminLoaded]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync hash changes (public booking storefront <-> #admin portal)
  useEffect(() => {
    const onHashChange = () => {
      setMode(isAdminPortalHash(window.location.hash) ? 'owner' : 'customer');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const showToast = useCallback((message: string) => setToast(message), []);

  const accessControl = useMemo(
    () => normalizeAccessControl(state.accessControl),
    [state.accessControl]
  );
  const localActiveUser =
    accessControl.users.find((u) => u.id === accessControl.activeUserId) ||
    accessControl.users[0];

  const activeUser = useMemo(() => {
    if (isCloudStaff && cloudStaffAccount) {
      return {
        id: cloudStaffAccount.id,
        name: cloudStaffAccount.name,
        username: cloudStaffAccount.username,
        role: 'employee' as const,
        pinSalt: '',
        pinHash: '',
        hasPin: false,
        active: cloudStaffAccount.active,
        permissions: { ...cloudStaffAccount.permissions, settings: false },
        createdAt: cloudStaffAccount.createdAt,
      };
    }
    return localActiveUser;
  }, [isCloudStaff, cloudStaffAccount, localActiveUser]);

  const canOverview = hasPermission(activeUser, 'overview');
  const canFleetView = hasPermission(activeUser, 'fleetView');
  const canFleetEdit = hasPermission(activeUser, 'fleetEdit');
  const canBookingsCreateEdit = hasPermission(activeUser, 'bookingsCreateEdit');
  const canBookingsCancelDelete = hasPermission(activeUser, 'bookingsCancelDelete');
  const canBookings = canBookingsCreateEdit || canBookingsCancelDelete;
  const canBlockList = isCloudAdmin || canBookings || canOverview;
  const canGps = hasPermission(activeUser, 'gpsTracking');
  const canPayments = hasPermission(activeUser, 'payments');
  const canExpenses = hasPermission(activeUser, 'expenses');
  const canSettings = isCloudAdmin && hasPermission(activeUser, 'settings');

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        switch (item.id) {
          case 'Overview':
            return canOverview;
          case 'Fleet':
            return canFleetView;
          case 'Bookings':
            return canBookings;
          case 'Block list':
            return canBlockList;
          case 'GPS tracking':
            return canGps;
          case 'Payments':
            return canPayments;
          case 'Expenses':
            return canExpenses;
          case 'Settings':
            return canSettings;
        }
      }),
    [
      canOverview,
      canFleetView,
      canBookings,
      canBlockList,
      canGps,
      canPayments,
      canExpenses,
      canSettings,
    ]
  );

  // Redirect active tab automatically if current staff profile lacks permission
  useEffect(() => {
    if (visibleNavItems.length === 0) return;
    if (!visibleNavItems.some((item) => item.id === activeTab)) {
      setActiveTab(visibleNavItems[0].id);
    }
  }, [activeTab, visibleNavItems]);

  const bookingSiteHref = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const adminLoginHref = `${window.location.origin}${window.location.pathname}${window.location.search}#admin`;

  const openOwnerPortal = () => {
    window.location.hash = '#admin';
    setMode('owner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const unlockPortalSession = () => {
    try {
      window.sessionStorage.setItem(PORTAL_TAB_AUTH_KEY, '1');
    } catch {
      // ignore storage access errors
    }
    setPortalSessionUnlocked(true);
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthNeedsSetup(false);
    setSigningIn(true);
    try {
      await signInAdminWithGoogle();
      unlockPortalSession();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleUsernameSignIn = async (username: string, password: string) => {
    setAuthError('');
    setAuthNeedsSetup(false);
    setSigningIn(true);
    try {
      await signInPortalWithUsername(username, password);
      unlockPortalSession();
    } catch (err) {
      setAuthNeedsSetup(isEmailPasswordDisabledError(err));
      setAuthError(getFriendlyPortalAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      window.sessionStorage.removeItem(PORTAL_TAB_AUTH_KEY);
    } catch {
      // ignore storage access errors
    }
    setPortalSessionUnlocked(false);
    await signOutAdmin();
    showToast('Signed out.');
  };

  const runCloudTask = async (fn: () => Promise<void>, successMessage?: string) => {
    setCloudBusy(true);
    try {
      await fn();
      if (successMessage) showToast(successMessage);
    } catch (err) {
      console.error('Cloud action failed:', err);
      const msg =
        err instanceof Error && err.message.includes('Quota exceeded')
          ? 'Firebase daily quota exceeded. Quota resets at midnight Pacific.'
          : 'Could not sync change to cloud. Please try again.';
      showToast(msg);
    } finally {
      setCloudBusy(false);
    }
  };

  // Vehicle CRUD
  const handleSaveVehicle = (vehicle: Vehicle) => {
    setVehicleModal({ open: false });
    void runCloudTask(async () => {
      await saveVehicleToCloud(vehicle);
      if (isCloudAdmin && (stateRef.current.usingSampleData || isCloudEmpty)) {
        await saveAdminConfigToCloud({
          categoryRates: stateRef.current.categoryRates || DEFAULT_CATEGORY_RATES,
          traccar: stateRef.current.traccar,
          accessControl: normalizeAccessControl(stateRef.current.accessControl),
          usingSampleData: false,
          seeded: true,
          appliedPatches: appliedPatchesRef.current,
        });
      }
    }, `Saved ${vehicle.name} to cloud.`);
  };

  const handleDeleteVehicle = (vehicleId: string) => {
    setVehicleModal({ open: false });
    void runCloudTask(async () => {
      await deleteVehicleFromCloud(vehicleId);
    }, 'Vehicle removed from cloud fleet.');
  };

  const handleUpdateVehicleLocation = (vehicleId: string, location: string) => {
    const target = stateRef.current.vehicles.find((v) => v.id === vehicleId);
    if (!target) return;
    void runCloudTask(async () => {
      if (isCloudStaff && !canFleetEdit) {
        await updateStaffVehicleLocationInCloud(vehicleId, location);
      } else {
        await saveVehicleToCloud({
          ...target,
          location,
          locationUpdated: getManilaNowInput(),
        });
      }
    });
  };

  // Booking CRUD
  const handleSaveBooking = (booking: Booking) => {
    setBookingModal({ open: false });
    const existing = stateRef.current.bookings.find((b) => b.id === booking.id);
    const stampedBooking: Booking = {
      ...booking,
      bookingSource: existing?.bookingSource || booking.bookingSource || 'rjey',
      createdByUid: existing?.createdByUid || booking.createdByUid,
    };
    void runCloudTask(async () => {
      await saveBookingToCloud(stampedBooking);
      if (isCloudAdmin) {
        const nextBookings = [
          ...stateRef.current.bookings.filter((b) => b.id !== stampedBooking.id),
          stampedBooking,
        ];
        await saveStorefrontConfigToCloud({
          serviceFees: stateRef.current.serviceFees,
          onlineBookingEnabled: stateRef.current.onlineBookingEnabled,
          paymentQr: stateRef.current.paymentQr,
          heroBanner: normalizeHeroBanner(stateRef.current.heroBanner),
          lastBookingSeqByYear: extractBookingSeqByYear(nextBookings),
        });
      }
    }, `Saved booking ${stampedBooking.reference} to cloud.`);
  };

  // Subcon partner scoped actions
  const handleSaveSubconBooking = (booking: Booking) => {
    const existing = subconSnapshotRef.current.bookings.find((b) => b.id === booking.id);
    if (existing && !isSubconDirectBooking(existing)) {
      showToast('RJEY and Online bookings are view-only in the Partner Portal.');
      return;
    }
    const directBooking: Booking = {
      ...booking,
      bookingSource: 'subcon',
      createdByUid: existing?.createdByUid || booking.createdByUid || authUser?.uid || '',
    };
    void runCloudTask(async () => {
      await saveBookingToCloud(directBooking);
    }, `Saved Partner Direct booking ${directBooking.reference} (0% comm).`);
  };

  const handleCancelSubconBooking = (bookingId: string) => {
    const target = subconSnapshotRef.current.bookings.find((b) => b.id === bookingId);
    if (!target || !isSubconDirectBooking(target)) {
      showToast('Only your own Partner Direct bookings can be cancelled here.');
      return;
    }
    const cancelled: Booking = {
      ...target,
      status: 'Cancelled',
      paid: 0,
      notes: target.notes.includes('Cancelled')
        ? target.notes
        : `${target.notes ? `${target.notes} · ` : ''}Cancelled`,
    };
    void runCloudTask(async () => {
      await saveBookingToCloud(cancelled);
    }, `Booking ${target.reference} cancelled.`);
  };

  const handleDeleteSubconBooking = (bookingId: string) => {
    const target = subconSnapshotRef.current.bookings.find((b) => b.id === bookingId);
    if (!target || !isSubconDirectBooking(target)) {
      showToast('Only your own Partner Direct bookings can be deleted here.');
      return;
    }
    void runCloudTask(async () => {
      await deleteBookingFromCloud(bookingId);
    }, `Direct booking ${target.reference} deleted.`);
  };

  const handleSaveSubconAgreement = (bookingId: string, agreement: AgreementRecord) => {
    const target = subconSnapshotRef.current.bookings.find((b) => b.id === bookingId);
    if (!target || !isSubconDirectBooking(target)) return;
    void runCloudTask(async () => {
      await saveBookingToCloud({ ...target, agreement });
    }, 'Vehicle Use Agreement saved.');
  };

  const handleUpdateSubconBlockedDates = async (
    vehicleId: string,
    ranges: VehicleUnavailableRange[]
  ) => {
    setCloudBusy(true);
    try {
      await updateSubconVehicleBlockedDatesInCloud(vehicleId, ranges);
      showToast('Unavailable dates updated.');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSaveSubconVehicle = async (
    existingVehicle: Vehicle,
    updates: Partial<Vehicle>
  ) => {
    await runCloudTask(async () => {
      await saveSubconVehicleUpdateToCloud(existingVehicle, updates);
    }, `Updated ${updates.name || existingVehicle.name}.`);
  };

  const handleSaveSubconExpense = (expense: VehicleExpense) => {
    if (!authUser?.uid) return;
    void runCloudTask(async () => {
      await saveSubconExpenseToCloud(authUser.uid, expense);
    }, `Saved private expense "${expense.title}".`);
  };

  const handleDeleteSubconExpense = (expenseId: string) => {
    void runCloudTask(async () => {
      await deleteSubconExpenseFromCloud(expenseId);
    }, 'Private expense deleted.');
  };

  // Admin management of Employee & Subcon cloud accounts
  const handleSaveStaffAccount = async (account: StaffAccount) => {
    await runCloudTask(async () => {
      await saveStaffAccountToCloud(account);
    }, `Saved employee login for ${account.name}.`);
  };

  const handleDeleteStaffAccount = async (uid: string) => {
    await runCloudTask(async () => {
      await deleteStaffAccountFromCloud(uid);
    }, 'Employee access removed.');
  };

  const handleSaveSubconAccount = async (account: SubconAccount) => {
    await runCloudTask(async () => {
      await saveSubconAccountToCloud(account);
    }, `Saved subcon partner access for ${account.name}.`);
  };

  const handleDeleteSubconAccount = async (uid: string) => {
    await runCloudTask(async () => {
      await deleteSubconAccountFromCloud(uid);
    }, 'Subcon partner access removed.');
  };

  const handleCancelBooking = (bookingId: string) => {
    const target = stateRef.current.bookings.find((b) => b.id === bookingId);
    if (!target) return;
    setBookingModal({ open: false });
    const cancelled: Booking = {
      ...target,
      status: 'Cancelled',
      paid: 0,
      notes: target.notes.includes('Cancelled')
        ? target.notes
        : `${target.notes ? `${target.notes} · ` : ''}Cancelled`,
    };
    void runCloudTask(
      async () => {
        await saveBookingToCloud(cancelled);
      },
      `Booking ${target.reference} cancelled.`
    );
  };

  const handleDeleteBooking = (bookingId: string) => {
    setBookingModal({ open: false });
    void runCloudTask(async () => {
      await deleteBookingFromCloud(bookingId);
    }, 'Booking deleted from cloud.');
  };

  const handleClearBookings = () => {
    const ids = stateRef.current.bookings.map((b) => b.id);
    void runCloudTask(async () => {
      await clearBookingsInCloud(ids);
    }, 'All bookings cleared.');
  };

  const handleSaveAgreement = (bookingId: string, agreement: AgreementRecord) => {
    const target = stateRef.current.bookings.find((b) => b.id === bookingId);
    if (!target) return;
    void runCloudTask(async () => {
      await saveBookingToCloud({ ...target, agreement });
    }, 'Vehicle Use Agreement saved to cloud.');
  };

  // Owned Fleet Expense CRUD
  const handleSaveExpense = (expense: VehicleExpense) => {
    void runCloudTask(async () => {
      await saveExpenseToCloud(expense);
    }, `Saved expense "${expense.title}" to cloud.`);
  };

  const handleDeleteExpense = (expenseId: string) => {
    void runCloudTask(async () => {
      await deleteExpenseFromCloud(expenseId);
    }, 'Expense removed from cloud.');
  };

  // Private Renter Block List CRUD
  const handleSaveBlockListEntry = (entry: BlockListEntry) => {
    void runCloudTask(async () => {
      await saveBlockListEntryToCloud(entry);
    }, `Saved "${entry.fullName}" to Block List.`);
  };

  const handleDeleteBlockListEntry = (entryId: string) => {
    void runCloudTask(async () => {
      await deleteBlockListEntryFromCloud(entryId);
    }, 'Removed entry from Block List.');
  };

  // Storefront & Admin Settings updaters
  const handleSaveCategoryRates = (categoryRates: CategoryRatesMap) => {
    void runCloudTask(async () => {
      await saveAdminConfigToCloud({
        categoryRates,
        traccar: stateRef.current.traccar,
        accessControl: normalizeAccessControl(stateRef.current.accessControl),
        usingSampleData: stateRef.current.usingSampleData,
        seeded: true,
        appliedPatches: appliedPatchesRef.current,
      });
    });
  };

  const handleSaveServiceFees = (serviceFees: ServiceFees) => {
    void runCloudTask(async () => {
      await saveStorefrontConfigToCloud({
        serviceFees,
        onlineBookingEnabled: stateRef.current.onlineBookingEnabled,
        paymentQr: stateRef.current.paymentQr,
        heroBanner: normalizeHeroBanner(stateRef.current.heroBanner),
        lastBookingSeqByYear: extractBookingSeqByYear(stateRef.current.bookings),
      });
    });
  };

  const handleToggleOnlineBooking = () => {
    const next = !stateRef.current.onlineBookingEnabled;
    void runCloudTask(
      async () => {
        await saveStorefrontConfigToCloud({
          serviceFees: stateRef.current.serviceFees,
          onlineBookingEnabled: next,
          paymentQr: stateRef.current.paymentQr,
          heroBanner: normalizeHeroBanner(stateRef.current.heroBanner),
          lastBookingSeqByYear: extractBookingSeqByYear(stateRef.current.bookings),
        });
      },
      next ? 'Online reservations opened.' : 'Online reservations paused.'
    );
  };

  const handleUpdatePaymentQr = (paymentQr: PaymentQrConfig) => {
    void runCloudTask(async () => {
      await saveStorefrontConfigToCloud({
        serviceFees: stateRef.current.serviceFees,
        onlineBookingEnabled: stateRef.current.onlineBookingEnabled,
        paymentQr,
        heroBanner: normalizeHeroBanner(stateRef.current.heroBanner),
        lastBookingSeqByYear: extractBookingSeqByYear(stateRef.current.bookings),
      });
    });
  };

  const handleSaveHeroBanner = (heroBanner: HeroBannerConfig) => {
    void runCloudTask(async () => {
      await saveStorefrontConfigToCloud({
        serviceFees: stateRef.current.serviceFees,
        onlineBookingEnabled: stateRef.current.onlineBookingEnabled,
        paymentQr: stateRef.current.paymentQr,
        heroBanner,
        lastBookingSeqByYear: extractBookingSeqByYear(stateRef.current.bookings),
      });
    });
  };

  const handleUpdateTraccar = (traccar: TraccarConfig) => {
    void runCloudTask(async () => {
      await saveAdminConfigToCloud({
        categoryRates: stateRef.current.categoryRates,
        traccar,
        accessControl: normalizeAccessControl(stateRef.current.accessControl),
        usingSampleData: stateRef.current.usingSampleData,
        seeded: true,
        appliedPatches: appliedPatchesRef.current,
      });
    });
  };

  const handleUpdateAccessControl = (next: AccessControlState) => {
    void runCloudTask(async () => {
      await saveAdminConfigToCloud({
        categoryRates: stateRef.current.categoryRates,
        traccar: stateRef.current.traccar,
        accessControl: next,
        usingSampleData: stateRef.current.usingSampleData,
        seeded: true,
        appliedPatches: appliedPatchesRef.current,
      });
    });
  };

  const handleSwitchUser = (userId: string) => {
    const nextUser = accessControl.users.find((u) => u.id === userId);
    const nextAccess: AccessControlState = {
      ...accessControl,
      activeUserId: userId,
    };
    setSwitchUserModal({ open: false });
    void runCloudTask(
      async () => {
        await saveAdminConfigToCloud({
          categoryRates: stateRef.current.categoryRates,
          traccar: stateRef.current.traccar,
          accessControl: nextAccess,
          usingSampleData: stateRef.current.usingSampleData,
          seeded: true,
          appliedPatches: appliedPatchesRef.current,
        });
      },
      nextUser
        ? `Switched to ${nextUser.name} (${nextUser.role === 'admin' ? 'Admin' : 'Employee'}).`
        : undefined
    );
  };

  const handleLoadSampleData = () => {
    const sample = createSampleWorkspace();
    const synced = syncBookingStatusesByTime(sample.bookings);
    const nextState: WorkspaceState = {
      ...sample,
      bookings: synced.bookings,
      accessControl: normalizeAccessControl(stateRef.current.accessControl),
      usingSampleData: true,
    };
    void runCloudTask(async () => {
      await replaceEntireWorkspaceInCloud(
        nextState,
        stateRef.current.vehicles.map((v) => v.id),
        stateRef.current.bookings.map((b) => b.id),
        (stateRef.current.expenses || []).map((e) => e.id)
      );
    }, 'Sample fleet and bookings uploaded to cloud.');
  };

  const handleClearWorkspace = () => {
    const nextState: WorkspaceState = {
      ...createEmptyWorkspace(),
      heroBanner: normalizeHeroBanner(stateRef.current.heroBanner),
      accessControl: normalizeAccessControl(stateRef.current.accessControl),
    };
    void runCloudTask(async () => {
      await replaceEntireWorkspaceInCloud(
        nextState,
        stateRef.current.vehicles.map((v) => v.id),
        stateRef.current.bookings.map((b) => b.id),
        (stateRef.current.expenses || []).map((e) => e.id)
      );
    }, 'Cloud workspace cleared.');
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(stateRef.current, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rjey-workspace-backup.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Workspace JSON backup downloaded.');
  };

  const handleImportBackup = async (file: File) => {
    setCloudBusy(true);
    try {
      const rawText = await file.text();
      const parsed = parseWorkspaceBackupJson(rawText);
      const synced = syncBookingStatusesByTime(parsed.bookings);
      const nextState: WorkspaceState = {
        ...parsed,
        bookings: synced.bookings,
        usingSampleData: false,
      };
      await replaceEntireWorkspaceInCloud(
        nextState,
        stateRef.current.vehicles.map((v) => v.id),
        stateRef.current.bookings.map((b) => b.id),
        (stateRef.current.expenses || []).map((e) => e.id)
      );
      showToast(
        `Synced ${nextState.vehicles.length} vehicles and ${nextState.bookings.length} bookings to Cloud!`
      );
    } catch (err) {
      console.error('Backup import error:', err);
      showToast(
        err instanceof Error ? err.message : 'Could not import JSON backup file.'
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleUploadLocalBackupToCloud = async () => {
    if (!legacyLocalBackup) return;
    setCloudBusy(true);
    try {
      const synced = syncBookingStatusesByTime(legacyLocalBackup.bookings);
      const nextState: WorkspaceState = {
        ...legacyLocalBackup,
        bookings: synced.bookings,
        usingSampleData: false,
      };
      await replaceEntireWorkspaceInCloud(
        nextState,
        stateRef.current.vehicles.map((v) => v.id),
        stateRef.current.bookings.map((b) => b.id),
        (stateRef.current.expenses || []).map((e) => e.id)
      );
      showToast(
        `Uploaded ${nextState.vehicles.length} vehicles and ${nextState.bookings.length} bookings to Cloud!`
      );
    } catch (err) {
      console.error('Local migration error:', err);
      showToast('Could not upload local data to cloud. Please try again.');
    } finally {
      setCloudBusy(false);
    }
  };

  // Public customer booking storefront (#book) — live from Firestore, no login required
  if (mode === 'customer') {
    return (
      <CustomerBookingSite
        vehicles={publicStorefront.vehicles}
        bookings={publicStorefront.bookings}
        lastBookingSeqByYear={publicStorefront.lastBookingSeqByYear}
        serviceFees={publicStorefront.serviceFees}
        paymentQr={publicStorefront.paymentQr}
        heroBanner={publicStorefront.heroBanner}
        onlineBookingEnabled={publicStorefront.onlineBookingEnabled}
        loading={!publicStorefront.loaded}
        onSubmitBooking={async (booking) => {
          await submitPublicReservationToCloud(booking);
        }}
        onOpenOwnerPortal={openOwnerPortal}
      />
    );
  }

  // Always require explicit sign-in before revealing the Admin, Employee, or Subcon dashboard
  if (!portalSessionUnlocked) {
    return (
      <AdminAuthGate
        user={null}
        authError={authError}
        needsAuthSetup={authNeedsSetup}
        signingIn={signingIn}
        onSignInGoogle={() => void handleGoogleSignIn()}
        onSignInUsername={(u, p) => void handleUsernameSignIn(u, p)}
        onSignOut={() => void handleGoogleSignOut()}
        bookingSiteHref={bookingSiteHref}
      />
    );
  }

  // Auth loading state for Owner Workspace
  if (!authReady || !adminCheckDone) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f5f1] text-[#262321]">
        <div className="flex items-center gap-2.5 rounded-xl border border-[#e9e1da] bg-white px-5 py-3.5 text-sm font-medium shadow-sm">
          <Loader2 size={18} className="animate-spin text-[#c3430c]" aria-hidden="true" />
          Connecting to RJEY Cloud…
        </div>
      </div>
    );
  }

  // Subcon Partner Portal (strictly vehicle-scoped, zero RJEY reports)
  if (authUser && isCloudSubcon && cloudSubconAccount) {
    return (
      <SubconPortalView
        account={subconSnapshot.account || cloudSubconAccount}
        vehicles={subconSnapshot.vehicles}
        bookings={subconSnapshot.bookings}
        expenses={subconSnapshot.expenses}
        serviceFees={subconSnapshot.serviceFees}
        lastBookingSeqByYear={subconSnapshot.lastBookingSeqByYear}
        loaded={subconSnapshot.loaded}
        cloudBusy={cloudBusy}
        bookingSiteHref={bookingSiteHref}
        toast={toast}
        onDismissToast={() => setToast('')}
        onToast={showToast}
        onSaveBooking={handleSaveSubconBooking}
        onCancelBooking={handleCancelSubconBooking}
        onDeleteBooking={handleDeleteSubconBooking}
        onSaveAgreement={handleSaveSubconAgreement}
        onUpdateBlockedDates={handleUpdateSubconBlockedDates}
        onSaveVehicle={handleSaveSubconVehicle}
        onSaveExpense={handleSaveSubconExpense}
        onDeleteExpense={handleDeleteSubconExpense}
        onSignOut={() => void handleGoogleSignOut()}
      />
    );
  }

  // Disabled Employee Cloud Account screen
  if (authUser && isCloudStaff && cloudStaffAccount && !cloudStaffAccount.active) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f5f1] px-4 py-10 text-[#262321]">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#e9e1da] bg-white p-7 shadow-sm">
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#fff4ec] px-3 py-1.5 text-xs font-semibold text-[#985408]">
            <ShieldAlert size={15} aria-hidden="true" />
            Employee account disabled
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-[-0.02em] text-[#262321]">
            Your employee access is currently disabled
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#667085]">
            Signed in as <strong className="text-[#262321]">{cloudStaffAccount.name}</strong> (@
            {cloudStaffAccount.username}). Contact RJEY Car Rental Services admin to re-enable
            your login.
          </p>
          <button
            type="button"
            onClick={() => void handleGoogleSignOut()}
            className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
          >
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  // Unified Admin / Employee / Subcon Login Gate
  if (!authUser || (!isCloudAdmin && !isCloudStaff)) {
    return (
      <AdminAuthGate
        user={authUser}
        authError={authError}
        needsAuthSetup={authNeedsSetup}
        signingIn={signingIn}
        onSignInGoogle={() => void handleGoogleSignIn()}
        onSignInUsername={(u, p) => void handleUsernameSignIn(u, p)}
        onSignOut={() => void handleGoogleSignOut()}
        bookingSiteHref={bookingSiteHref}
      />
    );
  }

  const activeAgreementBooking = agreementBookingId
    ? state.bookings.find((b) => b.id === agreementBookingId)
    : undefined;
  const activeAgreementVehicle = activeAgreementBooking
    ? state.vehicles.find((v) => v.id === activeAgreementBooking.vehicleId)
    : undefined;

  const localBackupSummary = legacyLocalBackup
    ? {
        vehicleCount: legacyLocalBackup.vehicles.length,
        bookingCount: legacyLocalBackup.bookings.length,
      }
    : null;

  return (
    <div className="flex min-h-screen bg-[#f8f5f1] text-[#262321]">
      {/* Mobile Sidebar Scrim */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-[#101827]/45 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Espresso Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col bg-[#211d1b] px-[18px] pt-7 pb-[18px] text-white transition-transform duration-200 ease-out md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="mb-10 flex items-center gap-2.5">
          <div className="h-[58px] w-[58px] shrink-0 overflow-hidden rounded-full">
            <img
              src="/rjey-logo.svg"
              alt="R-JEY Car Rental Services logo"
              width={58}
              height={58}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="block text-[22px] font-extrabold leading-none tracking-[-0.03em] text-white">
              R<span className="text-[#ff933e]">JEY</span>
            </span>
            <small className="mt-1.5 block text-[11px] tracking-[0.01em] text-[#e4d8ce]">
              Car Rental Services
            </small>
          </div>
        </div>

        {/* Navigation */}
        <div className="mb-2.5 px-3 text-[11px] font-bold tracking-[0.12em] text-[#888e9c]">
          WORKSPACE
        </div>
        <nav className="flex flex-col gap-1.5" aria-label="Workspace navigation">
          {visibleNavItems.map(({ id, label, icon: Icon, tag }) => {
            const active = activeTab === id;
            return (
              <button
                type="button"
                key={id}
                onClick={() => navigate(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-[15px] font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-[#c3430c] to-[#b83512] text-white shadow-sm'
                    : 'text-[#b9beca] hover:bg-[#3a302b] hover:text-white'
                }`}
              >
                <Icon size={19} aria-hidden="true" />
                <span className="whitespace-nowrap">{label}</span>
                {tag && (
                  <span
                    className={`ml-auto rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                      active
                        ? 'bg-[#96330d] text-white'
                        : 'bg-[#514034] text-[#d4d7de]'
                    }`}
                  >
                    {tag}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Connect Card & Active User */}
        <div className="mt-auto pt-6">
          {canGps && (
            <div className="mb-5 rounded-xl border border-[#4b3d35] bg-[#2e2825] p-3.5">
              <div className="mb-2.5 grid h-[34px] w-[34px] place-items-center rounded-[9px] bg-[#4a2d1d] text-[#ffb47e]">
                <Radio size={18} aria-hidden="true" />
              </div>
              <strong className="block text-sm font-semibold text-white">
                GPS tracking
              </strong>
              <p className="mt-1.5 mb-3 text-[13px] leading-snug text-[#aeb3c1]">
                Connect a server or manage your existing DAGPS devices.
              </p>
              <button
                type="button"
                onClick={() => navigate('GPS tracking')}
                className="w-full rounded-[7px] border border-[#615047] bg-transparent px-2.5 py-2 text-[13px] font-medium text-[#e8eaf0] transition hover:bg-[#483a32]"
              >
                View tracker setup
              </button>
            </div>
          )}

          <div className="flex items-center gap-2.5 border-t border-[#4f423a] pt-4">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#584036] text-sm font-semibold text-white">
              {activeUser.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <strong className="block truncate text-[13px] font-semibold text-white">
                {activeUser.name}
              </strong>
              <small className="mt-0.5 block truncate text-[11px] text-[#ffb47e]">
                {isCloudAdmin && activeUser.role === 'admin'
                  ? 'Admin access'
                  : 'Employee access'}
              </small>
            </div>
            {isCloudAdmin && (
              <button
                type="button"
                onClick={() => setSwitchUserModal({ open: true })}
                aria-label="Switch staff profile"
                title="Switch staff profile"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#5a4a41] text-[#e8eaf0] transition hover:bg-[#483a32] hover:text-white"
              >
                <ArrowLeftRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-[#2a2421] px-2.5 py-2 text-[11px] text-[#aeb3c1]">
            <span
              className="truncate"
              title={
                isCloudStaff && cloudStaffAccount
                  ? `@${cloudStaffAccount.username}`
                  : authUser.email || ''
              }
            >
              {isCloudStaff && cloudStaffAccount
                ? `@${cloudStaffAccount.username}`
                : authUser.email}
            </span>
            <button
              type="button"
              onClick={() => void handleGoogleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex shrink-0 items-center gap-1 text-[#ffb47e] hover:text-white"
            >
              <LogOut size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <main className="flex min-w-0 flex-1 flex-col md:ml-[250px]">
        {/* Sticky Topbar */}
        <header className="no-print sticky top-0 z-20 flex h-[70px] items-center justify-between gap-4 border-b border-[#e9e1da] bg-white px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2.5 text-sm text-[#667085]">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-lg text-[#344054] hover:bg-[#f0f1f5] md:hidden"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <span className="hidden whitespace-nowrap sm:inline">Workspace</span>
            <ChevronRight
              size={15}
              className="hidden shrink-0 text-[#a0a5b0] sm:inline"
              aria-hidden="true"
            />
            <strong className="truncate font-semibold text-[#333b49]">
              {activeTab}
            </strong>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <a
              href={bookingSiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e9e1da] bg-[#faf7f4] px-3 text-xs font-semibold text-[#a3370c] transition hover:bg-[#fff0e4]"
            >
              <span>Booking site</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
            <span className="hidden items-center gap-1.5 whitespace-nowrap text-[13px] text-[#667085] lg:inline-flex">
              {cloudBusy ? (
                <>
                  <Loader2 size={15} className="animate-spin text-[#c3430c]" aria-hidden="true" />
                  <span>Syncing…</span>
                </>
              ) : (
                <>
                  <Cloud size={16} className="text-[#13936e]" aria-hidden="true" />
                  <span>Cloud synced</span>
                </>
              )}
            </span>
          </div>
        </header>

        {/* Content Canvas */}
        <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 pt-7 pb-6 sm:px-8">
          {/* First-time Cloud Migration Banner when Cloud DB is empty */}
          {adminLoaded && isCloudEmpty && (
            <div className="no-print mb-6 rounded-2xl border border-[#f0c7a8] bg-[#fff7f0] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#c3430c]">
                    <CloudUpload size={15} aria-hidden="true" />
                    Cloud database ready
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#262321]">
                    Upload your fleet &amp; bookings to the cloud
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#5c4b40]">
                    Your Firebase cloud database is connected and currently empty. Upload your
                    saved data so your real vehicle names, plates, bookings, and banner go live
                    on <strong>rjeycarrentalservices.ai.studio/#book</strong> for all customers.
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {localBackupSummary && (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleUploadLocalBackupToCloud()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#a93411] disabled:opacity-60"
                  >
                    <CloudUpload size={16} aria-hidden="true" />
                    Upload this browser’s data ({localBackupSummary.vehicleCount} vehicles,{' '}
                    {localBackupSummary.bookingCount} bookings)
                  </button>
                )}
                <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-[#d9c4b4] bg-white px-4 text-sm font-semibold text-[#262321] hover:bg-[#faf5f1]">
                  <Upload size={15} aria-hidden="true" />
                  <span>Import JSON backup file</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    disabled={cloudBusy}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) {
                        void handleImportBackup(file);
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={handleLoadSampleData}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa] disabled:opacity-60"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Load sample fleet
                </button>
              </div>
            </div>
          )}

          {!adminLoaded ? (
            <div className="flex flex-1 items-center justify-center py-20">
              <div className="flex items-center gap-2.5 rounded-xl border border-[#e9e1da] bg-white px-5 py-3.5 text-sm font-medium text-[#344054] shadow-sm">
                <Loader2 size={18} className="animate-spin text-[#c3430c]" aria-hidden="true" />
                Loading cloud fleet &amp; bookings…
              </div>
            </div>
          ) : (
            <div className="flex-1">
              {activeTab === 'Overview' && canOverview && (
                <OverviewView
                  vehicles={state.vehicles}
                  bookings={state.bookings}
                  expenses={state.expenses || []}
                  canEditFleet={canFleetEdit}
                  canCreateEditBookings={canBookingsCreateEdit}
                  canViewPayments={canPayments}
                  canViewExpenses={canExpenses}
                  onNavigate={navigate}
                  onAddVehicle={() => setVehicleModal({ open: true })}
                  onEditVehicle={(item) => {
                    if (canFleetEdit) setVehicleModal({ open: true, item });
                  }}
                  onNewBooking={(preselectedVehicleId) => {
                    if (canBookingsCreateEdit)
                      setBookingModal({ open: true, preselectedVehicleId });
                  }}
                  onEditBooking={(item) => {
                    if (canBookingsCreateEdit) setBookingModal({ open: true, item });
                  }}
                />
              )}

              {activeTab === 'Fleet' && canFleetView && (
                <FleetView
                  vehicles={state.vehicles}
                  bookings={state.bookings}
                  canEditFleet={canFleetEdit}
                  canCreateEditBookings={canBookingsCreateEdit}
                  onAddVehicle={() => setVehicleModal({ open: true })}
                  onEditVehicle={(item) => setVehicleModal({ open: true, item })}
                  onNewBooking={(preselectedVehicleId) =>
                    setBookingModal({ open: true, preselectedVehicleId })
                  }
                />
              )}

              {activeTab === 'Bookings' && canBookings && (
                <BookingsView
                  vehicles={state.vehicles}
                  bookings={state.bookings}
                  blockList={state.blockList || []}
                  onOpenBlockList={() => navigate('Block list')}
                  canCreateEdit={canBookingsCreateEdit}
                  canCancelDelete={canBookingsCancelDelete}
                  onNewBooking={() => setBookingModal({ open: true })}
                  onEditBooking={(item) => setBookingModal({ open: true, item })}
                  onOpenAgreement={(item) => setAgreementBookingId(item.id)}
                  onCancelBooking={handleCancelBooking}
                  onDeleteBooking={handleDeleteBooking}
                  onClearBookings={handleClearBookings}
                  onToast={showToast}
                />
              )}

              {activeTab === 'Block list' && canBlockList && (
                <BlockListView
                  entries={state.blockList || []}
                  canEdit={isCloudAdmin || canBookingsCreateEdit || canBookingsCancelDelete}
                  canDelete={isCloudAdmin || canBookingsCancelDelete}
                  currentUserLabel={activeUser.name}
                  onSaveEntry={handleSaveBlockListEntry}
                  onDeleteEntry={handleDeleteBlockListEntry}
                  onToast={showToast}
                />
              )}

              {activeTab === 'GPS tracking' && canGps && (
                <GpsTrackingView
                  vehicles={state.vehicles}
                  bookings={state.bookings}
                  traccar={state.traccar}
                  onUpdateTraccar={handleUpdateTraccar}
                  onUpdateVehicleLocation={handleUpdateVehicleLocation}
                  onEditVehicle={(item) => {
                    if (canFleetEdit) setVehicleModal({ open: true, item });
                  }}
                  onToast={showToast}
                />
              )}

              {activeTab === 'Payments' && canPayments && (
                <PaymentsView
                  vehicles={state.vehicles}
                  bookings={state.bookings}
                  onEditBooking={(item) => {
                    if (canBookingsCreateEdit) setBookingModal({ open: true, item });
                  }}
                  onToast={showToast}
                />
              )}

              {activeTab === 'Expenses' && canExpenses && (
                <ExpensesView
                  vehicles={state.vehicles}
                  bookings={state.bookings}
                  expenses={state.expenses || []}
                  onSaveExpense={handleSaveExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onSaveVehicle={handleSaveVehicle}
                  onToast={showToast}
                />
              )}

              {activeTab === 'Settings' && canSettings && (
                <SettingsView
                  vehicles={state.vehicles}
                  categoryRates={state.categoryRates}
                  serviceFees={state.serviceFees}
                  onlineBookingEnabled={state.onlineBookingEnabled}
                  paymentQr={state.paymentQr}
                  heroBanner={normalizeHeroBanner(state.heroBanner)}
                  accessControl={accessControl}
                  staffAccounts={state.staffAccounts || []}
                  subconAccounts={state.subconAccounts || []}
                  adminLoginHref={adminLoginHref}
                  usingSampleData={state.usingSampleData}
                  onSaveCategoryRates={handleSaveCategoryRates}
                  onSaveServiceFees={handleSaveServiceFees}
                  onToggleOnlineBooking={handleToggleOnlineBooking}
                  onUpdatePaymentQr={handleUpdatePaymentQr}
                  onSaveHeroBanner={handleSaveHeroBanner}
                  onUpdateAccessControl={handleUpdateAccessControl}
                  onSaveStaffAccount={handleSaveStaffAccount}
                  onDeleteStaffAccount={handleDeleteStaffAccount}
                  onSaveSubconAccount={handleSaveSubconAccount}
                  onDeleteSubconAccount={handleDeleteSubconAccount}
                  onRequestSwitchUser={(targetUserId) =>
                    setSwitchUserModal({ open: true, targetUserId })
                  }
                  onLoadSampleData={handleLoadSampleData}
                  onClearWorkspace={handleClearWorkspace}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  localBackupSummary={localBackupSummary}
                  onUploadLocalBackupToCloud={handleUploadLocalBackupToCloud}
                  cloudBusy={cloudBusy}
                  bookingSiteHref={bookingSiteHref}
                  onNavigate={navigate}
                  onToast={showToast}
                />
              )}
            </div>
          )}

          <footer className="no-print pt-8 pb-2 text-center text-xs text-[#969eab]">
            RJEY Car Rental Services <span className="mx-1">·</span> Cloud rental
            operations workspace
          </footer>
        </div>
      </main>

      {/* Modals */}
      {vehicleModal.open && canFleetEdit && (
        <VehicleModal
          vehicle={vehicleModal.item}
          categoryRates={state.categoryRates}
          onSave={handleSaveVehicle}
          onDelete={handleDeleteVehicle}
          onClose={() => setVehicleModal({ open: false })}
        />
      )}

      {bookingModal.open && canBookingsCreateEdit && (
        <BookingModal
          booking={bookingModal.item}
          preselectedVehicleId={bookingModal.preselectedVehicleId}
          vehicles={state.vehicles}
          existingBookings={state.bookings}
          serviceFees={state.serviceFees}
          allowCancelStatus={canBookingsCancelDelete}
          blockList={state.blockList || []}
          showExternalChecks={true}
          onSave={handleSaveBooking}
          onCancelBooking={
            canBookingsCancelDelete ? handleCancelBooking : undefined
          }
          onDelete={canBookingsCancelDelete ? handleDeleteBooking : undefined}
          onOpenAgreement={(b) => {
            setBookingModal({ open: false });
            setAgreementBookingId(b.id);
          }}
          onClose={() => setBookingModal({ open: false })}
        />
      )}

      {activeAgreementBooking && (
        <AgreementModal
          booking={activeAgreementBooking}
          vehicle={activeAgreementVehicle}
          onSaveAgreement={handleSaveAgreement}
          onClose={() => setAgreementBookingId(null)}
        />
      )}

      {switchUserModal.open && (
        <SwitchUserModal
          users={accessControl.users}
          activeUserId={accessControl.activeUserId}
          initialTargetUserId={switchUserModal.targetUserId}
          onSwitch={handleSwitchUser}
          onClose={() => setSwitchUserModal({ open: false })}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="no-print fixed right-6 bottom-6 z-[70] flex max-w-[calc(100%-48px)] items-center gap-2.5 rounded-[10px] bg-[#202532] py-3 pl-4 pr-3 text-sm text-white shadow-xl"
        >
          <CheckCircle2 size={18} className="shrink-0 text-[#64d5ac]" aria-hidden="true" />
          <span>{toast}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setToast('')}
            className="grid h-7 w-7 place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
