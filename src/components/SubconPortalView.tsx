import { useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CalendarOff,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Cloud,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { isSubconDirectBooking } from '../analyticsUtils';
import { SAMPLE_IMAGE_PATHS } from '../constants';
import type {
  AgreementRecord,
  Booking,
  ServiceFees,
  SubconAccount,
  SubconExpense,
  Vehicle,
  VehicleExpense,
  VehicleUnavailableRange,
} from '../types';
import {
  addMinutesToManilaInput,
  formatDateTimePHT,
  formatPHP,
  getManilaNowInput,
  getNorthBicolRate,
  getVehicleRentalStatus,
} from '../utils';
import { AgreementModal } from './AgreementModal';
import { BookingModal } from './BookingModal';
import { BookingsView } from './BookingsView';
import { StatusBadge } from './StatusBadge';
import { SubconBookingDetailModal } from './SubconBookingDetailModal';
import { SubconExpensesView } from './SubconExpensesView';
import { SubconOverviewView, type SubconPortalTab } from './SubconOverviewView';
import { SubconPaymentsView } from './SubconPaymentsView';
import { SubconVehicleEditModal } from './SubconVehicleEditModal';

interface SubconPortalViewProps {
  account: SubconAccount;
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: SubconExpense[];
  serviceFees: ServiceFees;
  lastBookingSeqByYear: Record<string, number>;
  loaded: boolean;
  cloudBusy: boolean;
  bookingSiteHref: string;
  toast: string;
  onDismissToast: () => void;
  onToast: (message: string) => void;
  onSaveBooking: (booking: Booking) => void;
  onCancelBooking: (bookingId: string) => void;
  onDeleteBooking: (bookingId: string) => void;
  onSaveAgreement: (bookingId: string, agreement: AgreementRecord) => void;
  onUpdateBlockedDates: (
    vehicleId: string,
    ranges: VehicleUnavailableRange[]
  ) => Promise<void>;
  onSaveVehicle: (vehicle: Vehicle, updates: Partial<Vehicle>) => Promise<void>;
  onSaveExpense: (expense: VehicleExpense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onSignOut: () => void;
}

export function SubconPortalView({
  account,
  vehicles,
  bookings,
  expenses,
  serviceFees,
  lastBookingSeqByYear,
  loaded,
  cloudBusy,
  bookingSiteHref,
  toast,
  onDismissToast,
  onToast,
  onSaveBooking,
  onCancelBooking,
  onDeleteBooking,
  onSaveAgreement,
  onUpdateBlockedDates,
  onSaveVehicle,
  onSaveExpense,
  onDeleteExpense,
  onSignOut,
}: SubconPortalViewProps) {
  const [activeTab, setActiveTab] = useState<SubconPortalTab>('Overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [bookingModal, setBookingModal] = useState<{
    open: boolean;
    item?: Booking;
    preselectedVehicleId?: string;
  }>({ open: false });
  const [viewRjeyBooking, setViewRjeyBooking] = useState<Booking | null>(null);
  const [editVehicleModal, setEditVehicleModal] = useState<Vehicle | null>(null);
  const [agreementBookingId, setAgreementBookingId] = useState<string | null>(null);

  // Blocked dates modal state
  const [blockedModalVehicle, setBlockedModalVehicle] = useState<Vehicle | null>(null);
  const [blockedDraft, setBlockedDraft] = useState<VehicleUnavailableRange[]>([]);
  const [newBlockStart, setNewBlockStart] = useState('');
  const [newBlockEnd, setNewBlockEnd] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('');
  const [blockError, setBlockError] = useState('');
  const [savingBlocks, setSavingBlocks] = useState(false);

  const openBlockedModal = (vehicle: Vehicle) => {
    const nowInput = getManilaNowInput();
    const defaultStart = addMinutesToManilaInput(nowInput, 60);
    const defaultEnd = addMinutesToManilaInput(defaultStart, 1440);
    setBlockedModalVehicle(vehicle);
    setBlockedDraft([...(vehicle.unavailableDates || [])]);
    setNewBlockStart(defaultStart);
    setNewBlockEnd(defaultEnd);
    setNewBlockReason('');
    setBlockError('');
  };

  const handleAddBlockRange = () => {
    setBlockError('');
    if (!newBlockStart || !newBlockEnd || newBlockEnd <= newBlockStart) {
      setBlockError('End date & time must be after start date & time.');
      return;
    }
    if (blockedDraft.length >= 50) {
      setBlockError('Maximum of 50 blocked date ranges reached.');
      return;
    }
    const next: VehicleUnavailableRange = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      start: newBlockStart,
      end: newBlockEnd,
      reason: newBlockReason.trim() || undefined,
    };
    setBlockedDraft((prev) =>
      [...prev, next].sort((a, b) => a.start.localeCompare(b.start))
    );
    setNewBlockReason('');
  };

  const handleRemoveBlockRange = (id: string) => {
    setBlockedDraft((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveBlocks = async () => {
    if (!blockedModalVehicle) return;
    setSavingBlocks(true);
    setBlockError('');
    try {
      await onUpdateBlockedDates(blockedModalVehicle.id, blockedDraft);
      setBlockedModalVehicle(null);
    } catch {
      setBlockError('Could not save blocked dates. Please try again.');
    } finally {
      setSavingBlocks(false);
    }
  };

  const handleOpenBookingForEditOrView = (item: Booking) => {
    if (isSubconDirectBooking(item)) {
      setBookingModal({ open: true, item });
    } else {
      setViewRjeyBooking(item);
    }
  };

  // Paused subcon account screen
  if (!account.active) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f5f1] px-4 py-10 text-[#262321]">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#e9e1da] bg-white p-7 shadow-sm">
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#fff4ec] px-3 py-1.5 text-xs font-semibold text-[#985408]">
            <ShieldAlert size={15} aria-hidden="true" />
            Partner access paused
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-[-0.02em] text-[#262321]">
            Your subcon partner account is paused
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#667085]">
            Signed in as <strong className="text-[#262321]">{account.name}</strong> (@
            {account.username}). Please contact RJEY Car Rental Services admin to re-enable
            your vehicle booking access.
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
          >
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const activeAgreementBooking = agreementBookingId
    ? bookings.find((b) => b.id === agreementBookingId)
    : undefined;
  const activeAgreementVehicle = activeAgreementBooking
    ? vehicles.find((v) => v.id === activeAgreementBooking.vehicleId)
    : undefined;
  const activeAgreementReadOnly = activeAgreementBooking
    ? !isSubconDirectBooking(activeAgreementBooking)
    : false;

  const navItems: Array<{ id: SubconPortalTab; label: string; icon: typeof CalendarDays }> = [
    { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'Bookings', label: 'Bookings', icon: CalendarDays },
    { id: 'Payments', label: 'Payments', icon: Wallet },
    { id: 'Expenses', label: 'Expenses', icon: Receipt },
    { id: 'My vehicles', label: 'My vehicles', icon: CarFront },
  ];

  return (
    <div className="flex min-h-screen bg-[#f8f5f1] text-[#262321]">
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-[#101827]/45 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Partner Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col bg-[#211d1b] px-[18px] pt-7 pb-[18px] text-white transition-transform duration-200 ease-out md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-10 flex items-center gap-2.5">
          <div className="h-[54px] w-[54px] shrink-0 overflow-hidden rounded-full">
            <img
              src="/rjey-logo.svg"
              alt="R-JEY Car Rental Services logo"
              width={54}
              height={54}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="block text-[21px] font-extrabold leading-none tracking-[-0.03em] text-white">
              R<span className="text-[#ff933e]">JEY</span>
            </span>
            <small className="mt-1.5 block text-[11px] tracking-[0.01em] text-[#e4d8ce]">
              Subcon Partner Portal
            </small>
          </div>
        </div>

        <div className="mb-2.5 px-3 text-[11px] font-bold tracking-[0.12em] text-[#888e9c]">
          PARTNER WORKSPACE
        </div>
        <nav className="flex flex-col gap-1.5" aria-label="Partner portal navigation">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                type="button"
                key={id}
                onClick={() => {
                  setActiveTab(id);
                  setSidebarOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-[15px] font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-[#c3430c] to-[#b83512] text-white shadow-sm'
                    : 'text-[#b9beca] hover:bg-[#3a302b] hover:text-white'
                }`}
              >
                <Icon size={19} aria-hidden="true" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-6">
          <div className="flex items-center gap-2.5 border-t border-[#4f423a] pt-4">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#584036] text-sm font-semibold text-white">
              {account.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <strong className="block truncate text-[13px] font-semibold text-white">
                {account.name}
              </strong>
              <small className="mt-0.5 block truncate text-[11px] text-[#ffb47e]">
                Subcon partner · {vehicles.length} {vehicles.length === 1 ? 'unit' : 'units'}
              </small>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-[#2a2421] px-2.5 py-2 text-[11px] text-[#aeb3c1]">
            <span className="truncate" title={account.username}>
              @{account.username}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#ffb47e] hover:text-white"
            >
              <LogOut size={13} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex min-w-0 flex-1 flex-col md:ml-[250px]">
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
            <span className="hidden whitespace-nowrap sm:inline">Partner portal</span>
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

        <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 pt-7 pb-6 sm:px-8">
          {!loaded ? (
            <div className="flex flex-1 items-center justify-center py-20">
              <div className="flex items-center gap-2.5 rounded-xl border border-[#e9e1da] bg-white px-5 py-3.5 text-sm font-medium text-[#344054] shadow-sm">
                <Loader2 size={18} className="animate-spin text-[#c3430c]" aria-hidden="true" />
                Loading your partner workspace…
              </div>
            </div>
          ) : vehicles.length === 0 ? (
            <div className="mx-auto my-12 max-w-md rounded-2xl border border-[#e9e1da] bg-white p-7 text-center">
              <CarFront size={28} className="mx-auto text-[#9aa4b3]" aria-hidden="true" />
              <h2 className="mt-3 text-lg font-bold text-[#262321]">
                No assigned vehicles yet
              </h2>
              <p className="mt-1.5 text-sm text-[#667085]">
                Ask RJEY Car Rental Services admin to assign your vehicle(s) to your partner
                account so you can manage bookings, earnings, and expenses.
              </p>
            </div>
          ) : (
            <div className="flex-1">
              {activeTab === 'Overview' && (
                <SubconOverviewView
                  partnerName={account.name}
                  vehicles={vehicles}
                  bookings={bookings}
                  expenses={expenses}
                  onNavigate={(tab) => {
                    setActiveTab(tab);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onNewBooking={(preselectedVehicleId) =>
                    setBookingModal({ open: true, preselectedVehicleId })
                  }
                  onEditBooking={(item) => handleOpenBookingForEditOrView(item)}
                  onViewRjeyBooking={(item) => setViewRjeyBooking(item)}
                  onOpenBlockedDates={(vehicle) => openBlockedModal(vehicle)}
                  onEditVehicle={(vehicle) => setEditVehicleModal(vehicle)}
                />
              )}

              {activeTab === 'Bookings' && (
                <BookingsView
                  vehicles={vehicles}
                  bookings={bookings}
                  canCreateEdit={true}
                  canCancelDelete={true}
                  hideClearAll={true}
                  showAllSourceTags={true}
                  subtitle="Full control on your Partner Direct bookings (0% comm); view-only on RJEY & Online bookings (8% comm)."
                  isReadOnlyBooking={(b) => !isSubconDirectBooking(b)}
                  onNewBooking={() => setBookingModal({ open: true })}
                  onEditBooking={(item) => handleOpenBookingForEditOrView(item)}
                  onViewBooking={(item) => setViewRjeyBooking(item)}
                  onOpenAgreement={(item) => setAgreementBookingId(item.id)}
                  onCancelBooking={(bookingId) => onCancelBooking(bookingId)}
                  onDeleteBooking={(bookingId) => onDeleteBooking(bookingId)}
                  onClearBookings={() => {}}
                  onToast={onToast}
                />
              )}

              {activeTab === 'Payments' && (
                <SubconPaymentsView
                  vehicles={vehicles}
                  bookings={bookings}
                  onEditDirectBooking={(item) => handleOpenBookingForEditOrView(item)}
                  onViewRjeyBooking={(item) => setViewRjeyBooking(item)}
                  onToast={onToast}
                />
              )}

              {activeTab === 'Expenses' && (
                <SubconExpensesView
                  vehicles={vehicles}
                  bookings={bookings}
                  expenses={expenses}
                  onSaveExpense={onSaveExpense}
                  onDeleteExpense={onDeleteExpense}
                  onSaveVehicleLoan={(updated) => {
                    void onSaveVehicle(updated, {
                      monthlyAmortization: updated.monthlyAmortization,
                      loanBank: updated.loanBank,
                      loanDueDay: updated.loanDueDay,
                      loanStartMonth: updated.loanStartMonth,
                      loanEndMonth: updated.loanEndMonth,
                      monthlyGpsLoad: updated.monthlyGpsLoad,
                    });
                  }}
                  onToast={onToast}
                />
              )}

              {activeTab === 'My vehicles' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
                      My assigned vehicles
                    </h1>
                    <p className="mt-1.5 text-[15px] text-[#667085]">
                      Update your rates and photos, add Partner Direct bookings (0% commission), or
                      block unavailable dates across the shared calendar.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    {vehicles.map((vehicle) => {
                      const imgSrc =
                        vehicle.photoDataUrl ||
                        (vehicle.sampleImage ? SAMPLE_IMAGE_PATHS[vehicle.sampleImage]?.src : '');
                      const status = getVehicleRentalStatus(
                        vehicle,
                        bookings,
                        getManilaNowInput()
                      );
                      const blockedRanges = vehicle.unavailableDates || [];
                      const vehicleBookingCount = bookings.filter(
                        (b) => b.vehicleId === vehicle.id && b.status !== 'Cancelled'
                      ).length;

                      return (
                        <article
                          key={vehicle.id}
                          className="flex flex-col overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white"
                        >
                          <div className="flex flex-col gap-4 p-5 sm:flex-row">
                            <div className="h-[115px] w-full shrink-0 overflow-hidden rounded-xl bg-[#f3efea] sm:w-[160px]">
                              {imgSrc ? (
                                <img
                                  src={imgSrc}
                                  alt={vehicle.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="grid h-full w-full place-items-center text-[#9aa4b3]">
                                  <CarFront size={28} aria-hidden="true" />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                                    {vehicle.name}
                                  </h2>
                                  <p className="mt-0.5 text-xs text-[#667085]">
                                    {vehicle.plate || 'No plate'} · {vehicle.type}
                                    {vehicle.year ? ` · ${vehicle.year}` : ''}
                                    {vehicle.color ? ` · ${vehicle.color}` : ''}
                                  </p>
                                </div>
                                <StatusBadge value={status} />
                              </div>

                              <div className="tabular-nums mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#475467]">
                                <span>
                                  24h: <strong className="text-[#262321]">{formatPHP(vehicle.rate)}</strong>
                                </span>
                                {vehicle.rate12 > 0 && (
                                  <span>
                                    12h: <strong className="text-[#262321]">{formatPHP(vehicle.rate12)}</strong>
                                  </span>
                                )}
                                <span>
                                  North/Bicol:{' '}
                                  <strong className="text-[#262321]">
                                    {formatPHP(getNorthBicolRate(vehicle))}
                                  </strong>
                                </span>
                                <span>
                                  Bookings: <strong className="text-[#262321]">{vehicleBookingCount}</strong>
                                </span>
                              </div>

                              <div className="mt-4 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBookingModal({
                                      open: true,
                                      preselectedVehicleId: vehicle.id,
                                    })
                                  }
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-3 text-xs font-semibold text-white hover:bg-[#a93411]"
                                >
                                  <Plus size={14} aria-hidden="true" />
                                  New direct booking
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditVehicleModal(vehicle)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                                >
                                  <Pencil size={13} aria-hidden="true" />
                                  Edit rates &amp; photo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openBlockedModal(vehicle)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                                >
                                  <CalendarOff size={14} aria-hidden="true" />
                                  Block dates ({blockedRanges.length})
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Blocked dates summary */}
                          <div className="border-t border-[#efe9e3] bg-[#fcfaf8] px-5 py-3.5">
                            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#887a70]">
                              Blocked / unavailable dates
                            </div>
                            {blockedRanges.length === 0 ? (
                              <p className="mt-1 text-xs text-[#667085]">
                                No blocked dates set. Click “Block dates” when your unit is unavailable.
                              </p>
                            ) : (
                              <ul className="mt-1.5 space-y-1">
                                {blockedRanges.map((range) => (
                                  <li
                                    key={range.id}
                                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#344054]"
                                  >
                                    <span className="tabular-nums font-medium">
                                      {formatDateTimePHT(range.start)} →{' '}
                                      {formatDateTimePHT(range.end)}
                                    </span>
                                    {range.reason && (
                                      <span className="text-[#667085]">{range.reason}</span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <footer className="no-print pt-8 pb-2 text-center text-xs text-[#969eab]">
            RJEY Car Rental Services <span className="mx-1">·</span> Subcon Partner Portal
          </footer>
        </div>
      </main>

      {/* Partner Direct Booking Create / Edit / Cancel / Delete Modal */}
      {bookingModal.open && (
        <BookingModal
          booking={bookingModal.item}
          preselectedVehicleId={bookingModal.preselectedVehicleId}
          vehicles={vehicles}
          existingBookings={bookings}
          serviceFees={serviceFees}
          lastBookingSeqByYear={lastBookingSeqByYear}
          allowCancelStatus={true}
          onSave={(b) => {
            setBookingModal({ open: false });
            onSaveBooking({
              ...b,
              bookingSource: 'subcon',
              createdByUid: b.createdByUid || account.id,
            });
          }}
          onCancelBooking={(bookingId) => {
            setBookingModal({ open: false });
            onCancelBooking(bookingId);
          }}
          onDelete={(bookingId) => {
            setBookingModal({ open: false });
            onDeleteBooking(bookingId);
          }}
          onOpenAgreement={(b) => {
            setBookingModal({ open: false });
            setAgreementBookingId(b.id);
          }}
          onClose={() => setBookingModal({ open: false })}
        />
      )}

      {/* Read-Only RJEY / Online Booking Detail Modal */}
      {viewRjeyBooking && (
        <SubconBookingDetailModal
          booking={viewRjeyBooking}
          vehicle={vehicles.find((v) => v.id === viewRjeyBooking.vehicleId)}
          onOpenAgreement={(b) => {
            setViewRjeyBooking(null);
            setAgreementBookingId(b.id);
          }}
          onClose={() => setViewRjeyBooking(null)}
        />
      )}

      {/* Partner Vehicle Rates & Photo Edit Modal */}
      {editVehicleModal && (
        <SubconVehicleEditModal
          vehicle={editVehicleModal}
          onSave={async (vehicle, updates) => {
            await onSaveVehicle(vehicle, updates);
            setEditVehicleModal(null);
          }}
          onClose={() => setEditVehicleModal(null)}
        />
      )}

      {/* Rental Agreement Modal (read-only for RJEY/Online bookings) */}
      {activeAgreementBooking && (
        <AgreementModal
          booking={activeAgreementBooking}
          vehicle={activeAgreementVehicle}
          readOnly={activeAgreementReadOnly}
          onSaveAgreement={onSaveAgreement}
          onClose={() => setAgreementBookingId(null)}
        />
      )}

      {/* Manage Blocked / Unavailable Dates Modal */}
      {blockedModalVehicle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="blocked-dates-title"
          onClick={() => !savingBlocks && setBlockedModalVehicle(null)}
        >
          <div
            className="max-h-[calc(100dvh-32px)] w-full max-w-[540px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="blocked-dates-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
                >
                  Block unavailable dates — {blockedModalVehicle.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#667085]">
                  Blocked dates immediately prevent customers and RJEY Admin from booking this
                  vehicle during that window.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={savingBlocks}
                onClick={() => setBlockedModalVehicle(null)}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-[0.06em] text-[#667085]">
                  Add unavailable window (PHT)
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#344054]">
                    From
                    <input
                      type="datetime-local"
                      value={newBlockStart}
                      onChange={(e) => setNewBlockStart(e.target.value)}
                      className="tabular-nums mt-1 min-h-[38px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-xs font-normal text-[#262321]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#344054]">
                    Until
                    <input
                      type="datetime-local"
                      value={newBlockEnd}
                      onChange={(e) => setNewBlockEnd(e.target.value)}
                      className="tabular-nums mt-1 min-h-[38px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-xs font-normal text-[#262321]"
                    />
                  </label>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newBlockReason}
                    onChange={(e) => setNewBlockReason(e.target.value)}
                    placeholder="Reason (optional, e.g. Owner personal use, PMS)"
                    className="min-h-[38px] flex-1 rounded-lg border border-[#d8dde5] bg-white px-3 text-xs text-[#262321]"
                  />
                  <button
                    type="button"
                    onClick={handleAddBlockRange}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#262321] px-3.5 text-xs font-semibold text-white hover:bg-[#3a3330]"
                  >
                    <Plus size={14} aria-hidden="true" />
                    Add range
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-[#667085]">
                  Active blocked ranges ({blockedDraft.length})
                </div>
                {blockedDraft.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#d9d1c9] bg-[#fcfaf8] p-4 text-center text-xs text-[#667085]">
                    No blocked dates configured.
                  </p>
                ) : (
                  <div className="divide-y divide-[#edf0f3] overflow-hidden rounded-xl border border-[#e9e1da]">
                    {blockedDraft.map((range) => (
                      <div
                        key={range.id}
                        className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="tabular-nums font-semibold text-[#262321]">
                            {formatDateTimePHT(range.start)} → {formatDateTimePHT(range.end)}
                          </div>
                          {range.reason && (
                            <div className="mt-0.5 text-[#667085]">{range.reason}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBlockRange(range.id)}
                          aria-label="Remove blocked range"
                          className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#f2c3cb] text-[#b51f37] hover:bg-[#ffe6eb]"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {blockError && (
                <p role="alert" className="flex items-center gap-1.5 rounded-lg bg-[#fff0f2] px-3 py-2 text-xs text-[#b42336]">
                  <AlertCircle size={14} aria-hidden="true" />
                  {blockError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#e9e1da] pt-4">
                <button
                  type="button"
                  disabled={savingBlocks}
                  onClick={() => setBlockedModalVehicle(null)}
                  className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingBlocks}
                  onClick={() => void handleSaveBlocks()}
                  className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411] disabled:opacity-60"
                >
                  {savingBlocks ? 'Saving…' : 'Save blocked dates'}
                </button>
              </div>
            </div>
          </div>
        </div>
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
            onClick={onDismissToast}
            className="grid h-7 w-7 place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
