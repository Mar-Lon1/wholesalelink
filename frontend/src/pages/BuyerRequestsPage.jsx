import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MapPin,
  Calendar,
  Clock,
  ArrowRight,
  Megaphone,
  CheckCircle2,
  X,
} from 'lucide-react';
import { requestsAPI } from '../services/api';
import ApprovalBanner from '../components/ApprovalBanner';
import RequestStatusBadge from '../components/RequestStatusBadge';
import EmptyState from '../components/EmptyState';
import { PageLoader } from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';
import { getProductImage } from '../utils/produceImages';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function BuyerRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [minQty, setMinQty] = useState('');
  const [deliveryBefore, setDeliveryBefore] = useState('');
  const [page, setPage] = useState(1);

  const fetchOpen = useCallback(() => {
    setLoading(true);
    setError('');
    requestsAPI
      .openRequests({
        search: search.trim() || undefined,
        location: location.trim() || undefined,
        minQty: minQty || undefined,
        deliveryBefore: deliveryBefore || undefined,
        page,
        limit: 20,
      })
      .then((res) => {
        setRequests(res.data.data.requests || []);
        setPagination(res.data.data.pagination);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [search, location, minQty, deliveryBefore, page]);

  useEffect(() => {
    const timer = setTimeout(fetchOpen, 250);
    return () => clearTimeout(timer);
  }, [fetchOpen]);

  const hasFilters = search || location || minQty || deliveryBefore;

  function clearFilters() {
    setSearch('');
    setLocation('');
    setMinQty('');
    setDeliveryBefore('');
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-6">
      <ApprovalBanner />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Buyer Produce Requests</h1>
          <p className="text-slate-500 text-sm mt-1">
            Browse verified food vendor procurement requests and submit full or partial-quantity supply offers.
          </p>
        </div>
        <Link to="/my-offers" className="btn-secondary btn-sm self-start sm:self-auto">
          View My Submitted Offers
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="text-xs font-semibold text-slate-500 block mb-1">Produce / Category</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Search tomatoes, yam, plantains..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-500 block mb-1">Delivery Location</label>
          <input
            className="input"
            placeholder="e.g. Accra, Madina"
            value={location}
            onChange={(e) => { setLocation(e.target.value); setPage(1); }}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-500 block mb-1">Min. Quantity</label>
          <input
            type="number"
            min="1"
            className="input"
            placeholder="e.g. 5"
            value={minQty}
            onChange={(e) => { setMinQty(e.target.value); setPage(1); }}
          />
        </div>

        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="text-xs font-semibold text-slate-500 block mb-1">Delivery Before</label>
            <input
              type="date"
              className="input"
              value={deliveryBefore}
              onChange={(e) => { setDeliveryBefore(e.target.value); setPage(1); }}
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              aria-label="Clear filters"
              className="btn-secondary p-2.5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && <ErrorMessage message={error} />}

      {loading ? (
        <PageLoader />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No open buyer requests match your filters"
          description="Check back soon as verified chop bars, restaurants, and caterers publish new bulk produce requests."
          actionLabel={hasFilters ? 'Clear Filters' : undefined}
          onAction={hasFilters ? clearFilters : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((r) => {
            const thumb = r.attachments?.[0]?.dataUrl || getProductImage({ name: r.produceName, category: r.category });
            const pct = Math.min(100, Math.round((r.allocatedQuantity / r.requestedQuantity) * 100));

            return (
              <div key={r.id} className="card overflow-hidden flex flex-col hover:shadow-card transition-shadow">
                <div className="flex gap-3.5 p-4 sm:p-5">
                  <img
                    src={thumb}
                    alt={r.produceName}
                    className="w-24 h-24 rounded-xl object-cover shrink-0 border border-surface-border bg-cream"
                  />
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-slate-400">{r.reference}</span>
                      <RequestStatusBadge status={r.status} />
                    </div>
                    <h2 className="font-extrabold text-slate-900 text-base leading-snug line-clamp-1">
                      {r.produceName}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">
                      Requested by <strong className="text-slate-700">{r.vendor?.profile?.businessName || 'Verified Vendor'}</strong>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-50 text-brand">
                        Need {r.remainingQuantity} {r.unit}
                      </span>
                      {r.preferredPrice && (
                        <span className="text-xs font-semibold text-slate-600">
                          Target: GH₵ {Number(r.preferredPrice).toFixed(2)}/{r.unit}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 flex flex-col gap-3 flex-1">
                  {/* Allocation progress */}
                  {r.allocatedQuantity > 0 && (
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>Allocated: {r.allocatedQuantity} / {r.requestedQuantity} {r.unit}</span>
                        <span className="font-bold text-brand">{pct}% filled</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-brand rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}

                  {r.qualityRequirements && (
                    <p className="text-xs text-slate-600 bg-surface-muted rounded-xl px-3 py-2 line-clamp-2">
                      <strong>Grade / Quality:</strong> {r.qualityRequirements}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> {r.deliveryLocation}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" /> Needed by {formatDate(r.deliveryDate)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                      <Clock className="w-3.5 h-3.5" /> Deadline {formatDate(r.offerDeadline)}
                    </span>
                  </div>

                  <div className="pt-3 mt-auto border-t border-surface-border/70 flex items-center justify-between gap-2">
                    {r.myOffer ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
                        <CheckCircle2 className="w-4 h-4" /> Your offer: {r.myOffer.status}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">
                        {r._count?.offers ?? 0} offer{r._count?.offers === 1 ? '' : 's'} submitted
                      </span>
                    )}

                    <Link to={`/requests/${r.id}`} className="btn-primary btn-sm">
                      {r.myOffer ? 'Manage Offer' : 'Submit Offer'} <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn-secondary btn-sm disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-slate-600">
            Page {page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="btn-secondary btn-sm disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
