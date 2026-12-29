import { SUBCON_COMMISSION_RATE } from './constants';
import type {
  AnalyticsPeriodFilter,
  Booking,
  BookingSource,
  ExpenseCategory,
  Vehicle,
  VehicleExpense,
} from './types';
import {
  addDaysToDateStr,
  formatShortDate,
  getManilaTodayDate,
  getNorthBicolRate,
} from './utils';

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function getBookingSource(b: Pick<Booking, 'bookingSource'>): BookingSource {
  if (b.bookingSource === 'subcon' || b.bookingSource === 'online') {
    return b.bookingSource;
  }
  return 'rjey';
}

export function isSubconDirectBooking(b: Pick<Booking, 'bookingSource'>): boolean {
  return b.bookingSource === 'subcon';
}

export function computeSubconBookingSplit(b: Pick<Booking, 'bookingSource' | 'paid' | 'total'>): {
  source: BookingSource;
  isDirect: boolean;
  commissionRate: number;
  grossCollected: number;
  rjeyCommission: number;
  partnerNet: number;
  billedTotal: number;
  balance: number;
} {
  const source = getBookingSource(b);
  const isDirect = source === 'subcon';
  const commissionRate = isDirect ? 0 : SUBCON_COMMISSION_RATE;
  const grossCollected = roundMoney(Number(b.paid) || 0);
  const rjeyCommission = isDirect ? 0 : roundMoney(grossCollected * SUBCON_COMMISSION_RATE);
  const partnerNet = roundMoney(grossCollected - rjeyCommission);
  const billedTotal = roundMoney(Number(b.total) || 0);
  const balance = roundMoney(Math.max(0, billedTotal - grossCollected));
  return {
    source,
    isDirect,
    commissionRate,
    grossCollected,
    rjeyCommission,
    partnerNet,
    billedTotal,
    balance,
  };
}

export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function parseYearMonth(ym: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function formatMonthLabel(ym: string, short = false): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym;
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, 15));
  return new Intl.DateTimeFormat('en-US', {
    month: short ? 'short' : 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function formatShortMonthOnly(ym: string): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym;
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, 15));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(d);
}

export function getWeekRange(todayStr: string): { start: string; end: string } {
  const d = new Date(`${todayStr}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0, Sunday = 6
  const start = addDaysToDateStr(todayStr, -dow);
  const end = addDaysToDateStr(start, 6);
  return { start, end };
}

export function getMonthDateBounds(ym: string): { start: string; end: string } {
  const parsed = parseYearMonth(ym);
  if (!parsed) {
    return { start: `${ym}-01`, end: `${ym}-31` };
  }
  const lastDay = String(getDaysInMonth(parsed.year, parsed.month)).padStart(2, '0');
  return {
    start: `${ym}-01`,
    end: `${ym}-${lastDay}`,
  };
}

export function createDefaultAnalyticsFilter(
  todayStr = getManilaTodayDate()
): AnalyticsPeriodFilter {
  const ym = todayStr.slice(0, 7);
  const bounds = getMonthDateBounds(ym);
  return {
    period: 'month',
    month: ym,
    year: todayStr.slice(0, 4),
    customDate: todayStr,
    rangeFrom: bounds.start,
    rangeTo: bounds.end,
  };
}

export function normalizeDateRange(
  fromStr: string,
  toStr: string,
  fallbackDay: string
): { from: string; to: string } {
  const a = /^\d{4}-\d{2}-\d{2}$/.test(fromStr) ? fromStr : fallbackDay;
  const b = /^\d{4}-\d{2}-\d{2}$/.test(toStr) ? toStr : a;
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

export function matchesAnalyticsDate(
  dateStr: string,
  filter: AnalyticsPeriodFilter,
  todayStr = getManilaTodayDate()
): boolean {
  if (!dateStr || dateStr.length < 10) return false;
  const day = dateStr.slice(0, 10);

  switch (filter.period) {
    case 'all':
      return true;
    case 'today':
      return day === todayStr;
    case 'week': {
      const { start, end } = getWeekRange(todayStr);
      return day >= start && day <= end;
    }
    case 'month':
      return day.slice(0, 7) === filter.month;
    case 'year':
      return day.slice(0, 4) === filter.year;
    case 'date':
      return day === filter.customDate;
    case 'range': {
      const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
      return day >= from && day <= to;
    }
  }
}

export function describeAnalyticsPeriod(
  filter: AnalyticsPeriodFilter,
  todayStr = getManilaTodayDate()
): string {
  switch (filter.period) {
    case 'today':
      return `Today (${formatShortDate(todayStr)})`;
    case 'week': {
      const { start, end } = getWeekRange(todayStr);
      return `This Week (${formatShortDate(start)} – ${formatShortDate(end)})`;
    }
    case 'month':
      return formatMonthLabel(filter.month);
    case 'year':
      return `Year ${filter.year}`;
    case 'date':
      return formatShortDate(filter.customDate || todayStr);
    case 'range': {
      const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
      return `${formatShortDate(from)} – ${formatShortDate(to)}`;
    }
    case 'all':
      return 'All Time';
  }
}

export function getAvailableAnalyticsMonths(
  bookings: Booking[],
  expenses: VehicleExpense[],
  todayStr = getManilaTodayDate()
): string[] {
  const set = new Set<string>([todayStr.slice(0, 7)]);
  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    if (b.start && b.start.length >= 7) set.add(b.start.slice(0, 7));
  }
  for (const e of expenses) {
    if (e.date && e.date.length >= 7) set.add(e.date.slice(0, 7));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function getAvailableAnalyticsYears(
  bookings: Booking[],
  expenses: VehicleExpense[],
  todayStr = getManilaTodayDate()
): string[] {
  const set = new Set<string>([todayStr.slice(0, 4)]);
  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    if (b.start && b.start.length >= 4) set.add(b.start.slice(0, 4));
  }
  for (const e of expenses) {
    if (e.date && e.date.length >= 4) set.add(e.date.slice(0, 4));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

function enumerateMonths(startYm: string, endYm: string): string[] {
  const s = parseYearMonth(startYm);
  const e = parseYearMonth(endYm);
  if (!s || !e) return [];
  if (startYm > endYm) return [];
  const out: string[] = [];
  let y = s.year;
  let m = s.month;
  let guard = 0;
  while (guard < 240) {
    const ym = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    out.push(ym);
    if (ym === endYm) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return out;
}

function daysBetweenInclusive(fromStr: string, toStr: string): number {
  const a = new Date(`${fromStr}T12:00:00Z`).getTime();
  const b = new Date(`${toStr}T12:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86_400_000) + 1;
}

export function isMonthActiveForVehicle(ym: string, vehicle: Vehicle): boolean {
  if (vehicle.loanStartMonth && ym < vehicle.loanStartMonth) return false;
  if (vehicle.loanEndMonth && ym > vehicle.loanEndMonth) return false;
  return true;
}

