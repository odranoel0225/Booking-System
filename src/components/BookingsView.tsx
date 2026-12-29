import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  CalendarDays,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getBookingSource, isSubconDirectBooking } from '../analyticsUtils';
import { BLOCK_LIST_REASON_LABELS, findBlockListMatches } from '../blockListUtils';
import type { BlockListEntry, Booking, Vehicle } from '../types';
import {
  exportToCsv,
  formatBillingLabel,
  formatDateTimePHT,
  formatDestinationLabel,
  formatDuration,
  formatPHP,
  getBookingDisplayStatus,
  getPaymentStatusLabel,
} from '../utils';
import { StatusBadge } from './StatusBadge';

interface BookingsViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  canCreateEdit?: boolean;
  canCancelDelete?: boolean;
  hideClearAll?: boolean;
  subtitle?: string;
  showAllSourceTags?: boolean;
  blockList?: BlockListEntry[];
  onOpenBlockList?: () => void;
  isReadOnlyBooking?: (booking: Booking) => boolean;
  onViewBooking?: (booking: Booking) => void;
  onNewBooking: () => void;
  onEditBooking: (booking: Booking) => void;
  onOpenAgreement: (booking: Booking) => void;
  onCancelBooking: (bookingId: string) => void;
  onDeleteBooking: (bookingId: string) => void;
  onClearBookings: () => void;
  onToast: (message: string) => void;
}

const BOOKING_TABS = [
  'All',
  'Reserved',
  'Active',
  'Pending verification',
  'Completed',
  'Cancelled',
];

type BookingSortKey =
  | 'customer'
  | 'vehicle'
  | 'schedule'
  | 'status'
  | 'payment'
  | 'amount';

type SortDirection = 'asc' | 'desc';

const STATUS_SORT_RANK: Record<string, number> = {
  Active: 0,
  Reserved: 1,
  'Pending verification': 2,
  Completed: 3,
  Cancelled: 4,
};

const PAYMENT_SORT_RANK: Record<string, number> = {
  Unpaid: 0,
  Partial: 1,
  Paid: 2,
  'No charge': 3,
};

