import { useId } from 'react';

function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Clean, responsive SVG smooth area/line chart card.
 * Supports 1 or 2 series cleanly without heavy charting dependencies.
 */
export default function AreaChartCard({
  title,
  subtitle,
  rightSlot,
  data = [],
  series = [{ key: 'value', label: 'Sales', color: '#167943' }],
  formatValue = (v) => String(v),
  emptyMessage = 'No data available for this period yet.',
}) {
  const uid = useId().replace(/:/g, '');
  const width = 560;
  const height = 210;
  const pad = { top: 24, right: 18, bottom: 28, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues = data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0));
  const maxVal = Math.max(...allValues, 0);
  const hasRealData = data.length > 0 && maxVal > 0;
  const yMax = hasRealData ? Math.ceil(maxVal * 1.15) : 10;

  const yTicks = [0, 0.33, 0.66, 1].map((ratio) => Math.round(yMax * ratio));

  function getPoints(seriesKey) {
    if (data.length === 0) return [];
    return data.map((item, idx) => {
      const val = Number(item[seriesKey]) || 0;
      const x =
        data.length === 1
          ? pad.left + plotW / 2
          : pad.left + (idx / (data.length - 1)) * plotW;
      const y = pad.top + plotH - (val / yMax) * plotH;
      return { x, y, val, label: item.label };
    });
  }

  const primaryPoints = getPoints(series[0].key);
  const peakPoint =
    hasRealData && primaryPoints.length > 0
      ? primaryPoints.reduce((best, p) => (p.val > best.val ? p : best), primaryPoints[0])
      : null;

  return (
    <div className="card p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          {series.length > 1 && (
            <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
              {series.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>
          )}
          {rightSlot}
        </div>
      </div>

      {!hasRealData ? (
        <div className="h-48 rounded-xl bg-surface-muted border border-dashed border-surface-border flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-slate-500">{emptyMessage}</p>
          <p className="text-xs text-slate-400 mt-1">
            Real activity will plot here automatically as orders and accounts are recorded.
          </p>
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-56"
            role="img"
            aria-label={title}
          >
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                </linearGradient>
              ))}
            </defs>

            {/* Horizontal grid lines & Y ticks */}
            {yTicks.map((tick, idx) => {
              const y = pad.top + plotH - (tick / yMax) * plotH;
              return (
                <g key={idx}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="#e5ebe6"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#94a3b8"
                    fontSize="10"
                    fontWeight="500"
                  >
                    {tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : tick}
                  </text>
                </g>
              );
            })}

            {/* Series areas & lines */}
            {series.map((s, sIdx) => {
              const pts = getPoints(s.key);
              const linePath = buildSmoothPath(pts);
              const areaPath =
                pts.length > 1
                  ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
                  : '';

              return (
                <g key={s.key}>
                  {areaPath && <path d={areaPath} fill={`url(#grad-${uid}-${s.key})`} />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={sIdx === 0 ? '2.5' : '2'}
                      strokeLinecap="round"
                    />
                  )}
                  {pts.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={sIdx === 0 ? 3.5 : 3}
                      fill="#ffffff"
                      stroke={s.color}
                      strokeWidth="2"
                    />
                  ))}
                </g>
              );
            })}

            {/* Peak callout pill for single-series charts */}
            {series.length === 1 && peakPoint && (
              <g>
                <rect
                  x={Math.min(Math.max(peakPoint.x - 42, pad.left), width - pad.right - 88)}
                  y={Math.max(peakPoint.y - 28, 2)}
                  width="86"
                  height="20"
                  rx="6"
                  fill="#103726"
                />
                <text
                  x={Math.min(Math.max(peakPoint.x - 42, pad.left), width - pad.right - 88) + 43}
                  y={Math.max(peakPoint.y - 28, 2) + 13}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="10"
                  fontWeight="700"
                >
                  {formatValue(peakPoint.val)}
                </text>
              </g>
            )}

            {/* X-axis labels */}
            {primaryPoints.map((pt, idx) => (
              <text
                key={idx}
                x={pt.x}
                y={height - 6}
                textAnchor="middle"
                fill="#64748b"
                fontSize="10"
                fontWeight="500"
              >
                {pt.label}
              </text>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}
