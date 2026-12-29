import {
  AGREEMENT_BOLD_PHRASES,
  AGREEMENT_RED_PHRASES,
  DEFAULT_AGREEMENT_OWNER,
  DEFAULT_AGREEMENT_TERMS,
  DEFAULT_CATEGORY_RATES,
  DRIVER_FEE_PER_DAY,
  NORTH_BICOL_RATE_OFFSET,
} from './constants';
import type {
  AgreementRecord,
  Booking,
  CategoryRate,
  CategoryRatesMap,
  DestinationMode,
  PaymentPeriod,
  RentalOptions,
  ServiceFees,
  Vehicle,
  VehicleRentalStatus,
  VehicleUnavailableRange,
} from './types';

export function formatPHP(amount: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getManilaNowInput(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function getManilaTodayDate(): string {
  return getManilaNowInput().slice(0, 10);
}

export function getManilaHeadingDate(): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());
}

export function isValidDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const date = new Date(`${value}:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value;
}

export function parseManilaDateTime(value: string): Date {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value;
  return new Date(`${normalized}:00+08:00`);
}

export function formatDateTimePHT(value: string): string {
  if (!value) return '—';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value;
  const d = parseManilaDateTime(normalized);
  if (!Number.isFinite(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
  }).format(d);
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function addDaysToDateStr(dateStr: string, delta: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function addMinutesToManilaInput(value: string, minutes: number): string {
  if (!isValidDateTime(value)) return '';
  const next = new Date(parseManilaDateTime(value).getTime() + minutes * 60000);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(next).map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function getDurationMinutes(start: string, end: string): number {
  if (!isValidDateTime(start) || !isValidDateTime(end)) return 0;
  return Math.max(
    0,
    Math.round(
      (parseManilaDateTime(end).getTime() - parseManilaDateTime(start).getTime()) /
        60000
    )
  );
}

export function formatDuration(start: string, end: string): string {
  const mins = getDurationMinutes(start, end);
  if (!mins) return '—';
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const rem = mins % 60;
  return [
    days ? `${days}d` : '',
    hours ? `${hours}h` : '',
    rem ? `${rem}m` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function formatDestinationLabel(destination: DestinationMode): string {
  switch (destination) {
    case 'north':
      return 'North Luzon';
    case 'bicol':
      return 'Bicol Region';
    default:
      return 'South Luzon';
  }
}

export function getNorthBicolRate(item: {
  rate: number;
  rateNorthBicol?: number;
}): number {
  if (
    typeof item.rateNorthBicol === 'number' &&
    Number.isFinite(item.rateNorthBicol) &&
    item.rateNorthBicol >= 0
  ) {
    return item.rateNorthBicol;
  }
  return item.rate > 0 ? item.rate + NORTH_BICOL_RATE_OFFSET : 0;
}

export function isFullDayOnlyDestination(destination: DestinationMode): boolean {
  return destination === 'north' || destination === 'bicol';
}

export function getBillingUnits(
  rate12: number,
  start: string,
  end: string,
  destination: DestinationMode
): { days: number; half: number; totalDays: number } {
  const mins = getDurationMinutes(start, end);
  if (mins === 0) return { days: 0, half: 0, totalDays: 0 };
  if (isFullDayOnlyDestination(destination)) {
    const days = Math.ceil(mins / 1440);
    return { days, half: 0, totalDays: days };
  }
  const fullDays = Math.floor(mins / 1440);
  const remainder = mins % 1440;
  const useHalf = remainder > 0 && remainder <= 720 && rate12 > 0;
  const days = fullDays + (remainder > 0 && !useHalf ? 1 : 0);
  const half = useHalf ? 1 : 0;
  return { days, half, totalDays: Math.ceil(mins / 1440) };
}

export function formatBillingLabel(
  rate12: number,
  start: string,
  end: string,
  destination: DestinationMode
): string {
  const { days, half } = getBillingUnits(rate12, start, end, destination);
  return [days ? `${days} × 24h` : '', half ? '1 × 12h' : '']
    .filter(Boolean)
    .join(' + ') || '—';
}

export function calculateBookingPrice(
  vehicle: Pick<Vehicle, 'rate' | 'rate12' | 'rateNorthBicol'> | undefined,
  start: string,
  end: string,
  options: RentalOptions,
  serviceFees: ServiceFees,
  priceOverride?: number,
  driverFeeOverride?: number
): {
  baseRate: number;
  driverFee: number;
  deliveryFee: number;
  northLuzonFee: number;
  total: number;
  billingLabel: string;
} {
  if (!vehicle || !isValidDateTime(start) || !isValidDateTime(end) || end <= start) {
    return {
      baseRate: 0,
      driverFee: 0,
      deliveryFee: 0,
      northLuzonFee: 0,
      total: 0,
      billingLabel: '—',
    };
  }
  const units = getBillingUnits(vehicle.rate12, start, end, options.destination);
  const dailyRate = isFullDayOnlyDestination(options.destination)
    ? getNorthBicolRate(vehicle)
    : vehicle.rate;
  const computedBase =
    Math.round((units.days * dailyRate + units.half * vehicle.rate12) * 100) / 100;
  const baseRate =
    typeof priceOverride === 'number' && Number.isFinite(priceOverride) && priceOverride >= 0
      ? Math.round(priceOverride * 100) / 100
      : computedBase;
  const defaultDriverRate =
    typeof serviceFees.driver === 'number' && Number.isFinite(serviceFees.driver)
      ? Math.max(0, serviceFees.driver)
      : DRIVER_FEE_PER_DAY;
  const computedDriverFee = Math.round(defaultDriverRate * units.totalDays * 100) / 100;
  const driverFee =
    options.drive === 'driver'
      ? typeof driverFeeOverride === 'number' &&
        Number.isFinite(driverFeeOverride) &&
        driverFeeOverride >= 0
        ? Math.round(driverFeeOverride * 100) / 100
        : computedDriverFee
      : 0;
  const deliveryFee =
    options.drive === 'self' && options.handoff === 'delivery'
      ? serviceFees.delivery
      : 0;
  const northLuzonFee = 0;

  return {
    baseRate,
    driverFee,
    deliveryFee,
    northLuzonFee,
    total: Math.round((baseRate + driverFee + deliveryFee + northLuzonFee) * 100) / 100,
    billingLabel: formatBillingLabel(vehicle.rate12, start, end, options.destination),
  };
}

export function getCategoryDefaultRate(
  category: string,
  rates: CategoryRatesMap
): CategoryRate & { rateNorthBicol: number } {
  const base =
    rates[category] ||
    DEFAULT_CATEGORY_RATES[category] || { rate12: 0, rate: 0, rateNorthBicol: 0 };
  return {
    ...base,
    rateNorthBicol: getNorthBicolRate(base),
  };
}

export function isVehicleInMaintenanceAt(
  vehicle: Pick<Vehicle, 'condition' | 'maintenanceStart' | 'maintenanceEnd'>,
  at: string
): boolean {
  if (vehicle.condition !== 'Maintenance') return false;
  const start = vehicle.maintenanceStart || '';
  const end = vehicle.maintenanceEnd || '';
  if (!start && !end) return true;
  if (start && at < start) return false;
  if (end && at >= end) return false;
  return true;
}

export function hasMaintenanceOverlap(
  vehicle: Pick<Vehicle, 'condition' | 'maintenanceStart' | 'maintenanceEnd'>,
  start: string,
  end: string
): boolean {
  if (vehicle.condition !== 'Maintenance') return false;
  const mStart = vehicle.maintenanceStart || '';
  const mEnd = vehicle.maintenanceEnd || '';
  if (!mStart && !mEnd) return true;
  if (mStart && end <= mStart) return false;
  if (mEnd && start >= mEnd) return false;
  return true;
}

export function isVehicleUnavailableAt(
  vehicle: Pick<Vehicle, 'unavailableDates'>,
  at: string
): VehicleUnavailableRange | undefined {
  const ranges = vehicle.unavailableDates;
  if (!Array.isArray(ranges) || ranges.length === 0) return undefined;
  return ranges.find(
    (r) => Boolean(r.start) && Boolean(r.end) && r.start <= at && r.end > at
  );
}

export function getUnavailableOverlap(
  vehicle: Pick<Vehicle, 'unavailableDates'>,
  start: string,
  end: string
): VehicleUnavailableRange | undefined {
  const ranges = vehicle.unavailableDates;
  if (!Array.isArray(ranges) || ranges.length === 0 || !start || !end || end <= start) {
    return undefined;
  }
  return ranges.find(
    (r) => Boolean(r.start) && Boolean(r.end) && r.start < end && r.end > start
  );
}

export function getUpcomingUnavailableRanges(
  vehicle: Pick<Vehicle, 'unavailableDates'>,
  nowInput: string = getManilaNowInput()
): VehicleUnavailableRange[] {
  const ranges = vehicle.unavailableDates;
  if (!Array.isArray(ranges) || ranges.length === 0) return [];
  return ranges
    .filter((r) => Boolean(r.start) && Boolean(r.end) && r.end > nowInput)
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function getVehicleRentalStatus(
  vehicle: Vehicle,
  bookings: Booking[],
  nowInput: string
): VehicleRentalStatus {
  if (vehicle.draft) return 'Draft';
  if (isVehicleInMaintenanceAt(vehicle, nowInput)) return 'Maintenance';
  if (bookings.some((b) => b.vehicleId === vehicle.id && b.status === 'Active')) {
    return 'On rent';
  }
  if (isVehicleUnavailableAt(vehicle, nowInput)) {
    return 'Unavailable';
  }
  if (
    bookings.some(
      (b) =>
        b.vehicleId === vehicle.id &&
        b.status === 'Reserved' &&
        b.start <= nowInput &&
        b.end > nowInput
    )
  ) {
    return 'Reserved';
  }
  return 'Available';
}

export function getBookingDisplayStatus(booking: Booking): string {
  if (booking.verification === 'Pending' && booking.status !== 'Cancelled') {
    return 'Pending verification';
  }
  if (booking.verification === 'Rejected') return 'Rejected';
  return booking.status;
}

export function syncBookingStatusesByTime(
  bookings: Booking[],
  nowInput: string = getManilaNowInput()
): { bookings: Booking[]; changed: boolean } {
  let changed = false;
  const next = bookings.map((b) => {
    if (
      b.status === 'Cancelled' ||
      b.status === 'Completed' ||
      b.verification === 'Pending' ||
      b.verification === 'Rejected' ||
      !isValidDateTime(b.start) ||
      !isValidDateTime(b.end)
    ) {
      return b;
    }
    if (b.end <= nowInput) {
      changed = true;
      return { ...b, status: 'Completed' as const };
    }
    if (b.status === 'Reserved' && b.start <= nowInput) {
      changed = true;
      return { ...b, status: 'Active' as const };
    }
    return b;
  });
  return { bookings: changed ? next : bookings, changed };
}

export function getPaymentStatusLabel(booking: Booking): string {
  if (booking.verification === 'Pending' && booking.status !== 'Cancelled') {
    return 'Awaiting review';
  }
  if (booking.status === 'Cancelled' && booking.paid === 0) return 'No payment';
  if (booking.total === 0) return booking.paid > 0 ? 'Paid' : 'No charge';
  if (booking.paid >= booking.total) return 'Paid';
  if (booking.paid > 0) return 'Partial';
  return 'Unpaid';
}

export function getToneClasses(label: string): string {
  switch (label) {
    case 'Available':
    case 'Completed':
    case 'Paid':
    case 'Verified':
    case 'Configured':
      return 'text-[#076347] bg-[#dff6e9] border-[#a6dfc4]';
    case 'Active':
    case 'On rent':
      return 'text-[#1958a6] bg-[#e4efff] border-[#b9d3fa]';
    case 'Reserved':
      return 'text-[#6935ad] bg-[#f1e8ff] border-[#d8c2f8]';
    case 'Unavailable':
      return 'text-[#9a3412] bg-[#ffedd5] border-[#fdba74]';
    case 'Partial':
      return 'text-[#985408] bg-[#fff1dd] border-[#f0c79c]';
    case 'Pending verification':
    case 'Awaiting review':
    case 'Pending':
    case 'Maintenance':
      return 'text-[#875400] bg-[#fff0cb] border-[#f2d38a]';
    case 'Unpaid':
    case 'Rejected':
    case 'Cancelled':
      return 'text-[#b51f37] bg-[#ffe6eb] border-[#f8b9c6]';
    default:
      return 'text-[#505d6b] bg-[#edf0f4] border-[#d7dde5]';
  }
}

export function hasBookingOverlap(
  bookings: Booking[],
  vehicleId: string,
  start: string,
  end: string,
  excludeBookingId?: string
): Booking | undefined {
  return bookings.find(
    (b) =>
      b.id !== excludeBookingId &&
      b.vehicleId === vehicleId &&
      (b.status === 'Reserved' || b.status === 'Active') &&
      b.start < end &&
      b.end > start
  );
}

export function matchesPaymentPeriod(
  booking: Booking,
  period: PaymentPeriod,
  customDate: string,
  rangeFrom: string,
  rangeTo: string
): boolean {
  const pickupDate = booking.start.slice(0, 10);
  const today = getManilaTodayDate();
  if (period === 'all') return true;
  if (period === 'today') return pickupDate === today;
  if (period === 'week') {
    const start = addDaysToDateStr(today, -6);
    const end = addDaysToDateStr(today, 6);
    return pickupDate >= start && pickupDate <= end;
  }
  if (period === 'month') {
    return pickupDate.slice(0, 7) === today.slice(0, 7);
  }
  if (period === 'year') {
    return pickupDate.slice(0, 4) === today.slice(0, 4);
  }
  if (period === 'date') {
    return customDate ? pickupDate === customDate : true;
  }
  if (period === 'range') {
    if (rangeFrom && pickupDate < rangeFrom) return false;
    if (rangeTo && pickupDate > rangeTo) return false;
    return true;
  }
  return true;
}

export function describePaymentPeriod(
  period: PaymentPeriod,
  customDate: string,
  rangeFrom: string,
  rangeTo: string
): string {
  const today = getManilaTodayDate();
  switch (period) {
    case 'all':
      return 'All pickup dates';
    case 'today':
      return formatShortDate(today);
    case 'week':
      return `${formatShortDate(addDaysToDateStr(today, -6))} – ${formatShortDate(
        addDaysToDateStr(today, 6)
      )}`;
    case 'month':
      return new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${today}T12:00:00Z`));
    case 'year':
      return today.slice(0, 4);
    case 'date':
      return customDate ? formatShortDate(customDate) : 'Select a date';
    case 'range':
      return rangeFrom || rangeTo
        ? `${rangeFrom ? formatShortDate(rangeFrom) : 'Start'} – ${
            rangeTo ? formatShortDate(rangeTo) : 'End'
          }`
        : 'Select date range';
  }
}