function computeOverlapMonthsForRange(
  fromStr: string,
  toStr: string,
  vehicle: Vehicle
): { months: number; isProrated: boolean } {
  const startYm = fromStr.slice(0, 7);
  const endYm = toStr.slice(0, 7);
  const monthsList = enumerateMonths(startYm, endYm);
  let total = 0;
  let anyPartial = false;

  for (const ym of monthsList) {
    if (!isMonthActiveForVehicle(ym, vehicle)) continue;
    const parsed = parseYearMonth(ym);
    if (!parsed) continue;
    const dim = getDaysInMonth(parsed.year, parsed.month);
    const bounds = getMonthDateBounds(ym);
    const overlapStart = fromStr > bounds.start ? fromStr : bounds.start;
    const overlapEnd = toStr < bounds.end ? toStr : bounds.end;
    const overlapDays = daysBetweenInclusive(overlapStart, overlapEnd);
    if (overlapDays <= 0) continue;
    if (overlapDays === dim) {
      total += 1;
    } else {
      total += overlapDays / dim;
      anyPartial = true;
    }
  }

  return { months: total, isProrated: anyPartial };
}

interface DataSpanContext {
  todayStr: string;
  earliestDataYm: string;
  latestDataYm: string;
  earliestYmByYear: Map<string, string>;
}

function buildDataSpanContext(
  bookings: Booking[],
  expenses: VehicleExpense[],
  todayStr: string
): DataSpanContext {
  const todayYm = todayStr.slice(0, 7);
  let earliestDataYm = '';
  let latestDataYm = '';
  const earliestYmByYear = new Map<string, string>();

  const consider = (ym: string) => {
    if (!/^\d{4}-\d{2}$/.test(ym)) return;
    if (!earliestDataYm || ym < earliestDataYm) earliestDataYm = ym;
    if (!latestDataYm || ym > latestDataYm) latestDataYm = ym;
    const yr = ym.slice(0, 4);
    const prev = earliestYmByYear.get(yr);
    if (!prev || ym < prev) earliestYmByYear.set(yr, ym);
  };

  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    if (b.start && b.start.length >= 7) consider(b.start.slice(0, 7));
  }
  for (const e of expenses) {
    if (e.date && e.date.length >= 7) consider(e.date.slice(0, 7));
  }

  if (!earliestDataYm) earliestDataYm = todayYm;
  if (!latestDataYm || latestDataYm < todayYm) latestDataYm = todayYm;

  return { todayStr, earliestDataYm, latestDataYm, earliestYmByYear };
}

export function computeVehicleFixedMonths(
  vehicle: Vehicle,
  filter: AnalyticsPeriodFilter,
  context: DataSpanContext
): { months: number; isProrated: boolean } {
  const todayYm = context.todayStr.slice(0, 7);
  const currentYear = context.todayStr.slice(0, 4);

  switch (filter.period) {
    case 'month':
      return isMonthActiveForVehicle(filter.month, vehicle)
        ? { months: 1, isProrated: false }
        : { months: 0, isProrated: false };

    case 'today':
    case 'date': {
      const targetDay = filter.period === 'today' ? context.todayStr : filter.customDate || context.todayStr;
      const ym = targetDay.slice(0, 7);
      const parsed = parseYearMonth(ym);
      if (!parsed || !isMonthActiveForVehicle(ym, vehicle)) {
        return { months: 0, isProrated: true };
      }
      const dim = getDaysInMonth(parsed.year, parsed.month);
      return { months: 1 / dim, isProrated: true };
    }

    case 'week': {
      const { start, end } = getWeekRange(context.todayStr);
      const res = computeOverlapMonthsForRange(start, end, vehicle);
      return { months: res.months, isProrated: true };
    }

    case 'range': {
      const { from, to } = normalizeDateRange(
        filter.rangeFrom,
        filter.rangeTo,
        context.todayStr
      );
      return computeOverlapMonthsForRange(from, to, vehicle);
    }

    case 'year': {
      const yr = filter.year || currentYear;
      const yearStart = `${yr}-01`;
      const endCap = yr === currentYear ? todayYm : `${yr}-12`;

      let startYm: string;
      if (vehicle.loanStartMonth) {
        startYm = vehicle.loanStartMonth > yearStart ? vehicle.loanStartMonth : yearStart;
      } else {
        const dataFirstInYear = context.earliestYmByYear.get(yr);
        startYm = dataFirstInYear || (yr === currentYear ? todayYm : yearStart);
      }
      if (startYm > endCap) {
        return { months: 0, isProrated: false };
      }

      const activeMonths = enumerateMonths(startYm, endCap).filter((ym) =>
        isMonthActiveForVehicle(ym, vehicle)
      );
      return { months: activeMonths.length, isProrated: false };
    }

    case 'all': {
      const startYm =
        vehicle.loanStartMonth && vehicle.loanStartMonth < context.earliestDataYm
          ? vehicle.loanStartMonth
          : context.earliestDataYm;
      const endYm =
        vehicle.loanEndMonth && vehicle.loanEndMonth < context.latestDataYm
          ? vehicle.loanEndMonth
          : context.latestDataYm;
      if (startYm > endYm) {
        return { months: 0, isProrated: false };
      }
      const activeMonths = enumerateMonths(startYm, endYm).filter((ym) =>
        isMonthActiveForVehicle(ym, vehicle)
      );
      return { months: activeMonths.length, isProrated: false };
    }
  }
}

export interface OwnedUnitPnLRow {
  id: string;
  isFleetWide?: boolean;
  vehicle?: Vehicle;
  name: string;
  plate: string;
  bookingCount: number;
  collected: number;
  amortization: number;
  fixedGpsLoad: number;
  maintenance: number;
  loggedGpsLoad: number;
  gpsLoadTotal: number;
  otherExpenses: number;
  totalExpenses: number;
  netIncome: number;
  activeMonths: number;
}

export interface SubconSummaryRow {
  vehicle: Vehicle;
  dailyRate: number;
  dailyCommission: number;
  northBicolCommission: number;
  bookingCount: number;
  directBookingCount: number;
  gross: number;
  commission: number;
  net: number;
}

export interface AnalyticsChartPoint {
  key: string;
  label: string;
  shortLabel: string;
  income: number;
  expenses: number;
  loggedExpenses: number;
  fixedExpenses: number;
  net: number;
}

export interface OwnedFinancialAnalytics {
  periodLabel: string;
  // Owned income
  ownedCollected: number;
  ownedBilled: number;
  ownedOutstanding: number;
  ownedUnpaidCount: number;
  ownedBookingCount: number;
  // All-fleet receivables in period
  allCollected: number;
  allOutstanding: number;
  allUnpaidCount: number;
  // Owned expenses
  amortizationTotal: number;
  fixedGpsLoadTotal: number;
  loggedMaintenanceTotal: number;
  loggedGpsLoadTotal: number;
  loggedOtherTotal: number;
  loggedExpensesTotal: number;
  totalGpsLoad: number;
  totalOwnedExpenses: number;
  ownedNetIncome: number;
  // Monthly baseline reference
  fullMonthlyAmortization: number;
  fullMonthlyGpsLoad: number;
  fullMonthlyFixedTotal: number;
  configuredLoanUnitCount: number;
  ownedUnitCount: number;
  isProrated: boolean;
  effectiveMonthsSummary: string;
  // Category totals (logged + fixed)
  expenseByCategory: Record<ExpenseCategory | 'amortization', number>;
  // Per-unit Owned P&L
  ownedUnitRows: OwnedUnitPnLRow[];
  // Subcon (filtered by same period — 8% RJEY/Online only; Partner Direct tracked at 0%)
  subconGross: number;
  subconCommission: number;
  subconNet: number;
  subconBookingCount: number;
  subconDirectBookingCount: number;
  subconRows: SubconSummaryRow[];
  totalSubconDailyCommission: number;
  totalOwnerEarningsBeforeExpenses: number;
  // Chart
  chartMode: 'timeline' | 'breakdown';
  chartTitle: string;
  chartSubtitle: string;
  chartSeries: AnalyticsChartPoint[];
}

