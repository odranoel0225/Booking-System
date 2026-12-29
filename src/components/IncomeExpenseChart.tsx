import { useMemo, useState } from 'react';
import type { AnalyticsChartPoint } from '../analyticsUtils';
import { formatPHP } from '../utils';

interface IncomeExpenseChartProps {
  mode: 'timeline' | 'breakdown';
  title: string;
  subtitle: string;
  series: AnalyticsChartPoint[];
  totalIncome: number;
  totalExpenses: number;
  netIncome: number;
}

function formatCompactPHP(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `₱${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `₱${(val / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `₱${Math.round(val)}`;
}

export function IncomeExpenseChart({
  mode,
  title,
  subtitle,
  series,
  totalIncome,
  totalExpenses,
  netIncome,
}: IncomeExpenseChartProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const maxValue = useMemo(() => {
    let m = 0;
    for (const p of series) {
      if (p.income > m) m = p.income;
      if (p.expenses > m) m = p.expenses;
    }
    return m > 0 ? m : 1000;
  }, [series]);

  const activePoint =
    activeIdx !== null && series[activeIdx] ? series[activeIdx] : null;

  const hasAnyData = totalIncome > 0 || totalExpenses > 0;

  if (mode === 'breakdown') {
    const items = series.map((p) => {
      const value = p.key === 'income' ? p.income : p.expenses;
      const pct = maxValue > 0 ? Math.min(100, (value / maxValue) * 100) : 0;
      return {
        ...p,
        value,
        pct,
        isIncome: p.key === 'income',
      };
    });

    return (
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              {title}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#667085]">{subtitle}</p>
          </div>
          <div className="tabular-nums text-right">
            <div className="text-xs font-medium text-[#667085]">Owned net result</div>
            <div
              className={`text-base font-bold ${
                netIncome >= 0 ? 'text-[#078461]' : 'text-[#b42336]'
              }`}
            >
              {netIncome >= 0 ? '+' : '−'}
              {formatPHP(Math.abs(netIncome))}
            </div>
          </div>
        </div>

        <div className="space-y-3.5 p-5">
          {!hasAnyData ? (
            <div className="py-8 text-center text-sm text-[#667085]">
              No owned bookings or expenses recorded for this date yet.
            </div>
          ) : (
            items.map((item) => (
              <div key={item.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="text-[#344054]">{item.label}</span>
                  <span
                    className={`tabular-nums ${
                      item.isIncome ? 'text-[#078461]' : 'text-[#262321]'
                    }`}
                  >
                    {item.isIncome ? '+' : item.value > 0 ? '−' : ''}
                    {formatPHP(item.value)}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-[#f3efea]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.isIncome
                        ? 'bg-[#078461]'
                        : item.key === 'amortization'
                        ? 'bg-[#c3430c]'
                        : item.key === 'maintenance'
                        ? 'bg-[#d97706]'
                        : 'bg-[#64748b]'
                    }`}
                    style={{ width: `${item.value > 0 ? Math.max(2, item.pct) : 0}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    );
  }

  // Timeline SVG grouped bar chart
  const chartHeight = 200;
  const chartTopPad = 14;
  const chartBottomPad = 28;
  const chartLeftPad = 56;
  const chartRightPad = 14;
  const plotHeight = chartHeight - chartTopPad - chartBottomPad;
  const viewWidth = Math.max(640, series.length * 36 + chartLeftPad + chartRightPad);
  const plotWidth = viewWidth - chartLeftPad - chartRightPad;
  const slotWidth = series.length > 0 ? plotWidth / series.length : plotWidth;
  const barWidth = Math.max(4, Math.min(18, slotWidth * 0.34));
  const barGap = Math.max(2, Math.min(5, slotWidth * 0.08));

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = series.length > 20 ? 3 : series.length > 13 ? 2 : 1;

  return (
    <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            {title}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#667085]">{subtitle}</p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#5c6575]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#078461]" />
            Owned income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#c3430c]" />
            Owned expenses
          </span>
        </div>
      </div>

      {/* Interactive Inspection Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f1ece6] bg-[#faf7f4] px-5 py-2.5 text-xs">
        {activePoint ? (
          <>
            <span className="font-bold text-[#262321]">{activePoint.label}</span>
            <div className="tabular-nums flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-[#078461]">
                Income: +{formatPHP(activePoint.income)}
              </span>
              <span className="font-semibold text-[#b42336]">
                Expenses: −{formatPHP(activePoint.expenses)}
                {activePoint.fixedExpenses > 0 && (
                  <span className="ml-1 font-normal text-[#667085]">
                    (Fixed {formatPHP(activePoint.fixedExpenses)} + Logged{' '}
                    {formatPHP(activePoint.loggedExpenses)})
                  </span>
                )}
              </span>
              <span
                className={`font-bold ${
                  activePoint.net >= 0 ? 'text-[#078461]' : 'text-[#b42336]'
                }`}
              >
                Net: {activePoint.net >= 0 ? '+' : '−'}
                {formatPHP(Math.abs(activePoint.net))}
              </span>
            </div>
          </>
        ) : (
          <>
            <span className="text-[#667085]">
              Hover or tap any bar to inspect exact income, fixed amortization, and logged
              expenses
            </span>
            <div className="tabular-nums flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
              <span className="text-[#078461]">+{formatPHP(totalIncome)}</span>
              <span className="text-[#b42336]">−{formatPHP(totalExpenses)}</span>
              <span className={netIncome >= 0 ? 'text-[#078461]' : 'text-[#b42336]'}>
                Net {netIncome >= 0 ? '+' : '−'}
                {formatPHP(Math.abs(netIncome))}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="overflow-x-auto px-4 pt-3 pb-4">
        {!hasAnyData ? (
          <div className="flex h-[180px] items-center justify-center text-sm text-[#667085]">
            No owned bookings or expenses recorded in this period yet.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${viewWidth} ${chartHeight}`}
            className="h-[210px] w-full min-w-[540px]"
            role="img"
            aria-label={title}
            onMouseLeave={() => setActiveIdx(null)}
          >
            {/* Horizontal grid lines & Y-axis labels */}
            {yTicks.map((ratio) => {
              const y = chartTopPad + plotHeight * (1 - ratio);
              const val = maxValue * ratio;
              return (
                <g key={ratio}>
                  <line
                    x1={chartLeftPad}
                    x2={viewWidth - chartRightPad}
                    y1={y}
                    y2={y}
                    stroke={ratio === 0 ? '#d8cfc6' : '#efeae4'}
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={chartLeftPad - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill="#778091"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCompactPHP(val)}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {series.map((point, idx) => {
              const slotX = chartLeftPad + idx * slotWidth;
              const centerX = slotX + slotWidth / 2;
              const incH =
                point.income > 0
                  ? Math.max(2, (point.income / maxValue) * plotHeight)
                  : 0;
              const expH =
                point.expenses > 0
                  ? Math.max(2, (point.expenses / maxValue) * plotHeight)
                  : 0;
              const baseY = chartTopPad + plotHeight;
              const isHovered = activeIdx === idx;
              const showLabel =
                idx % labelEvery === 0 || idx === series.length - 1 || isHovered;

              return (
                <g
                  key={point.key}
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() =>
                    setActiveIdx((prev) => (prev === idx ? null : idx))
                  }
                >
                  {/* Hover column highlight */}
                  <rect
                    x={slotX + 1}
                    y={chartTopPad}
                    width={Math.max(2, slotWidth - 2)}
                    height={plotHeight}
                    rx={4}
                    fill={isHovered ? '#f7f1ea' : 'transparent'}
                  />

                  {/* Income bar */}
                  {incH > 0 && (
                    <rect
                      x={centerX - barWidth - barGap / 2}
                      y={baseY - incH}
                      width={barWidth}
                      height={incH}
                      rx={2.5}
                      fill={isHovered ? '#056b4e' : '#078461'}
                    />
                  )}

                  {/* Expenses bar */}
                  {expH > 0 && (
                    <rect
                      x={centerX + barGap / 2}
                      y={baseY - expH}
                      width={barWidth}
                      height={expH}
                      rx={2.5}
                      fill={isHovered ? '#a33308' : '#c3430c'}
                    />
                  )}

                  {/* X-axis label */}
                  {showLabel && (
                    <text
                      x={centerX}
                      y={chartHeight - 8}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={isHovered ? 700 : 500}
                      fill={isHovered ? '#262321' : '#778091'}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {point.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </section>
  );
}
