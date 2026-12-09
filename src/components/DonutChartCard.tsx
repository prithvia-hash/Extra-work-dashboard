import React, { useMemo, useState } from 'react';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  sharePct: string;
  subLabel?: string;
  color: string;
}

interface DonutChartCardProps {
  title: string;
  subtitle: string;
  centerValue: string;
  centerLabel: string;
  slices: DonutSlice[];
  onSliceClick?: (slice: DonutSlice) => void;
}

interface CalloutItem {
  id: string;
  color: string;
  displayValue: string;
  sharePct: string;
  ax: number;
  ay: number;
  ex: number;
  ey: number;
  tx: number;
  labelY: number;
  isRight: boolean;
  slice: DonutSlice;
}

function resolveVerticalOverlap(items: CalloutItem[], minGap: number, minY: number, maxY: number) {
  if (items.length === 0) return;
  items.sort((a, b) => a.ey - b.ey);
  for (let i = 0; i < items.length; i++) {
    items[i].labelY = Math.max(minY, Math.min(maxY, items[i].ey));
    if (i > 0 && items[i].labelY - items[i - 1].labelY < minGap) {
      items[i].labelY = items[i - 1].labelY + minGap;
    }
  }
  const last = items[items.length - 1];
  if (last.labelY > maxY) {
    last.labelY = maxY;
    for (let i = items.length - 2; i >= 0; i--) {
      if (items[i + 1].labelY - items[i].labelY < minGap) {
        items[i].labelY = items[i + 1].labelY - minGap;
      }
    }
  }
  if (items[0].labelY < minY) {
    items[0].labelY = minY;
    for (let i = 1; i < items.length; i++) {
      if (items[i].labelY - items[i - 1].labelY < minGap) {
        items[i].labelY = items[i - 1].labelY + minGap;
      }
    }
  }
}

