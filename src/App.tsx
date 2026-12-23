import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  CarFront,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  LayoutDashboard,
  MapPin,
  Menu,
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { hasPermission, normalizeAccessControl } from './authUtils';
import { AgreementModal } from './components/AgreementModal';
import { BookingModal } from './components/BookingModal';
import { BookingsView } from './components/BookingsView';
import { CustomerBookingSite } from './components/CustomerBookingSite';
import { FleetView } from './components/FleetView';
import { GpsTrackingView } from './components/GpsTrackingView';
import { OverviewView } from './components/OverviewView';
import { PaymentsView } from './components/PaymentsView';
import { SettingsView } from './components/SettingsView';
import { SwitchUserModal } from './components/SwitchUserModal';
import { VehicleModal } from './components/VehicleModal';
import {
  PREVIOUS_STORAGE_KEY,
  STORAGE_KEY,
  createEmptyWorkspace,
  createSampleWorkspace,
  normalizeHeroBanner,
} from './constants';
import type {
  AccessControlState,
  AgreementRecord,
  Booking,
  CategoryRatesMap,
  HeroBannerConfig,
  NavTab,
  PaymentQrConfig,
  ServiceFees,
  TraccarConfig,
  Vehicle,
  WorkspaceState,
} from './types';
import { getManilaNowInput, syncBookingStatusesByTime } from './utils';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard; tag?: string }> = [
  { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'Fleet', label: 'Fleet', icon: CarFront },
  { id: 'Bookings', label: 'Bookings', icon: CalendarDays },
  { id: 'GPS tracking', label: 'GPS tracking', icon: MapPin, tag: 'GPS' },
  { id: 'Payments', label: 'Payments', icon: Wallet },
  { id: 'Settings', label: 'Settings', icon: Settings },
];