export function computeOwnedFinancialAnalytics(
  vehicles: Vehicle[],
  bookings: Booking[],
  expenses: VehicleExpense[],
  filter: AnalyticsPeriodFilter,
  todayStr = getManilaTodayDate()
): OwnedFinancialAnalytics {
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const ownedVehicles = vehicles.filter((v) => v.ownership !== 'subcon');
  const context = buildDataSpanContext(bookings, expenses, todayStr);

  const periodBookings = bookings.filter(
    (b) => b.status !== 'Cancelled' && matchesAnalyticsDate(b.start, filter, todayStr)
  );
  const periodExpenses = expenses.filter((e) =>
    matchesAnalyticsDate(e.date, filter, todayStr)
  );

  let ownedCollected = 0;
  let ownedBilled = 0;
  let ownedOutstanding = 0;
  let ownedUnpaidCount = 0;
  let ownedBookingCount = 0;

  let allCollected = 0;
  let allOutstanding = 0;
  let allUnpaidCount = 0;

  let subconGross = 0;
  let subconCommission = 0;
  let subconNet = 0;
  let subconBookingCount = 0;
  let subconDirectBookingCount = 0;

  const ownedRowMap = new Map<string, OwnedUnitPnLRow>();
  let fullMonthlyAmortization = 0;
  let fullMonthlyGpsLoad = 0;
  let configuredLoanUnitCount = 0;
  let anyProrated = false;
  const activeMonthCounts: number[] = [];

  for (const v of ownedVehicles) {
    const monthlyAmort = Number(v.monthlyAmortization) || 0;
    const monthlyGps = Number(v.monthlyGpsLoad) || 0;
    if (monthlyAmort > 0) configuredLoanUnitCount += 1;
    fullMonthlyAmortization = roundMoney(fullMonthlyAmortization + monthlyAmort);
    fullMonthlyGpsLoad = roundMoney(fullMonthlyGpsLoad + monthlyGps);

    const { months, isProrated } = computeVehicleFixedMonths(v, filter, context);
    if (isProrated) anyProrated = true;
    if (monthlyAmort > 0 || monthlyGps > 0) {
      activeMonthCounts.push(months);
    }

    const amortization = roundMoney(monthlyAmort * months);
    const fixedGpsLoad = roundMoney(monthlyGps * months);

    ownedRowMap.set(v.id, {
      id: v.id,
      vehicle: v,
      name: v.name,
      plate: v.plate || 'No plate',
      bookingCount: 0,
      collected: 0,
      amortization,
      fixedGpsLoad,
      maintenance: 0,
      loggedGpsLoad: 0,
      gpsLoadTotal: fixedGpsLoad,
      otherExpenses: 0,
      totalExpenses: roundMoney(amortization + fixedGpsLoad),
      netIncome: roundMoney(-(amortization + fixedGpsLoad)),
      activeMonths: months,
    });
  }

  const subconByVehicle = new Map<string, SubconSummaryRow>();
  for (const v of vehicles) {
    if (v.ownership === 'subcon') {
      subconByVehicle.set(v.id, {
        vehicle: v,
        dailyRate: v.rate,
        dailyCommission: roundMoney(v.rate * SUBCON_COMMISSION_RATE),
        northBicolCommission: roundMoney(
          getNorthBicolRate(v) * SUBCON_COMMISSION_RATE
        ),
        bookingCount: 0,
        directBookingCount: 0,
        gross: 0,
        commission: 0,
        net: 0,
      });
    }
  }

  for (const b of periodBookings) {
    const v = vehicleMap.get(b.vehicleId);
    const balance = Math.max(0, b.total - b.paid);

    if (v?.ownership === 'subcon') {
      if (isSubconDirectBooking(b)) {
        // Partner Direct booking: 0% RJEY commission and excluded from RJEY receivables
        subconDirectBookingCount += 1;
        const entry = subconByVehicle.get(v.id);
        if (entry) {
          entry.directBookingCount += 1;
        }
        continue;
      }

      allCollected = roundMoney(allCollected + b.paid);
      allOutstanding = roundMoney(allOutstanding + balance);
      if (balance > 0) allUnpaidCount += 1;

      const comm = roundMoney(b.paid * SUBCON_COMMISSION_RATE);
      const net = roundMoney(b.paid - comm);
      subconGross = roundMoney(subconGross + b.paid);
      subconCommission = roundMoney(subconCommission + comm);
      subconNet = roundMoney(subconNet + net);
      subconBookingCount += 1;

      const entry = subconByVehicle.get(v.id);
      if (entry) {
        entry.bookingCount += 1;
        entry.gross = roundMoney(entry.gross + b.paid);
        entry.commission = roundMoney(entry.commission + comm);
        entry.net = roundMoney(entry.net + net);
      }
    } else {
      allCollected = roundMoney(allCollected + b.paid);
      allOutstanding = roundMoney(allOutstanding + balance);
      if (balance > 0) allUnpaidCount += 1;

      ownedCollected = roundMoney(ownedCollected + b.paid);
      ownedBilled = roundMoney(ownedBilled + b.total);
      ownedOutstanding = roundMoney(ownedOutstanding + balance);
      if (balance > 0) ownedUnpaidCount += 1;
      ownedBookingCount += 1;

      const row = ownedRowMap.get(b.vehicleId);
      if (row) {
        row.bookingCount += 1;
        row.collected = roundMoney(row.collected + b.paid);
      }
    }
  }

  const expenseByCategory: Record<ExpenseCategory | 'amortization', number> = {
    amortization: 0,
    maintenance: 0,
    gps_load: 0,
    car_wash: 0,
    registration_insurance: 0,
    fuel_toll: 0,
    other: 0,
  };

  let fleetWideRow: OwnedUnitPnLRow | null = null;
  let loggedMaintenanceTotal = 0;
  let loggedGpsLoadTotal = 0;
  let loggedOtherTotal = 0;

  for (const exp of periodExpenses) {
    const amount = roundMoney(Number(exp.amount) || 0);
    if (amount <= 0) continue;

    // Ignore expenses accidentally linked to a subcon unit when computing Owned P&L
    const linkedVehicle = exp.vehicleId === 'fleet' ? undefined : vehicleMap.get(exp.vehicleId);
    if (linkedVehicle?.ownership === 'subcon') continue;

    expenseByCategory[exp.category] = roundMoney(expenseByCategory[exp.category] + amount);

    if (exp.category === 'maintenance') {
      loggedMaintenanceTotal = roundMoney(loggedMaintenanceTotal + amount);
    } else if (exp.category === 'gps_load') {
      loggedGpsLoadTotal = roundMoney(loggedGpsLoadTotal + amount);
    } else {
      loggedOtherTotal = roundMoney(loggedOtherTotal + amount);
    }

    let row = exp.vehicleId === 'fleet' ? fleetWideRow : ownedRowMap.get(exp.vehicleId) || null;
    if (!row) {
      if (!fleetWideRow) {
        fleetWideRow = {
          id: 'fleet',
          isFleetWide: true,
          name: 'General / Fleet-wide (Owned)',
          plate: 'Shared expenses',
          bookingCount: 0,
          collected: 0,
          amortization: 0,
          fixedGpsLoad: 0,
          maintenance: 0,
          loggedGpsLoad: 0,
          gpsLoadTotal: 0,
          otherExpenses: 0,
          totalExpenses: 0,
          netIncome: 0,
          activeMonths: 0,
        };
      }
      row = fleetWideRow;
    }

    if (exp.category === 'maintenance') {
      row.maintenance = roundMoney(row.maintenance + amount);
    } else if (exp.category === 'gps_load') {
      row.loggedGpsLoad = roundMoney(row.loggedGpsLoad + amount);
    } else {
      row.otherExpenses = roundMoney(row.otherExpenses + amount);
    }
  }

  let amortizationTotal = 0;
  let fixedGpsLoadTotal = 0;
  const ownedUnitRows: OwnedUnitPnLRow[] = [];

  for (const row of ownedRowMap.values()) {
    row.gpsLoadTotal = roundMoney(row.fixedGpsLoad + row.loggedGpsLoad);
    row.totalExpenses = roundMoney(
      row.amortization + row.maintenance + row.gpsLoadTotal + row.otherExpenses
    );
    row.netIncome = roundMoney(row.collected - row.totalExpenses);
    amortizationTotal = roundMoney(amortizationTotal + row.amortization);
    fixedGpsLoadTotal = roundMoney(fixedGpsLoadTotal + row.fixedGpsLoad);
    ownedUnitRows.push(row);
  }

  if (fleetWideRow) {
    fleetWideRow.gpsLoadTotal = roundMoney(
      fleetWideRow.fixedGpsLoad + fleetWideRow.loggedGpsLoad
    );
    fleetWideRow.totalExpenses = roundMoney(
      fleetWideRow.maintenance + fleetWideRow.gpsLoadTotal + fleetWideRow.otherExpenses
    );
    fleetWideRow.netIncome = roundMoney(-fleetWideRow.totalExpenses);
    ownedUnitRows.push(fleetWideRow);
  }

  expenseByCategory.amortization = amortizationTotal;
  expenseByCategory.gps_load = roundMoney(fixedGpsLoadTotal + loggedGpsLoadTotal);

  const loggedExpensesTotal = roundMoney(
    loggedMaintenanceTotal + loggedGpsLoadTotal + loggedOtherTotal
  );
  const totalGpsLoad = roundMoney(fixedGpsLoadTotal + loggedGpsLoadTotal);
  const totalOwnedExpenses = roundMoney(
    amortizationTotal + fixedGpsLoadTotal + loggedExpensesTotal
  );
  const ownedNetIncome = roundMoney(ownedCollected - totalOwnedExpenses);
  const fullMonthlyFixedTotal = roundMoney(fullMonthlyAmortization + fullMonthlyGpsLoad);

  let effectiveMonthsSummary = 'No monthly plans set';
  if (fullMonthlyFixedTotal > 0) {
    const sampleMonths =
      activeMonthCounts.length > 0 ? Math.max(...activeMonthCounts) : 0;
    if (filter.period === 'today' || filter.period === 'date') {
      effectiveMonthsSummary = `Daily prorated share of monthly plans`;
    } else if (filter.period === 'week') {
      effectiveMonthsSummary = `7-day prorated share of monthly plans`;
    } else if (filter.period === 'month') {
      effectiveMonthsSummary = sampleMonths > 0 ? '1 month fixed deduction' : 'Outside loan term';
    } else if (filter.period === 'range') {
      effectiveMonthsSummary = anyProrated
        ? `Prorated (${sampleMonths.toFixed(2)} mo)`
        : `${Math.round(sampleMonths)} month${Math.round(sampleMonths) === 1 ? '' : 's'} fixed`;
    } else {
      const whole = Math.round(sampleMonths);
      effectiveMonthsSummary = `${whole} active month${whole === 1 ? '' : 's'} deducted`;
    }
  }

  const subconRows = Array.from(subconByVehicle.values());
  const totalSubconDailyCommission = roundMoney(
    subconRows.reduce((sum, r) => sum + r.dailyCommission, 0)
  );
  const totalOwnerEarningsBeforeExpenses = roundMoney(
    ownedCollected + subconCommission
  );

  // Build chart series
  const chart = buildChartSeries({
    filter,
    todayStr,
    context,
    ownedVehicles,
    periodBookings,
    periodExpenses,
    vehicleMap,
    ownedCollected,
    amortizationTotal,
    loggedMaintenanceTotal,
    totalGpsLoad,
    loggedOtherTotal,
  });

  return {
    periodLabel: describeAnalyticsPeriod(filter, todayStr),
    ownedCollected,
    ownedBilled,
    ownedOutstanding,
    ownedUnpaidCount,
    ownedBookingCount,
    allCollected,
    allOutstanding,
    allUnpaidCount,
    amortizationTotal,
    fixedGpsLoadTotal,
    loggedMaintenanceTotal,
    loggedGpsLoadTotal,
    loggedOtherTotal,
    loggedExpensesTotal,
    totalGpsLoad,
    totalOwnedExpenses,
    ownedNetIncome,
    fullMonthlyAmortization,
    fullMonthlyGpsLoad,
    fullMonthlyFixedTotal,
    configuredLoanUnitCount,
    ownedUnitCount: ownedVehicles.length,
    isProrated: anyProrated,
    effectiveMonthsSummary,
    expenseByCategory,
    ownedUnitRows,
    subconGross,
    subconCommission,
    subconNet,
    subconBookingCount,
    subconDirectBookingCount,
    subconRows,
    totalSubconDailyCommission,
    totalOwnerEarningsBeforeExpenses,
    ...chart,
  };
}