export const DonutChartCard: React.FC<DonutChartCardProps> = ({
  title,
  subtitle,
  centerValue,
  centerLabel,
  slices,
  onSliceClick,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = slices.reduce((s, d) => s + Math.max(0, d.value), 0);

  const svgW = 340;
  const svgH = 224;
  const cx = svgW / 2;
  const cy = svgH / 2;
  const r = 56;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * r;

  const { segments, callouts } = useMemo(() => {
    const nonZero = slices.filter((s) => s.value > 0);
    const gapPx = nonZero.length > 1 ? 2 : 0;

    let cumulativeFraction = 0;
    const builtSegments = slices.map((slice) => {
      const fraction = total > 0 ? Math.max(0, slice.value) / total : 0;
      const midFraction = cumulativeFraction + fraction / 2;
      const rawLength = fraction * circumference;
      const visibleLength = Math.max(0, rawLength - (fraction > 0 ? gapPx : 0));
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        ...slice,
        fraction,
        midFraction,
        visibleLength,
        dashOffset,
      };
    });

    const outerR = r + strokeWidth / 2;
    const anchorR = outerR + 2;
    const elbowR = outerR + 14;

    const rightItems: CalloutItem[] = [];
    const leftItems: CalloutItem[] = [];

    for (const seg of builtSegments) {
      if (seg.visibleLength <= 0 || seg.fraction <= 0) continue;
      const angle = -Math.PI / 2 + seg.midFraction * 2 * Math.PI;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const ax = cx + anchorR * cosA;
      const ay = cy + anchorR * sinA;
      const ex = cx + elbowR * cosA;
      const ey = cy + elbowR * sinA;
      const isRight = cosA >= -0.001;
      const minClearanceX = Math.abs(ey - cy) < outerR ? outerR + 18 : 26;
      const tx = isRight
        ? Math.max(ex + 8, cx + minClearanceX)
        : Math.min(ex - 8, cx - minClearanceX);

      const item: CalloutItem = {
        id: seg.id,
        color: seg.color,
        displayValue: seg.displayValue,
        sharePct: seg.sharePct,
        ax,
        ay,
        ex,
        ey,
        tx,
        labelY: ey,
        isRight,
        slice: seg,
      };
      if (isRight) {
        rightItems.push(item);
      } else {
        leftItems.push(item);
      }
    }

    resolveVerticalOverlap(rightItems, 16, 14, svgH - 14);
    resolveVerticalOverlap(leftItems, 16, 14, svgH - 14);

    return {
      segments: builtSegments,
      callouts: [...rightItems, ...leftItems],
    };
  }, [slices, total, circumference, cx, cy, r, strokeWidth, svgH]);

  const hoveredSlice = segments.find((s) => s.id === hoveredId) || null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
          {title}
        </h3>
        <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      <div className="mt-4 flex flex-col sm:flex-row items-center gap-4">
        {/* SVG Donut with Direct Data Callout Labels */}
        <div className="relative shrink-0 w-full max-w-[330px]">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label={title}
          >
            <g transform={`rotate(-90 ${cx} ${cy})`}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                className="stroke-slate-100 dark:stroke-slate-800"
                strokeWidth={strokeWidth}
              />
              {segments.map((seg) => {
                if (seg.visibleLength <= 0) return null;
                const isHovered = hoveredId === seg.id;
                const isDimmed = hoveredId !== null && !isHovered;
                return (
                  <circle
                    key={seg.id}
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={`${seg.visibleLength} ${circumference}`}
                    strokeDashoffset={seg.dashOffset}
                    className="transition-all duration-150 cursor-pointer"
                    style={{ opacity: isDimmed ? 0.42 : 1 }}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSliceClick?.(seg)}
                  />
                );
              })}
            </g>

            {/* Data callout lines & labels */}
            {callouts.map((c) => {
              const isHovered = hoveredId === c.id;
              const isDimmed = hoveredId !== null && !isHovered;
              return (
                <g
                  key={`lbl-${c.id}`}
                  className="cursor-pointer transition-opacity duration-150"
                  style={{ opacity: isDimmed ? 0.38 : 1 }}
                  onMouseEnter={() => setHoveredId(c.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSliceClick?.(c.slice)}
                >
                  <polyline
                    points={`${c.ax.toFixed(1)},${c.ay.toFixed(1)} ${c.ex.toFixed(1)},${c.ey.toFixed(1)} ${c.tx.toFixed(1)},${c.labelY.toFixed(1)}`}
                    fill="none"
                    stroke={c.color}
                    strokeWidth={isHovered ? 1.7 : 1.15}
                    strokeOpacity={0.85}
                  />
                  <circle cx={c.ax} cy={c.ay} r={2} fill={c.color} />
                  <text
                    x={c.tx + (c.isRight ? 4 : -4)}
                    y={c.labelY + 3.5}
                    textAnchor={c.isRight ? 'start' : 'end'}
                    className="text-[10.5px] tabular-nums"
                  >
                    <tspan className="font-semibold fill-slate-800 dark:fill-slate-100">
                      {c.displayValue}
                    </tspan>
                    <tspan className="fill-slate-500 dark:fill-slate-400">
                      {` (${c.sharePct})`}
                    </tspan>
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
            <span className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums leading-tight">
              {hoveredSlice ? hoveredSlice.displayValue : centerValue}
            </span>
            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[82px] truncate">
              {hoveredSlice ? hoveredSlice.label : centerLabel}
            </span>
            {hoveredSlice?.subLabel && (
              <span className="text-[9.5px] text-slate-400 dark:text-slate-400 mt-0.5 max-w-[86px] truncate tabular-nums">
                {hoveredSlice.subLabel}
              </span>
            )}
          </div>
        </div>

        {/* Interactive Legend */}
        <div className="w-full flex-1 space-y-1 min-w-0">
          {segments.map((seg) => {
            const isHovered = hoveredId === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSliceClick?.(seg)}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                  isHovered
                    ? 'bg-slate-100/90 dark:bg-slate-800'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-[12.5px] text-slate-700 dark:text-slate-300 truncate">
                      {seg.label}
                    </span>
                    {seg.subLabel && (
                      <span className="block text-[10.5px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {seg.subLabel}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-2.5 shrink-0 tabular-nums">
                  <span className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-100">
                    {seg.displayValue}
                  </span>
                  <span className="text-[11.5px] text-slate-500 dark:text-slate-400 w-10 text-right">
                    {seg.sharePct}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
