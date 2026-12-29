import { useMemo, useState } from 'react';
import {
  Download,
  Landmark,
  Pencil,
  Plus,
  Radio,
  Receipt,
  Search,
  Wrench,
} from 'lucide-react';
import {
  computeOwnedFinancialAnalytics,
  createDefaultAnalyticsFilter,
  getAvailableAnalyticsYears,
  matchesAnalyticsDate,
  roundMoney,
} from '../analyticsUtils';
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_CATEGORY_OPTIONS,
} from '../constants';
import type {
  AnalyticsPeriodFilter,
  Booking,
  ExpenseCategory,
  Vehicle,
  VehicleExpense,
} from '../types';
import {
  formatPHP,
  formatShortDate,
  getManilaTodayDate,
} from '../utils';
import { AnalyticsPeriodBar } from './AnalyticsPeriodBar';
import { ExpenseModal } from './ExpenseModal';
import { VehicleLoanPlanModal } from './VehicleLoanPlanModal';
import { VehicleThumb } from './VehicleThumb';

interface ExpensesViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: VehicleExpense[];
  onSaveExpense: (expense: VehicleExpense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onSaveVehicle: (vehicle: Vehicle) => void;
  onToast: (message: string) => void;
}

function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function csvCell(val: string | number | undefined): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function ExpensesView({
  vehicles,
  bookings,
  expenses,
  onSaveExpense,
  onDeleteExpense,
  onSaveVehicle,
  onToast,
}: ExpensesViewProps) {
  const todayStr = getManilaTodayDate();
  const [filter, setFilter] = useState<AnalyticsPeriodFilter>(() =>
    createDefaultAnalyticsFilter(todayStr)
  );
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [expenseModal, setExpenseModal] = useState<{
    open: boolean;
    item?: VehicleExpense;
    preselectedVehicleId?: string;
    preselectedCategory?: ExpenseCategory;
  }>({ open: false });

  const [loanModalVehicle, setLoanModalVehicle] = useState<Vehicle | null>(null);

  const ownedVehicles = useMemo(
    () =>
      vehicles
        .filter((v) => v.ownership !== 'subcon')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [vehicles]
  );

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const availableYears = useMemo(
    () => getAvailableAnalyticsYears(bookings, expenses, todayStr),
    [bookings, expenses, todayStr]
  );

  const analytics = useMemo(
    () =>
      computeOwnedFinancialAnalytics(
        vehicles,
        bookings,
        expenses,
        filter,
        todayStr
      ),
    [vehicles, bookings, expenses, filter, todayStr]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (!matchesAnalyticsDate(exp.date, filter, todayStr)) return false;
      const linkedVehicle =
        exp.vehicleId === 'fleet' ? undefined : vehicleMap.get(exp.vehicleId);
      if (linkedVehicle?.ownership === 'subcon') return false;

      if (unitFilter !== 'all' && exp.vehicleId !== unitFilter) return false;
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const unitName =
          exp.vehicleId === 'fleet'
            ? 'general fleet-wide owned'
            : `${linkedVehicle?.name || ''} ${linkedVehicle?.plate || ''}`.toLowerCase();
        const catLabel = (EXPENSE_CATEGORY_LABELS[exp.category] || '').toLowerCase();
        const hay = `${exp.title} ${exp.vendor || ''} ${exp.notes || ''} ${unitName} ${catLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    expenses,
    filter,
    todayStr,
    vehicleMap,
    unitFilter,
    categoryFilter,
    searchQuery,
  ]);

  const filteredLedgerTotal = useMemo(
    () => roundMoney(filteredExpenses.reduce((sum, e) => sum + e.amount, 0)),
    [filteredExpenses]
  );

  const maintenanceEntryCount = useMemo(
    () =>
      expenses.filter(
        (e) =>
          e.category === 'maintenance' &&
          matchesAnalyticsDate(e.date, filter, todayStr)
      ).length,
    [expenses, filter, todayStr]
  );

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Type',
      'Owned Unit',
      'Plate',
      'Category',
      'Description',
      'Shop / Bank',
      'Odometer (km)',
      'Amount (PHP)',
      'Notes',
    ];
    const rows: Array<Array<string | number | undefined>> = [];

    // Include period fixed monthly amortization & GPS rows per owned unit
    for (const row of analytics.ownedUnitRows) {
      if (row.isFleetWide) continue;
      if (row.amortization > 0) {
        rows.push([
          analytics.periodLabel,
          'Fixed Monthly Plan',
          row.name,
          row.plate,
          'Bank Amortization',
          `Bank auto-loan (${analytics.effectiveMonthsSummary})`,
          row.vehicle?.loanBank || '',
          '',
          row.amortization,
          row.vehicle?.loanDueDay
            ? `Due every ${formatOrdinalDay(row.vehicle.loanDueDay)}`
            : '',
        ]);
      }
      if (row.fixedGpsLoad > 0) {
        rows.push([
          analytics.periodLabel,
          'Fixed Monthly Plan',
          row.name,
          row.plate,
          'GPS Tracker Data Load',
          `Recurring monthly GPS data (${analytics.effectiveMonthsSummary})`,
          '',
          '',
          row.fixedGpsLoad,
          '',
        ]);
      }
    }

    for (const exp of filteredExpenses) {
      const v = exp.vehicleId === 'fleet' ? undefined : vehicleMap.get(exp.vehicleId);
      rows.push([
        exp.date,
        'Logged Expense',
        v ? v.name : 'General / Fleet-wide (Owned)',
        v?.plate || '',
        EXPENSE_CATEGORY_LABELS[exp.category] || exp.category,
        exp.title,
        exp.vendor || '',
        exp.odometerKm ?? '',
        exp.amount,
        exp.notes || '',
      ]);
    }

    const csv = [headers, ...rows]
      .map((r) => r.map(csvCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rjey-owned-expenses-${filter.period}-${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('Owned expenses CSV exported.');
  };

  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Expenses &amp; maintenance
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Track owned-unit bank amortization, maintenance, and GPS tracker data load.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:border-[#aeb4bf] hover:bg-[#f7f8fa]"
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setExpenseModal({ open: true })}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411]"
          >
            <Plus size={18} aria-hidden="true" />
            Add expense
          </button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <AnalyticsPeriodBar
        filter={filter}
        onChange={setFilter}
        availableYears={availableYears}
        periodSummary={analytics.periodLabel}
      />

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Total owned expenses</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#ffedf0] text-[#b42336]">
              <Receipt size={19} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
            {formatPHP(analytics.totalOwnedExpenses)}
          </div>
          <div className="text-xs text-[#778091]">
            {analytics.periodLabel} · Fixed + logged costs
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Bank amortization</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#fff4ec] text-[#c3430c]">
              <Landmark size={19} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
            {formatPHP(analytics.amortizationTotal)}
          </div>
          <div className="tabular-nums text-xs text-[#778091]">
            {analytics.fullMonthlyAmortization > 0
              ? `${formatPHP(analytics.fullMonthlyAmortization)}/mo · ${analytics.configuredLoanUnitCount}/${analytics.ownedUnitCount} units`
              : 'Set bank amortization plans below'}
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Maintenance &amp; repairs</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#fff4de] text-[#b97515]">
              <Wrench size={19} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
            {formatPHP(analytics.loggedMaintenanceTotal)}
          </div>
          <div className="text-xs text-[#778091]">
            {maintenanceEntryCount} maintenance log
            {maintenanceEntryCount === 1 ? '' : 's'} in period
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>GPS load &amp; other</span>
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[9px] bg-[#edf4ff] text-[#3678da]">
              <Radio size={19} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-3 mb-1.5 truncate text-[26px] font-bold tracking-[-0.03em] text-[#262321] sm:text-[30px]">
            {formatPHP(roundMoney(analytics.totalGpsLoad + analytics.loggedOtherTotal))}
          </div>
          <div className="tabular-nums text-xs text-[#778091]">
            GPS load: {formatPHP(analytics.totalGpsLoad)} · Other:{' '}
            {formatPHP(analytics.loggedOtherTotal)}
          </div>
        </div>
      </div>

      {/* Section 1: Monthly Bank Amortization & Fixed GPS Plans */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Monthly bank amortization &amp; GPS data plans
            </h2>
            <p className="mt-0.5 text-[13px] text-[#667085]">
              Fixed monthly obligations for owned units — automatically deducted from
              owned income in Overview.
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs font-medium text-[#667085]">
              Monthly fixed baseline
            </div>
            <div className="tabular-nums text-base font-bold text-[#a3370c]">
              {formatPHP(analytics.fullMonthlyFixedTotal)}
              <span className="text-xs font-medium text-[#667085]"> / mo</span>
            </div>
          </div>
        </div>

        {ownedVehicles.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-[#667085]">
            No owned vehicles in your fleet yet. Add an owned unit in Fleet to configure
            bank amortization and GPS data plans.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                  <th className="py-3 pl-5 pr-4">Owned unit</th>
                  <th className="px-4 py-3">Bank / due day</th>
                  <th className="px-4 py-3 text-right">Monthly amortization</th>
                  <th className="px-4 py-3 text-right">Monthly GPS load</th>
                  <th className="px-4 py-3 text-right">Total / month</th>
                  <th className="px-4 py-3 text-right">Period deduction</th>
                  <th className="py-3 pl-4 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f3] text-sm">
                {ownedVehicles.map((vehicle) => {
                  const row = analytics.ownedUnitRows.find((r) => r.id === vehicle.id);
                  const monthlyAmort = Number(vehicle.monthlyAmortization) || 0;
                  const monthlyGps = Number(vehicle.monthlyGpsLoad) || 0;
                  const totalMonthly = roundMoney(monthlyAmort + monthlyGps);
                  const periodFixed = row
                    ? roundMoney(row.amortization + row.fixedGpsLoad)
                    : 0;

                  return (
                    <tr key={vehicle.id} className="transition-colors hover:bg-[#fafbfc]">
                      <td className="py-3 pl-5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <VehicleThumb
                            vehicle={vehicle}
                            className="h-[36px] w-[48px]"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#262321]">
                              {vehicle.name}
                            </div>
                            <div className="font-mono-tabular text-xs text-[#667085]">
                              {vehicle.plate || 'No plate'}
                              {vehicle.loanStartMonth || vehicle.loanEndMonth
                                ? ` · ${vehicle.loanStartMonth || '…'} to ${
                                    vehicle.loanEndMonth || 'ongoing'
                                  }`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-[#455164]">
                        {vehicle.loanBank || vehicle.loanDueDay ? (
                          <div>
                            <div className="font-medium text-[#262321]">
                              {vehicle.loanBank || 'Bank loan'}
                            </div>
                            {vehicle.loanDueDay && (
                              <div className="text-xs text-[#667085]">
                                Due every {formatOrdinalDay(vehicle.loanDueDay)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#87909d]">Not configured</span>
                        )}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#262321]">
                        {monthlyAmort > 0 ? (
                          formatPHP(monthlyAmort)
                        ) : (
                          <span className="font-normal text-[#9aa4b3]">—</span>
                        )}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-[#455164]">
                        {monthlyGps > 0 ? (
                          formatPHP(monthlyGps)
                        ) : (
                          <span className="text-[#9aa4b3]">—</span>
                        )}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#a3370c]">
                        {totalMonthly > 0 ? formatPHP(totalMonthly) : '₱0.00'}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-medium text-[#344054]">
                        {formatPHP(periodFixed)}
                      </td>
                      <td className="py-3 pl-4 pr-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setLoanModalVehicle(vehicle)}
                            className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] transition hover:border-[#c3430c] hover:text-[#c3430c]"
                          >
                            <Pencil size={12} aria-hidden="true" />
                            {totalMonthly > 0 ? 'Edit plan' : 'Set loan'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpenseModal({
                                open: true,
                                preselectedVehicleId: vehicle.id,
                                preselectedCategory: 'maintenance',
                              })
                            }
                            className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#f0d0b9] bg-[#fff8f3] px-2.5 text-xs font-semibold text-[#a3370c] transition hover:bg-[#ffefe2]"
                          >
                            <Plus size={12} aria-hidden="true" />
                            Log cost
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#e9e1da] bg-[#faf7f4] text-sm font-bold text-[#262321]">
                  <td className="py-3 pl-5 pr-4" colSpan={2}>
                    Total ({ownedVehicles.length} owned unit
                    {ownedVehicles.length === 1 ? '' : 's'})
                    <span className="ml-2 text-xs font-normal text-[#667085]">
                      · {analytics.effectiveMonthsSummary}
                    </span>
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right">
                    {formatPHP(analytics.fullMonthlyAmortization)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right">
                    {formatPHP(analytics.fullMonthlyGpsLoad)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-[#a3370c]">
                    {formatPHP(analytics.fullMonthlyFixedTotal)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-[#262321]">
                    {formatPHP(
                      roundMoney(
                        analytics.amortizationTotal + analytics.fixedGpsLoadTotal
                      )
                    )}
                  </td>
                  <td className="py-3 pl-4 pr-5" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Section 2: Maintenance, GPS Top-ups & Expense Ledger */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Maintenance &amp; operating expense ledger
            </h2>
            <p className="mt-0.5 text-[13px] text-[#667085]">
              Showing {filteredExpenses.length} record
              {filteredExpenses.length === 1 ? '' : 's'} for {analytics.periodLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#87909d]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search expenses"
                placeholder="Search item, shop, notes…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-[36px] w-[195px] rounded-lg border border-[#d9dde5] bg-white pr-3 pl-8 text-xs text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>

            {/* Unit filter */}
            <select
              aria-label="Filter by owned unit"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="h-[36px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] outline-none focus:border-[#c3430c]"
            >
              <option value="all">All owned units</option>
              {ownedVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
              <option value="fleet">General / Fleet-wide</option>
            </select>

            {/* Category filter */}
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-[36px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] outline-none focus:border-[#c3430c]"
            >
              <option value="all">All categories</option>
              {EXPENSE_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="flex min-h-[210px] flex-col items-center justify-center px-5 py-10 text-center">
            <div className="mb-3 grid h-[50px] w-[50px] place-items-center rounded-[13px] bg-[#f8f5f1] text-[#9aa4b3]">
              <Wrench size={22} aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-[#262321]">
              No expenses logged for this filter
            </h3>
            <p className="mt-1 mb-4 max-w-md text-sm text-[#667085]">
              Log PMS oil changes, tires, GPS tracker SIM loads, LTO registration, or
              insurance so Overview automatically deducts them from your owned income.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setExpenseModal({
                    open: true,
                    preselectedCategory: 'maintenance',
                  })
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-4 text-xs font-semibold text-white hover:bg-[#a93411]"
              >
                <Plus size={15} aria-hidden="true" />
                Log maintenance
              </button>
              <button
                type="button"
                onClick={() =>
                  setExpenseModal({
                    open: true,
                    preselectedCategory: 'gps_load',
                  })
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-4 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
              >
                <Radio size={14} aria-hidden="true" />
                Log GPS data load
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                  <th className="py-3 pl-5 pr-4">Date</th>
                  <th className="px-4 py-3">Owned unit</th>
                  <th className="px-4 py-3">Category &amp; item</th>
                  <th className="px-4 py-3">Shop / odometer</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="py-3 pl-4 pr-5 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f3] text-sm">
                {filteredExpenses.map((exp) => {
                  const v =
                    exp.vehicleId === 'fleet'
                      ? undefined
                      : vehicleMap.get(exp.vehicleId);
                  return (
                    <tr key={exp.id} className="transition-colors hover:bg-[#fafbfc]">
                      <td className="tabular-nums whitespace-nowrap py-3.5 pl-5 pr-4 text-[13px] font-medium text-[#344054]">
                        {formatShortDate(exp.date)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#262321]">
                          {v ? v.name : 'General / Fleet-wide'}
                        </div>
                        <div className="font-mono-tabular text-xs text-[#667085]">
                          {v ? v.plate || 'Owned unit' : 'Owned fleet shared'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#262321]">{exp.title}</div>
                        <div className="mt-0.5 text-xs text-[#667085]">
                          {EXPENSE_CATEGORY_LABELS[exp.category] || exp.category}
                          {exp.notes ? ` · ${exp.notes}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-[#5c6575]">
                        <div>{exp.vendor || '—'}</div>
                        {exp.odometerKm !== undefined && (
                          <div className="tabular-nums text-xs text-[#778091]">
                            {exp.odometerKm.toLocaleString('en-PH')} km
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#b42336]">
                        −{formatPHP(exp.amount)}
                      </td>
                      <td className="py-3.5 pl-4 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => setExpenseModal({ open: true, item: exp })}
                          aria-label={`Edit ${exp.title}`}
                          className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] transition hover:bg-[#f0f1f5] hover:text-[#262321]"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#e9e1da] bg-[#faf7f4] text-sm font-bold text-[#262321]">
                  <td className="py-3 pl-5 pr-4" colSpan={4}>
                    Ledger total ({filteredExpenses.length} entr
                    {filteredExpenses.length === 1 ? 'y' : 'ies'})
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-[#b42336]">
                    −{formatPHP(filteredLedgerTotal)}
                  </td>
                  <td className="py-3 pl-4 pr-5" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Modals */}
      {expenseModal.open && (
        <ExpenseModal
          expense={expenseModal.item}
          preselectedVehicleId={expenseModal.preselectedVehicleId}
          preselectedCategory={expenseModal.preselectedCategory}
          ownedVehicles={ownedVehicles}
          onSave={(exp) => {
            setExpenseModal({ open: false });
            onSaveExpense(exp);
          }}
          onDelete={(id) => {
            setExpenseModal({ open: false });
            onDeleteExpense(id);
          }}
          onClose={() => setExpenseModal({ open: false })}
        />
      )}

      {loanModalVehicle && (
        <VehicleLoanPlanModal
          vehicle={loanModalVehicle}
          onSave={(updated) => {
            setLoanModalVehicle(null);
            onSaveVehicle(updated);
          }}
          onClose={() => setLoanModalVehicle(null)}
        />
      )}
    </div>
  );
}