function buildChartSeries(params: {
  filter: AnalyticsPeriodFilter;
  todayStr: string;
  context: DataSpanContext;
  ownedVehicles: Vehicle[];
  periodBookings: Booking[];
  periodExpenses: VehicleExpense[];
  vehicleMap: Map<string, Vehicle>;
  ownedCollected: number;
  amortizationTotal: number;
  loggedMaintenanceTotal: number;
  totalGpsLoad: number;
  loggedOtherTotal: number;
}): {
  chartMode: 'timeline' | 'breakdown';
  chartTitle: string;
  chartSubtitle: string;
  chartSeries: AnalyticsChartPoint[];
} {
  const {
    filter,
    todayStr,
    context,
    ownedVehicles,
    periodBookings,
    periodExpenses,
    vehicleMap,
  } = params;

  const isOwnedBooking = (b: Booking) =>
    vehicleMap.get(b.vehicleId)?.ownership !== 'subcon';
  const isOwnedExpense = (e: VehicleExpense) =>
    e.vehicleId === 'fleet' || vehicleMap.get(e.vehicleId)?.ownership !== 'subcon';

  const fixedForMonth = (ym: string) => {
    let total = 0;
    for (const v of ownedVehicles) {
      if (!isMonthActiveForVehicle(ym, v)) continue;
      total += (Number(v.monthlyAmortization) || 0) + (Number(v.monthlyGpsLoad) || 0);
    }
    return roundMoney(total);
  };

  const fixedForDay = (dayStr: string) => {
    const ym = dayStr.slice(0, 7);
    const parsed = parseYearMonth(ym);
    if (!parsed) return 0;
    const dim = getDaysInMonth(parsed.year, parsed.month);
    return roundMoney(fixedForMonth(ym) / dim);
  };

  // Single day: show clean category breakdown bars
  if (filter.period === 'today' || filter.period === 'date') {
    const dayLabel = formatShortDate(
      filter.period === 'today' ? todayStr : filter.customDate || todayStr
    );
    return {
      chartMode: 'breakdown',
      chartTitle: 'Daily income vs. expense breakdown',
      chartSubtitle: `${dayLabel} · Includes prorated daily share of monthly bank amortization & GPS load`,
      chartSeries: [
        {
          key: 'income',
          label: 'Owned Income',
          shortLabel: 'Income',
          income: params.ownedCollected,
          expenses: 0,
          loggedExpenses: 0,
          fixedExpenses: 0,
          net: params.ownedCollected,
        },
        {
          key: 'amortization',
          label: 'Bank Amortization',
          shortLabel: 'Amortization',
          income: 0,
          expenses: params.amortizationTotal,
          loggedExpenses: 0,
          fixedExpenses: params.amortizationTotal,
          net: -params.amortizationTotal,
        },
        {
          key: 'maintenance',
          label: 'Maintenance & Repair',
          shortLabel: 'Maintenance',
          income: 0,
          expenses: params.loggedMaintenanceTotal,
          loggedExpenses: params.loggedMaintenanceTotal,
          fixedExpenses: 0,
          net: -params.loggedMaintenanceTotal,
        },
        {
          key: 'gps',
          label: 'GPS Data Load',
          shortLabel: 'GPS Load',
          income: 0,
          expenses: params.totalGpsLoad,
          loggedExpenses: 0,
          fixedExpenses: params.totalGpsLoad,
          net: -params.totalGpsLoad,
        },
        {
          key: 'other',
          label: 'Other Owned Costs',
          shortLabel: 'Other',
          income: 0,
          expenses: params.loggedOtherTotal,
          loggedExpenses: params.loggedOtherTotal,
          fixedExpenses: 0,
          net: -params.loggedOtherTotal,
        },
      ],
    };
  }

  // Daily timeline for week, month, or short custom range (<= 45 days)
  let dailyStart: string | null = null;
  let dailyEnd: string | null = null;
  if (filter.period === 'week') {
    const w = getWeekRange(todayStr);
    dailyStart = w.start;
    dailyEnd = w.end;
  } else if (filter.period === 'month') {
    const b = getMonthDateBounds(filter.month);
    dailyStart = b.start;
    dailyEnd = b.end;
  } else if (filter.period === 'range') {
    const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
    if (daysBetweenInclusive(from, to) <= 45) {
      dailyStart = from;
      dailyEnd = to;
    }
  }

  if (dailyStart && dailyEnd) {
    const totalDays = daysBetweenInclusive(dailyStart, dailyEnd);
    const incomeByDay = new Map<string, number>();
    const loggedByDay = new Map<string, number>();

    for (const b of periodBookings) {
      if (!isOwnedBooking(b)) continue;
      const d = b.start.slice(0, 10);
      incomeByDay.set(d, roundMoney((incomeByDay.get(d) || 0) + b.paid));
    }
    for (const e of periodExpenses) {
      if (!isOwnedExpense(e)) continue;
      const d = e.date.slice(0, 10);
      loggedByDay.set(d, roundMoney((loggedByDay.get(d) || 0) + e.amount));
    }

    const series: AnalyticsChartPoint[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      const iso = addDaysToDateStr(dailyStart, i);
      const d = new Date(`${iso}T12:00:00Z`);
      const dayNum = d.getUTCDate();
      const shortLabel =
        totalDays <= 7
          ? new Intl.DateTimeFormat('en-US', {
              weekday: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            }).format(d)
          : String(dayNum);

      const income = incomeByDay.get(iso) || 0;
      const logged = loggedByDay.get(iso) || 0;
      const fixed = fixedForDay(iso);
      const expensesTotal = roundMoney(logged + fixed);
      series.push({
        key: iso,
        label: formatShortDate(iso),
        shortLabel,
        income,
        expenses: expensesTotal,
        loggedExpenses: logged,
        fixedExpenses: fixed,
        net: roundMoney(income - expensesTotal),
      });
    }

    return {
      chartMode: 'timeline',
      chartTitle: 'Daily owned income vs. expenses',
      chartSubtitle: `${describeAnalyticsPeriod(filter, todayStr)} · Daily rental collections vs. logged costs & daily fixed amortization share`,
      chartSeries: series,
    };
  }

  // Monthly timeline for year, all time, or long custom range (> 45 days)
  let months: string[] = [];
  if (filter.period === 'year') {
    months = enumerateMonths(`${filter.year}-01`, `${filter.year}-12`);
  } else if (filter.period === 'range') {
    const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
    months = enumerateMonths(from.slice(0, 7), to.slice(0, 7));
  } else {
    // all time
    const allMonths = enumerateMonths(context.earliestDataYm, context.latestDataYm);
    months = allMonths.length > 18 ? allMonths.slice(allMonths.length - 18) : allMonths;
  }

  const incomeByMonth = new Map<string, number>();
  const loggedByMonth = new Map<string, number>();

  for (const b of periodBookings) {
    if (!isOwnedBooking(b)) continue;
    const ym = b.start.slice(0, 7);
    incomeByMonth.set(ym, roundMoney((incomeByMonth.get(ym) || 0) + b.paid));
  }
  for (const e of periodExpenses) {
    if (!isOwnedExpense(e)) continue;
    const ym = e.date.slice(0, 7);
    loggedByMonth.set(ym, roundMoney((loggedByMonth.get(ym) || 0) + e.amount));
  }

  const todayYm = todayStr.slice(0, 7);
  const currentYear = todayStr.slice(0, 4);

  const series: AnalyticsChartPoint[] = months.map((ym) => {
    const income = incomeByMonth.get(ym) || 0;
    const logged = loggedByMonth.get(ym) || 0;

    let fixed = 0;
    if (filter.period === 'year') {
      const endCap = filter.year === currentYear ? todayYm : `${filter.year}-12`;
      const dataFirstInYear = context.earliestYmByYear.get(filter.year) || todayYm;
      for (const v of ownedVehicles) {
        const startBound = v.loanStartMonth
          ? v.loanStartMonth > `${filter.year}-01`
            ? v.loanStartMonth
            : `${filter.year}-01`
          : dataFirstInYear;
        if (ym >= startBound && ym <= endCap && isMonthActiveForVehicle(ym, v)) {
          fixed += (Number(v.monthlyAmortization) || 0) + (Number(v.monthlyGpsLoad) || 0);
        }
      }
      fixed = roundMoney(fixed);
    } else if (filter.period === 'range') {
      const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
      const bounds = getMonthDateBounds(ym);
      const overlapStart = from > bounds.start ? from : bounds.start;
      const overlapEnd = to < bounds.end ? to : bounds.end;
      const parsed = parseYearMonth(ym);
      const dim = parsed ? getDaysInMonth(parsed.year, parsed.month) : 30;
      const ratio = daysBetweenInclusive(overlapStart, overlapEnd) / dim;
      fixed = roundMoney(fixedForMonth(ym) * ratio);
    } else {
      fixed = fixedForMonth(ym);
    }

    const expensesTotal = roundMoney(logged + fixed);
    return {
      key: ym,
      label: formatMonthLabel(ym),
      shortLabel:
        filter.period === 'year'
          ? formatShortMonthOnly(ym)
          : `${formatShortMonthOnly(ym)} '${ym.slice(2, 4)}`,
      income,
      expenses: expensesTotal,
      loggedExpenses: logged,
      fixedExpenses: fixed,
      net: roundMoney(income - expensesTotal),
    };
  });

  return {
    chartMode: 'timeline',
    chartTitle: 'Monthly owned income vs. expenses',
    chartSubtitle: `${describeAnalyticsPeriod(filter, todayStr)} · Monthly rental collections vs. bank amortization, maintenance & GPS load`,
    chartSeries: series,
  };
}

