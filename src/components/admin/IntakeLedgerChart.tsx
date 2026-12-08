import React, { useMemo, useState } from 'react';
import type { DailyIntakePoint } from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';

interface IntakeLedgerChartProps {
  series: DailyIntakePoint[];
  periodLabel: string;
}

type ChartMetric = 'aed' | 'units';

export const IntakeLedgerChart: React.FC<IntakeLedgerChartProps> = ({
  series,
  periodLabel,
}) => {
  const [metric, setMetric] = useState<ChartMetric>('aed');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartStats = useMemo(() => {
    const maxVal = series.reduce((highest, pt) => {
      const v = metric === 'aed' ? pt.totalAed : pt.units;
      return Math.max(highest, v);
    }, 0);

    const safeMax = maxVal > 0 ? maxVal : metric === 'aed' ? 5000 : 5;
    const stepBase = metric === 'aed' ? 500 : 1;
    const niceMax = Math.max(stepBase * 4, Math.ceil(safeMax / (stepBase * 4)) * (stepBase * 4));
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(niceMax * r));

    const totalOrders = series.reduce((sum, p) => sum + p.orders, 0);
    const totalUnits = series.reduce((sum, p) => sum + p.units, 0);
    const totalAed = series.reduce((sum, p) => sum + p.totalAed, 0);

    return { niceMax, ticks, totalOrders, totalUnits, totalAed };
  }, [series, metric]);

  const svgWidth = 680;
  const svgHeight = 224;
  const padLeft = 12;
  const padRight = 64;
  const padTop = 16;
  const padBottom = 28;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const colCount = Math.max(series.length, 1);
  const slotWidth = plotWidth / colCount;
  const barWidth = Math.min(26, Math.max(8, slotWidth * 0.56));
  const labelStride = series.length > 14 ? 5 : series.length > 10 ? 2 : 1;

  const hoveredPoint = hoveredIdx !== null ? (series[hoveredIdx] ?? null) : null;

  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Daily intake ledger
          </h2>
          <p className="mt-1 text-xs font-normal text-[#6B7280] tabular-nums">
            {periodLabel} · {chartStats.totalOrders} orders · {chartStats.totalUnits} units ·{' '}
            {formatAed(chartStats.totalAed)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {metric === 'aed' && (
            <div className="flex items-center gap-3 text-xs font-normal text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-[#0E74B0]" />
                <span>Settled</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-[#CBD5E1]" />
                <span>Pipeline</span>
              </span>
            </div>
          )}

          <div
            role="group"
            aria-label="Chart metric"
            className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5"
          >
            <button
              type="button"
              onClick={() => setMetric('aed')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                metric === 'aed'
                  ? 'bg-white text-[#111827] shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Value (AED)
            </button>
            <button
              type="button"
              onClick={() => setMetric('units')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                metric === 'units'
                  ? 'bg-white text-[#111827] shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Units
            </button>
          </div>
        </div>
      </div>

      {/* SVG Plot */}
      <div className="relative mt-4">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-56 w-full select-none"
          role="img"
          aria-label="Daily smartphone intake ledger chart"
        >
          {/* Horizontal Gridlines & Right-Aligned Mono Y-Axis Labels */}
          {chartStats.ticks.map((tickValue) => {
            const ratio = tickValue / chartStats.niceMax;
            const y = padTop + plotHeight * (1 - ratio);
            const formattedTick =
              metric === 'aed'
                ? tickValue >= 1000
                  ? `${(tickValue / 1000).toFixed(tickValue % 1000 === 0 ? 0 : 1)}k`
                  : String(tickValue)
                : String(tickValue);

            return (
              <g key={tickValue}>
                <line
                  x1={padLeft}
                  x2={padLeft + plotWidth}
                  y1={y}
                  y2={y}
                  stroke="#E4E7EC"
                  strokeWidth={1}
                  strokeDasharray={tickValue === 0 ? undefined : '2 3'}
                />
                <text
                  x={svgWidth - 4}
                  y={y + 4}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {metric === 'aed' && tickValue > 0 ? `AED ${formattedTick}` : formattedTick}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {series.map((pt, idx) => {
            const centerX = padLeft + idx * slotWidth + slotWidth / 2;
            const barX = centerX - barWidth / 2;
            const baselineY = padTop + plotHeight;
            const isHovered = hoveredIdx === idx;

            const totalVal = metric === 'aed' ? pt.totalAed : pt.units;
            const settledVal = metric === 'aed' ? pt.settledAed : pt.units;

            const totalH =
              totalVal > 0 ? Math.max(3, (totalVal / chartStats.niceMax) * plotHeight) : 0;
            const settledH =
              settledVal > 0 ? Math.round((settledVal / totalVal) * totalH) : 0;
            const pipelineH = Math.max(0, totalH - settledH);

            const showDateLabel = idx % labelStride === 0 || idx === series.length - 1;

            return (
              <g
                key={pt.dateKey}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                className="cursor-pointer"
              >
                {/* Invisible hit column for effortless hover */}
                <rect
                  x={padLeft + idx * slotWidth}
                  y={padTop}
                  width={slotWidth}
                  height={plotHeight + 4}
                  fill={isHovered ? '#F4F6F8' : 'transparent'}
                  rx={4}
                />

                {totalH === 0 ? (
                  <rect
                    x={barX}
                    y={baselineY - 2}
                    width={barWidth}
                    height={2}
                    rx={1}
                    fill="#E4E7EC"
                  />
                ) : metric === 'aed' ? (
                  <>
                    {pipelineH > 0 && (
                      <rect
                        x={barX}
                        y={baselineY - totalH}
                        width={barWidth}
                        height={pipelineH}
                        rx={settledH === 0 ? 3 : 2}
                        fill={isHovered ? '#94A3B8' : '#CBD5E1'}
                      />
                    )}
                    {settledH > 0 && (
                      <rect
                        x={barX}
                        y={baselineY - settledH}
                        width={barWidth}
                        height={settledH}
                        rx={pipelineH === 0 ? 3 : 2}
                        fill={isHovered ? '#0B5E90' : '#0E74B0'}
                      />
                    )}
                  </>
                ) : (
                  <rect
                    x={barX}
                    y={baselineY - totalH}
                    width={barWidth}
                    height={totalH}
                    rx={3}
                    fill={isHovered ? '#0B5E90' : '#0E74B0'}
                  />
                )}

                {showDateLabel && (
                  <text
                    x={centerX}
                    y={svgHeight - 6}
                    textAnchor="middle"
                    fill={isHovered ? '#111827' : '#6B7280'}
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {pt.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Floating Tooltip */}
        {hoveredPoint && hoveredIdx !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs shadow-sm"
            style={{
              left: `${Math.min(72, Math.max(2, (hoveredIdx / Math.max(series.length - 1, 1)) * 72))}%`,
            }}
          >
            <p className="font-medium text-[#111827]">{hoveredPoint.fullLabel}</p>
            <div className="mt-1 space-y-0.5 font-mono text-[11px] text-[#4B5563] tabular-nums">
              <p>
                {hoveredPoint.orders} order{hoveredPoint.orders === 1 ? '' : 's'} ·{' '}
                {hoveredPoint.units} unit{hoveredPoint.units === 1 ? '' : 's'}
              </p>
              <p className="text-[#0B6499]">Settled: {formatAed(hoveredPoint.settledAed)}</p>
              <p>Pipeline: {formatAed(hoveredPoint.pipelineAed)}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
