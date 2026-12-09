import React, { useState } from 'react';
import { formatIndianAmount } from '../utils/formatters';

export interface MonthlyPoint {
  month: string;
  label: string;
  estL: number;
  recL: number;
}

interface TrendLineChartCardProps {
  title: string;
  subtitle: string;
  points: MonthlyPoint[];
  onMonthClick?: (point: MonthlyPoint) => void;
}

export const TrendLineChartCard: React.FC<TrendLineChartCardProps> = ({
  title,
  subtitle,
  points,
  onMonthClick,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 960;
  const height = 220;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const avgEstL =
    points.length > 0 ? points.reduce((s, p) => s + p.estL, 0) / points.length : 0;
  const avgRecL =
    points.length > 0 ? points.reduce((s, p) => s + p.recL, 0) / points.length : 0;

  const rawMax = Math.max(
    4,
    avgEstL,
    avgRecL,
    ...points.flatMap((p) => [p.estL, p.recL])
  );

  // Choose clean step size for 4-5 evenly spaced Y gridlines
  const targetStep = rawMax / 4;
  const stepOptions = [1, 2, 5, 10, 15, 20, 25, 50, 100];
  const step = stepOptions.find((s) => s >= targetStep) ?? Math.ceil(targetStep / 50) * 50;
  const yMax = Math.max(step * 2, Math.ceil((rawMax * 1.08) / step) * step);
  const yTicks: number[] = [];
  for (let t = 0; t <= yMax; t += step) {
    yTicks.push(t);
  }

  const getX = (i: number) =>
    points.length <= 1 ? padLeft + plotW / 2 : padLeft + (i / (points.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (Math.max(0, val) / yMax) * plotH;

  const estPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.estL).toFixed(1)}`)
    .join(' ');

  const recPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.recL).toFixed(1)}`)
    .join(' ');

  const yAvgEst = getY(avgEstL);
  const yAvgRec = getY(avgRecL);
  const avgTooClose = Math.abs(yAvgEst - yAvgRec) < 13;
  const estAvgLabelY = avgTooClose
    ? yAvgEst <= yAvgRec
      ? yAvgEst - 5
      : yAvgEst + 11
    : yAvgEst - 5;
  const recAvgLabelY = avgTooClose
    ? yAvgRec < yAvgEst
      ? yAvgRec - 5
      : yAvgRec + 11
    : yAvgRec - 5;

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
            {title}
          </h3>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-slate-600 dark:text-slate-300 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-[2.5px] rounded-full bg-[#2B5B84] dark:bg-sky-400"
              aria-hidden="true"
            />
            Estimates raised
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-[2.5px] rounded-full bg-[#248A5A] dark:bg-emerald-400"
              aria-hidden="true"
            />
            Received
          </span>
          {points.length > 0 && (
            <>
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <span
                  className="w-3.5 border-t-2 border-dashed border-[#2B5B84] dark:border-sky-400"
                  aria-hidden="true"
                />
                Avg est ({formatIndianAmount(avgEstL * 100000)})
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <span
                  className="w-3.5 border-t-2 border-dashed border-[#248A5A] dark:border-emerald-400"
                  aria-hidden="true"
                />
                Avg rec ({formatIndianAmount(avgRecL * 100000)})
              </span>
            </>
          )}
        </div>
      </div>

      <div className="mt-3 relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[640px] h-auto select-none"
          role="img"
          aria-label={title}
        >
          {/* Y grid lines & labels */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[11px] tabular-nums"
                >
                  {tick === 0 ? '₹0L' : tick >= 100 ? `₹${(tick / 100).toFixed(2)} Cr` : `₹${tick}L`}
                </text>
              </g>
            );
          })}

          {/* X-axis tick labels every 2 months */}
          {points.map((p, i) => {
            if (i % 2 !== 0) return null;
            return (
              <text
                key={p.month}
                x={getX(i)}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[11px]"
              >
                {p.label}
              </text>
            );
          })}

          {/* Hover vertical guideline */}
          {hoverIdx !== null && (
            <line
              x1={getX(hoverIdx)}
              x2={getX(hoverIdx)}
              y1={padTop}
              y2={padTop + plotH}
              className="stroke-slate-300 dark:stroke-slate-700"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          )}

          {/* Monthly Average Reference Lines (Estimated & Received) */}
          {points.length > 0 && (
            <>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={yAvgEst}
                y2={yAvgEst}
                className="stroke-[#2B5B84] dark:stroke-sky-400"
                strokeOpacity="0.65"
                strokeDasharray="5 4"
                strokeWidth="1.5"
              />
              <text
                x={width - padRight - 2}
                y={Math.max(padTop + 9, estAvgLabelY)}
                textAnchor="end"
                className="fill-[#2B5B84] dark:fill-sky-400 text-[10.5px] font-medium tabular-nums"
              >
                Avg est: ₹{avgEstL.toFixed(1)}L
              </text>

              <line
                x1={padLeft}
                x2={width - padRight}
                y1={yAvgRec}
                y2={yAvgRec}
                className="stroke-[#248A5A] dark:stroke-emerald-400"
                strokeOpacity="0.65"
                strokeDasharray="5 4"
                strokeWidth="1.5"
              />
              <text
                x={width - padRight - 2}
                y={Math.min(padTop + plotH - 3, recAvgLabelY)}
                textAnchor="end"
                className="fill-[#248A5A] dark:fill-emerald-400 text-[10.5px] font-medium tabular-nums"
              >
                Avg rec: ₹{avgRecL.toFixed(1)}L
              </text>
            </>
          )}

          {/* Series lines */}
          {points.length > 0 && (
            <>
              <path
                d={estPath}
                fill="none"
                className="stroke-[#2B5B84] dark:stroke-sky-400"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <path
                d={recPath}
                fill="none"
                className="stroke-[#248A5A] dark:stroke-emerald-400"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Interactive hit columns & active dots */}
          {points.map((p, i) => {
            const x = getX(i);
            const colW = points.length > 1 ? plotW / (points.length - 1) : plotW;
            const isHovered = hoverIdx === i;
            return (
              <g key={p.month}>
                {isHovered && (
                  <>
                    <circle
                      cx={x}
                      cy={getY(p.estL)}
                      r="4.5"
                      className="fill-[#2B5B84] dark:fill-sky-400 stroke-white dark:stroke-slate-900"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={x}
                      cy={getY(p.recL)}
                      r="4.5"
                      className="fill-[#248A5A] dark:fill-emerald-400 stroke-white dark:stroke-slate-900"
                      strokeWidth="1.5"
                    />
                  </>
                )}
                <rect
                  x={x - colW / 2}
                  y={padTop}
                  width={colW}
                  height={plotH + padBottom}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onClick={() => onMonthClick?.(p)}
                />
              </g>
            );
          })}
        </svg>

        {hovered && hoverIdx !== null && (
          <div
            className="pointer-events-none absolute top-2 bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white text-[11.5px] px-3 py-1.5 rounded-md shadow-sm tabular-nums whitespace-nowrap"
            style={{
              left: `${Math.min(78, Math.max(8, (hoverIdx / Math.max(1, points.length - 1)) * 88))}%`,
            }}
          >
            <span className="font-semibold">{hovered.label}</span>
            <span className="mx-2 text-slate-400">·</span>
            <span>Estimates: {formatIndianAmount(hovered.estL * 100000)}</span>
            <span className="mx-2 text-slate-400">·</span>
            <span>Received: {formatIndianAmount(hovered.recL * 100000)}</span>
          </div>
        )}
      </div>
    </div>
  );
};
