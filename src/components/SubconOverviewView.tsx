import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarOff,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  computeSubconBookingSplit,
  computeSubconPartnerAnalytics,
  createDefaultAnalyticsFilter,
  describeAnalyticsPeriod,
  getAvailableAnalyticsYears,
  getBookingSource,
  isSubconDirectBooking,
} from '../analyticsUtils';
import type { AnalyticsPeriodFilter, Booking, SubconExpense, Vehicle } from '../types';
import {
  addDaysToDateStr,
  formatDateTimePHT,
  formatPHP,
  formatShortDate,
  formatVehicleTypeLabel,
  getBookingDisplayStatus,
  getManilaHeadingDate,
  getManilaNowInput,
  getManilaTodayDate,
  getPaymentStatusLabel,
  getUpcomingUnavailableRanges,
  getVehicleRentalStatus,
} from '../utils';
import { AnalyticsPeriodBar } from './AnalyticsPeriodBar';
import { IncomeExpenseChart } from './IncomeExpenseChart';
import { StatusBadge } from './StatusBadge';
import { VehicleThumb } from './VehicleThumb';

export type SubconPortalTab =
  | 'Overview'
  | 'Bookings'
  | 'Payments'
  | 'Expenses'
  | 'My vehicles';

interface SubconOverviewViewProps {
  partnerName: string;
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: SubconExpense[];
  onNavigate: (tab: SubconPortalTab) => void;
  onNewBooking: (vehicleId?: string) => void;
  onEditBooking: (booking: Booking) => void;
  onViewRjeyBooking: (booking: Booking) => void;
  onOpenBlockedDates: (vehicle: Vehicle) => void;
  onEditVehicle: (vehicle: Vehicle) => void;
}

