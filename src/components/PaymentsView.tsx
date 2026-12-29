import { useMemo, useState } from 'react';
import { CalendarDays, Download, Pencil } from 'lucide-react';
import { isSubconDirectBooking } from '../analyticsUtils';
import { PAYMENT_PERIOD_OPTIONS } from '../constants';
import type { Booking, PaymentPeriod, Vehicle } from '../types';
import {
  describePaymentPeriod,
  exportToCsv,
  formatDateTimePHT,
  formatPHP,
  getPaymentStatusLabel,
  matchesPaymentPeriod,
} from '../utils';
import { StatusBadge } from './StatusBadge';

interface PaymentsViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  onEditBooking: (booking: Booking) => void;
  onToast: (message: string) => void;
}

const STATUS_TABS = ['All', 'Reserved', 'Active', 'Completed'];

export function PaymentsView({
  vehicles,
  bookings,
  onEditBooking,
  onToast,
}: PaymentsViewProps) {
  const [period, setPeriod] = useState<PaymentPeriod>('all');
  const [customDate, setCustomDate] = useState('');
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [statusTab, setStatusTab] = useState('All');

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const excludedDirectCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.status !== 'Cancelled' && isSubconDirectBooking(b)
      ).length,
    [bookings]
  );

  const nonCancelledInPeriod = useMemo(
    () =>
      bookings.filter((b) => {
        if (b.status === 'Cancelled') return false;
        if (isSubconDirectBooking(b)) return false;
        if (vehicleFilter !== 'all' && b.vehicleId !== vehicleFilter) return false;
        return matchesPaymentPeriod(b, period, customDate, rangeFrom, rangeTo);
      }),
    [bookings, vehicleFilter, period, customDate, rangeFrom, rangeTo]
  );

  const summary = useMemo(() => {
    const billed = nonCancelledInPeriod.reduce((s, b) => s + b.total, 0);
    const collected = nonCancelledInPeriod.reduce((s, b) => s + b.paid, 0);
    const outstanding = nonCancelledInPeriod.reduce(
      (s, b) => s + Math.max(0, b.total - b.paid),
      0
    );
    return {
      billed,
      collected,
      outstanding,
      count: nonCancelledInPeriod.length,
    };
  }, [nonCancelledInPeriod]);

  const incomeByVehicle = useMemo(() => {
    const map = new Map<
      string,
      { vehicle: Vehicle; count: number; billed: number; collected: number; outstanding: number }
    >();
    for (const v of vehicles) {
      if (vehicleFilter !== 'all' && v.id !== vehicleFilter) continue;
      map.set(v.id, { vehicle: v, count: 0, billed: 0, collected: 0, outstanding: 0 });
    }
    for (const b of nonCancelledInPeriod) {
      const entry = map.get(b.vehicleId);
      if (!entry) continue;
      entry.count += 1;
      entry.billed += b.total;
      entry.collected += b.paid;
      entry.outstanding += Math.max(0, b.total - b.paid);
    }
    return [...map.values()].sort((a, b) => b.collected - a.collected);
  }, [vehicles, nonCancelledInPeriod, vehicleFilter]);

  const filteredRows = useMemo(
    () =>
      nonCancelledInPeriod
        .filter((b) => statusTab === 'All' || b.status === statusTab)
        .sort((a, b) => b.start.localeCompare(a.start)),
    [nonCancelledInPeriod, statusTab]
  );

  const periodLabel = describePaymentPeriod(period, customDate, rangeFrom, rangeTo);

  const handleExport = () => {
    const rows: Array<Array<string | number>> = [
      ['Reference', 'Customer', 'Vehicle', 'Pickup (PHT)', 'Status', 'Payment', 'Total (PHP)', 'Paid (PHP)', 'Balance (PHP)'],
      ...filteredRows.map((b) => [
        b.reference,
        b.customer,
        vehicleMap.get(b.vehicleId)?.name || 'Removed vehicle',
        formatDateTimePHT(b.start),
        b.status,
        getPaymentStatusLabel(b),
        b.total,
        b.paid,
        Math.max(0, b.total - b.paid),
      ]),
    ];
    exportToCsv('rjey-payments.csv', rows);
    onToast(`Exported ${filteredRows.length} payment record(s).`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Payments
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Track collections, outstanding balances, and income grouped by pickup date.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={filteredRows.length === 0}
          className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
        >
          <Download size={16} aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {/* Filter Panel */}
      <section className="space-y-4 rounded-[13px] border border-[#e9e1da] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-lg font-bold tracking-[-0.02em] text-[#262321]">
              <CalendarDays size={18} aria-hidden="true" />
              Filter by pickup date
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              Philippine time (PHT) · Payments are grouped by booking pickup date.
              {excludedDirectCount > 0 && (
                <>
                  {' '}
                  Partner Direct subcon bookings ({excludedDirectCount}) are excluded
                  (0% RJEY commission).
                </>
              )}
            </p>
          </div>
          <span className="text-sm font-semibold text-[#c3430c]">{periodLabel}</span>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-lg bg-[#f3efea] p-1">
          {PAYMENT_PERIOD_OPTIONS.map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={period === key}
              onClick={() => setPeriod(key)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                period === key
                  ? 'bg-white text-[#262321] shadow-sm'
                  : 'text-[#667085] hover:text-[#262321]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-4">
          {period === 'date' && (
            <label className="block text-xs font-semibold text-[#344054]">
              Pickup date
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="mt-1 block min-h-[40px] rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
          )}
          {period === 'range' && (
            <>
              <label className="block text-xs font-semibold text-[#344054]">
                From
                <input
                  type="date"
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  className="mt-1 block min-h-[40px] rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#344054]">
                To
                <input
                  type="date"
                  value={rangeTo}
                  onChange={(e) => setRangeTo(e.target.value)}
                  className="mt-1 block min-h-[40px] rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
                />
              </label>
            </>
          )}
          <label className="block w-full max-w-[300px] text-xs font-semibold text-[#344054]">
            Filter by vehicle
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="mt-1 block min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            >
              <option value="all">All vehicles</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.plate || 'No plate'})
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Total billed</div>
          <div className="tabular-nums mt-2.5 text-[28px] font-bold tracking-[-0.03em] text-[#262321]">
            {formatPHP(summary.billed)}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            Non-cancelled bookings in period
          </div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Collected</div>
          <div className="tabular-nums mt-2.5 text-[28px] font-bold tracking-[-0.03em] text-[#078461]">
            {formatPHP(summary.collected)}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            Verified & recorded payments
          </div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Outstanding balance</div>
          <div className="tabular-nums mt-2.5 text-[28px] font-bold tracking-[-0.03em] text-[#b75b13]">
            {formatPHP(summary.outstanding)}
          </div>
          <div className="mt-1 text-xs text-[#778091]">Remaining to be collected</div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Bookings</div>
          <div className="tabular-nums mt-2.5 text-[28px] font-bold tracking-[-0.03em] text-[#262321]">
            {summary.count}
          </div>
          <div className="mt-1 text-xs text-[#778091]">Matching current filter</div>
        </div>
      </div>

      {/* Income by Vehicle */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="px-5 pt-5 pb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Income by vehicle
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Cancelled rentals are excluded.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Vehicle</th>
                <th className="px-4 py-3 text-right">Bookings</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="py-3 pl-4 pr-5 text-right">Total billed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {incomeByVehicle.map((row) => (
                <tr key={row.vehicle.id} className="hover:bg-[#fafbfc]">
                  <td className="py-3 pl-5 pr-4">
                    <div className="font-semibold text-[#262321]">
                      {row.vehicle.name}
                    </div>
                    <div className="font-mono-tabular text-xs text-[#667085]">
                      {row.vehicle.plate || '—'}
                    </div>
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-[#344054]">
                    {row.count}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#078461]">
                    {formatPHP(row.collected)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-[#b75b13]">
                    {formatPHP(row.outstanding)}
                  </td>
                  <td className="tabular-nums py-3 pl-4 pr-5 text-right font-semibold text-[#262321]">
                    {formatPHP(row.billed)}
                  </td>
                </tr>
              ))}
              {incomeByVehicle.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-[#667085]">
                    No vehicles to display.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rental Payments */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Rental payments
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              Click edit to record payments or verify reservation receipts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#f3efea] p-1">
            {STATUS_TABS.map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => setStatusTab(tab)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Booking</th>
                <th className="px-4 py-3">Pickup</th>
                <th className="px-4 py-3">Payment status</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="py-3 pl-4 pr-5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {filteredRows.map((b) => {
                const balance = Math.max(0, b.total - b.paid);
                return (
                  <tr key={b.id} className="hover:bg-[#fafbfc]">
                    <td className="py-3 pl-5 pr-4">
                      <div className="font-semibold text-[#262321]">{b.customer}</div>
                      <div className="text-xs text-[#667085]">
                        <span className="font-mono-tabular">{b.reference}</span> ·{' '}
                        {vehicleMap.get(b.vehicleId)?.name || 'Removed vehicle'}
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3 text-[13px] text-[#344054]">
                      {formatDateTimePHT(b.start)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={getPaymentStatusLabel(b)} />
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#078461]">
                      {formatPHP(b.paid)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#b75b13]">
                      {formatPHP(balance)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#262321]">
                      {formatPHP(b.total)}
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => onEditBooking(b)}
                        aria-label={`Record payment for ${b.reference}`}
                        className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#667085]">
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
