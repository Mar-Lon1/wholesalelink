export default function StatCard({
  id,
  label,
  value,
  icon: Icon,
  iconClassName = 'bg-primary-50 text-brand',
  valueClassName = 'text-slate-900',
  subtitle,
  badges,
  onClick,
  active = false,
}) {
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      id={id}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card p-4 sm:p-5 flex flex-col items-start gap-2.5 text-left transition-all ${
        onClick ? 'hover:shadow-card hover:border-brand/40 cursor-pointer' : ''
      } ${active ? 'ring-2 ring-brand bg-primary-50/40' : ''}`}
    >
      <div className="w-full flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        {Icon && (
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconClassName}`}>
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        )}
      </div>

      <p className={`text-2xl sm:text-3xl font-extrabold tracking-tight leading-none ${valueClassName}`}>
        {value}
      </p>

      {subtitle && <p className="text-xs text-slate-500 leading-snug">{subtitle}</p>}

      {badges && badges.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {badges.map((b) => (
            <span key={b.label} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${b.className}`}>
              {b.label}
            </span>
          ))}
        </div>
      )}
    </Wrapper>
  );
}