function loadInitialWorkspace(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (Array.isArray(parsed.vehicles) && Array.isArray(parsed.bookings)) {
        let next = parsed;
        let changed = false;

        const patchKey = 'rjey_patch_ja_ayuban_cancelled_v1';
        if (!window.localStorage.getItem(patchKey)) {
          next = {
            ...next,
            bookings: next.bookings.map((b) =>
              b.id === 'dec26-0037' || b.reference === 'RF-2612-0037'
                ? {
                    ...b,
                    status: 'Cancelled',
                    paid: 0,
                    notes: b.notes.includes('Cancelled')
                      ? b.notes
                      : `${b.notes ? `${b.notes} · ` : ''}Cancelled`,
                  }
                : b
            ),
          };
          window.localStorage.setItem(patchKey, '1');
          changed = true;
        }

        const photoPatchKey = 'rjey_patch_unified_photos_v1';
        if (!window.localStorage.getItem(photoPatchKey)) {
          const unifiedPhotoKeys: Record<string, Vehicle['sampleImage']> = {
            'veh-veloz-01': 'veloz',
            'veh-xpander-02': 'xpander',
            'veh-cross-03': 'xpander-cross',
            'veh-vios-04': 'vios',
            'veh-sonet-05': 'sonet',
            'veh-hiace-06': 'hiace',
            'veh-vios-2026-07': 'vios-2026',
            'veh-city-08': 'honda-city',
            'veh-veloz-black-09': 'veloz-black',
          };
          next = {
            ...next,
            vehicles: next.vehicles.map((v) => {
              const sampleKey = unifiedPhotoKeys[v.id];
              if (!sampleKey) return v;
              return {
                ...v,
                sampleImage: v.sampleImage || sampleKey,
                photoDataUrl: undefined,
              };
            }),
          };
          window.localStorage.setItem(photoPatchKey, '1');
          changed = true;
        }

        const xpander347PatchKey = 'rjey_patch_xpander_cross_347_v1';
        if (!window.localStorage.getItem(xpander347PatchKey)) {
          next = {
            ...next,
            vehicles: next.vehicles.map((v) => {
              const label = `${v.name} ${v.plate}`.toLowerCase();
              const isXpanderCross347 =
                label.includes('xpander cross') ||
                (label.includes('cross') && label.includes('347'));
              if (!isXpanderCross347) return v;
              return {
                ...v,
                sampleImage: 'xpander-cross',
                photoDataUrl: undefined,
              };
            }),
          };
          window.localStorage.setItem(xpander347PatchKey, '1');
          changed = true;
        }

        const hiacePatchKey = 'rjey_patch_hiace_6803_flatnose_v1';
        if (!window.localStorage.getItem(hiacePatchKey)) {
          next = {
            ...next,
            vehicles: next.vehicles.map((v) => {
              const label = `${v.name} ${v.plate}`.toLowerCase();
              const isHiace =
                v.id === 'veh-hiace-06' ||
                label.includes('hiace') ||
                label.includes('hi-ace') ||
                label.includes('6803');
              if (!isHiace) return v;
              return {
                ...v,
                sampleImage: 'hiace',
                photoDataUrl: undefined,
              };
            }),
          };
          window.localStorage.setItem(hiacePatchKey, '1');
          changed = true;
        }

        const exactImagesPatchKey = 'rjey_patch_exact_sample_images_v2';
        if (!window.localStorage.getItem(exactImagesPatchKey)) {
          const resolveSampleKey = (v: Vehicle): Vehicle['sampleImage'] | undefined => {
            const label = `${v.name} ${v.plate}`.toLowerCase();
            if (
              label.includes('xpander cross') ||
              (label.includes('cross') && (label.includes('347') || label.includes('3565')))
            ) {
              return 'xpander-cross';
            }
            if (
              v.id === 'veh-xpander-02' ||
              label.includes('xpander') ||
              label.includes('x-pander') ||
              label.includes('8300')
            ) {
              return 'xpander';
            }
            if (
              v.id === 'veh-hiace-06' ||
              label.includes('hiace') ||
              label.includes('hi-ace') ||
              label.includes('6803')
            ) {
              return 'hiace';
            }
            if (
              v.id === 'veh-veloz-black-09' ||
              (label.includes('veloz') && (label.includes('black') || label.includes('8136')))
            ) {
              return 'veloz-black';
            }
            if (v.id === 'veh-veloz-01' || label.includes('veloz') || label.includes('2764')) {
              return 'veloz';
            }
            if (
              v.id === 'veh-sonet-05' ||
              label.includes('sonet') ||
              label.includes('sonnet') ||
              label.includes('1498')
            ) {
              return 'sonet';
            }
            if (v.id === 'veh-city-08' || label.includes('city') || label.includes('2739')) {
              return 'honda-city';
            }
            if (
              v.id === 'veh-vios-2026-07' ||
              (label.includes('vios') && (label.includes('2026') || label.includes('2762')))
            ) {
              return 'vios-2026';
            }
            if (v.id === 'veh-vios-04' || label.includes('vios') || label.includes('1561')) {
              return 'vios';
            }
            return undefined;
          };

          next = {
            ...next,
            vehicles: next.vehicles.map((v) => {
              const matchedKey = resolveSampleKey(v);
              if (!matchedKey) return v;
              return {
                ...v,
                sampleImage: matchedKey,
                photoDataUrl: undefined,
              };
            }),
          };
          window.localStorage.setItem(exactImagesPatchKey, '1');
          changed = true;
        }

        const cross347WhitePatchKey = 'rjey_patch_xpander_cross_347_white_v1';
        if (!window.localStorage.getItem(cross347WhitePatchKey)) {
          next = {
            ...next,
            vehicles: next.vehicles.map((v) => {
              const label = `${v.name} ${v.plate}`.toLowerCase();
              if (
                label.includes('347') &&
                (label.includes('cross') || label.includes('xpander'))
              ) {
                return {
                  ...v,
                  sampleImage: 'xpander-cross-white',
                  photoDataUrl: undefined,
                };
              }
              return v;
            }),
          };
          window.localStorage.setItem(cross347WhitePatchKey, '1');
          changed = true;
        }

        const synced = syncBookingStatusesByTime(next.bookings);
        if (synced.changed) {
          next = { ...next, bookings: synced.bookings };
          changed = true;
        }

        if (changed) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
        return next;
      }
    }
    const prevRaw = window.localStorage.getItem(PREVIOUS_STORAGE_KEY);
    if (prevRaw) {
      const parsedPrev = JSON.parse(prevRaw) as WorkspaceState;
      const base = createSampleWorkspace();
      const migrated: WorkspaceState = {
        ...base,
        categoryRates: parsedPrev.categoryRates || base.categoryRates,
        serviceFees: {
          ...base.serviceFees,
          ...(parsedPrev.serviceFees || {}),
          northLuzon: 0,
        },
        onlineBookingEnabled:
          typeof parsedPrev.onlineBookingEnabled === 'boolean'
            ? parsedPrev.onlineBookingEnabled
            : base.onlineBookingEnabled,
        traccar: parsedPrev.traccar || base.traccar,
        paymentQr: parsedPrev.paymentQr || base.paymentQr,
        usingSampleData: false,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // Fallback to default workspace when storage is empty or unavailable
  }
  const sample = createSampleWorkspace();
  const syncedSample = syncBookingStatusesByTime(sample.bookings);
  return syncedSample.changed ? { ...sample, bookings: syncedSample.bookings } : sample;
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>(loadInitialWorkspace);
  const [mode, setMode] = useState<'owner' | 'customer'>(() =>
    window.location.hash === '#book' ? 'customer' : 'owner'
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

  const accessControl = normalizeAccessControl(state.accessControl);
  const activeUser =
    accessControl.users.find((u) => u.id === accessControl.activeUserId) ||
    accessControl.users[0];

  const canOverview = hasPermission(activeUser, 'overview');
  const canFleetView = hasPermission(activeUser, 'fleetView');
  const canFleetEdit = hasPermission(activeUser, 'fleetEdit');
  const canBookingsCreateEdit = hasPermission(activeUser, 'bookingsCreateEdit');
  const canBookingsCancelDelete = hasPermission(activeUser, 'bookingsCancelDelete');
  const canBookings = canBookingsCreateEdit || canBookingsCancelDelete;
  const canGps = hasPermission(activeUser, 'gpsTracking');
  const canPayments = hasPermission(activeUser, 'payments');
  const canSettings = hasPermission(activeUser, 'settings');

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    switch (item.id) {
      case 'Overview':
        return canOverview;
      case 'Fleet':
        return canFleetView;
      case 'Bookings':
        return canBookings;
      case 'GPS tracking':
        return canGps;
      case 'Payments':
        return canPayments;
      case 'Settings':
        return canSettings;
    }
  });

  // Redirect active tab automatically if current user lacks permission
  useEffect(() => {
    if (visibleNavItems.length === 0) return;
    if (!visibleNavItems.some((item) => item.id === activeTab)) {
      setActiveTab(visibleNavItems[0].id);
    }
  }, [activeTab, visibleNavItems]);

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [state]);

  // Automatically advance booking statuses based on Philippine time (UTC+8)
  useEffect(() => {
    const sync = () => {
      setState((prev) => {
        const result = syncBookingStatusesByTime(prev.bookings);
        return result.changed ? { ...prev, bookings: result.bookings } : prev;
      });
    };
    const timer = window.setInterval(sync, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync hash changes (#book <-> owner workspace)
  useEffect(() => {
    const onHashChange = () => {
      setMode(window.location.hash === '#book' ? 'customer' : 'owner');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const showToast = useCallback((message: string) => setToast(message), []);

  const openCustomerSite = () => {
    window.location.hash = 'book';
    setMode('customer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openOwnerPortal = () => {
    window.location.hash = '';
    setMode('owner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Vehicle CRUD
  const handleSaveVehicle = (vehicle: Vehicle) => {
    setState((prev) => {
      const exists = prev.vehicles.some((v) => v.id === vehicle.id);
      const vehicles = exists
        ? prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v))
        : [...prev.vehicles, vehicle];
      return { ...prev, vehicles, usingSampleData: false };
    });
    setVehicleModal({ open: false });
    showToast(`Saved ${vehicle.name}.`);
  };

  const handleDeleteVehicle = (vehicleId: string) => {
    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((v) => v.id !== vehicleId),
      usingSampleData: false,
    }));
    setVehicleModal({ open: false });
    showToast('Vehicle removed from fleet.');
  };

  const handleUpdateVehicleLocation = (vehicleId: string, location: string) => {
    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.id === vehicleId
          ? { ...v, location, locationUpdated: getManilaNowInput() }
          : v
      ),
    }));
  };

  // Booking CRUD
  const handleSaveBooking = (booking: Booking) => {
    setState((prev) => {
      const exists = prev.bookings.some((b) => b.id === booking.id);
      const bookings = exists
        ? prev.bookings.map((b) => (b.id === booking.id ? booking : b))
        : [booking, ...prev.bookings];
      return { ...prev, bookings, usingSampleData: false };
    });
    setBookingModal({ open: false });
    showToast(`Saved booking ${booking.reference}.`);
  };

  const handleCancelBooking = (bookingId: string) => {
    const target = state.bookings.find((b) => b.id === bookingId);
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'Cancelled',
              paid: 0,
              notes: b.notes.includes('Cancelled')
                ? b.notes
                : `${b.notes ? `${b.notes} · ` : ''}Cancelled`,
            }
          : b
      ),
      usingSampleData: false,
    }));
    setBookingModal({ open: false });
    showToast(
      target ? `Booking ${target.reference} cancelled.` : 'Booking cancelled.'
    );
  };

  const handleDeleteBooking = (bookingId: string) => {
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.filter((b) => b.id !== bookingId),
      usingSampleData: false,
    }));
    setBookingModal({ open: false });
    showToast('Booking deleted.');
  };

  const handleClearBookings = () => {
    setState((prev) => ({
      ...prev,
      bookings: [],
      usingSampleData: false,
    }));
    showToast('All bookings cleared.');
  };

  const handleSaveAgreement = (bookingId: string, agreement: AgreementRecord) => {
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, agreement } : b
      ),
    }));
    showToast('Vehicle Use Agreement saved.');
  };

  // Settings updaters
  const handleSaveCategoryRates = (categoryRates: CategoryRatesMap) => {
    setState((prev) => ({ ...prev, categoryRates }));
  };

  const handleSaveServiceFees = (serviceFees: ServiceFees) => {
    setState((prev) => ({ ...prev, serviceFees }));
  };

  const handleToggleOnlineBooking = () => {
    setState((prev) => {
      const next = !prev.onlineBookingEnabled;
      showToast(next ? 'Online reservations opened.' : 'Online reservations paused.');
      return { ...prev, onlineBookingEnabled: next };
    });
  };

  const handleUpdatePaymentQr = (paymentQr: PaymentQrConfig) => {
    setState((prev) => ({ ...prev, paymentQr }));
  };

  const handleUpdateTraccar = (traccar: TraccarConfig) => {
    setState((prev) => ({ ...prev, traccar }));
  };

  const handleUpdateAccessControl = (next: AccessControlState) => {
    setState((prev) => ({ ...prev, accessControl: next }));
  };

  const handleSwitchUser = (userId: string) => {
    const nextUser = accessControl.users.find((u) => u.id === userId);
    setState((prev) => ({
      ...prev,
      accessControl: {
        ...normalizeAccessControl(prev.accessControl),
        activeUserId: userId,
      },
    }));
    setSwitchUserModal({ open: false });
    if (nextUser) {
      showToast(`Switched to ${nextUser.name} (${nextUser.role === 'admin' ? 'Admin' : 'Employee'}).`);
    }
  };

  const handleLoadSampleData = () => {
    setState((prev) => ({
      ...createSampleWorkspace(),
      accessControl: normalizeAccessControl(prev.accessControl),
    }));
    showToast('Sample fleet and bookings loaded.');
  };

  const handleSaveHeroBanner = (heroBanner: HeroBannerConfig) => {
    setState((prev) => ({ ...prev, heroBanner }));
  };

  const handleClearWorkspace = () => {
    setState((prev) => ({
      ...createEmptyWorkspace(),
      heroBanner: normalizeHeroBanner(prev.heroBanner),
      accessControl: normalizeAccessControl(prev.accessControl),
    }));
    showToast('Workspace cleared. Start adding your vehicles.');
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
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

  const handleRefresh = () => {
    setState(loadInitialWorkspace());
    showToast('Records refreshed.');
  };

  const activeAgreementBooking = agreementBookingId
    ? state.bookings.find((b) => b.id === agreementBookingId)
    : undefined;
  const activeAgreementVehicle = activeAgreementBooking
    ? state.vehicles.find((v) => v.id === activeAgreementBooking.vehicleId)
    : undefined;

  if (mode === 'customer') {
    return (
      <CustomerBookingSite
        vehicles={state.vehicles}
        bookings={state.bookings}
        serviceFees={state.serviceFees}
        paymentQr={state.paymentQr}
        heroBanner={normalizeHeroBanner(state.heroBanner)}
        onlineBookingEnabled={state.onlineBookingEnabled}
        onSubmitBooking={(booking) => {
          setState((prev) => ({
            ...prev,
            bookings: [booking, ...prev.bookings],
            usingSampleData: false,
          }));
        }}
        onOpenOwnerPortal={openOwnerPortal}
      />
    );
  }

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
                {activeUser.role === 'admin' ? 'Admin access' : 'Employee access'}
              </small>
            </div>
            <button
              type="button"
              onClick={() => setSwitchUserModal({ open: true })}
              aria-label="Switch user"
              title="Switch user"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#5a4a41] text-[#e8eaf0] transition hover:bg-[#483a32] hover:text-white"
            >
              <ArrowLeftRight size={15} aria-hidden="true" />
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
            <button
              type="button"
              onClick={openCustomerSite}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e9e1da] bg-[#faf7f4] px-3 text-xs font-semibold text-[#a3370c] transition hover:bg-[#fff0e4]"
            >
              <span>Booking site</span>
              <ExternalLink size={13} aria-hidden="true" />
            </button>
            <span className="hidden items-center gap-1.5 whitespace-nowrap text-[13px] text-[#667085] lg:inline-flex">
              <ShieldCheck size={16} className="text-[#13936e]" aria-hidden="true" />
              <span>{state.usingSampleData ? 'Sample workspace' : 'Local workspace'}</span>
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Refresh records"
              className="grid h-9 w-9 place-items-center rounded-lg border border-[#e9e1da] text-[#606979] transition hover:bg-[#f5f2ee] hover:text-[#262321]"
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Content Canvas */}
        <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 pt-7 pb-6 sm:px-8">
          <div className="flex-1">
            {activeTab === 'Overview' && canOverview && (
              <OverviewView
                vehicles={state.vehicles}
                bookings={state.bookings}
                canEditFleet={canFleetEdit}
                canCreateEditBookings={canBookingsCreateEdit}
                canViewPayments={canPayments}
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

            {activeTab === 'Settings' && canSettings && (
              <SettingsView
                categoryRates={state.categoryRates}
                serviceFees={state.serviceFees}
                onlineBookingEnabled={state.onlineBookingEnabled}
                paymentQr={state.paymentQr}
                heroBanner={normalizeHeroBanner(state.heroBanner)}
                accessControl={accessControl}
                usingSampleData={state.usingSampleData}
                onSaveCategoryRates={handleSaveCategoryRates}
                onSaveServiceFees={handleSaveServiceFees}
                onToggleOnlineBooking={handleToggleOnlineBooking}
                onUpdatePaymentQr={handleUpdatePaymentQr}
                onSaveHeroBanner={handleSaveHeroBanner}
                onUpdateAccessControl={handleUpdateAccessControl}
                onRequestSwitchUser={(targetUserId) =>
                  setSwitchUserModal({ open: true, targetUserId })
                }
                onLoadSampleData={handleLoadSampleData}
                onClearWorkspace={handleClearWorkspace}
                onExportBackup={handleExportBackup}
                onOpenBookingSite={openCustomerSite}
                onNavigate={navigate}
                onToast={showToast}
              />
            )}
          </div>

          <footer className="no-print pt-8 pb-2 text-center text-xs text-[#969eab]">
            RJEY Car Rental Services <span className="mx-1">·</span> Rental operations
            workspace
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
