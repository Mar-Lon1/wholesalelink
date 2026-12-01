const BADGE_STYLES = {
  // Produce Request statuses
  DRAFT: { label: 'Draft', className: 'bg-slate-100 text-slate-700 border border-slate-200' },
  OPEN: { label: 'Open', className: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
  PARTIALLY_FULFILLED: {
    label: 'Partially Fulfilled',
    className: 'bg-blue-50 text-blue-800 border border-blue-200',
  },
  FULFILLED: { label: 'Fulfilled', className: 'bg-green-100 text-green-800 border border-green-200' },
  EXPIRED: { label: 'Expired', className: 'bg-slate-100 text-slate-500 border border-slate-200' },
  CANCELLED: { label: 'Cancelled', className: 'bg-red-50 text-red-700 border border-red-200' },

  // Supply Offer statuses
  PENDING: { label: 'Pending', className: 'bg-amber-100 text-amber-800 border border-amber-200' },
  UNDER_NEGOTIATION: {
    label: 'Under Negotiation',
    className: 'bg-indigo-50 text-indigo-800 border border-indigo-200',
  },
  ACCEPTED: { label: 'Accepted', className: 'bg-green-100 text-green-800 border border-green-200' },
  REJECTED: { label: 'Rejected', className: 'bg-red-50 text-red-700 border border-red-200' },
  WITHDRAWN: { label: 'Withdrawn', className: 'bg-slate-100 text-slate-600 border border-slate-200' },
};

export default function RequestStatusBadge({ status }) {
  const cfg = BADGE_STYLES[status] || {
    label: status || 'Unknown',
    className: 'bg-slate-100 text-slate-600',
  };
  return <span className={`badge whitespace-nowrap ${cfg.className}`}>{cfg.label}</span>;
}