export function BookingsView({
  vehicles,
  bookings,
  canCreateEdit = true,
  canCancelDelete = true,
  hideClearAll = false,
  subtitle = 'Manage reservations, payment balances, verification, and printable agreements.',
  showAllSourceTags = false,
  blockList,
  onOpenBlockList,
  isReadOnlyBooking,
  onViewBooking,
  onNewBooking,
  onEditBooking,
  onOpenAgreement,
  onCancelBooking,
  onDeleteBooking,
  onClearBookings,
  onToast,
}: BookingsViewProps) {
  const [statusTab, setStatusTab] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'rjey_online' | 'subcon'>('all');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<BookingSortKey>('schedule');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: 'cancel' | 'delete';
    booking: Booking;
  } | null>(null);

  const hasDirectBookings = useMemo(
    () => bookings.some((b) => isSubconDirectBooking(b)),
    [bookings]
  );

  const blockListMatchesByBookingId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof findBlockListMatches>>();
    if (!blockList || blockList.length === 0) return map;
    for (const b of bookings) {
      const m = findBlockListMatches(blockList, {
        name: b.customer,
        phone: b.phone,
        idNumber: b.agreement?.details?.user?.license,
      });
      if (m.length > 0) {
        map.set(b.id, m);
      }
    }
    return map;
  }, [bookings, blockList]);

  const flaggedActiveCount = useMemo(() => {
    let count = 0;
    for (const b of bookings) {
      if (b.status === 'Cancelled' || b.status === 'Completed') continue;
      if (blockListMatchesByBookingId.has(b.id)) count += 1;
    }
    return count;
  }, [bookings, blockListMatchesByBookingId]);

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const handleStatusTabChange = (tab: string) => {
    setStatusTab(tab);
    if (tab === 'Reserved') {
      setSortKey('schedule');
      setSortDir('asc');
    } else if (sortKey === 'schedule') {
      setSortDir('desc');
    }
  };

  const handleSortClick = (key: BookingSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(key === 'amount' ? 'desc' : 'asc');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = bookings.filter((b) => {
      const displayStatus = getBookingDisplayStatus(b);
      if (statusTab !== 'All' && displayStatus !== statusTab && b.status !== statusTab) {
        return false;
      }
      if (sourceFilter === 'subcon' && !isSubconDirectBooking(b)) {
        return false;
      }
      if (sourceFilter === 'rjey_online' && isSubconDirectBooking(b)) {
        return false;
      }
      if (!q) return true;
      const v = vehicleMap.get(b.vehicleId);
      return (
        b.reference.toLowerCase().includes(q) ||
        b.customer.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        (v?.name.toLowerCase().includes(q) ?? false) ||
        (v?.plate.toLowerCase().includes(q) ?? false)
      );
    });

    const dir = sortDir === 'asc' ? 1 : -1;

    return [...matched].sort((a, b) => {
      let cmp = 0;

      switch (sortKey) {
        case 'customer': {
          cmp = a.customer.localeCompare(b.customer, undefined, {
            sensitivity: 'base',
          });
          if (cmp === 0) cmp = a.reference.localeCompare(b.reference);
          break;
        }
        case 'vehicle': {
          const va = vehicleMap.get(a.vehicleId)?.name || 'Removed vehicle';
          const vb = vehicleMap.get(b.vehicleId)?.name || 'Removed vehicle';
          cmp = va.localeCompare(vb, undefined, { sensitivity: 'base' });
          break;
        }
        case 'schedule': {
          cmp = a.start.localeCompare(b.start);
          if (cmp === 0) cmp = a.end.localeCompare(b.end);
          break;
        }
        case 'status': {
          const sa = STATUS_SORT_RANK[getBookingDisplayStatus(a)] ?? 99;
          const sb = STATUS_SORT_RANK[getBookingDisplayStatus(b)] ?? 99;
          cmp = sa - sb;
          break;
        }
        case 'payment': {
          const pa = PAYMENT_SORT_RANK[getPaymentStatusLabel(a)] ?? 99;
          const pb = PAYMENT_SORT_RANK[getPaymentStatusLabel(b)] ?? 99;
          cmp = pa - pb;
          if (cmp === 0) {
            const balA = a.status === 'Cancelled' ? 0 : Math.max(0, a.total - a.paid);
            const balB = b.status === 'Cancelled' ? 0 : Math.max(0, b.total - b.paid);
            cmp = balB - balA;
          }
          break;
        }
        case 'amount': {
          cmp = a.total - b.total;
          if (cmp === 0) {
            const balA = a.status === 'Cancelled' ? 0 : Math.max(0, a.total - a.paid);
            const balB = b.status === 'Cancelled' ? 0 : Math.max(0, b.total - b.paid);
            cmp = balA - balB;
          }
          break;
        }
      }

      if (cmp !== 0) return cmp * dir;
      // Deterministic chronological & reference tie-breaker
      const startTie = a.start.localeCompare(b.start);
      if (startTie !== 0) return startTie;
      return a.reference.localeCompare(b.reference);
    });
  }, [bookings, statusTab, sourceFilter, query, vehicleMap, sortKey, sortDir]);

  const renderSortIcon = (key: BookingSortKey) => {
    if (sortKey !== key) {
      return (
        <ArrowUpDown
          size={13}
          className="shrink-0 text-[#a0a8b6] transition-colors group-hover:text-[#344054]"
          aria-hidden="true"
        />
      );
    }
    return sortDir === 'asc' ? (
      <ArrowUp size={13} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
    ) : (
      <ArrowDown size={13} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
    );
  };

  const getAriaSort = (key: BookingSortKey): 'ascending' | 'descending' | 'none' => {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  const handleExport = () => {
    const rows: Array<Array<string | number>> = [
      [
        'Reference',
        'Customer',
        'Phone',
        'Vehicle',
        'Plate',
        'Pickup (PHT)',
        'Return (PHT)',
        'Duration',
        'Status',
        'Payment Status',
        'Total (PHP)',
        'Paid (PHP)',
        'Balance (PHP)',
        'Source',
        'Drive Mode',
        'Destination',
      ],
      ...filtered.map((b) => {
        const v = vehicleMap.get(b.vehicleId);
        const src = getBookingSource(b);
        return [
          b.reference,
          b.customer,
          b.phone,
          v?.name || 'Removed vehicle',
          v?.plate || '',
          formatDateTimePHT(b.start),
          formatDateTimePHT(b.end),
          formatDuration(b.start, b.end),
          getBookingDisplayStatus(b),
          getPaymentStatusLabel(b),
          b.total,
          b.paid,
          Math.max(0, b.total - b.paid),
          src === 'subcon'
            ? 'Partner Direct (0%)'
            : src === 'online'
            ? 'Online Website (8%)'
            : 'RJEY Admin (8%)',
          b.options.drive === 'driver' ? 'With driver' : 'Self-drive',
          formatDestinationLabel(b.options.destination),
        ];
      }),
    ];
    exportToCsv('rjey-bookings.csv', rows);
    onToast(`Exported ${filtered.length} booking(s) to CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Bookings
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {!hideClearAll && canCancelDelete && bookings.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearBookings();
                    setConfirmClear(false);
                  }}
                  className="min-h-[42px] whitespace-nowrap rounded-lg bg-[#d4253a] px-3.5 text-sm font-semibold text-white hover:bg-[#b51f37]"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[42px] whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#344054]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#f2c3cb] bg-white px-4 py-2 text-sm font-semibold text-[#d4253a] transition hover:bg-[#fff5f6]"
              >
                <Trash2 size={15} aria-hidden="true" />
                Clear all
              </button>
            )
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
          {canCreateEdit && (
            <button
              type="button"
              onClick={onNewBooking}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411]"
            >
              <Plus size={18} aria-hidden="true" />
              New booking
            </button>
          )}
        </div>
      </div>

      {flaggedActiveCount > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f2b8c2] bg-[#fff2f4] px-4 py-3 text-xs text-[#9c2033]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={16} className="shrink-0 text-[#b42336]" aria-hidden="true" />
            <span>
              {flaggedActiveCount} active or upcoming booking
              {flaggedActiveCount === 1 ? '' : 's'} matched an entry in your Block List. Review
              renter details before handover.
            </span>
          </div>
          {onOpenBlockList && (
            <button
              type="button"
              onClick={onOpenBlockList}
              className="whitespace-nowrap rounded-lg border border-[#f2b8c2] bg-white px-3 py-1.5 text-xs font-bold text-[#b42336] hover:bg-[#ffe8ec]"
            >
              Open Block List
            </button>
          )}
        </div>
      )}

      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="px-5 pt-5 pb-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#f3efea] p-1">
            {BOOKING_TABS.map((tab) => {
              const count =
                tab === 'All'
                  ? bookings.length
                  : bookings.filter(
                      (b) => getBookingDisplayStatus(b) === tab || b.status === tab
                    ).length;
              const active = statusTab === tab;
              return (
                <button
                  type="button"
                  key={tab}
                  onClick={() => handleStatusTabChange(tab)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  {tab} <span className="tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-4">
          <div className="flex min-h-[42px] w-full max-w-[360px] items-center gap-2 rounded-lg border border-[#dce0e7] bg-white px-3 text-[#8b93a1] focus-within:border-[#c3430c]">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reference, renter, phone, or plate"
              className="w-full min-w-0 bg-transparent py-2 text-sm text-[#262321] outline-none"
            />
          </div>

          {(hasDirectBookings || showAllSourceTags) && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#f3efea] p-1">
              {(
                [
                  ['all', 'All sources'],
                  ['rjey_online', 'RJEY & Online (8%)'],
                  ['subcon', 'Partner Direct (0%)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => setSourceFilter(key)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                    sourceFilter === key
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4" aria-sort={getAriaSort('customer')}>
                  <button
                    type="button"
                    onClick={() => handleSortClick('customer')}
                    className={`group inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline ${
                      sortKey === 'customer'
                        ? 'text-[#262321]'
                        : 'text-[#687284] hover:text-[#262321]'
                    }`}
                  >
                    <span>Customer &amp; ref</span>
                    {renderSortIcon('customer')}
                  </button>
                </th>
                <th className="px-4 py-3" aria-sort={getAriaSort('vehicle')}>
                  <button
                    type="button"
                    onClick={() => handleSortClick('vehicle')}
                    className={`group inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline ${
                      sortKey === 'vehicle'
                        ? 'text-[#262321]'
                        : 'text-[#687284] hover:text-[#262321]'
                    }`}
                  >
                    <span>Vehicle</span>
                    {renderSortIcon('vehicle')}
                  </button>
                </th>
                <th className="px-4 py-3" aria-sort={getAriaSort('schedule')}>
                  <button
                    type="button"
                    onClick={() => handleSortClick('schedule')}
                    title={
                      sortKey === 'schedule'
                        ? sortDir === 'asc'
                          ? 'Sorted earliest pickup first — click for latest first'
                          : 'Sorted latest pickup first — click for earliest first'
                        : 'Sort by pickup schedule'
                    }
                    className={`group inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline ${
                      sortKey === 'schedule'
                        ? 'text-[#262321]'
                        : 'text-[#687284] hover:text-[#262321]'
                    }`}
                  >
                    <span>Schedule (PHT)</span>
                    {renderSortIcon('schedule')}
                  </button>
                </th>
                <th className="px-4 py-3" aria-sort={getAriaSort('status')}>
                  <button
                    type="button"
                    onClick={() => handleSortClick('status')}
                    className={`group inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline ${
                      sortKey === 'status'
                        ? 'text-[#262321]'
                        : 'text-[#687284] hover:text-[#262321]'
                    }`}
                  >
                    <span>Status</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th className="px-4 py-3" aria-sort={getAriaSort('payment')}>
                  <button
                    type="button"
                    onClick={() => handleSortClick('payment')}
                    className={`group inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline ${
                      sortKey === 'payment'
                        ? 'text-[#262321]'
                        : 'text-[#687284] hover:text-[#262321]'
                    }`}
                  >
                    <span>Payment</span>
                    {renderSortIcon('payment')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right" aria-sort={getAriaSort('amount')}>
                  <button
                    type="button"
                    onClick={() => handleSortClick('amount')}
                    className={`group ml-auto inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline ${
                      sortKey === 'amount'
                        ? 'text-[#262321]'
                        : 'text-[#687284] hover:text-[#262321]'
                    }`}
                  >
                    <span>Amount</span>
                    {renderSortIcon('amount')}
                  </button>
                </th>
                <th className="py-3 pl-4 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {filtered.map((booking) => {
                const vehicle = vehicleMap.get(booking.vehicleId);
                const balance = Math.max(0, booking.total - booking.paid);
                const displayStatus = getBookingDisplayStatus(booking);
                const paymentLabel = getPaymentStatusLabel(booking);
                const billingLabel = formatBillingLabel(
                  vehicle?.rate12 || 0,
                  booking.start,
                  booking.end,
                  booking.options.destination
                );
                const source = getBookingSource(booking);
                const readOnlyRow = Boolean(isReadOnlyBooking?.(booking));
                const blMatches = blockListMatchesByBookingId.get(booking.id);
                const topBlMatch = blMatches?.[0];
                return (
                  <tr
                    key={booking.id}
                    className={
                      topBlMatch ? 'bg-[#fff9fa] hover:bg-[#fff2f4]' : 'hover:bg-[#fafbfc]'
                    }
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#262321]">
                          {booking.customer}
                        </span>
                        {topBlMatch && (
                          <span
                            title={`Block List Match (${topBlMatch.matchReasons.join(' + ')}): ${
                              BLOCK_LIST_REASON_LABELS[topBlMatch.entry.reason]
                            }`}
                            className="inline-flex items-center gap-1 rounded border border-[#f2b8c2] bg-[#fff0f2] px-1.5 py-0.5 text-[10px] font-bold text-[#b42336]"
                          >
                            <AlertTriangle size={10} aria-hidden="true" />
                            Block List Match
                          </span>
                        )}
                        {source === 'subcon' && (
                          <span className="inline-flex items-center rounded border border-[#c9daf8] bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#2851a3]">
                            Partner Direct · 0%
                          </span>
                        )}
                        {source === 'online' && (
                          <span className="inline-flex items-center rounded border border-[#b9e6d3] bg-[#e8f8f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#078461]">
                            Online{showAllSourceTags ? ' · 8%' : ''}
                          </span>
                        )}
                        {showAllSourceTags && source === 'rjey' && (
                          <span className="inline-flex items-center rounded border border-[#f0d0b9] bg-[#fff4ec] px-1.5 py-0.5 text-[10px] font-semibold text-[#a3370c]">
                            RJEY · 8%
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#667085]">
                        <span className="font-mono-tabular">{booking.reference}</span>
                        {booking.phone ? (
                          <>
                            {' · '}
                            {booking.phone}
                          </>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#262321]">
                        {vehicle?.name || 'Removed vehicle'}
                      </div>
                      <div className="mt-0.5 text-xs text-[#667085]">
                        <span className="font-mono-tabular">{vehicle?.plate || '—'}</span> ·{' '}
                        {booking.options.drive === 'driver'
                          ? 'With driver'
                          : booking.options.handoff === 'delivery'
                          ? 'Self-drive · Delivery'
                          : 'Self-drive · Pickup'}
                        {' · '}
                        {formatDestinationLabel(booking.options.destination)}
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-[13px] text-[#344054]">
                      <div>{formatDateTimePHT(booking.start)}</div>
                      <div className="mt-0.5 text-xs text-[#667085]">
                        to {formatDateTimePHT(booking.end)} ·{' '}
                        {formatDuration(booking.start, booking.end)} ({billingLabel})
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={displayStatus} />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={paymentLabel} />
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right">
                      <div className="font-semibold text-[#262321]">
                        {formatPHP(booking.total)}
                      </div>
                      <div
                        className={`mt-0.5 text-xs ${
                          balance > 0 && booking.status !== 'Cancelled'
                            ? 'font-semibold text-[#b75b13]'
                            : 'text-[#667085]'
                        }`}
                      >
                        {balance > 0 && booking.status !== 'Cancelled'
                          ? `Due ${formatPHP(balance)}`
                          : `Paid ${formatPHP(booking.paid)}`}
                      </div>
                    </td>
                    <td className="py-3.5 pl-4 pr-5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenAgreement(booking)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#e9e1da] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#a3370c] transition hover:bg-[#fff4ec]"
                        >
                          <FileText size={13} aria-hidden="true" />
                          Agreement
                        </button>
                        {readOnlyRow ? (
                          onViewBooking && (
                            <button
                              type="button"
                              onClick={() => onViewBooking(booking)}
                              aria-label={`View booking ${booking.reference}`}
                              title="View RJEY booking (read-only)"
                              className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                            >
                              <Eye size={15} aria-hidden="true" />
                            </button>
                          )
                        ) : (
                          <>
                            {canCreateEdit && (
                              <button
                                type="button"
                                onClick={() => onEditBooking(booking)}
                                aria-label={`Edit booking ${booking.reference}`}
                                title="Edit booking"
                                className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </button>
                            )}
                            {canCancelDelete && booking.status !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => setPendingAction({ type: 'cancel', booking })}
                                aria-label={`Cancel booking ${booking.reference}`}
                                title="Cancel booking"
                                className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#985408] hover:bg-[#fff1dd]"
                              >
                                <Ban size={15} aria-hidden="true" />
                              </button>
                            )}
                            {canCancelDelete && (
                              <button
                                type="button"
                                onClick={() => setPendingAction({ type: 'delete', booking })}
                                aria-label={`Delete booking ${booking.reference}`}
                                title="Delete booking"
                                className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#b51f37] hover:bg-[#ffe6eb]"
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-4 py-8 text-center">
              <div className="mb-3 grid h-[52px] w-[52px] place-items-center rounded-[13px] bg-[#f0f2f6] text-[#9aa4b3]">
                <CalendarDays size={24} aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-[#262321]">
                {bookings.length === 0 ? 'No bookings yet' : 'No matching bookings'}
              </h3>
              <p className="mt-1 mb-4 text-sm text-[#667085]">
                {bookings.length === 0
                  ? 'Create a manual reservation to start tracking schedules and agreements.'
                  : 'Try another search term or status filter.'}
              </p>
              {bookings.length === 0 && (
                <button
                  type="button"
                  onClick={onNewBooking}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a93411]"
                >
                  <Plus size={16} aria-hidden="true" />
                  New booking
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {pendingAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-action-confirm-title"
          onClick={() => setPendingAction(null)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  pendingAction.type === 'cancel'
                    ? 'bg-[#fff1dd] text-[#985408]'
                    : 'bg-[#ffe6eb] text-[#b51f37]'
                }`}
              >
                {pendingAction.type === 'cancel' ? (
                  <Ban size={20} aria-hidden="true" />
                ) : (
                  <Trash2 size={20} aria-hidden="true" />
                )}
              </div>
              <button
                type="button"
                aria-label="Close confirmation"
                onClick={() => setPendingAction(null)}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <h2
              id="booking-action-confirm-title"
              className="mt-4 text-lg font-bold tracking-[-0.02em] text-[#262321]"
            >
              {pendingAction.type === 'cancel'
                ? 'Cancel this booking?'
                : 'Delete this booking?'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#667085]">
              {pendingAction.type === 'cancel' ? (
                <>
                  This will mark <strong className="text-[#262321]">{pendingAction.booking.customer}</strong>{' '}
                  (<span className="font-mono-tabular">{pendingAction.booking.reference}</span>) as{' '}
                  <strong className="text-[#262321]">Cancelled</strong>, free up the vehicle dates,
                  and exclude it from revenue totals.
                </>
              ) : (
                <>
                  This will permanently remove <strong className="text-[#262321]">{pendingAction.booking.customer}</strong>{' '}
                  (<span className="font-mono-tabular">{pendingAction.booking.reference}</span>) from
                  your bookings history. This cannot be undone.
                </>
              )}
            </p>

            <div className="mt-4 rounded-xl border border-[#e9e1da] bg-[#faf7f4] px-3.5 py-2.5 text-xs text-[#455164]">
              <div className="font-semibold text-[#262321]">
                {vehicleMap.get(pendingAction.booking.vehicleId)?.name || 'Removed vehicle'}
              </div>
              <div className="tabular-nums mt-0.5 text-[#667085]">
                {formatDateTimePHT(pendingAction.booking.start)} to{' '}
                {formatDateTimePHT(pendingAction.booking.end)} ·{' '}
                {formatPHP(pendingAction.booking.total)}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
              >
                Keep booking
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingAction;
                  setPendingAction(null);
                  if (target.type === 'cancel') {
                    onCancelBooking(target.booking.id);
                  } else {
                    onDeleteBooking(target.booking.id);
                  }
                }}
                className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold text-white transition ${
                  pendingAction.type === 'cancel'
                    ? 'bg-[#c3430c] hover:bg-[#a93411]'
                    : 'bg-[#d4253a] hover:bg-[#b51f37]'
                }`}
              >
                {pendingAction.type === 'cancel' ? 'Confirm cancel' : 'Confirm delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
