import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  CarFront,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  computeOwnedFinancialAnalytics,
  createDefaultAnalyticsFilter,
  getAvailableAnalyticsYears,
  isSubconDirectBooking,
  roundMoney,
} from '../analyticsUtils';
import type {
  AnalyticsPeriodFilter,
  Booking,
  NavTab,
  Vehicle,
  VehicleExpense,
} from '../types';
import {
  addDaysToDateStr,
  formatDateTimePHT,
  formatPHP,
  formatShortDate,
  formatVehicleTypeLabel,
  getManilaHeadingDate,
  getManilaNowInput,
  getManilaTodayDate,
  getVehicleRentalStatus,
} from '../utils';
import { AnalyticsPeriodBar } from './AnalyticsPeriodBar';
import { IncomeExpenseChart } from './IncomeExpenseChart';
import { StatusBadge } from './StatusBadge';
import { VehicleThumb } from './VehicleThumb';

interface OverviewViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: VehicleExpense[];
  canEditFleet?: boolean;
  canCreateEditBookings?: boolean;
  canViewPayments?: boolean;
  canViewExpenses?: boolean;
  onNavigate: (tab: NavTab) => void;
  onAddVehicle: () => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onNewBooking: (vehicleId?: string) => void;
  onEditBooking: (booking: Booking) => void;
}