export interface SubconPartnerUnitPnLRow {
  id: string;
  vehicle: Vehicle;
  name: string;
  plate: string;
  directCount: number;
  directGross: number;
  rjeyCount: number;
  rjeyGross: number;
  rjeyCommission: number;
  rjeyNet: number;
  netEarnings: number;
  balanceDue: number;
  amortization: number;
  fixedGpsLoad: number;
  maintenance: number;
  loggedGpsLoad: number;
  gpsLoadTotal: number;
  otherExpenses: number;
  totalExpenses: number;
  netProfit: number;
  activeMonths: number;
}

export interface SubconPartnerAnalytics {
  periodLabel: string;
  // Partner Direct (0% commission)
  directBookingCount: number;
  directGross: number;
  directBilled: number;
  directBalance: number;
  // RJEY & Online Website (8% commission)
  rjeyBookingCount: number;
  rjeyGross: number;
  rjeyBilled: number;
  rjeyCommission: number;
  rjeyNet: number;
  rjeyBalance: number;
  // Combined partner earnings
  totalBookingCount: number;
  totalGrossCollected: number;
  totalNetEarnings: number;
  totalBilled: number;
  totalBalanceDue: number;
  unpaidCount: number;
  // Partner private expenses & amortization
  amortizationTotal: number;
  fixedGpsLoadTotal: number;
  loggedMaintenanceTotal: number;
  loggedGpsLoadTotal: number;
  loggedOtherTotal: number;
  loggedExpensesTotal: number;
  totalGpsLoad: number;
  totalExpenses: number;
  netProfit: number;
  // Monthly baseline
  fullMonthlyAmortization: number;
  fullMonthlyGpsLoad: number;
  fullMonthlyFixedTotal: number;
  configuredLoanUnitCount: number;
  isProrated: boolean;
  effectiveMonthsSummary: string;
  expenseByCategory: Record<ExpenseCategory | 'amortization', number>;
  unitRows: SubconPartnerUnitPnLRow[];
  chartMode: 'timeline' | 'breakdown';
  chartTitle: string;
  chartSubtitle: string;
  chartSeries: AnalyticsChartPoint[];
}

