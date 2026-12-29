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
  computeSubconPartnerAnalytics,
  createDefaultAnalyticsFilter,
  getAvailableAnalyticsYears,
  matchesAnalyticsDate,
  roundMoney,
} from '../analyticsUtils';
import { EXPENSE_CATEGORY_LABELS, EXPENSE_CATEGORY_OPTIONS } from '../constants';
import type {
  AnalyticsPeriodFilter,
  Booking,
  ExpenseCategory,
  SubconExpense,
  Vehicle,
  VehicleExpense,
} from '../types';
import {
  exportToCsv,
  formatPHP,
  formatShortDate,
  getManilaTodayDate,
} from '../utils';
import { AnalyticsPeriodBar } from './AnalyticsPeriodBar';
import { ExpenseModal } from './ExpenseModal';
import { VehicleLoanPlanModal } from './VehicleLoanPlanModal';
import { VehicleThumb } from './VehicleThumb';

interface SubconExpensesViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses: SubconExpense[];
  onSaveExpense: (expense: VehicleExpense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onSaveVehicleLoan: (vehicle: Vehicle) => void;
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

export function SubconExpensesView({
  vehicles,
  bookings,
  expenses,
  onSaveExpense,
  onDeleteExpense,
  onSaveVehicleLoan,
  onToast,
}: SubconExpensesViewProps) {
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
      computeSubconPartnerAnalytics(vehicles, bookings, expenses, filter, todayStr),
    [vehicles, bookings, expenses, filter, todayStr]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses
      .filter((exp) => {
        if (!matchesAnalyticsDate(exp.date, filter, todayStr)) return false;
        if (unitFilter !== 'all' && exp.vehicleId !== unitFilter) return false;
        if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
        if (!q) return true;
        const v = vehicleMap.get(exp.vehicleId);
        return (
          exp.title.toLowerCase().includes(q) ||
          (exp.vendor?.toLowerCase().includes(q) ?? false) ||
          exp.notes.toLowerCase().includes(q) ||
          (v?.name.toLowerCase().includes(q) ?? false) ||
          (v?.plate.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      );
  }, [expenses, filter, todayStr, unitFilter, categoryFilter, searchQuery, vehicleMap]);

  const handleExport = () => {
    const rows: Array<Array<string | number>> = [
      ['Date', 'Vehicle', 'Plate', 'Category', 'Description', 'Shop / Vendor', 'Odometer (km)', 'Amount (PHP)', 'Notes'],
      ...filteredExpenses.map((e) => {
        const v = vehicleMap.get(e.vehicleId);
        return [
          e.date,
          v?.name || 'Assigned unit',
          v?.plate || '',
          EXPENSE_CATEGORY_LABELS[e.category] || e.category,
          e.title,
          e.vendor || '',
          e.odometerKm ?? '',
          e.amount,
          e.notes || '',
        ];
      }),
    ];
    exportToCsv('partner-unit-expenses.csv', rows);
    onToast(`Exported ${filteredExpenses.length} expense record(s) to CSV.`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Expenses &amp; amortization
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Private cost ledger for your assigned vehicle(s). Not shared with RJEY&apos;s fleet accounting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredExpenses.length === 0}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:bg-[#f7f8fa] disabled:opacity-50"
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              setExpenseModal({
                open: true,
                preselectedVehicleId: vehicles[0]?.id,
              })
            }
            disabled={vehicles.length === 0}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411] disabled:opacity-50"
          >
            <Plus size={18} aria-hidden="true" />
            Log expense
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <AnalyticsPeriodBar
        filter={filter}
        onChange={setFilter}
        availableYears={availableYears}
        periodSummary={analytics.periodLabel}
      />

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[13px] border border-[#f5c2c7] bg-[#fff7f8] p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Total unit expenses</span>
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] bg-[#fde4e7] text-[#b42336]">
              <Receipt size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#b42336]">
            −{formatPHP(analytics.totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            {analytics.effectiveMonthsSummary}
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Bank amortization</span>
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] bg-[#fff4ec] text-[#c3430c]">
              <Landmark size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#262321]">
            {formatPHP(analytics.amortizationTotal)}
          </div>
          <div className="tabular-nums mt-1 text-xs text-[#778091]">
            Monthly plan: {formatPHP(analytics.fullMonthlyAmortization)} / mo
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>Maintenance &amp; repair</span>
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] bg-[#edf4ff] text-[#3678da]">
              <Wrench size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#262321]">
            {formatPHP(analytics.loggedMaintenanceTotal)}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            PMS, tires, oil &amp; repairs
          </div>
        </div>

        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#5c6575]">
            <span>GPS load &amp; other</span>
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] bg-[#f3efea] text-[#5c4b40]">
              <Radio size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="tabular-nums mt-2.5 text-[26px] font-bold tracking-[-0.03em] text-[#262321]">
            {formatPHP(roundMoney(analytics.totalGpsLoad + analytics.loggedOtherTotal))}
          </div>
          <div className="tabular-nums mt-1 text-xs text-[#778091]">
            GPS {formatPHP(analytics.totalGpsLoad)} · Other{' '}
            {formatPHP(analytics.loggedOtherTotal)}
          </div>
        </div>
      </div>

      {/* Monthly Bank Amortization & GPS Plan Setup */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Monthly bank amortization &amp; GPS plan
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Set your monthly auto-loan payment and recurring GPS data load so your Overview net profit deducts them automatically.
            </p>
          </div>
          <div className="tabular-nums text-right text-xs font-semibold text-[#8c3b12]">
            Fixed total: {formatPHP(analytics.fullMonthlyFixedTotal)} / mo
          </div>
        </div>

        <div className="divide-y divide-[#edf0f3]">
          {vehicles.map((v) => {
            const amort = Number(v.monthlyAmortization) || 0;
            const gps = Number(v.monthlyGpsLoad) || 0;
            return (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <VehicleThumb vehicle={v} className="h-[40px] w-[54px]" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#262321]">
                      {v.name}
                    </div>
                    <div className="text-xs text-[#667085]">
                      <span className="font-mono-tabular">{v.plate || 'No plate'}</span>
                      {v.loanBank ? ` · ${v.loanBank}` : ''}
                      {v.loanDueDay ? ` · Due ${formatOrdinalDay(v.loanDueDay)}` : ''}
                      {v.loanStartMonth || v.loanEndMonth
                        ? ` · ${v.loanStartMonth || 'Start'} → ${v.loanEndMonth || 'Ongoing'}`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-right text-xs">
                    <div className="text-[#667085]">Bank amort.</div>
                    <div className="tabular-nums font-bold text-[#262321]">
                      {amort > 0 ? `${formatPHP(amort)}/mo` : 'Not set'}
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-[#667085]">GPS load</div>
                    <div className="tabular-nums font-semibold text-[#344054]">
                      {gps > 0 ? `${formatPHP(gps)}/mo` : '—'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoanModalVehicle(v)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:border-[#c3430c] hover:text-[#c3430c]"
                  >
                    <Pencil size={13} aria-hidden="true" />
                    {amort > 0 || gps > 0 ? 'Edit plan' : 'Set plan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Logged Expenses Ledger */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Logged expense entries
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              {analytics.periodLabel} · {filteredExpenses.length} entr
              {filteredExpenses.length === 1 ? 'y' : 'ies'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-[36px] w-full max-w-[240px] items-center gap-2 rounded-lg border border-[#d8dde5] bg-white px-2.5 text-[#8b93a1] focus-within:border-[#c3430c]">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item or shop"
                className="w-full min-w-0 bg-transparent text-xs text-[#262321] outline-none"
              />
            </div>

            {vehicles.length > 1 && (
              <select
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                aria-label="Filter expenses by vehicle"
                className="h-[36px] rounded-lg border border-[#d8dde5] bg-white px-2.5 text-xs font-semibold text-[#262321]"
              >
                <option value="all">All units</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter expenses by category"
              className="h-[36px] rounded-lg border border-[#d8dde5] bg-white px-2.5 text-xs font-semibold text-[#262321]"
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

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Date</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description &amp; vendor</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="py-3 pl-4 pr-5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {filteredExpenses.map((exp) => {
                const v = vehicleMap.get(exp.vehicleId);
                return (
                  <tr key={exp.id} className="hover:bg-[#fafbfc]">
                    <td className="tabular-nums py-3 pl-5 pr-4 text-xs font-medium text-[#344054]">
                      {formatShortDate(exp.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#262321]">
                        {v?.name || 'Assigned unit'}
                      </div>
                      <div className="font-mono-tabular text-xs text-[#667085]">
                        {v?.plate || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#5c4b40]">
                      {EXPENSE_CATEGORY_LABELS[exp.category] || exp.category}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#262321]">{exp.title}</div>
                      {(exp.vendor || exp.odometerKm !== undefined || exp.notes) && (
                        <div className="mt-0.5 text-xs text-[#667085]">
                          {[
                            exp.vendor,
                            exp.odometerKm !== undefined
                              ? `${exp.odometerKm.toLocaleString()} km`
                              : null,
                            exp.notes,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold text-[#b42336]">
                      −{formatPHP(exp.amount)}
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => setExpenseModal({ open: true, item: exp })}
                        aria-label={`Edit expense ${exp.title}`}
                        className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[#667085]">
                    No expense entries in this period. Click{' '}
                    <strong className="text-[#344054]">Log expense</strong> to add maintenance,
                    car wash, insurance, or repair costs.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {expenseModal.open && (
        <ExpenseModal
          expense={expenseModal.item}
          preselectedVehicleId={expenseModal.preselectedVehicleId}
          preselectedCategory={expenseModal.preselectedCategory}
          ownedVehicles={vehicles}
          hideFleetWideOption
          unitLabel="Assigned vehicle"
          onSave={(saved) => {
            onSaveExpense(saved);
            setExpenseModal({ open: false });
          }}
          onDelete={(id) => {
            onDeleteExpense(id);
            setExpenseModal({ open: false });
          }}
          onClose={() => setExpenseModal({ open: false })}
        />
      )}

      {loanModalVehicle && (
        <VehicleLoanPlanModal
          vehicle={loanModalVehicle}
          onSave={(updated) => {
            onSaveVehicleLoan(updated);
            setLoanModalVehicle(null);
          }}
          onClose={() => setLoanModalVehicle(null)}
        />
      )}
    </div>
  );
}