export function OverviewView({
  vehicles,
  bookings,
  expenses,
  canEditFleet = true,
  canCreateEditBookings = true,
  canViewPayments = true,
  canViewExpenses = true,
  onNavigate,
  onAddVehicle,
  onEditVehicle,
  onNewBooking,
  onEditBooking,
}: OverviewViewProps) {
  const todayStr = getManilaTodayDate();
  const nowInput = getManilaNowInput();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [analyticsFilter, setAnalyticsFilter] = useState<AnalyticsPeriodFilter>(() =>
    createDefaultAnalyticsFilter(todayStr)
  );

  const showFinancials = canViewPayments || canViewExpenses;

  const weekDays = useMemo(() => {
    const start = addDaysToDateStr(todayStr, weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysToDateStr(start, i);
      const d = new Date(`${iso}T12:00:00Z`);
      const dayLabel = new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        timeZone: 'UTC',
      }).format(d);
      const dayNum = d.getUTCDate();
      const pickups = bookings.filter(
        (b) =>
          b.status !== 'Cancelled' &&
          !isSubconDirectBooking(b) &&
          b.start.slice(0, 10) === iso
      );
      const returns = bookings.filter(
        (b) =>
          b.status !== 'Cancelled' &&
          !isSubconDirectBooking(b) &&
          b.end.slice(0, 10) === iso
      );
      return { iso, dayLabel, dayNum, pickups, returns };
    });
  }, [todayStr, weekOffset, bookings]);

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const availableYears = useMemo(
    () => getAvailableAnalyticsYears(bookings, expenses, todayStr),
    [bookings, expenses, todayStr]
  );

  const fleetStatus = useMemo(() => {
    const statusList = vehicles.map((v) =>
      getVehicleRentalStatus(v, bookings, nowInput)
    );
    const available = statusList.filter((s) => s === 'Available').length;
    const onRent = statusList.filter((s) => s === 'On rent').length;
    const unavailable = statusList.filter((s) => s === 'Unavailable').length;
    const maintenance = statusList.filter((s) => s === 'Maintenance').length;
    const reserved = statusList.filter((s) => s === 'Reserved').length;
    return {
      total: vehicles.length,
      available,
      onRent,
      unavailable,
      maintenance,
      reserved,
    };
  }, [vehicles, bookings, nowInput]);

  const analytics = useMemo(
    () =>
      computeOwnedFinancialAnalytics(
        vehicles,
        bookings,
        expenses,
        analyticsFilter,
        todayStr
      ),
    [vehicles, bookings, expenses, analyticsFilter, todayStr]
  );

  const donutGradient = useMemo(() => {
    const total =
      fleetStatus.available +
      fleetStatus.onRent +
      fleetStatus.unavailable +
      fleetStatus.maintenance +
      fleetStatus.reserved;
    if (!total) return '#e9ebef';
    const parts = [
      { count: fleetStatus.available, color: '#16a37a' },
      { count: fleetStatus.onRent, color: '#3b82f6' },
      { count: fleetStatus.unavailable, color: '#ea580c' },
      { count: fleetStatus.maintenance, color: '#f4ab3c' },
      { count: fleetStatus.reserved, color: '#8b5cf6' },
    ];
    let acc = 0;
    const stops: string[] = [];
    for (const part of parts) {
      if (!part.count) continue;
      const start = (acc / total) * 100;
      acc += part.count;
      const end = (acc / total) * 100;
      stops.push(`${part.color} ${start.toFixed(1)}% ${end.toFixed(1)}%`);
    }
    return `conic-gradient(${stops.join(', ')})`;
  }, [fleetStatus]);

  const upcomingActivity = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'Pickup' | 'Return';
      date: string;
      booking: Booking;
      vehicleName: string;
    }> = [];

    for (const b of bookings) {
      if (b.status === 'Cancelled' || b.status === 'Completed') continue;
      if (isSubconDirectBooking(b)) continue;
      const vName = vehicleMap.get(b.vehicleId)?.name || 'Rental vehicle';
      if (selectedDay) {
        if (b.start.slice(0, 10) === selectedDay) {
          items.push({
            id: `${b.id}-p`,
            type: 'Pickup',
            date: b.start,
            booking: b,
            vehicleName: vName,
          });
        }
        if (b.end.slice(0, 10) === selectedDay) {
          items.push({
            id: `${b.id}-r`,
            type: 'Return',
            date: b.end,
            booking: b,
            vehicleName: vName,
          });
        }
      } else {
        if (b.status === 'Reserved') {
          items.push({
            id: `${b.id}-p`,
            type: 'Pickup',
            date: b.start,
            booking: b,
            vehicleName: vName,
          });
        }
        if (b.status === 'Active' || b.status === 'Reserved') {
          items.push({
            id: `${b.id}-r`,
            type: 'Return',
            date: b.end,
            booking: b,
            vehicleName: vName,
          });
        }
      }
    }

    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }, [bookings, vehicleMap, selectedDay]);

  const netPositive = analytics.ownedNetIncome >= 0;

  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-[#7a8190]">
            {getManilaHeadingDate()}
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Fleet overview
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Sales, owned expenses, and net income analytics across your fleet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canViewExpenses && (
            <button
              type="button"
              onClick={() => onNavigate('Expenses')}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:border-[#aeb4bf] hover:bg-[#f7f8fa]"
            >
              <Receipt size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Log expense</span>
              <span className="sm:hidden">Expenses</span>
            </button>
          )}
          {canEditFleet && (
            <button
              type="button"
              onClick={onAddVehicle}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:border-[#aeb4bf] hover:bg-[#f7f8fa]"
            >
              <CarFront size={17} aria-hidden="true" />
              <span className="hidden sm:inline">Add vehicle</span>
              <span className="sm:hidden">Vehicle</span>
            </button>
          )}
          {canCreateEditBookings && (
            <button
              type="button"
              onClick={() => onNewBooking()}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411]"
            >
              <Plus size={18} aria-hidden="true" />
              New booking
            </button>
          )}
        </div>
      </div>

      {/* Analytics Period Filter Bar */}
      {showFinancials && (
        <AnalyticsPeriodBar
          filter={analyticsFilter}
          onChange={setAnalyticsFilter}
          availableYears={availableYears}
          periodSummary={analytics.periodLabel}
        />
      )}

      {/* Primary KPI Strip */}
      {showFinancials ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1. Owned Income */}
          <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
              <span>Owned income</span>
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#e8f8f2] text-[#078461]">
                <Wallet size={19} aria-hidden="true" />
              </span>
            </div>
            <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
              {formatPHP(analytics.ownedCollected)}
            </div>
            <div className="tabular-nums text-xs text-[#778091]">
              {analytics.ownedBookingCount} owned booking
              {analytics.ownedBookingCount === 1 ? '' : 's'} · Bal.{' '}
              {formatPHP(analytics.ownedOutstanding)}
            </div>
          </div>

          {/* 2. Total Owned Expenses */}
          <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
              <span>Total owned expenses</span>
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#ffedf0] text-[#b42336]">
                <Receipt size={19} aria-hidden="true" />
              </span>
            </div>
            <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#b42336] sm:text-[30px]">
              −{formatPHP(analytics.totalOwnedExpenses)}
            </div>
            <div className="tabular-nums truncate text-xs text-[#778091]">
              Amort {formatPHP(analytics.amortizationTotal)} · Maint{' '}
              {formatPHP(analytics.loggedMaintenanceTotal)} · GPS/Other{' '}
              {formatPHP(roundMoney(analytics.totalGpsLoad + analytics.loggedOtherTotal))}
            </div>
          </div>

          {/* 3. Owned Net Income (Owned Income - Owned Expenses) */}
          <div
            className={`rounded-[13px] border p-[18px] ${
              netPositive
                ? 'border-[#b9e6d3] bg-[#f4fcf8]'
                : 'border-[#f5c2c7] bg-[#fff7f8]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#344054]">
              <span>Owned net income</span>
              <span
                className={`grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] ${
                  netPositive
                    ? 'bg-[#dcf6ea] text-[#078461]'
                    : 'bg-[#fde4e7] text-[#b42336]'
                }`}
              >
                {netPositive ? (
                  <TrendingUp size={19} aria-hidden="true" />
                ) : (
                  <TrendingDown size={19} aria-hidden="true" />
                )}
              </span>
            </div>
            <div
              className={`tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] sm:text-[30px] ${
                netPositive ? 'text-[#078461]' : 'text-[#b42336]'
              }`}
            >
              {netPositive ? '+' : '−'}
              {formatPHP(Math.abs(analytics.ownedNetIncome))}
            </div>
            <div className="text-xs text-[#5c6575]">
              Owned income minus owned expenses
            </div>
          </div>

          {/* 4. Fleet Status */}
          <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
              <span>Fleet status</span>
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#edf4ff] text-[#3678da]">
                <CarFront size={19} aria-hidden="true" />
              </span>
            </div>
            <div className="tabular-nums mt-3 mb-1.5 text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
              {fleetStatus.onRent}
              <span className="ml-1.5 text-sm font-semibold text-[#667085]">
                / {fleetStatus.total} on rent
              </span>
            </div>
            <div className="tabular-nums text-xs text-[#778091]">
              {fleetStatus.available} available · {fleetStatus.maintenance} maintenance
              {fleetStatus.unavailable > 0 ? ` · ${fleetStatus.unavailable} blocked` : ''}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
              <span>Total vehicles</span>
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#ffedf0] text-[#d92a41]">
                <CarFront size={19} aria-hidden="true" />
              </span>
            </div>
            <div className="tabular-nums mt-3 mb-1.5 text-[28px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[32px]">
              {fleetStatus.total}
            </div>
            <div className="text-xs text-[#778091]">
              {fleetStatus.available} available to rent
            </div>
          </div>

          <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
              <span>On rental</span>
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#edf4ff] text-[#3678da]">
                <CalendarDays size={19} aria-hidden="true" />
              </span>
            </div>
            <div className="tabular-nums mt-3 mb-1.5 text-[28px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[32px]">
              {fleetStatus.onRent}
            </div>
            <div className="text-xs text-[#778091]">
              {fleetStatus.maintenance} in maintenance
            </div>
          </div>
        </div>
      )}

      {/* Income vs. Expenses Analytics Chart */}
      {showFinancials && (
        <IncomeExpenseChart
          mode={analytics.chartMode}
          title={analytics.chartTitle}
          subtitle={analytics.chartSubtitle}
          series={analytics.chartSeries}
          totalIncome={analytics.ownedCollected}
          totalExpenses={analytics.totalOwnedExpenses}
          netIncome={analytics.ownedNetIncome}
        />
      )}

      {/* Per-Unit Owned Profit & Loss Table */}
      {showFinancials && (
        <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Owned units income &amp; expenses
              </h2>
              <p className="mt-0.5 text-[13px] text-[#667085]">
                {analytics.periodLabel} · {analytics.effectiveMonthsSummary}
              </p>
            </div>
            {canViewExpenses && (
              <button
                type="button"
                onClick={() => onNavigate('Expenses')}
                className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:border-[#c3430c] hover:text-[#c3430c]"
              >
                Manage expenses &amp; loans
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          {analytics.ownedUnitRows.length === 0 ? (
            <div className="px-5 py-7 text-center text-sm text-[#667085]">
              No owned units in your fleet yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                    <th className="py-3 pl-5 pr-4">Owned unit</th>
                    <th className="px-4 py-3 text-right">Collected</th>
                    <th className="px-4 py-3 text-right">Bank amort.</th>
                    <th className="px-4 py-3 text-right">Maintenance</th>
                    <th className="px-4 py-3 text-right">GPS &amp; other</th>
                    <th className="px-4 py-3 text-right">Total expenses</th>
                    <th className="py-3 pl-4 pr-5 text-right">Net income</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0f3] text-sm">
                  {analytics.ownedUnitRows.map((row) => {
                    const gpsAndOther = roundMoney(
                      row.gpsLoadTotal + row.otherExpenses
                    );
                    const rowPos = row.netIncome >= 0;
                    return (
                      <tr
                        key={row.id}
                        className="transition-colors hover:bg-[#fafbfc]"
                      >
                        <td className="py-3 pl-5 pr-4">
                          <div className="flex items-center gap-2.5">
                            {row.vehicle ? (
                              <VehicleThumb
                                vehicle={row.vehicle}
                                className="h-[34px] w-[46px]"
                              />
                            ) : (
                              <div className="grid h-[34px] w-[46px] shrink-0 place-items-center rounded-md bg-[#f5f2ee] text-[#8c5a3c]">
                                <Receipt size={16} aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-[#262321]">
                                {row.name}
                              </div>
                              <div className="text-xs text-[#667085]">
                                {row.plate}
                                {!row.isFleetWide &&
                                  ` · ${row.bookingCount} booking${
                                    row.bookingCount === 1 ? '' : 's'
                                  }`}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#262321]">
                          {formatPHP(row.collected)}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                          {row.amortization > 0 ? formatPHP(row.amortization) : '—'}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                          {row.maintenance > 0 ? formatPHP(row.maintenance) : '—'}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                          {gpsAndOther > 0 ? formatPHP(gpsAndOther) : '—'}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#b42336]">
                          {row.totalExpenses > 0
                            ? `−${formatPHP(row.totalExpenses)}`
                            : '₱0.00'}
                        </td>
                        <td
                          className={`tabular-nums py-3 pl-4 pr-5 text-right font-bold ${
                            rowPos ? 'text-[#078461]' : 'text-[#b42336]'
                          }`}
                        >
                          {rowPos ? '+' : '−'}
                          {formatPHP(Math.abs(row.netIncome))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#e9e1da] bg-[#faf7f4] text-sm font-bold text-[#262321]">
                    <td className="py-3 pl-5 pr-4">
                      Total ({analytics.ownedUnitCount} owned unit
                      {analytics.ownedUnitCount === 1 ? '' : 's'})
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right">
                      {formatPHP(analytics.ownedCollected)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                      {formatPHP(analytics.amortizationTotal)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                      {formatPHP(analytics.loggedMaintenanceTotal)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                      {formatPHP(
                        roundMoney(analytics.totalGpsLoad + analytics.loggedOtherTotal)
                      )}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#b42336]">
                      −{formatPHP(analytics.totalOwnedExpenses)}
                    </td>
                    <td
                      className={`tabular-nums py-3 pl-4 pr-5 text-right ${
                        netPositive ? 'text-[#078461]' : 'text-[#b42336]'
                      }`}
                    >
                      {netPositive ? '+' : '−'}
                      {formatPHP(Math.abs(analytics.ownedNetIncome))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Owned vs. Subcon Payments Breakdown (filtered by same period) */}
      {canViewPayments && (
        <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Payments by unit ownership
              </h2>
              <p className="mt-0.5 text-[13px] text-[#667085]">
                {analytics.periodLabel} · Subcon bookings from RJEY &amp; Online website
                deduct 8% commission (Partner Direct bookings are 0%).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('Payments')}
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              View payments
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 border-b border-[#edf0f3] bg-[#faf7f4] p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#e9e1da] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6575]">
                Owned units collected
              </div>
              <div className="tabular-nums mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#262321]">
                {formatPHP(analytics.ownedCollected)}
              </div>
              <div className="mt-1 text-xs text-[#778091]">
                {analytics.ownedBookingCount} booking
                {analytics.ownedBookingCount === 1 ? '' : 's'}
              </div>
            </div>

            <div className="rounded-xl border border-[#f0d0b9] bg-[#fff8f3] p-4">
              <div className="text-xs font-semibold text-[#8c3b12]">
                Subcon 8% commission
              </div>
              <div className="tabular-nums mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#a3370c]">
                {formatPHP(analytics.subconCommission)}
              </div>
              <div className="mt-1 text-xs text-[#8c5a3c]">
                8% of {formatPHP(analytics.subconGross)} gross
                {analytics.subconDirectBookingCount > 0
                  ? ` · ${analytics.subconDirectBookingCount} direct (0%)`
                  : ''}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e1da] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6575]">
                Subcon collected (net)
              </div>
              <div className="tabular-nums mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#262321]">
                {formatPHP(analytics.subconNet)}
              </div>
              <div className="mt-1 text-xs text-[#778091]">
                8% commission already deducted
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e1da] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6575]">
                Outstanding balance
              </div>
              <div className="tabular-nums mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#b97515]">
                {formatPHP(analytics.allOutstanding)}
              </div>
              <div className="mt-1 text-xs text-[#778091]">
                {analytics.allUnpaidCount} unpaid or partial booking
                {analytics.allUnpaidCount === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          {analytics.subconRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                    <th className="py-3 pl-5 pr-4">Subcon unit</th>
                    <th className="px-4 py-3 text-right">Daily rate (24h)</th>
                    <th className="px-4 py-3 text-right">8% / day</th>
                    <th className="px-4 py-3 text-right">Gross collected</th>
                    <th className="px-4 py-3 text-right">8% commission</th>
                    <th className="py-3 pl-4 pr-5 text-right">
                      Subcon net (8% deducted)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0f3] text-sm">
                  {analytics.subconRows.map((row) => (
                    <tr key={row.vehicle.id} className="hover:bg-[#fafbfc]">
                      <td className="py-3 pl-5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <VehicleThumb
                            vehicle={row.vehicle}
                            className="h-[34px] w-[46px]"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#262321]">
                              {row.vehicle.name}
                            </div>
                            <div className="text-xs text-[#667085]">
                              {row.vehicle.plate || 'No plate'} · {row.bookingCount}{' '}
                              RJEY/Online
                              {row.directBookingCount > 0
                                ? ` · ${row.directBookingCount} direct (0%)`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-[#344054]">
                        {formatPHP(row.dailyRate)}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-medium text-[#a3370c]">
                        {formatPHP(row.dailyCommission)}
                        <div className="text-[11px] font-normal text-[#8c5a3c]">
                          N/Bicol: {formatPHP(row.northBicolCommission)}
                        </div>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                        {formatPHP(row.gross)}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#a3370c]">
                        {formatPHP(row.commission)}
                      </td>
                      <td className="tabular-nums py-3 pl-4 pr-5 text-right font-semibold text-[#262321]">
                        {formatPHP(row.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#e9e1da] bg-[#faf7f4] text-sm font-bold text-[#262321]">
                    <td className="py-3 pl-5 pr-4">
                      Total ({analytics.subconRows.length} subcon unit
                      {analytics.subconRows.length === 1 ? '' : 's'})
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-medium text-[#667085]">
                      Daily 8% total →
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#a3370c]">
                      {formatPHP(analytics.totalSubconDailyCommission)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#5c6575]">
                      {formatPHP(analytics.subconGross)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#a3370c]">
                      {formatPHP(analytics.subconCommission)}
                    </td>
                    <td className="tabular-nums py-3 pl-4 pr-5 text-right text-[#262321]">
                      {formatPHP(analytics.subconNet)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="px-5 py-6 text-center text-sm text-[#667085]">
              No subcon vehicles in your fleet yet. Mark a unit as{' '}
              <strong className="text-[#344054]">Subcon</strong> in Fleet to track its 8%
              daily rate and net payouts here.
            </div>
          )}
        </section>
      )}

      {/* 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        {/* Rental Schedule */}
        <section className="flex flex-col overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Rental schedule
              </h2>
              <p className="mt-1 text-[13px] text-[#667085]">
                Upcoming pickups and returns
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() => {
                  setWeekOffset((w) => w - 1);
                  setSelectedDay(null);
                }}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[#e9e1da] text-[#606979] transition hover:bg-[#f5f2ee] hover:text-[#262321]"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next week"
                onClick={() => {
                  setWeekOffset((w) => w + 1);
                  setSelectedDay(null);
                }}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[#e9e1da] text-[#606979] transition hover:bg-[#f5f2ee] hover:text-[#262321]"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mx-5 mb-3 flex items-center justify-between text-[13px] font-semibold text-[#566070]">
            <span>
              {formatShortDate(weekDays[0].iso)} – {formatShortDate(weekDays[6].iso)}
            </span>
            {selectedDay && (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="text-xs font-semibold text-[#c3430c] hover:underline"
              >
                Show all upcoming
              </button>
            )}
          </div>

          <div className="mx-5 mb-4 grid grid-cols-7 gap-1.5">
            {weekDays.map((day) => {
              const isToday = day.iso === todayStr;
              const isSelected = selectedDay === day.iso;
              return (
                <button
                  type="button"
                  key={day.iso}
                  onClick={() =>
                    setSelectedDay((prev) => (prev === day.iso ? null : day.iso))
                  }
                  className={`flex min-h-[76px] flex-col items-center justify-center rounded-[9px] border px-1 py-2 text-center transition ${
                    isToday
                      ? 'border-[#c3430c] bg-[#c3430c] text-white'
                      : isSelected
                      ? 'border-[#c3430c] bg-[#fff4ec] text-[#262321]'
                      : 'border-[#edf0f3] bg-[#f7f8fa] text-[#262321] hover:border-[#d5cbbd]'
                  }`}
                >
                  <span
                    className={`mb-1 text-xs ${
                      isToday ? 'text-[#ffdde2]' : 'text-[#778091]'
                    }`}
                  >
                    {day.dayLabel}
                  </span>
                  <strong className="tabular-nums text-[19px] font-bold leading-none">
                    {day.dayNum}
                  </strong>
                  <div className="mt-1.5 flex min-h-[6px] items-center justify-center gap-1">
                    {day.pickups.length > 0 && (
                      <span
                        title={`${day.pickups.length} pickup(s)`}
                        className={`h-1.5 w-1.5 rounded-full ${
                          isToday ? 'bg-white' : 'bg-[#dc3047]'
                        }`}
                      />
                    )}
                    {day.returns.length > 0 && (
                      <span
                        title={`${day.returns.length} return(s)`}
                        className={`h-1.5 w-1.5 rounded-full ${
                          isToday ? 'bg-[#ffe3ba]' : 'bg-[#397ce7]'
                        }`}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex-1 border-t border-[#edf0f3] px-5 pt-4 pb-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="text-[13px] font-semibold text-[#262321]">
                {selectedDay
                  ? `Activity on ${formatShortDate(selectedDay)}`
                  : 'Next activity'}
              </strong>
              <div className="flex items-center gap-3 text-[#667085]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#dc3047]" /> Pickup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#397ce7]" /> Return
                </span>
              </div>
            </div>

            {upcomingActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-[#667085]">
                <CalendarDays
                  size={24}
                  className="mb-2 text-[#9aa4b3]"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#344054]">
                  No upcoming activity
                </span>
                <small className="mt-1 text-xs">
                  {selectedDay
                    ? 'No pickups or returns scheduled for this day.'
                    : 'New bookings will appear here.'}
                </small>
              </div>
            ) : (
              <div className="divide-y divide-[#edf0f3]">
                {upcomingActivity.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => onEditBooking(item.booking)}
                    className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-[#faf8f5]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          item.type === 'Pickup' ? 'bg-[#dc3047]' : 'bg-[#397ce7]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#262321]">
                          {item.type} · {item.vehicleName}
                        </div>
                        <div className="truncate text-xs text-[#667085]">
                          {item.booking.customer} · {item.booking.reference}
                        </div>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 text-right text-xs font-medium text-[#5c6575]">
                      {formatDateTimePHT(item.date)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[#edf0f3] px-5 py-3">
            <button
              type="button"
              onClick={() => onNavigate('Bookings')}
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#c3430c] hover:underline"
            >
              View all bookings
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Fleet Availability Donut */}
        <section className="flex flex-col overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Fleet availability
              </h2>
              <p className="mt-1 text-[13px] text-[#667085]">
                Current vehicle breakdown
              </p>
            </div>
            <button
              type="button"
              aria-label="View fleet"
              onClick={() => onNavigate('Fleet')}
              className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] transition hover:bg-[#f0f1f5] hover:text-[#262321]"
            >
              <ArrowUpRight size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-1 flex-col justify-center">
            <div className="flex items-center justify-center py-5">
              <div
                className="grid h-[184px] w-[184px] place-items-center rounded-full"
                style={{ background: donutGradient }}
              >
                <div className="flex h-[136px] w-[136px] flex-col items-center justify-center rounded-full bg-white text-center">
                  <strong className="tabular-nums text-[34px] font-bold leading-none tracking-[-0.04em] text-[#262321]">
                    {fleetStatus.total}
                  </strong>
                  <span className="mt-1.5 text-xs text-[#687284]">
                    Total vehicles
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 px-6 pb-6">
              {[
                { label: 'Available', color: '#16a37a', count: fleetStatus.available },
                { label: 'On rent', color: '#3b82f6', count: fleetStatus.onRent },
                {
                  label: 'Unavailable (blocked)',
                  color: '#ea580c',
                  count: fleetStatus.unavailable,
                },
                {
                  label: 'Maintenance',
                  color: '#f4ab3c',
                  count: fleetStatus.maintenance,
                },
                { label: 'Reserved', color: '#8b5cf6', count: fleetStatus.reserved },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center gap-2.5 text-sm text-[#5c6575]"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: row.color }}
                  />
                  <span>{row.label}</span>
                  <strong className="tabular-nums ml-auto font-semibold text-[#202838]">
                    {row.count}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Vehicles Table */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Vehicles
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              Your fleet at a glance
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('Fleet')}
            className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
          >
            View fleet
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Vehicle</th>
                <th className="px-4 py-3">Plate number</th>
                <th className="px-4 py-3">Rental status</th>
                <th className="px-4 py-3">Rental rates</th>
                <th className="px-4 py-3">Tracker</th>
                <th className="py-3 pl-4 pr-5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {vehicles.map((vehicle) => {
                const status = getVehicleRentalStatus(vehicle, bookings, nowInput);
                return (
                  <tr
                    key={vehicle.id}
                    className="transition-colors hover:bg-[#fafbfc]"
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex items-center gap-3">
                        <VehicleThumb vehicle={vehicle} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#262321]">
                            {vehicle.name}
                          </div>
                          <div className="mt-0.5 text-xs text-[#667085]">
                            {formatVehicleTypeLabel(vehicle.type, vehicle.seats)} ·{' '}
                            {vehicle.ownership === 'subcon' ? 'Subcon' : 'Owned'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="font-mono-tabular px-4 py-3.5 text-[13px] font-medium text-[#344054]">
                      {vehicle.plate || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={status} />
                    </td>
                    <td className="tabular-nums px-4 py-3.5">
                      <div className="font-semibold text-[#262321]">
                        {formatPHP(vehicle.rate)}{' '}
                        <span className="text-xs font-normal text-[#667085]">/ 24h</span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#667085]">
                        {vehicle.rate12 > 0
                          ? `${formatPHP(vehicle.rate12)} / 12h`
                          : 'No 12h rate'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {vehicle.imei || vehicle.traccarId ? (
                        <div className="inline-flex items-center gap-1.5 text-[13px] text-[#455164]">
                          <MapPin
                            size={14}
                            className="shrink-0 text-[#c3430c]"
                            aria-hidden="true"
                          />
                          <span className="max-w-[180px] truncate">
                            {vehicle.location || vehicle.traccarId || vehicle.imei}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[13px] text-[#87909d]">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 pl-4 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => onEditVehicle(vehicle)}
                        aria-label={`Edit ${vehicle.name}`}
                        className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] transition hover:bg-[#f0f1f5] hover:text-[#262321]"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {vehicles.length === 0 && (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-4 py-8 text-center">
              <div className="mb-3 grid h-[52px] w-[52px] place-items-center rounded-[13px] bg-[#f0f2f6] text-[#9aa4b3]">
                <CarFront size={24} aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-[#262321]">No vehicles yet</h3>
              <p className="mt-1 mb-4 text-sm text-[#667085]">
                Add your first vehicle. GPS assignments are optional.
              </p>
              <button
                type="button"
                onClick={onAddVehicle}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
              >
                <Plus size={16} aria-hidden="true" />
                Add vehicle
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