export function computeSubconPartnerAnalytics(
  vehicles: Vehicle[],
  bookings: Booking[],
  expenses: VehicleExpense[],
  filter: AnalyticsPeriodFilter,
  todayStr = getManilaTodayDate()
): SubconPartnerAnalytics {
  const assignedIds = new Set(vehicles.map((v) => v.id));
  const scopedBookings = bookings.filter((b) => assignedIds.has(b.vehicleId));
  const scopedExpenses = expenses.filter((e) => assignedIds.has(e.vehicleId));
  const context = buildDataSpanContext(scopedBookings, scopedExpenses, todayStr);

  const periodBookings = scopedBookings.filter(
    (b) => b.status !== 'Cancelled' && matchesAnalyticsDate(b.start, filter, todayStr)
  );
  const periodExpenses = scopedExpenses.filter((e) =>
    matchesAnalyticsDate(e.date, filter, todayStr)
  );

  let directBookingCount = 0;
  let directGross = 0;
  let directBilled = 0;
  let directBalance = 0;

  let rjeyBookingCount = 0;
  let rjeyGross = 0;
  let rjeyBilled = 0;
  let rjeyCommission = 0;
  let rjeyNet = 0;
  let rjeyBalance = 0;

  let unpaidCount = 0;

  const unitRowMap = new Map<string, SubconPartnerUnitPnLRow>();
  let fullMonthlyAmortization = 0;
  let fullMonthlyGpsLoad = 0;
  let configuredLoanUnitCount = 0;
  let anyProrated = false;
  const activeMonthCounts: number[] = [];

  for (const v of vehicles) {
    const monthlyAmort = Number(v.monthlyAmortization) || 0;
    const monthlyGps = Number(v.monthlyGpsLoad) || 0;
    if (monthlyAmort > 0) configuredLoanUnitCount += 1;
    fullMonthlyAmortization = roundMoney(fullMonthlyAmortization + monthlyAmort);
    fullMonthlyGpsLoad = roundMoney(fullMonthlyGpsLoad + monthlyGps);

    const { months, isProrated } = computeVehicleFixedMonths(v, filter, context);
    if (isProrated) anyProrated = true;
    if (monthlyAmort > 0 || monthlyGps > 0) {
      activeMonthCounts.push(months);
    }

    const amortization = roundMoney(monthlyAmort * months);
    const fixedGpsLoad = roundMoney(monthlyGps * months);

    unitRowMap.set(v.id, {
      id: v.id,
      vehicle: v,
      name: v.name,
      plate: v.plate || 'No plate',
      directCount: 0,
      directGross: 0,
      rjeyCount: 0,
      rjeyGross: 0,
      rjeyCommission: 0,
      rjeyNet: 0,
      netEarnings: 0,
      balanceDue: 0,
      amortization,
      fixedGpsLoad,
      maintenance: 0,
      loggedGpsLoad: 0,
      gpsLoadTotal: fixedGpsLoad,
      otherExpenses: 0,
      totalExpenses: roundMoney(amortization + fixedGpsLoad),
      netProfit: roundMoney(-(amortization + fixedGpsLoad)),
      activeMonths: months,
    });
  }

  for (const b of periodBookings) {
    const split = computeSubconBookingSplit(b);
    if (split.balance > 0) unpaidCount += 1;
    const row = unitRowMap.get(b.vehicleId);

    if (split.isDirect) {
      directBookingCount += 1;
      directGross = roundMoney(directGross + split.grossCollected);
      directBilled = roundMoney(directBilled + split.billedTotal);
      directBalance = roundMoney(directBalance + split.balance);
      if (row) {
        row.directCount += 1;
        row.directGross = roundMoney(row.directGross + split.grossCollected);
        row.balanceDue = roundMoney(row.balanceDue + split.balance);
      }
    } else {
      rjeyBookingCount += 1;
      rjeyGross = roundMoney(rjeyGross + split.grossCollected);
      rjeyBilled = roundMoney(rjeyBilled + split.billedTotal);
      rjeyCommission = roundMoney(rjeyCommission + split.rjeyCommission);
      rjeyNet = roundMoney(rjeyNet + split.partnerNet);
      rjeyBalance = roundMoney(rjeyBalance + split.balance);
      if (row) {
        row.rjeyCount += 1;
        row.rjeyGross = roundMoney(row.rjeyGross + split.grossCollected);
        row.rjeyCommission = roundMoney(row.rjeyCommission + split.rjeyCommission);
        row.rjeyNet = roundMoney(row.rjeyNet + split.partnerNet);
        row.balanceDue = roundMoney(row.balanceDue + split.balance);
      }
    }
  }

  const expenseByCategory: Record<ExpenseCategory | 'amortization', number> = {
    amortization: 0,
    maintenance: 0,
    gps_load: 0,
    car_wash: 0,
    registration_insurance: 0,
    fuel_toll: 0,
    other: 0,
  };

  let loggedMaintenanceTotal = 0;
  let loggedGpsLoadTotal = 0;
  let loggedOtherTotal = 0;

  for (const exp of periodExpenses) {
    const amount = roundMoney(Number(exp.amount) || 0);
    if (amount <= 0) continue;
    const row = unitRowMap.get(exp.vehicleId);
    if (!row) continue;

    expenseByCategory[exp.category] = roundMoney(expenseByCategory[exp.category] + amount);
    if (exp.category === 'maintenance') {
      loggedMaintenanceTotal = roundMoney(loggedMaintenanceTotal + amount);
      row.maintenance = roundMoney(row.maintenance + amount);
    } else if (exp.category === 'gps_load') {
      loggedGpsLoadTotal = roundMoney(loggedGpsLoadTotal + amount);
      row.loggedGpsLoad = roundMoney(row.loggedGpsLoad + amount);
    } else {
      loggedOtherTotal = roundMoney(loggedOtherTotal + amount);
      row.otherExpenses = roundMoney(row.otherExpenses + amount);
    }
  }

  let amortizationTotal = 0;
  let fixedGpsLoadTotal = 0;
  const unitRows: SubconPartnerUnitPnLRow[] = [];

  for (const row of unitRowMap.values()) {
    row.netEarnings = roundMoney(row.directGross + row.rjeyNet);
    row.gpsLoadTotal = roundMoney(row.fixedGpsLoad + row.loggedGpsLoad);
    row.totalExpenses = roundMoney(
      row.amortization + row.maintenance + row.gpsLoadTotal + row.otherExpenses
    );
    row.netProfit = roundMoney(row.netEarnings - row.totalExpenses);
    amortizationTotal = roundMoney(amortizationTotal + row.amortization);
    fixedGpsLoadTotal = roundMoney(fixedGpsLoadTotal + row.fixedGpsLoad);
    unitRows.push(row);
  }

  expenseByCategory.amortization = amortizationTotal;
  expenseByCategory.gps_load = roundMoney(fixedGpsLoadTotal + loggedGpsLoadTotal);

  const loggedExpensesTotal = roundMoney(
    loggedMaintenanceTotal + loggedGpsLoadTotal + loggedOtherTotal
  );
  const totalGpsLoad = roundMoney(fixedGpsLoadTotal + loggedGpsLoadTotal);
  const totalExpenses = roundMoney(
    amortizationTotal + fixedGpsLoadTotal + loggedExpensesTotal
  );
  const totalBookingCount = directBookingCount + rjeyBookingCount;
  const totalGrossCollected = roundMoney(directGross + rjeyGross);
  const totalNetEarnings = roundMoney(directGross + rjeyNet);
  const totalBilled = roundMoney(directBilled + rjeyBilled);
  const totalBalanceDue = roundMoney(directBalance + rjeyBalance);
  const netProfit = roundMoney(totalNetEarnings - totalExpenses);
  const fullMonthlyFixedTotal = roundMoney(fullMonthlyAmortization + fullMonthlyGpsLoad);

  let effectiveMonthsSummary = 'No monthly plans set';
  if (fullMonthlyFixedTotal > 0) {
    const sampleMonths =
      activeMonthCounts.length > 0 ? Math.max(...activeMonthCounts) : 0;
    if (filter.period === 'today' || filter.period === 'date') {
      effectiveMonthsSummary = 'Daily prorated share of monthly plans';
    } else if (filter.period === 'week') {
      effectiveMonthsSummary = '7-day prorated share of monthly plans';
    } else if (filter.period === 'month') {
      effectiveMonthsSummary =
        sampleMonths > 0 ? '1 month fixed deduction' : 'Outside loan term';
    } else if (filter.period === 'range') {
      effectiveMonthsSummary = anyProrated
        ? `Prorated (${sampleMonths.toFixed(2)} mo)`
        : `${Math.round(sampleMonths)} month${Math.round(sampleMonths) === 1 ? '' : 's'} fixed`;
    } else {
      const whole = Math.round(sampleMonths);
      effectiveMonthsSummary = `${whole} active month${whole === 1 ? '' : 's'} deducted`;
    }
  }

  const chart = buildSubconChartSeries({
    filter,
    todayStr,
    context,
    vehicles,
    periodBookings,
    periodExpenses,
    totalNetEarnings,
    amortizationTotal,
    loggedMaintenanceTotal,
    totalGpsLoad,
    loggedOtherTotal,
  });

  return {
    periodLabel: describeAnalyticsPeriod(filter, todayStr),
    directBookingCount,
    directGross,
    directBilled,
    directBalance,
    rjeyBookingCount,
    rjeyGross,
    rjeyBilled,
    rjeyCommission,
    rjeyNet,
    rjeyBalance,
    totalBookingCount,
    totalGrossCollected,
    totalNetEarnings,
    totalBilled,
    totalBalanceDue,
    unpaidCount,
    amortizationTotal,
    fixedGpsLoadTotal,
    loggedMaintenanceTotal,
    loggedGpsLoadTotal,
    loggedOtherTotal,
    loggedExpensesTotal,
    totalGpsLoad,
    totalExpenses,
    netProfit,
    fullMonthlyAmortization,
    fullMonthlyGpsLoad,
    fullMonthlyFixedTotal,
    configuredLoanUnitCount,
    isProrated: anyProrated,
    effectiveMonthsSummary,
    expenseByCategory,
    unitRows,
    ...chart,
  };
}

