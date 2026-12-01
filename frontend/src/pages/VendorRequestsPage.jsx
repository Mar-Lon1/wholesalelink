import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Calendar,
  MapPin,
  FileText,
  Edit3,
  XCircle,
  Send,
  ArrowRight,
  Users,
} from 'lucide-react';
import { requestsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ApprovalBanner from '../components/ApprovalBanner';
import RequestStatusBadge from '../components/RequestStatusBadge';
import EmptyState from '../components/EmptyState';
import { PageLoader } from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';
import { getProductImage } from '../utils/produceImages';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'PARTIALLY_FULFILLED', label: 'Partially Fulfilled' },
  { value: 'FULFILLED', label: 'Fulfilled' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function VendorRequestsPage() {
  const { user } = useAuth();
  const isApproved = user?.approvalStatus === 'APPROVED';

  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const fetchRequests = useCallback(() => {
    setLoading(true);
    setError('');
    requestsAPI
      .myRequests({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        page,
        limit: 20,
      })
      .then((res) => {
        setRequests(res.data.data.requests || []);
        setPagination(res.data.data.pagination);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [statusFilter, search, page]);

  useEffect(() => {
    const timer = setTimeout(fetchRequests, 200);
    return () => clearTimeout(timer);
  }, [fetchRequests]);

  async function handlePublish(reqItem) {
    setActionId(reqItem.id);
    setError('');
    try {
      await requestsAPI.update(reqItem.id, { status: 'OPEN' });
      setFeedback(`Request ${reqItem.reference} published to verified farmers!`);
      setTimeout(() => setFeedback(''), 4000);
      fetchRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionId(null);
    }
  }

  async function handleCancel(reqItem) {
    if (!window.confirm(`Cancel produce request ${reqItem.reference}? Pending farmer offers will expire.`)) {
      return;
    }
    setActionId(reqItem.id);
    setError('');
    try {
      await requestsAPI.cancel(reqItem.id);
      setFeedback(`Request ${reqItem.reference} cancelled.`);
      setTimeout(() => setFeedback(''), 4000);
      fetchRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ApprovalBanner />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Request Produce</h1>
          <p className="text-slate-500 text-sm mt-1">
            Publish bulk farm produce requests, compare supply quotations from verified farmers, and convert accepted offers into orders.
          </p>
        </div>

        {isApproved ? (
          <Link to="/requests/new" id="new-produce-request-btn" className="btn-primary self-start sm:self-auto">
            <Plus className="w-4 h-4" /> New Produce Request
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="btn-primary self-start sm:self-auto opacity-50 cursor-not-allowed"
            title="Admin approval required to publish produce requests"
          >
            <Plus className="w-4 h-4" /> New Produce Request
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || 'ALL'}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === tab.value
                  ? 'bg-brand text-white'
                  : 'bg-surface-muted text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search produce or reference..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl font-medium">
          {feedback}
        </div>
      )}
      {error && <ErrorMessage message={error} />}

      {loading ? (
        <PageLoader />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No produce requests yet"
          description="Tell verified Ghanaian farmers exactly what produce, quantity, grade, and delivery date your kitchen needs."
          actionLabel={isApproved ? 'Create Your First Produce Request' : undefined}
          actionTo={isApproved ? '/requests/new' : undefined}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {requests.map((r) => {
            const pct = Math.min(100, Math.round((r.allocatedQuantity / r.requestedQuantity) * 100));
            const thumb = r.attachments?.[0]?.dataUrl || getProductImage({ name: r.produceName, category: r.category });
            const canEdit = r.status === 'DRAFT' || (r.status === 'OPEN' && r.allocatedQuantity === 0);
            const canCancel = ['DRAFT', 'OPEN', 'PARTIALLY_FULFILLED'].includes(r.status);
            const busy = actionId === r.id;

            return (
              <div key={r.id} className="card p-4 sm:p-5 flex flex-col md:flex-row gap-4 hover:shadow-card transition-shadow">
                <img
                  src={thumb}
                  alt={r.produceName}
                  className="w-full md:w-32 h-36 md:h-28 rounded-xl object-cover shrink-0 border border-surface-border bg-cream"
                />

                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono text-slate-400">{r.reference}</span>
                        <RequestStatusBadge status={r.status} />
                        <span className="badge bg-primary-50 text-brand">{r.category}</span>
                      </div>
                      <Link
                        to={`/requests/${r.id}`}
                        className="text-base sm:text-lg font-extrabold text-slate-900 hover:text-brand mt-1 block truncate"
                      >
                        {r.produceName} — {r.requestedQuantity} {r.unit}
                      </Link>
                    </div>

                    {r.preferredPrice && (
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-slate-400">Preferred price</p>
                        <p className="text-sm font-extrabold text-brand-forest">
                          GH₵ {Number(r.preferredPrice).toFixed(2)} / {r.unit}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Fulfillment Progress Bar */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        Fulfillment: <strong>{r.allocatedQuantity}</strong> / {r.requestedQuantity} {r.unit}
                      </span>
                      <span className="font-bold text-brand">{pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-brand rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> {r.deliveryLocation}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" /> Delivery: {formatDate(r.deliveryDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-brand" />{' '}
                      <strong className="text-slate-700">{r._count?.offers ?? 0}</strong> offer{r._count?.offers === 1 ? '' : 's'}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 mt-auto flex flex-wrap items-center gap-2 border-t border-surface-border/70">
                    <Link to={`/requests/${r.id}`} className="btn-primary btn-sm">
                      View &amp; Compare Offers <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    {r.status === 'DRAFT' && isApproved && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handlePublish(r)}
                        className="btn-secondary btn-sm text-brand border-brand/30 hover:bg-primary-50"
                      >
                        <Send className="w-3.5 h-3.5" /> Publish Now
                      </button>
                    )}

                    {canEdit && isApproved && (
                      <Link to={`/requests/${r.id}/edit`} className="btn-secondary btn-sm">
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </Link>
                    )}

                    {canCancel && isApproved && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCancel(r)}
                        className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel
                      </button>
                    )}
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
