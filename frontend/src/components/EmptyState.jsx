import { Link } from 'react-router-dom';

export default function EmptyState({ icon: Icon, title, description, actionLabel, actionTo, onAction }) {
  return (
    <div className="card p-10 text-center flex flex-col items-center gap-3">
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-primary-50 text-brand flex items-center justify-center">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <div>
        <p className="font-bold text-slate-900 text-base">{title}</p>
        {description && <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">{description}</p>}
      </div>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="btn-primary btn-sm mt-1">
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionTo && (
        <button type="button" onClick={onAction} className="btn-primary btn-sm mt-1">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
