import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  HandCoins,
  Calendar,
  MessageSquare,
  ArrowRight,
  Undo2,
  ClipboardCheck,
} from 'lucide-react';
import { requestsAPI } from '../services/api';
import ApprovalBanner from '../components/ApprovalBanner';
import RequestStatusBadge from '../components/RequestStatusBadge';
import EmptyState from '../components/EmptyState';
import { PageLoader } from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';

const OFFER_TABS = [
  { value: '', label: 'All Offers' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'UNDER_NEGOTIATION', label: 'Negotiating' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'EXPIRED', label: 'Expired' },
];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function FarmerOffersPage() {
  const [offers, setOffers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fetchOffers = useCallback(() => {
    setLoading(true);
    setError('');
    requestsAPI
      .myOffers({ status: statusFilter || undefined, limit: 30 })
      .then((res) => setOffers(res.data.data.offers || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  useEffect(() => {
    fetchOffers();
  }, [fetchOffers]);

  async function handleWithdraw(offer) {
    if (!window.confirm('Withdraw this supply offer? You can submit a new offer later if the request is still open.')) {
      return;
    }
    setBusyId(offer.id);
    setError('');
    try {
      await requestsAPI.withdrawOffer(offer.id);
      setFeedback('Supply offer withdrawn.');
      setTimeout(() => setFeedback(''), 4000);
      fetchOffers();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ApprovalBanner />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Supply Offers</h1>
          <p className="text-slate-500 text-sm mt-1">
            Track quotations you submitted to food vendors, continue negotiations, and view created procurement orders.
          </p>
        </div>
        <Link to="/buyer-requests" className="btn-primary btn-sm self-start sm:self-auto">
          Browse Buyer Requests <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Status Filter Pills */}
      <div className="card p-3.5 flex flex-wrap gap-1.5">
        {OFFER_TABS.map((tab) => (
          <button
            key={tab.value || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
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

      {feedback && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl font-medium">
          {feedback}
        </div>
      )}
      {error && <ErrorMessage message={error} />}

      {loading ? (
        <PageLoader />
      ) : offers.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="No supply offers found"
          description="Browse open buyer produce requests from verified food vendors and submit competitive full or partial quotations."
          actionLabel="Explore Buyer Requests"
          actionTo="/buyer-requests"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {offers.map((offer) => {
            const req = offer.request;
            const canWithdraw = ['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status);
            const linkedOrder = offer.allocation?.order;

            return (
              <div key={offer.id} className="card p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-slate-400">{req?.reference}</span>
                      <RequestStatusBadge status={offer.status} />
                      {req && <RequestStatusBadge status={req.status} />}
                    </div>
                    <Link
                      to={`/requests/${offer.requestId}`}
                      className="text-base font-extrabold text-slate-900 hover:text-brand mt-1 block"
                    >
                      {req?.produceName} — Offered {offer.offeredQuantity} {req?.unit}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Buyer: <strong>{req?.vendor?.profile?.businessName || 'Verified Vendor'}</strong> · {req?.deliveryLocation}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-brand-forest">
                      GH₵ {Number(offer.totalValue).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500">
                      GH₵ {Number(offer.pricePerUnit).toFixed(2)} / {req?.unit}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                  <span><strong>Grade:</strong> {offer.qualityGrade}</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Est. delivery: {formatDate(offer.estimatedDeliveryDate)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                    {offer._count?.messages ?? 0} negotiation message{offer._count?.messages === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="pt-3 border-t border-surface-border/70 flex flex-wrap items-center gap-2">
                  <Link to={`/requests/${offer.requestId}`} className="btn-secondary btn-sm">
                    View Request &amp; Negotiation <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  {linkedOrder && (
                    <Link to={`/orders/${linkedOrder.id}`} className="btn-primary btn-sm">
                      <ClipboardCheck className="w-3.5 h-3.5" /> View Order {linkedOrder.reference}
                    </Link>
                  )}

                  {canWithdraw && (
                    <button
                      type="button"
                      disabled={busyId === offer.id}
                      onClick={() => handleWithdraw(offer)}
                      className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                    >
                      <Undo2 className="w-3.5 h-3.5" /> Withdraw Offer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