function buildSubconChartSeries(params: {
  filter: AnalyticsPeriodFilter;
  todayStr: string;
  context: DataSpanContext;
  vehicles: Vehicle[];
  periodBookings: Booking[];
  periodExpenses: VehicleExpense[];
  totalNetEarnings: number;
  amortizationTotal: number;
  loggedMaintenanceTotal: number;
  totalGpsLoad: number;
  loggedOtherTotal: number;
}): {
  chartMode: 'timeline' | 'breakdown';
  chartTitle: string;
  chartSubtitle: string;
  chartSeries: AnalyticsChartPoint[];
} {
  const { filter, todayStr, context, vehicles, periodBookings, periodExpenses } = params;

  const fixedForMonth = (ym: string) => {
    let total = 0;
    for (const v of vehicles) {
      if (!isMonthActiveForVehicle(ym, v)) continue;
      total += (Number(v.monthlyAmortization) || 0) + (Number(v.monthlyGpsLoad) || 0);
    }
    return roundMoney(total);
  };

  const fixedForDay = (dayStr: string) => {
    const ym = dayStr.slice(0, 7);
    const parsed = parseYearMonth(ym);
    if (!parsed) return 0;
    const dim = getDaysInMonth(parsed.year, parsed.month);
    return roundMoney(fixedForMonth(ym) / dim);
  };

  if (filter.period === 'today' || filter.period === 'date') {
    const dayLabel = formatShortDate(
      filter.period === 'today' ? todayStr : filter.customDate || todayStr
    );
    return {
      chartMode: 'breakdown',
      chartTitle: 'Daily partner earnings vs. expense breakdown',
      chartSubtitle: `${dayLabel} · Net earnings (Direct 100% + RJEY 92%) vs. daily amortization & logged costs`,
      chartSeries: [
        {
          key: 'income',
          label: 'Net Earnings',
          shortLabel: 'Earnings',
          income: params.totalNetEarnings,
          expenses: 0,
          loggedExpenses: 0,
          fixedExpenses: 0,
          net: params.totalNetEarnings,
        },
        {
          key: 'amortization',
          label: 'Bank Amortization',
          shortLabel: 'Amortization',
          income: 0,
          expenses: params.amortizationTotal,
          loggedExpenses: 0,
          fixedExpenses: params.amortizationTotal,
          net: -params.amortizationTotal,
        },
        {
          key: 'maintenance',
          label: 'Maintenance & Repair',
          shortLabel: 'Maintenance',
          income: 0,
          expenses: params.loggedMaintenanceTotal,
          loggedExpenses: params.loggedMaintenanceTotal,
          fixedExpenses: 0,
          net: -params.loggedMaintenanceTotal,
        },
        {
          key: 'gps',
          label: 'GPS Data Load',
          shortLabel: 'GPS Load',
          income: 0,
          expenses: params.totalGpsLoad,
          loggedExpenses: 0,
          fixedExpenses: params.totalGpsLoad,
          net: -params.totalGpsLoad,
        },
        {
          key: 'other',
          label: 'Other Unit Costs',
          shortLabel: 'Other',
          income: 0,
          expenses: params.loggedOtherTotal,
          loggedExpenses: params.loggedOtherTotal,
          fixedExpenses: 0,
          net: -params.loggedOtherTotal,
        },
      ],
    };
  }

  let dailyStart: string | null = null;
  let dailyEnd: string | null = null;
  if (filter.period === 'week') {
    const w = getWeekRange(todayStr);
    dailyStart = w.start;
    dailyEnd = w.end;
  } else if (filter.period === 'month') {
    const b = getMonthDateBounds(filter.month);
    dailyStart = b.start;
    dailyEnd = b.end;
  } else if (filter.period === 'range') {
    const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
    if (daysBetweenInclusive(from, to) <= 45) {
      dailyStart = from;
      dailyEnd = to;
    }
  }

  if (dailyStart && dailyEnd) {
    const totalDays = daysBetweenInclusive(dailyStart, dailyEnd);
    const incomeByDay = new Map<string, number>();
    const loggedByDay = new Map<string, number>();

    for (const b of periodBookings) {
      const split = computeSubconBookingSplit(b);
      const d = b.start.slice(0, 10);
      incomeByDay.set(d, roundMoney((incomeByDay.get(d) || 0) + split.partnerNet));
    }
    for (const e of periodExpenses) {
      const d = e.date.slice(0, 10);
      loggedByDay.set(d, roundMoney((loggedByDay.get(d) || 0) + e.amount));
    }

    const series: AnalyticsChartPoint[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      const iso = addDaysToDateStr(dailyStart, i);
      const d = new Date(`${iso}T12:00:00Z`);
      const dayNum = d.getUTCDate();
      const shortLabel =
        totalDays <= 7
          ? new Intl.DateTimeFormat('en-US', {
              weekday: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            }).format(d)
          : String(dayNum);

      const income = incomeByDay.get(iso) || 0;
      const logged = loggedByDay.get(iso) || 0;
      const fixed = fixedForDay(iso);
      const expensesTotal = roundMoney(logged + fixed);
      series.push({
        key: iso,
        label: formatShortDate(iso),
        shortLabel,
        income,
        expenses: expensesTotal,
        loggedExpenses: logged,
        fixedExpenses: fixed,
        net: roundMoney(income - expensesTotal),
      });
    }

    return {
      chartMode: 'timeline',
      chartTitle: 'Daily net earnings vs. expenses',
      chartSubtitle: `${describeAnalyticsPeriod(filter, todayStr)} · Partner net payout (after 8% RJEY comm) vs. logged & fixed unit costs`,
      chartSeries: series,
    };
  }

  let months: string[] = [];
  if (filter.period === 'year') {
    months = enumerateMonths(`${filter.year}-01`, `${filter.year}-12`);
  } else if (filter.period === 'range') {
    const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
    months = enumerateMonths(from.slice(0, 7), to.slice(0, 7));
  } else {
    const allMonths = enumerateMonths(context.earliestDataYm, context.latestDataYm);
    months = allMonths.length > 18 ? allMonths.slice(allMonths.length - 18) : allMonths;
  }

  const incomeByMonth = new Map<string, number>();
  const loggedByMonth = new Map<string, number>();

  for (const b of periodBookings) {
    const split = computeSubconBookingSplit(b);
    const ym = b.start.slice(0, 7);
    incomeByMonth.set(ym, roundMoney((incomeByMonth.get(ym) || 0) + split.partnerNet));
  }
  for (const e of periodExpenses) {
    const ym = e.date.slice(0, 7);
    loggedByMonth.set(ym, roundMoney((loggedByMonth.get(ym) || 0) + e.amount));
  }

  const todayYm = todayStr.slice(0, 7);
  const currentYear = todayStr.slice(0, 4);

  const series: AnalyticsChartPoint[] = months.map((ym) => {
    const income = incomeByMonth.get(ym) || 0;
    const logged = loggedByMonth.get(ym) || 0;

    let fixed = 0;
    if (filter.period === 'year') {
      const endCap = filter.year === currentYear ? todayYm : `${filter.year}-12`;
      const dataFirstInYear = context.earliestYmByYear.get(filter.year) || todayYm;
      for (const v of vehicles) {
        const startBound = v.loanStartMonth
          ? v.loanStartMonth > `${filter.year}-01`
            ? v.loanStartMonth
            : `${filter.year}-01`
          : dataFirstInYear;
        if (ym >= startBound && ym <= endCap && isMonthActiveForVehicle(ym, v)) {
          fixed += (Number(v.monthlyAmortization) || 0) + (Number(v.monthlyGpsLoad) || 0);
        }
      }
      fixed = roundMoney(fixed);
    } else if (filter.period === 'range') {
      const { from, to } = normalizeDateRange(filter.rangeFrom, filter.rangeTo, todayStr);
      const bounds = getMonthDateBounds(ym);
      const overlapStart = from > bounds.start ? from : bounds.start;
      const overlapEnd = to < bounds.end ? to : bounds.end;
      const parsed = parseYearMonth(ym);
      const dim = parsed ? getDaysInMonth(parsed.year, parsed.month) : 30;
      const ratio = daysBetweenInclusive(overlapStart, overlapEnd) / dim;
      fixed = roundMoney(fixedForMonth(ym) * ratio);
    } else {
      fixed = fixedForMonth(ym);
    }

    const expensesTotal = roundMoney(logged + fixed);
    return {
      key: ym,
      label: formatMonthLabel(ym),
      shortLabel:
        filter.period === 'year'
          ? formatShortMonthOnly(ym)
          : `${formatShortMonthOnly(ym)} '${ym.slice(2, 4)}`,
      income,
      expenses: expensesTotal,
      loggedExpenses: logged,
      fixedExpenses: fixed,
      net: roundMoney(income - expensesTotal),
    };
  });

  return {
    chartMode: 'timeline',
    chartTitle: 'Monthly net earnings vs. expenses',
    chartSubtitle: `${describeAnalyticsPeriod(filter, todayStr)} · Partner net payout vs. bank amortization, maintenance & GPS load`,
    chartSeries: series,
  };
}
