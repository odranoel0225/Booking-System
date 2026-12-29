import { useMemo, useState } from 'react';
import { Download, Eye, Pencil } from 'lucide-react';
import {
  computeSubconBookingSplit,
  computeSubconPartnerAnalytics,
  createDefaultAnalyticsFilter,
  getAvailableAnalyticsYears,
  isSubconDirectBooking,
  matchesAnalyticsDate,
} from '../analyticsUtils';
import type { AnalyticsPeriodFilter, Booking, Vehicle } from '../types';
import {
  exportToCsv,
  formatDateTimePHT,
  formatPHP,
  getManilaTodayDate,
  getPaymentStatusLabel,
} from '../utils';
import { AnalyticsPeriodBar } from './AnalyticsPeriodBar';
import { StatusBadge } from './StatusBadge';
import { VehicleThumb } from './VehicleThumb';

interface SubconPaymentsViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  onEditDirectBooking: (booking: Booking) => void;
  onViewRjeyBooking: (booking: Booking) => void;
  onToast: (message: string) => void;
}

const STATUS_TABS = ['All', 'Reserved', 'Active', 'Completed'];

export function SubconPaymentsView({
  vehicles,
  bookings,
  onEditDirectBooking,
  onViewRjeyBooking,
  onToast,
}: SubconPaymentsViewProps) {
  const todayStr = getManilaTodayDate();
  const [filter, setFilter] = useState<AnalyticsPeriodFilter>(() =>
    createDefaultAnalyticsFilter(todayStr)
  );
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'subcon' | 'rjey_online'>('all');
  const [statusTab, setStatusTab] = useState('All');

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const scopedVehicles = useMemo(
    () =>
      vehicleFilter === 'all'
        ? vehicles
        : vehicles.filter((v) => v.id === vehicleFilter),
    [vehicles, vehicleFilter]
  );

  const scopedBookings = useMemo(
    () =>
      vehicleFilter === 'all'
        ? bookings
        : bookings.filter((b) => b.vehicleId === vehicleFilter),
    [bookings, vehicleFilter]
  );

  const availableYears = useMemo(
    () => getAvailableAnalyticsYears(bookings, [], todayStr),
    [bookings, todayStr]
  );

  const analytics = useMemo(
    () =>
      computeSubconPartnerAnalytics(
        scopedVehicles,
        scopedBookings,
        [],
        filter,
        todayStr
      ),
    [scopedVehicles, scopedBookings, filter, todayStr]
  );

  const filteredRows = useMemo(() => {
    return scopedBookings
      .filter((b) => {
        if (b.status === 'Cancelled') return false;
        if (!matchesAnalyticsDate(b.start, filter, todayStr)) return false;
        if (statusTab !== 'All' && b.status !== statusTab) return false;
        if (sourceFilter === 'subcon' && !isSubconDirectBooking(b)) return false;
        if (sourceFilter === 'rjey_online' && isSubconDirectBooking(b)) return false;
        return true;
      })
      .sort((a, b) => b.start.localeCompare(a.start));
  }, [scopedBookings, filter, todayStr, statusTab, sourceFilter]);

  const handleExport = () => {
    const rows: Array<Array<string | number>> = [
      [
        'Reference',
        'Customer',
        'Vehicle',
        'Source',
        'Pickup (PHT)',
        'Status',
        'Payment',
        'Total (PHP)',
        'Collected (PHP)',
        'RJEY 8% Comm (PHP)',
        'Partner Net (PHP)',
        'Balance (PHP)',
      ],
      ...filteredRows.map((b) => {
        const split = computeSubconBookingSplit(b);
        return [
          b.reference,
          b.customer,
          vehicleMap.get(b.vehicleId)?.name || 'Assigned vehicle',
          split.isDirect
            ? 'Partner Direct (0%)'
            : split.source === 'online'
            ? 'Online Website (8%)'
            : 'RJEY Admin (8%)',
          formatDateTimePHT(b.start),
          b.status,
          getPaymentStatusLabel(b),
          split.billedTotal,
          split.grossCollected,
          split.rjeyCommission,
          split.partnerNet,
          split.balance,
        ];
      }),
    ];
    exportToCsv('partner-payments-ledger.csv', rows);
    onToast(`Exported ${filteredRows.length} payment record(s) to CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Payments &amp; commission split
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Partner Direct bookings keep 100% (0% comm); RJEY &amp; Online bookings deduct 8% commission.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={filteredRows.length === 0}
          className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:bg-[#f7f8fa] disabled:opacity-50"
        >
          <Download size={16} aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {/* Period Filter */}
      <AnalyticsPeriodBar
        filter={filter}
        onChange={setFilter}
        availableYears={availableYears}
        periodSummary={analytics.periodLabel}
      />

      {/* Commission Split KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[13px] border border-[#c9daf8] bg-[#f5f9ff] p-[18px]">
          <div className="text-xs font-semibold text-[#2851a3]">
            Partner Direct (0% comm)
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#1e3a73]">
            {formatPHP(analytics.directGross)}
          </div>
          <div className="tabular-nums mt-1 text-xs text-[#4b6394]">
            {analytics.directBookingCount} direct booking
            {analytics.directBookingCount === 1 ? '' : 's'} · 100% yours
          </div>
        </div>

        <div className="rounded-[13px] border border-[#f0d0b9] bg-[#fff8f3] p-[18px]">
          <div className="text-xs font-semibold text-[#8c3b12]">
            RJEY &amp; Online net (92%)
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#a3370c]">
            {formatPHP(analytics.rjeyNet)}
          </div>
          <div className="tabular-nums mt-1 text-xs text-[#8c5a3c]">
            {formatPHP(analytics.rjeyGross)} gross − {formatPHP(analytics.rjeyCommission)}{' '}
            (8% comm)
          </div>
        </div>

        <div className="rounded-[13px] border border-[#b9e6d3] bg-[#f4fcf8] p-[18px]">
          <div className="text-xs font-semibold text-[#078461]">
            Total partner net payout
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#078461]">
            {formatPHP(analytics.totalNetEarnings)}
          </div>
          <div className="tabular-nums mt-1 text-xs text-[#3b7a64]">
            {analytics.totalBookingCount} booking
            {analytics.totalBookingCount === 1 ? '' : 's'} in period
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-xs font-semibold text-[#5c6575]">
            Remaining balance due
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#b75b13]">
            {formatPHP(analytics.totalBalanceDue)}
          </div>
          <div className="tabular-nums mt-1 text-xs text-[#778091]">
            {analytics.unpaidCount} unpaid or partial booking
            {analytics.unpaidCount === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Per-Unit Earnings Summary */}
      {vehicles.length > 1 && (
        <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="border-b border-[#edf0f3] px-5 py-4">
            <h2 className="text-base font-bold tracking-[-0.02em] text-[#262321]">
              Payout breakdown by assigned vehicle
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">{analytics.periodLabel}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                  <th className="py-3 pl-5 pr-4">Vehicle</th>
                  <th className="px-4 py-3 text-right">Direct (0%)</th>
                  <th className="px-4 py-3 text-right">RJEY/Online gross</th>
                  <th className="px-4 py-3 text-right">RJEY 8% comm</th>
                  <th className="px-4 py-3 text-right">Partner net</th>
                  <th className="py-3 pl-4 pr-5 text-right">Balance due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f3] text-sm">
                {analytics.unitRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#fafbfc]">
                    <td className="py-3 pl-5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <VehicleThumb vehicle={row.vehicle} className="h-[34px] w-[46px]" />
                        <div>
                          <div className="font-semibold text-[#262321]">{row.name}</div>
                          <div className="text-xs text-[#667085]">
                            {row.plate} · {row.directCount} direct · {row.rjeyCount}{' '}
                            RJEY/Online
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#1e3a73]">
                      {formatPHP(row.directGross)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                      {formatPHP(row.rjeyGross)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-medium text-[#a3370c]">
                      {row.rjeyCommission > 0
                        ? `−${formatPHP(row.rjeyCommission)}`
                        : '₱0.00'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold text-[#078461]">
                      {formatPHP(row.netEarnings)}
                    </td>
                    <td className="tabular-nums py-3 pl-4 pr-5 text-right font-semibold text-[#b75b13]">
                      {formatPHP(row.balanceDue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Itemized Payment Ledger */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Payment ledger
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Edit your Partner Direct bookings to update payments; RJEY &amp; Online records are read-only.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {vehicles.length > 1 && (
              <select
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                aria-label="Filter by vehicle"
                className="h-[36px] rounded-lg border border-[#d8dde5] bg-white px-3 text-xs font-semibold text-[#262321]"
              >
                <option value="all">All assigned units</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.plate || 'No plate'})
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-1 rounded-lg bg-[#f3efea] p-1">
              {(
                [
                  ['all', 'All sources'],
                  ['subcon', 'Direct (0%)'],
                  ['rjey_online', 'RJEY/Online (8%)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => setSourceFilter(key)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    sourceFilter === key
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#f3efea] p-1">
              {STATUS_TABS.map((tab) => (
                <button
                  type="button"
                  key={tab}
                  onClick={() => setStatusTab(tab)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    statusTab === tab
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Booking &amp; source</th>
                <th className="px-4 py-3">Pickup (PHT)</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3 text-right">RJEY 8% comm</th>
                <th className="px-4 py-3 text-right">Partner net</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="py-3 pl-4 pr-5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {filteredRows.map((b) => {
                const split = computeSubconBookingSplit(b);
                return (
                  <tr key={b.id} className="hover:bg-[#fafbfc]">
                    <td className="py-3 pl-5 pr-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#262321]">{b.customer}</span>
                        {split.isDirect ? (
                          <span className="inline-flex items-center rounded border border-[#c9daf8] bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#2851a3]">
                            Partner Direct · 0%
                          </span>
                        ) : split.source === 'online' ? (
                          <span className="inline-flex items-center rounded border border-[#b9e6d3] bg-[#e8f8f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#078461]">
                            Online · 8%
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-[#f0d0b9] bg-[#fff4ec] px-1.5 py-0.5 text-[10px] font-semibold text-[#a3370c]">
                            RJEY · 8%
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#667085]">
                        <span className="font-mono-tabular">{b.reference}</span> ·{' '}
                        {vehicleMap.get(b.vehicleId)?.name || 'Assigned vehicle'}
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3 text-[13px] text-[#344054]">
                      {formatDateTimePHT(b.start)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={getPaymentStatusLabel(b)} />
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-medium text-[#262321]">
                      {formatPHP(split.grossCollected)}
                      <div className="text-[11px] text-[#667085]">
                        of {formatPHP(split.billedTotal)}
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-medium text-[#a3370c]">
                      {split.rjeyCommission > 0
                        ? `−${formatPHP(split.rjeyCommission)}`
                        : '₱0.00'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold text-[#078461]">
                      {formatPHP(split.partnerNet)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#b75b13]">
                      {formatPHP(split.balance)}
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right">
                      {split.isDirect ? (
                        <button
                          type="button"
                          onClick={() => onEditDirectBooking(b)}
                          aria-label={`Edit direct booking ${b.reference}`}
                          title="Edit payment"
                          className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onViewRjeyBooking(b)}
                          aria-label={`View RJEY booking ${b.reference}`}
                          title="View details (read-only)"
                          className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[#667085]">
                    No payment records match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
