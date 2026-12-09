import React from 'react';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export interface ComparisonBarItem {
  label: string;
  value: number;
  color?: string;
  secondaryLabel?: string;
  secondaryValue?: number;
  secondaryColor?: string;
}

export const CHART_PALETTE = [
  '#2563eb', // Blue
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#7c3aed', // Violet
  '#0891b2', // Cyan
];

export const DonutBreakdownChart: React.FC<{
  title: string;
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  currencySuffix?: string;
  emptyLabel?: string;
  printMode?: boolean;
}> = ({
  title,
  slices,
  centerLabel,
  centerValue,
  currencySuffix = '',
  emptyLabel = '—',
  printMode = false,
}) => {
  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const arcs = positiveSlices.map((s) => {
    const fraction = total > 0 ? s.value / total : 0;
    const dashLen = fraction * circumference;
    const arc = {
      ...s,
      pct: Math.round(fraction * 1000) / 10,
      dashArray: `${dashLen} ${circumference}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += dashLen;
    return arc;
  });

  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)]';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';

  return (
    <div className={`rounded-xl p-3.5 ${surfaceCls}`}>
      <div className="text-xs font-extrabold mb-3">{title}</div>
      {total <= 0 ? (
        <div className={`py-6 text-center text-xs ${mutedCls}`}>{emptyLabel}</div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-[124px] h-[124px] shrink-0">
            <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
              <circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke={printMode ? '#e2e8f0' : 'rgba(148,163,184,0.22)'}
                strokeWidth="15"
              />
              {arcs.map((arc, i) => (
                <circle
                  key={`${arc.label}-${i}`}
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="15"
                  strokeDasharray={arc.dashArray}
                  strokeDashoffset={arc.dashOffset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span className={`text-[9px] font-bold leading-tight ${mutedCls}`}>
                {centerLabel}
              </span>
              <span className="text-[11px] font-extrabold tabular-nums leading-tight mt-0.5">
                {centerValue}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-1.5 text-xs">
            {arcs.map((arc, i) => (
              <div key={`${arc.label}-leg-${i}`} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: arc.color }}
                  />
                  <span className="font-bold truncate">{arc.label}</span>
                </div>
                <div className="font-extrabold tabular-nums shrink-0 text-[11px]">
                  {arc.value.toLocaleString()} {currencySuffix}{' '}
                  <span className={mutedCls}>({arc.pct.toFixed(1)}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const ComparisonBarChart: React.FC<{
  title: string;
  items: ComparisonBarItem[];
  currencySuffix?: string;
  emptyLabel?: string;
  primaryLegend?: string;
  secondaryLegend?: string;
  printMode?: boolean;
}> = ({
  title,
  items,
  currencySuffix = '',
  emptyLabel = '—',
  primaryLegend,
  secondaryLegend,
  printMode = false,
}) => {
  const maxVal = Math.max(
    1,
    ...items.map((it) => Math.max(it.value || 0, it.secondaryValue || 0))
  );

  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)]';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';
  const trackCls = printMode ? 'bg-slate-200' : 'bg-slate-200 dark:bg-slate-700/80';

  return (
    <div className={`rounded-xl p-3.5 ${surfaceCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="text-xs font-extrabold">{title}</div>
        {(primaryLegend || secondaryLegend) && (
          <div className={`flex items-center gap-3 text-[10px] font-bold ${mutedCls}`}>
            {primaryLegend && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-blue-600" />
                <span>{primaryLegend}</span>
              </span>
            )}
            {secondaryLegend && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-amber-500" />
                <span>{secondaryLegend}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className={`py-6 text-center text-xs ${mutedCls}`}>{emptyLabel}</div>
      ) : (
        <div className="space-y-2.5">
          {items.map((it, idx) => {
            const pct1 = Math.max(0, Math.min(100, (it.value / maxVal) * 100));
            const hasSec = it.secondaryValue !== undefined;
            const pct2 = hasSec
              ? Math.max(0, Math.min(100, ((it.secondaryValue || 0) / maxVal) * 100))
              : 0;
            const barColor1 = it.color || CHART_PALETTE[idx % CHART_PALETTE.length];
            const barColor2 = it.secondaryColor || '#f59e0b';

            return (
              <div key={`${it.label}-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold truncate">{it.label}</span>
                  <span className="font-extrabold tabular-nums shrink-0 text-[11px]">
                    {it.value.toLocaleString()} {currencySuffix}
                    {hasSec && (
                      <span className={`ms-2 ${mutedCls}`}>
                        / {(it.secondaryValue || 0).toLocaleString()} {currencySuffix}
                      </span>
                    )}
                  </span>
                </div>
                <div className={`w-full h-2 rounded-full overflow-hidden ${trackCls}`}>
                  <div
                    style={{ width: `${pct1}%`, backgroundColor: barColor1 }}
                    className="h-full rounded-full"
                  />
                </div>
                {hasSec && (it.secondaryValue || 0) > 0 && (
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${trackCls}`}>
                    <div
                      style={{ width: `${pct2}%`, backgroundColor: barColor2 }}
                      className="h-full rounded-full"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ProfitBridgeChart: React.FC<{
  title: string;
  bars: Array<{ label: string; value: number; color: string }>;
  currencySuffix?: string;
  printMode?: boolean;
}> = ({ title, bars, currencySuffix = '', printMode = false }) => {
  const maxAbs = Math.max(1, ...bars.map((b) => Math.abs(b.value || 0)));
  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)]';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';
  const gridStroke = printMode ? '#cbd5e1' : 'rgba(148,163,184,0.28)';

  const svgW = 540;
  const svgH = 148;
  const padX = 18;
  const barSlotW = (svgW - padX * 2) / Math.max(1, bars.length);
  const barW = Math.min(48, barSlotW * 0.56);

  return (
    <div className={`rounded-xl p-3.5 ${surfaceCls}`}>
      <div className="text-xs font-extrabold mb-2.5">{title}</div>
      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-36 block">
          {[28, 66, 104, 138].map((yPos) => (
            <line
              key={yPos}
              x1={padX}
              y1={yPos}
              x2={svgW - padX}
              y2={yPos}
              stroke={gridStroke}
              strokeWidth="1"
              strokeDasharray={yPos === 138 ? undefined : '3 3'}
            />
          ))}

          {bars.map((b, idx) => {
            const h = Math.max(4, Math.round((Math.abs(b.value || 0) / maxAbs) * 108));
            const x = padX + idx * barSlotW + (barSlotW - barW) / 2;
            const y = 138 - h;
            return (
              <rect
                key={`${b.label}-${idx}`}
                x={x}
                y={y}
                width={barW}
                height={h}
                rx="6"
                fill={b.color}
              />
            );
          })}
        </svg>
      </div>
      <div
        className="grid gap-1.5 text-center mt-1.5"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }}
      >
        {bars.map((b, idx) => (
          <div key={`${b.label}-cap-${idx}`} className="min-w-0">
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: b.color }}
              />
              <span className={`truncate ${mutedCls}`}>{b.label}</span>
            </div>
            <div className="text-[11px] font-extrabold tabular-nums mt-0.5 truncate">
              {b.value.toLocaleString()} {currencySuffix}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