export function buildAgreementFromBooking(
  booking: Booking,
  vehicle: Vehicle | undefined
): AgreementRecord {
  if (booking.agreement) return booking.agreement;
  const driving =
    booking.options.drive === 'driver'
      ? 'provided'
      : booking.options.alternateDriver
      ? 'designated'
      : 'self';

  return {
    version: 1,
    documentDate: getManilaTodayDate(),
    driving,
    customer: booking.customer,
    phone: booking.phone,
    start: booking.start,
    end: booking.end,
    vehicle: {
      name: vehicle?.name || 'Rental vehicle',
      plate: vehicle?.plate || '',
      year: vehicle?.year || '',
      color: vehicle?.color || '',
    },
    owner: { ...DEFAULT_AGREEMENT_OWNER },
    details: {
      user: {
        address: booking.address || '',
        validId: '',
        license: '',
        expiry: '',
      },
      driver: {
        name: '',
        contact: '',
        address: '',
        validId: '',
        license: '',
        expiry: '',
      },
    },
    terms: DEFAULT_AGREEMENT_TERMS.map((t) => ({
      number: t.number,
      title: t.title,
      paragraphs: [...t.paragraphs],
    })),
    updatedAt: new Date().toISOString(),
  };
}

export interface HighlightSegment {
  text: string;
  red: boolean;
  bold: boolean;
}