export function SubconOverviewView({
  partnerName,
  vehicles,
  bookings,
  expenses,
  onNavigate,
  onNewBooking,
  onEditBooking,
  onViewRjeyBooking,
  onOpenBlockedDates,
  onEditVehicle,
}: SubconOverviewViewProps) {
  const todayStr = getManilaTodayDate();
  const nowInput = getManilaNowInput();
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('all');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [analyticsFilter, setAnalyticsFilter] = useState<AnalyticsPeriodFilter>(() =>
    createDefaultAnalyticsFilter(todayStr)
  );

  // Scoped strictly to this partner's assigned vehicles (and optional single-unit filter)
  const scopedVehicles = useMemo(() => {
    if (selectedVehicleId === 'all' || vehicles.length <= 1) return vehicles;
    const match = vehicles.filter((v) => v.id === selectedVehicleId);
    return match.length > 0 ? match : vehicles;
  }, [vehicles, selectedVehicleId]);

  const scopedVehicleIds = useMemo(
    () => new Set(scopedVehicles.map((v) => v.id)),
    [scopedVehicles]
  );

  const scopedBookings = useMemo(
    () => bookings.filter((b) => scopedVehicleIds.has(b.vehicleId)),
    [bookings, scopedVehicleIds]
  );

  const scopedExpenses = useMemo(
    () => expenses.filter((e) => scopedVehicleIds.has(e.vehicleId)),
    [expenses, scopedVehicleIds]
  );

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const availableYears = useMemo(
    () => getAvailableAnalyticsYears(scopedBookings, scopedExpenses, todayStr),
    [scopedBookings, scopedExpenses, todayStr]
  );

  const periodSummary = useMemo(
    () => describeAnalyticsPeriod(analyticsFilter, todayStr),
    [analyticsFilter, todayStr]
  );

  // Full Partner P&L + Commission Split analytics strictly for assigned vehicle(s)
  const analytics = useMemo(
    () =>
      computeSubconPartnerAnalytics(
        scopedVehicles,
        scopedBookings,
        scopedExpenses,
        analyticsFilter,
        todayStr
      ),
    [scopedVehicles, scopedBookings, scopedExpenses, analyticsFilter, todayStr]
  );

  const tripCounts = useMemo(() => {
    let activeNow = 0;
    let reservedUpcoming = 0;
    let completedTotal = 0;
    for (const b of scopedBookings) {
      if (b.status === 'Active') activeNow += 1;
      else if (b.status === 'Reserved') reservedUpcoming += 1;
      else if (b.status === 'Completed') completedTotal += 1;
    }
    return { activeNow, reservedUpcoming, completedTotal };
  }, [scopedBookings]);

  const unitStatusSummary = useMemo(() => {
    const statuses = scopedVehicles.map((v) => ({
      vehicle: v,
      status: getVehicleRentalStatus(v, scopedBookings, nowInput),
    }));
    const available = statuses.filter((s) => s.status === 'Available').length;
    const onRent = statuses.filter((s) => s.status === 'On rent').length;
    const reserved = statuses.filter((s) => s.status === 'Reserved').length;
    const unavailable = statuses.filter((s) => s.status === 'Unavailable').length;
    const maintenance = statuses.filter((s) => s.status === 'Maintenance').length;
    return {
      items: statuses,
      total: scopedVehicles.length,
      available,
      onRent,
      reserved,
      unavailable,
      maintenance,
    };
  }, [scopedVehicles, scopedBookings, nowInput]);

  // 7-day shared rental schedule (Direct + RJEY/Online bookings + blocked dates)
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
      const pickups = scopedBookings.filter(
        (b) => b.status !== 'Cancelled' && b.start.slice(0, 10) === iso
      );
      const returns = scopedBookings.filter(
        (b) => b.status !== 'Cancelled' && b.end.slice(0, 10) === iso
      );
      const blocked = scopedVehicles.some((v) =>
        (v.unavailableDates || []).some(
          (r) => r.start.slice(0, 10) <= iso && r.end.slice(0, 10) >= iso
        )
      );
      return { iso, dayLabel, dayNum, pickups, returns, blocked };
    });
  }, [todayStr, weekOffset, scopedBookings, scopedVehicles]);

  const upcomingActivity = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'Pickup' | 'Return';
      date: string;
      booking: Booking;
      vehicleName: string;
    }> = [];

    for (const b of scopedBookings) {
      if (b.status === 'Cancelled' || b.status === 'Completed') continue;
      const vName = vehicleMap.get(b.vehicleId)?.name || 'Assigned vehicle';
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

    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [scopedBookings, vehicleMap, selectedDay]);

  const selectedDayBlocked = useMemo(() => {
    if (!selectedDay) return [];
    const list: Array<{
      vehicle: Vehicle;
      id: string;
      start: string;
      end: string;
      reason?: string;
    }> = [];
    for (const v of scopedVehicles) {
      for (const r of v.unavailableDates || []) {
        if (r.start.slice(0, 10) <= selectedDay && r.end.slice(0, 10) >= selectedDay) {
          list.push({
            vehicle: v,
            id: r.id,
            start: r.start,
            end: r.end,
            reason: r.reason,
          });
        }
      }
    }
    return list;
  }, [selectedDay, scopedVehicles]);

  // Bookings snapshot table: active & upcoming first (earliest pickup first), then recent completed
  const snapshotBookings = useMemo(() => {
    const activeOrReserved = scopedBookings
      .filter((b) => b.status === 'Active' || b.status === 'Reserved')
      .sort((a, b) => a.start.localeCompare(b.start));
    const others = scopedBookings
      .filter((b) => b.status !== 'Active' && b.status !== 'Reserved')
      .sort((a, b) => b.start.localeCompare(a.start));
    return [...activeOrReserved, ...others].slice(0, 8);
  }, [scopedBookings]);

  const singleVehicle = scopedVehicles.length === 1 ? scopedVehicles[0] : null;
  const singleVehicleStatus = singleVehicle
    ? getVehicleRentalStatus(singleVehicle, scopedBookings, nowInput)
    : null;

  const isProfitable = analytics.netProfit >= 0;

  const openBookingRow = (booking: Booking) => {
    if (isSubconDirectBooking(booking)) {
      onEditBooking(booking);
    } else {
      onViewRjeyBooking(booking);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-[#7a8190]">
            {getManilaHeadingDate()}
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            {singleVehicle ? `${singleVehicle.name} overview` : 'Partner overview'}
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Welcome, {partnerName} · Earnings, commission split, private expenses, and live shared
            calendar for{' '}
            {vehicles.length === 1
              ? `${vehicles[0].name}${vehicles[0].plate ? ` (${vehicles[0].plate})` : ''}`
              : `your ${vehicles.length} assigned vehicles`}
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('Expenses')}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:border-[#aeb4bf] hover:bg-[#f7f8fa]"
          >
            <Receipt size={16} aria-hidden="true" />
            Log expense
          </button>
          <button
            type="button"
            onClick={() => {
              if (singleVehicle) {
                onOpenBlockedDates(singleVehicle);
              } else {
                onNavigate('My vehicles');
              }
            }}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:border-[#aeb4bf] hover:bg-[#f7f8fa]"
          >
            <CalendarOff size={16} aria-hidden="true" />
            Block dates
          </button>
          <button
            type="button"
            onClick={() => onNewBooking(singleVehicle?.id)}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411]"
          >
            <Plus size={18} aria-hidden="true" />
            New direct booking
          </button>
        </div>
      </div>

      {/* Multi-vehicle switcher (only shown when partner is assigned 2+ units) */}
      {vehicles.length > 1 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Filter by assigned vehicle"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedVehicleId === 'all'}
            onClick={() => setSelectedVehicleId('all')}
            className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition ${
              selectedVehicleId === 'all'
                ? 'border-[#211d1b] bg-[#211d1b] text-white'
                : 'border-[#e9e1da] bg-white text-[#475467] hover:bg-[#faf7f4]'
            }`}
          >
            All assigned ({vehicles.length})
          </button>
          {vehicles.map((v) => {
            const active = selectedVehicleId === v.id;
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedVehicleId(v.id)}
                className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition ${
                  active
                    ? 'border-[#c3430c] bg-[#fff4ec] text-[#a3370c]'
                    : 'border-[#e9e1da] bg-white text-[#475467] hover:bg-[#faf7f4]'
                }`}
              >
                {v.name}
                {v.plate ? ` · ${v.plate}` : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Period Filter Bar */}
      <AnalyticsPeriodBar
        filter={analyticsFilter}
        onChange={setAnalyticsFilter}
        availableYears={availableYears}
        periodSummary={periodSummary}
      />

      {/* 4-Column Owner-Grade Partner P&L KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Partner Net Earnings */}
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Partner net earnings</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#e8f8f2] text-[#078461]">
              <Wallet size={19} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
            {formatPHP(analytics.totalNetEarnings)}
          </div>
          <div className="tabular-nums text-xs text-[#778091]">
            Direct {formatPHP(analytics.directGross)} (0%) · RJEY {formatPHP(analytics.rjeyNet)} (92%)
          </div>
        </div>

        {/* 2. Total Unit Expenses */}
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Total unit expenses</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#fff0f2] text-[#c0263f]">
              <Receipt size={19} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#b42336] sm:text-[30px]">
            {analytics.totalExpenses > 0 ? `−${formatPHP(analytics.totalExpenses)}` : formatPHP(0)}
          </div>
          <div className="tabular-nums text-xs text-[#778091]">
            Amort {formatPHP(analytics.amortizationTotal)} · Maint{' '}
            {formatPHP(analytics.loggedMaintenanceTotal)} · GPS/Other{' '}
            {formatPHP(analytics.totalGpsLoad + analytics.loggedOtherTotal)}
          </div>
        </div>

        {/* 3. Net Profit */}
        <div
          className={`rounded-[13px] border p-[18px] ${
            isProfitable
              ? 'border-[#b9e6d3] bg-[#f4fbf7]'
              : 'border-[#f4c7cf] bg-[#fff5f6]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#475467]">
            <span>Net profit</span>
            <span
              className={`grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] ${
                isProfitable
                  ? 'bg-[#dcf5e9] text-[#057a55]'
                  : 'bg-[#fde2e6] text-[#b42336]'
              }`}
            >
              {isProfitable ? (
                <TrendingUp size={19} aria-hidden="true" />
              ) : (
                <TrendingDown size={19} aria-hidden="true" />
              )}
            </span>
          </div>
          <div
            className={`tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] sm:text-[30px] ${
              isProfitable ? 'text-[#056b4b]' : 'text-[#b42336]'
            }`}
          >
            {analytics.netProfit < 0
              ? `−${formatPHP(Math.abs(analytics.netProfit))}`
              : formatPHP(analytics.netProfit)}
          </div>
          <div className="tabular-nums text-xs text-[#5c6575]">
            Net earnings minus private unit expenses
            {analytics.totalBalanceDue > 0
              ? ` · Bal. due ${formatPHP(analytics.totalBalanceDue)}`
              : ''}
          </div>
        </div>

        {/* 4. Unit Live Status */}
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>{singleVehicle ? 'Unit status' : 'Assigned units'}</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#fff1e8] text-[#c3430c]">
              <CarFront size={19} aria-hidden="true" />
            </span>
          </div>
          {singleVehicle && singleVehicleStatus ? (
            <>
              <div className="mt-3 mb-2">
                <StatusBadge value={singleVehicleStatus} />
              </div>
              <div className="tabular-nums truncate text-xs text-[#778091]">
                {singleVehicle.plate || 'No plate'} · {formatPHP(singleVehicle.rate)}/day ·{' '}
                {tripCounts.activeNow + tripCounts.reservedUpcoming} active/upcoming
              </div>
            </>
          ) : (
            <>
              <div className="tabular-nums mt-3 mb-1.5 text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
                {unitStatusSummary.onRent}
                <span className="ml-1.5 text-sm font-semibold text-[#667085]">
                  / {unitStatusSummary.total} on rent
                </span>
              </div>
              <div className="tabular-nums text-xs text-[#778091]">
                {unitStatusSummary.available} available
                {unitStatusSummary.reserved > 0 ? ` · ${unitStatusSummary.reserved} reserved` : ''}
                {unitStatusSummary.unavailable > 0
                  ? ` · ${unitStatusSummary.unavailable} blocked`
                  : ''}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Commission Split Summary Card (Partner Direct 0% vs RJEY/Online 8%) */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-base font-bold tracking-[-0.02em] text-[#262321]">
              Commission split summary
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Bookings created in your portal keep 100% (0% RJEY fee). Bookings from RJEY Admin or
              the Online Booking Website apply 8% RJEY commission.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('Payments')}
            className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
          >
            Open payments ledger
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[#edf0f3] md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Partner Direct (0%) */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#b9e6d3] bg-[#ecfdf5] px-2 py-0.5 text-xs font-bold text-[#056b4b]">
                Partner Direct · 0% commission
              </span>
              <span className="tabular-nums text-xs font-medium text-[#667085]">
                {analytics.directBookingCount} booking
                {analytics.directBookingCount === 1 ? '' : 's'}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] font-medium text-[#667085]">Collected</div>
                <div className="tabular-nums mt-0.5 text-base font-bold text-[#262321]">
                  {formatPHP(analytics.directGross)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#667085]">RJEY fee</div>
                <div className="tabular-nums mt-0.5 text-base font-bold text-[#056b4b]">
                  {formatPHP(0)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#667085]">Your net (100%)</div>
                <div className="tabular-nums mt-0.5 text-base font-bold text-[#056b4b]">
                  {formatPHP(analytics.directGross)}
                </div>
              </div>
            </div>
            {analytics.directBalance > 0 && (
              <div className="tabular-nums mt-2 text-xs text-[#778091]">
                Pending direct balance: <strong>{formatPHP(analytics.directBalance)}</strong>
              </div>
            )}
          </div>

          {/* RJEY & Online (8%) */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#f5d0b5] bg-[#fff4ec] px-2 py-0.5 text-xs font-bold text-[#a3370c]">
                RJEY &amp; Online Website · 8% commission
              </span>
              <span className="tabular-nums text-xs font-medium text-[#667085]">
                {analytics.rjeyBookingCount} booking{analytics.rjeyBookingCount === 1 ? '' : 's'}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] font-medium text-[#667085]">Collected</div>
                <div className="tabular-nums mt-0.5 text-base font-bold text-[#262321]">
                  {formatPHP(analytics.rjeyGross)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#667085]">RJEY 8% comm</div>
                <div className="tabular-nums mt-0.5 text-base font-bold text-[#c3430c]">
                  −{formatPHP(analytics.rjeyCommission)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#667085]">Your net (92%)</div>
                <div className="tabular-nums mt-0.5 text-base font-bold text-[#056b4b]">
                  {formatPHP(analytics.rjeyNet)}
                </div>
              </div>
            </div>
            {analytics.rjeyBalance > 0 && (
              <div className="tabular-nums mt-2 text-xs text-[#778091]">
                Pending RJEY/Online balance: <strong>{formatPHP(analytics.rjeyBalance)}</strong>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Income vs. Expenses Chart */}
      <IncomeExpenseChart
        mode={analytics.chartMode}
        title={analytics.chartTitle}
        subtitle={analytics.chartSubtitle}
        series={analytics.chartSeries}
        totalIncome={analytics.totalNetEarnings}
        totalExpenses={analytics.totalExpenses}
        netIncome={analytics.netProfit}
      />

      {/* 2-Column Mid Section: Shared Rental Schedule + Assigned Unit(s) & Blocked Dates */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* Left: 7-Day Shared Rental Schedule */}
        <section className="flex flex-col overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Shared rental schedule
              </h2>
              <p className="mt-1 text-[13px] text-[#667085]">
                All pickups, returns, and blocked dates across Direct, RJEY, and Online bookings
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
                    {day.blocked && (
                      <span
                        title="Blocked / unavailable date"
                        className={`h-1.5 w-1.5 rounded-full ${
                          isToday ? 'bg-[#ffd6b4]' : 'bg-[#ea580c]'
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
              <div className="flex flex-wrap items-center gap-3 text-[#667085]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#dc3047]" /> Pickup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#397ce7]" /> Return
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#ea580c]" /> Blocked
                </span>
              </div>
            </div>

            {selectedDayBlocked.length > 0 && (
              <div className="mb-2.5 space-y-1 rounded-lg border border-[#f0d6c4] bg-[#fff8f3] px-3 py-2 text-xs text-[#743a18]">
                {selectedDayBlocked.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      Blocked · {b.vehicle.name}
                      {b.reason ? ` (${b.reason})` : ''}
                    </span>
                    <span className="tabular-nums text-[11px]">
                      {formatDateTimePHT(b.start)} → {formatDateTimePHT(b.end)}
                    </span>
                  </div>
                ))}
              </div>
            )}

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
                    : 'New Direct, RJEY, and Online bookings for your vehicle will appear here.'}
                </small>
              </div>
            ) : (
              <div className="divide-y divide-[#edf0f3]">
                {upcomingActivity.map((item) => {
                  const isDirect = isSubconDirectBooking(item.booking);
                  const src = getBookingSource(item.booking);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => openBookingRow(item.booking)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-[#faf8f5]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            item.type === 'Pickup' ? 'bg-[#dc3047]' : 'bg-[#397ce7]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#262321]">
                            <span className="truncate">
                              {item.type} · {item.vehicleName}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                isDirect
                                  ? 'bg-[#ecfdf5] text-[#056b4b]'
                                  : src === 'online'
                                  ? 'bg-[#eef4ff] text-[#2855a8]'
                                  : 'bg-[#fff4ec] text-[#a3370c]'
                              }`}
                            >
                              {isDirect ? 'Direct · 0%' : src === 'online' ? 'Online · 8%' : 'RJEY · 8%'}
                            </span>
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
                  );
                })}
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

        {/* Right: Assigned Vehicle(s) & Upcoming Blocked Dates */}
        <section className="flex flex-col overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Assigned vehicle{scopedVehicles.length === 1 ? '' : 's'}
              </h2>
              <p className="mt-1 text-[13px] text-[#667085]">
                Rates, photos, live status, and blocked dates
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('My vehicles')}
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              Manage
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-[#edf0f3] border-t border-[#edf0f3]">
            {unitStatusSummary.items.map(({ vehicle, status }) => {
              const upcomingBlocks = getUpcomingUnavailableRanges(vehicle, nowInput);
              return (
                <div key={vehicle.id} className="space-y-3 p-5">
                  <div className="flex items-start gap-3">
                    <VehicleThumb vehicle={vehicle} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-[#262321]">
                            {vehicle.name}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#667085]">
                            {vehicle.plate || 'No plate'} ·{' '}
                            {formatVehicleTypeLabel(vehicle.type, vehicle.seats)}
                          </p>
                        </div>
                        <StatusBadge value={status} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="tabular-nums text-xs text-[#475467]">
                          24h <strong className="text-[#262321]">{formatPHP(vehicle.rate)}</strong>
                          {vehicle.rate12 > 0 && (
                            <>
                              {' '}
                              · 12h{' '}
                              <strong className="text-[#262321]">
                                {formatPHP(vehicle.rate12)}
                              </strong>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditVehicle(vehicle)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#c3430c] hover:underline"
                        >
                          <Pencil size={12} aria-hidden="true" />
                          Edit rates &amp; photo
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Upcoming blocked windows */}
                  <div className="rounded-lg border border-[#efe9e3] bg-[#fcfaf8] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#5c6575]">
                        Upcoming blocked dates ({upcomingBlocks.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenBlockedDates(vehicle)}
                        className="font-semibold text-[#c3430c] hover:underline"
                      >
                        Edit blocks
                      </button>
                    </div>
                    {upcomingBlocks.length === 0 ? (
                      <p className="mt-1 text-xs text-[#778091]">
                        Open for bookings — no unavailable dates set.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1">
                        {upcomingBlocks.slice(0, 3).map((r) => (
                          <li
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#344054]"
                          >
                            <span className="tabular-nums font-medium">
                              {formatDateTimePHT(r.start)} → {formatDateTimePHT(r.end)}
                            </span>
                            {r.reason && (
                              <span className="text-[#667085]">{r.reason}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Upcoming & Recent Bookings Table */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Upcoming &amp; recent bookings
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              Full control on Partner Direct bookings (0% comm); view-only on RJEY &amp; Online
              bookings (8% comm).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('Bookings')}
            className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
          >
            View all bookings
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>

        {snapshotBookings.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center border-t border-[#edf0f3] px-4 py-8 text-center">
            <CalendarDays size={24} className="mb-2 text-[#9aa4b3]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#262321]">No bookings yet</h3>
            <p className="mt-1 mb-4 text-sm text-[#667085]">
              Create a Partner Direct booking (0% commission) or wait for RJEY / Online
              reservations to appear here.
            </p>
            <button
              type="button"
              onClick={() => onNewBooking(singleVehicle?.id)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a93411]"
            >
              <Plus size={16} aria-hidden="true" />
              Create direct booking
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                  <th className="py-3 pl-5 pr-4">Customer &amp; source</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Amount / Net</th>
                  <th className="py-3 pl-4 pr-5 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f3] text-sm">
                {snapshotBookings.map((booking) => {
                  const vehicle = vehicleMap.get(booking.vehicleId);
                  const displayStatus = getBookingDisplayStatus(booking);
                  const paymentLabel = getPaymentStatusLabel(booking);
                  const split = computeSubconBookingSplit(booking);
                  const isDirect = split.isDirect;
                  return (
                    <tr
                      key={booking.id}
                      className="transition-colors hover:bg-[#fafbfc]"
                    >
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#262321]">
                            {booking.customer}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              isDirect
                                ? 'bg-[#ecfdf5] text-[#056b4b]'
                                : split.source === 'online'
                                ? 'bg-[#eef4ff] text-[#2855a8]'
                                : 'bg-[#fff4ec] text-[#a3370c]'
                            }`}
                          >
                            {isDirect
                              ? 'Partner Direct · 0%'
                              : split.source === 'online'
                              ? 'Online · 8%'
                              : 'RJEY · 8%'}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-[#667085]">
                          {booking.reference}
                          {booking.phone ? ` · ${booking.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#262321]">
                          {vehicle?.name || 'Assigned vehicle'}
                        </div>
                        <div className="mt-0.5 text-xs text-[#667085]">
                          {vehicle?.plate || '—'}
                        </div>
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-xs text-[#344054]">
                        <div className="font-medium">{formatDateTimePHT(booking.start)}</div>
                        <div className="mt-0.5 text-[#667085]">
                          → {formatDateTimePHT(booking.end)}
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
                        <div className="mt-0.5 text-xs text-[#056b4b]">
                          {isDirect
                            ? `Net ${formatPHP(split.partnerNet)} (100%)`
                            : `Net ${formatPHP(split.partnerNet)} · −${formatPHP(
                                split.rjeyCommission
                              )}`}
                        </div>
                      </td>
                      <td className="py-3.5 pl-4 pr-5 text-right">
                        {isDirect ? (
                          <button
                            type="button"
                            onClick={() => onEditBooking(booking)}
                            aria-label={`Edit direct booking ${booking.reference}`}
                            title="Edit Direct booking"
                            className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] transition hover:bg-[#f0f1f5] hover:text-[#262321]"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onViewRjeyBooking(booking)}
                            aria-label={`View RJEY booking ${booking.reference}`}
                            title="View RJEY booking details (read-only)"
                            className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] transition hover:bg-[#f0f1f5] hover:text-[#262321]"
                          >
                            <Eye size={15} aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
