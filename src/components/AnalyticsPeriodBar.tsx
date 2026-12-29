import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatMonthLabel,
  getMonthDateBounds,
  parseYearMonth,
} from '../analyticsUtils';
import { ANALYTICS_PERIOD_OPTIONS } from '../constants';
import type { AnalyticsPeriodFilter, PaymentPeriod } from '../types';
import { getManilaTodayDate } from '../utils';

interface AnalyticsPeriodBarProps {
  filter: AnalyticsPeriodFilter;
  onChange: (next: AnalyticsPeriodFilter) => void;
  availableYears: string[];
  periodSummary: string;
}

function shiftMonth(ym: string, delta: number): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym;
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function AnalyticsPeriodBar({
  filter,
  onChange,
  availableYears,
  periodSummary,
}: AnalyticsPeriodBarProps) {
  const todayStr = getManilaTodayDate();

  const handlePeriodClick = (period: PaymentPeriod) => {
    if (period === 'month' && !filter.month) {
      onChange({ ...filter, period, month: todayStr.slice(0, 7) });
      return;
    }
    if (period === 'year' && !filter.year) {
      onChange({ ...filter, period, year: todayStr.slice(0, 4) });
      return;
    }
    if (period === 'date' && !filter.customDate) {
      onChange({ ...filter, period, customDate: todayStr });
      return;
    }
    if (period === 'range' && (!filter.rangeFrom || !filter.rangeTo)) {
      const bounds = getMonthDateBounds(filter.month || todayStr.slice(0, 7));
      onChange({
        ...filter,
        period,
        rangeFrom: bounds.start,
        rangeTo: bounds.end,
      });
      return;
    }
    onChange({ ...filter, period });
  };

  const yearsList = Array.from(
    new Set([...availableYears, filter.year || todayStr.slice(0, 4)])
  ).sort((a, b) => b.localeCompare(a));

  return (
    <div className="rounded-[13px] border border-[#e9e1da] bg-white px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Segmented Period Tabs */}
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#e9e1da] bg-[#f8f5f1] p-1"
          role="tablist"
          aria-label="Analytics time period"
        >
          {ANALYTICS_PERIOD_OPTIONS.map(([key, label]) => {
            const active = filter.period === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handlePeriodClick(key)}
                className={`min-h-[32px] whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition sm:px-3 ${
                  active
                    ? 'bg-[#211d1b] text-white shadow-xs'
                    : 'text-[#5c6575] hover:bg-white/80 hover:text-[#262321]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Period-Specific Date Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {filter.period === 'month' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  onChange({ ...filter, month: shiftMonth(filter.month, -1) })
                }
                className="grid h-[34px] w-[34px] place-items-center rounded-lg border border-[#d9dde5] bg-white text-[#4b5563] transition hover:bg-[#f7f8fa] hover:text-[#262321]"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <input
                type="month"
                aria-label="Select month"
                value={filter.month}
                onChange={(e) => {
                  if (e.target.value) {
                    onChange({ ...filter, month: e.target.value });
                  }
                }}
                className="h-[34px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
              />
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  onChange({ ...filter, month: shiftMonth(filter.month, 1) })
                }
                className="grid h-[34px] w-[34px] place-items-center rounded-lg border border-[#d9dde5] bg-white text-[#4b5563] transition hover:bg-[#f7f8fa] hover:text-[#262321]"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          {filter.period === 'year' && (
            <select
              aria-label="Select year"
              value={filter.year}
              onChange={(e) => onChange({ ...filter, year: e.target.value })}
              className="h-[34px] rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
            >
              {yearsList.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}

          {filter.period === 'date' && (
            <input
              type="date"
              aria-label="Select date"
              value={filter.customDate}
              onChange={(e) => {
                if (e.target.value) {
                  onChange({ ...filter, customDate: e.target.value });
                }
              }}
              className="h-[34px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
            />
          )}

          {filter.period === 'range' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label="Start date"
                value={filter.rangeFrom}
                onChange={(e) => {
                  if (e.target.value) {
                    onChange({ ...filter, rangeFrom: e.target.value });
                  }
                }}
                className="h-[34px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
              />
              <span className="text-xs font-medium text-[#778091]">to</span>
              <input
                type="date"
                aria-label="End date"
                value={filter.rangeTo}
                onChange={(e) => {
                  if (e.target.value) {
                    onChange({ ...filter, rangeTo: e.target.value });
                  }
                }}
                className="h-[34px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>
          )}

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#667085]">
            <CalendarDays size={14} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
            <span className="tabular-nums">
              {filter.period === 'month' ? formatMonthLabel(filter.month) : periodSummary}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
