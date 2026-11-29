/**
 * Responsive SVG Donut Chart card for Admin Approval / Verification breakdown.
 */
export default function DonutChartCard({
  title,
  subtitle,
  segments = [],
  centerLabel = 'Approved',
  onSegmentClick,
}) {
  const total = segments.reduce((sum, s) => sum + (s.value || 0), 0);
  const approvedSeg = segments[0] || { value: 0 };
  const pct = total > 0 ? Math.round((approvedSeg.value / total) * 100) : 0;

  const size = 148;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="card p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
        {/* Donut SVG */}
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#eef2ef"
              strokeWidth={strokeWidth}
            />
            {total > 0 &&
              segments.map((seg) => {
                if (!seg.value) return null;
                const frac = seg.value / total;
                const dash = frac * circumference;
                const offset = -cumulative * circumference;
                cumulative += frac;
                return (
                  <circle
                    key={seg.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-2xl font-extrabold text-brand-forest leading-none">{pct}%</span>
            <span className="text-[11px] font-semibold text-slate-500 mt-1">{centerLabel}</span>
          </div>
        </div>

        {/* Legend */}
        <div className="flex-1 w-full flex flex-col gap-2.5">
          {segments.map((seg) => {
            const Row = onSegmentClick ? 'button' : 'div';
            return (
              <Row
                key={seg.key}
                type={onSegmentClick ? 'button' : undefined}
                onClick={onSegmentClick ? () => onSegmentClick(seg.key) : undefined}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
                  onSegmentClick ? 'hover:bg-surface-muted cursor-pointer' : ''
                }`}
              >
                <span className="flex items-center gap-2 text-slate-700 font-medium">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  {seg.label}
                </span>
                <span className="font-bold text-slate-900">{seg.value}</span>
              </Row>
            );
          })}
        </div>
      </div>
    </div>
  );
}