export function tokenizeAgreementParagraph(text: string): HighlightSegment[] {
  const phrases = Array.from(
    new Set([...AGREEMENT_RED_PHRASES, ...AGREEMENT_BOLD_PHRASES])
  ).sort((a, b) => b.length - a.length);

  const segments: HighlightSegment[] = [];
  let remaining = text;

  while (remaining) {
    const match = phrases
      .map((phrase) => ({ phrase, index: remaining.indexOf(phrase) }))
      .filter((m) => m.index >= 0)
      .sort((a, b) => a.index - b.index || b.phrase.length - a.phrase.length)[0];

    if (!match) {
      segments.push({ text: remaining, red: false, bold: false });
      break;
    }

    if (match.index > 0) {
      segments.push({
        text: remaining.slice(0, match.index),
        red: false,
        bold: false,
      });
    }

    segments.push({
      text: match.phrase,
      red: AGREEMENT_RED_PHRASES.includes(match.phrase),
      bold: AGREEMENT_BOLD_PHRASES.includes(match.phrase),
    });

    remaining = remaining.slice(match.index + match.phrase.length);
  }

  return segments;
}

export function exportToCsv(filename: string, rows: Array<Array<string | number>>): void {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          let str = String(cell ?? '');
          if (/^[=+\-@\t\r]/.test(str)) {
            str = `'${str}`;
          }
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(',')
    )
    .join('\r\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const RJ_REF_PATTERN = /^RJ-(\d{4})-(\d{4})-(\d+)$/i;

function getBookingDateParts(start?: string): { year: string; mmdd: string } {
  const datePart =
    start && /^\d{4}-\d{2}-\d{2}/.test(start)
      ? start.slice(0, 10)
      : getManilaTodayDate();
  return {
    year: datePart.slice(0, 4),
    mmdd: `${datePart.slice(5, 7)}${datePart.slice(8, 10)}`,
  };
}

export function extractBookingSeqByYear(
  bookings: Array<{ reference?: string; start?: string }>
): Record<string, number> {
  const seqByYear: Record<string, number> = {};
  for (const b of bookings) {
    const match = b.reference?.trim().match(RJ_REF_PATTERN);
    if (match) {
      const year = match[1];
      const num = Number.parseInt(match[3], 10);
      if (Number.isFinite(num) && num > (seqByYear[year] || 0)) {
        seqByYear[year] = num;
      }
    }
  }
  return seqByYear;
}

export function generateBookingReference(
  start?: string,
  existingBookings: Array<{ reference?: string; start?: string }> = [],
  minSeqByYear?: Record<string, number>
): string {
  const { year, mmdd } = getBookingDateParts(start);
  const parsedMap = extractBookingSeqByYear(existingBookings);
  const highestParsed = parsedMap[year] || 0;
  const highestFloor =
    minSeqByYear && typeof minSeqByYear[year] === 'number' && Number.isFinite(minSeqByYear[year])
      ? minSeqByYear[year]
      : 0;
  const nextSeq = Math.max(highestParsed, highestFloor) + 1;
  return `RJ-${year}-${mmdd}-${String(nextSeq).padStart(4, '0')}`;
}

export function renumberBookingsChronologically(bookings: Booking[]): {
  bookings: Booking[];
  changed: boolean;
  seqByYear: Record<string, number>;
} {
  const ordered = [...bookings].sort((a, b) => {
    const startCmp = (a.start || '').localeCompare(b.start || '');
    if (startCmp !== 0) return startCmp;
    const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return (a.id || '').localeCompare(b.id || '');
  });

  const seqByYear: Record<string, number> = {};
  const nextRefById = new Map<string, string>();
  for (const b of ordered) {
    const { year, mmdd } = getBookingDateParts(b.start || b.createdAt);
    const nextSeq = (seqByYear[year] || 0) + 1;
    seqByYear[year] = nextSeq;
    nextRefById.set(b.id, `RJ-${year}-${mmdd}-${String(nextSeq).padStart(4, '0')}`);
  }

  let changed = false;
  const updated = bookings.map((b) => {
    const nextRef = nextRefById.get(b.id);
    if (nextRef && nextRef !== b.reference) {
      changed = true;
      return { ...b, reference: nextRef };
    }
    return b;
  });

  return { bookings: updated, changed, seqByYear };
}

export function formatVehicleTypeLabel(type: string, seats?: string): string {
  return `${type || 'Rental vehicle'}${seats ? ` (${seats} seaters)` : ''}`;
}
