import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  Award,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Send,
  Truck,
  Store,
  ClipboardCheck,
  Edit3,
  Undo2,
  ArrowUpDown,
} from 'lucide-react';
import { requestsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ApprovalBanner from '../components/ApprovalBanner';
import RequestStatusBadge from '../components/RequestStatusBadge';
import ImageUploader from '../components/ImageUploader';
import ErrorMessage from '../components/ErrorMessage';
import Spinner, { PageLoader } from '../components/Spinner';
import { getProductImage } from '../utils/produceImages';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function toDateInput(iso, fallbackDays = 3) {
  const d = iso ? new Date(iso) : new Date(Date.now() + fallbackDays * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function ProduceRequestDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [sortBy, setSortBy] = useState('price_asc');

  // Offer submission / edit form state (for Farmer)
  const [editingOfferId, setEditingOfferId] = useState(null);
  const [offerForm, setOfferForm] = useState({
    offeredQuantity: 1,
    pricePerUnit: '',
    qualityGrade: 'Grade A — Fresh Harvest',
    farmLocation: user?.profile?.location || '',
    deliveryMethod: 'DELIVERY',
    deliveryArrangements: '',
    estimatedDeliveryDate: toDateInput(null, 3),
    notes: '',
    attachments: [],
  });
  const [offerSubmitting, setOfferSubmitting] = useState(false);

  // Per-offer accept quantity & negotiation message drafts
  const [acceptQtyMap, setAcceptQtyMap] = useState({});
  const [openThreadId, setOpenThreadId] = useState(null);
  const [msgDraft, setMsgDraft] = useState({ message: '', proposedPrice: '', proposedQuantity: '' });
  const [actionBusyId, setActionBusyId] = useState(null);

  const loadRequest = useCallback(() => {
    setLoading(true);
    setError('');
    requestsAPI
      .getById(id)
      .then((res) => {
        const reqData = res.data.data.request;
        setRequest(reqData);
        setOfferForm((prev) => ({
          ...prev,
          offeredQuantity: Math.max(1, reqData.remainingQuantity || reqData.requestedQuantity),
          pricePerUnit: prev.pricePerUnit || (reqData.preferredPrice ? String(reqData.preferredPrice) : ''),
          farmLocation: prev.farmLocation || user?.profile?.location || '',
          estimatedDeliveryDate: toDateInput(reqData.deliveryDate),
        }));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, user?.profile?.location]);

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  const isVendorOwner = user?.role === 'RETAILER' && request?.vendorId === user?.id;
  const isFarmer = user?.role === 'WHOLESALER';
  const isApproved = user?.approvalStatus === 'APPROVED';

  const sortedOffers = useMemo(() => {
    const list = [...(request?.offers || [])];
    if (sortBy === 'price_asc') list.sort((a, b) => Number(a.pricePerUnit) - Number(b.pricePerUnit));
    if (sortBy === 'qty_desc') list.sort((a, b) => b.offeredQuantity - a.offeredQuantity);
    if (sortBy === 'date_asc') list.sort((a, b) => new Date(a.estimatedDeliveryDate) - new Date(b.estimatedDeliveryDate));
    if (sortBy === 'trust_desc') list.sort((a, b) => (b.farmerCompletedOrders || 0) - (a.farmerCompletedOrders || 0));
    return list;
  }, [request?.offers, sortBy]);

  const myActiveOffer = useMemo(
    () => (isFarmer ? (request?.offers || []).find((o) => ['PENDING', 'UNDER_NEGOTIATION'].includes(o.status)) : null),
    [isFarmer, request?.offers]
  );

  async function handleSubmitOffer(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setOfferSubmitting(true);
    try {
      const payload = {
        offeredQuantity: Number.parseInt(offerForm.offeredQuantity, 10),
        pricePerUnit: Number(offerForm.pricePerUnit),
        qualityGrade: offerForm.qualityGrade.trim(),
        farmLocation: offerForm.farmLocation.trim(),
        deliveryMethod: offerForm.deliveryMethod,
        deliveryArrangements: offerForm.deliveryArrangements.trim(),
        estimatedDeliveryDate: new Date(`${offerForm.estimatedDeliveryDate}T12:00:00Z`).toISOString(),
        notes: offerForm.notes.trim() || null,
        ...(offerForm.attachments.length > 0 && {
          attachments: offerForm.attachments.map((a) => ({ fileName: a.fileName, dataUrl: a.dataUrl })),
        }),
      };

      if (editingOfferId) {
        await requestsAPI.updateOffer(editingOfferId, payload);
        setFeedback('Your supply offer has been updated and the vendor was notified.');
        setEditingOfferId(null);
      } else {
        await requestsAPI.submitOffer(request.id, payload);
        setFeedback('Supply offer submitted! The vendor has been notified.');
      }
      setOfferForm((prev) => ({ ...prev, attachments: [] }));
      loadRequest();
    } catch (err) {
      setError(err.message);
    } finally {
      setOfferSubmitting(false);
    }
  }

  function startEditOffer(offer) {
    setEditingOfferId(offer.id);
    setOfferForm({
      offeredQuantity: offer.offeredQuantity,
      pricePerUnit: String(offer.pricePerUnit),
      qualityGrade: offer.qualityGrade,
      farmLocation: offer.farmLocation,
      deliveryMethod: offer.deliveryMethod,
      deliveryArrangements: offer.deliveryArrangements,
      estimatedDeliveryDate: toDateInput(offer.estimatedDeliveryDate),
      notes: offer.notes || '',
      attachments: [],
    });
  }

  async function handleAcceptOffer(offer) {
    const maxAcceptable = Math.min(offer.offeredQuantity, request.remainingQuantity);
    const chosenQty = Number.parseInt(acceptQtyMap[offer.id] ?? maxAcceptable, 10);

    if (Number.isNaN(chosenQty) || chosenQty < 1 || chosenQty > maxAcceptable) {
      setError(`Please enter a valid accepted quantity between 1 and ${maxAcceptable} ${request.unit}.`);
      return;
    }

    if (
      !window.confirm(
        `Accept ${chosenQty} ${request.unit} from ${offer.farmer?.profile?.businessName || 'this farmer'} at GH₵ ${Number(offer.pricePerUnit).toFixed(2)}/${request.unit} (Total: GH₵ ${(chosenQty * Number(offer.pricePerUnit)).toFixed(2)})? A procurement order will be created immediately.`
      )
    ) {
      return;
    }

    setActionBusyId(offer.id);
    setError('');
    setFeedback('');
    try {
      const res = await requestsAPI.acceptOffer(offer.id, { acceptedQuantity: chosenQty });
      setFeedback(res.data.message || 'Offer accepted and procurement order created!');
      loadRequest();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleRejectOffer(offer) {
    if (!window.confirm('Reject this farmer supply offer?')) return;
    setActionBusyId(offer.id);
    setError('');
    try {
      await requestsAPI.rejectOffer(offer.id);
      setFeedback('Offer rejected.');
      loadRequest();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleWithdrawOffer(offer) {
    if (!window.confirm('Withdraw your supply offer?')) return;
    setActionBusyId(offer.id);
    setError('');
    try {
      await requestsAPI.withdrawOffer(offer.id);
      setFeedback('Your supply offer has been withdrawn.');
      setEditingOfferId(null);
      loadRequest();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleSendMessage(e, offerId) {
    e.preventDefault();
    if (!msgDraft.message.trim()) return;
    setActionBusyId(`msg-${offerId}`);
    setError('');
    try {
      await requestsAPI.sendMessage(offerId, {
        message: msgDraft.message.trim(),
        proposedPrice: msgDraft.proposedPrice ? Number(msgDraft.proposedPrice) : null,
        proposedQuantity: msgDraft.proposedQuantity ? Number.parseInt(msgDraft.proposedQuantity, 10) : null,
      });
      setMsgDraft({ message: '', proposedPrice: '', proposedQuantity: '' });
      setFeedback('Negotiation message sent.');
      loadRequest();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusyId(null);
    }
  }

  if (loading) return <PageLoader />;
  if (!request) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorMessage message={error || 'Produce request not found'} />
        <Link to={isFarmer ? '/buyer-requests' : '/requests'} className="btn-secondary btn-sm self-start">
          Go Back
        </Link>
      </div>
    );
  }

  const pct = Math.min(100, Math.round((request.allocatedQuantity / request.requestedQuantity) * 100));
  const isOpenForOffers =
    ['OPEN', 'PARTIALLY_FULFILLED'].includes(request.status) &&
    new Date(request.offerDeadline) > new Date() &&
    request.remainingQuantity > 0;
  const heroImg =
    request.attachments?.[0]?.dataUrl ||
    getProductImage({ name: request.produceName, category: request.category });

  return (
    <div className="flex flex-col gap-6">
      <ApprovalBanner />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={isFarmer ? '/buyer-requests' : '/requests'}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          {isFarmer ? 'Back to Buyer Requests' : 'Back to My Produce Requests'}
        </Link>
        <span className="text-xs font-mono text-slate-400">{request.reference}</span>
      </div>

      {feedback && (
        <div className="p-3.5 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && <ErrorMessage message={error} />}

      {/* Request Summary Card */}
      <div className="card overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 bg-cream relative min-h-[200px]">
            <img src={heroImg} alt={request.produceName} className="w-full h-full object-cover" />
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-bold bg-white/95 text-brand-forest shadow-sm">
              {request.category}
            </span>
          </div>

          <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <RequestStatusBadge status={request.status} />
                  <span className="text-xs text-slate-500">
                    Posted by <strong>{request.vendor?.profile?.businessName || 'Verified Food Vendor'}</strong>
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1.5">
                  {request.produceName}
                </h1>
              </div>

              {request.preferredPrice && (
                <div className="bg-cream rounded-xl px-3.5 py-2 border border-cream-border text-right">
                  <p className="text-[11px] text-slate-500">Target Price</p>
                  <p className="text-base font-extrabold text-brand-forest">
                    GH₵ {Number(request.preferredPrice).toFixed(2)} / {request.unit}
                  </p>
                </div>
              )}
            </div>

            {/* Fulfillment Progress */}
            <div className="bg-surface-muted rounded-xl p-3.5 border border-surface-border flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="text-slate-700">
                  Fulfilled: <strong>{request.allocatedQuantity}</strong> / {request.requestedQuantity} {request.unit}
                </span>
                <span className="font-bold text-brand">
                  {request.remainingQuantity} {request.unit} remaining ({pct}%)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white overflow-hidden border border-surface-border">
                <div className="h-full bg-brand rounded-full transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>

            {/* Logistics Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                <div>
                  <p className="text-slate-400 font-semibold uppercase text-[10px]">Delivery Location</p>
                  <p className="font-semibold text-slate-800">{request.deliveryLocation}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                <div>
                  <p className="text-slate-400 font-semibold uppercase text-[10px]">Required Delivery</p>
                  <p className="font-semibold text-slate-800">{formatDate(request.deliveryDate)}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-slate-400 font-semibold uppercase text-[10px]">Offer Deadline</p>
                  <p className="font-semibold text-slate-800">{formatDate(request.offerDeadline)}</p>
                </div>
              </div>
            </div>

            {(request.qualityRequirements || request.instructions) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {request.qualityRequirements && (
                  <div className="bg-primary-50/50 border border-primary-100 rounded-xl p-3">
                    <p className="font-bold text-brand-forest mb-0.5">Quality &amp; Grading</p>
                    <p className="text-slate-700 leading-relaxed">{request.qualityRequirements}</p>
                  </div>
                )}
                {request.instructions && (
                  <div className="bg-surface-muted border border-surface-border rounded-xl p-3">
                    <p className="font-bold text-slate-800 mb-0.5">Additional Instructions</p>
                    <p className="text-slate-600 leading-relaxed">{request.instructions}</p>
                  </div>
                )}
              </div>
            )}

            {/* Reference Photos Strip */}
            {request.attachments?.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-bold text-slate-600">Vendor Reference Photos</p>
                <div className="flex flex-wrap gap-2.5">
                  {request.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.dataUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-20 h-16 rounded-lg overflow-hidden border border-surface-border hover:ring-2 hover:ring-brand"
                    >
                      <img src={att.dataUrl} alt={att.fileName} className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Vendor Edit Action */}
            {isVendorOwner && (request.status === 'DRAFT' || (request.status === 'OPEN' && request.allocatedQuantity === 0)) && (
              <div className="pt-2 border-t border-surface-border flex flex-wrap gap-2">
                <Link to={`/requests/${request.id}/edit`} className="btn-secondary btn-sm">
                  <Edit3 className="w-3.5 h-3.5" /> Edit Request
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FARMER: Submit / Edit Supply Offer Form */}
      {isFarmer && isApproved && isOpenForOffers && (!myActiveOffer || editingOfferId) && (
        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {editingOfferId ? 'Update Your Supply Offer' : 'Submit a Supply Offer'}
              </h2>
              <p className="text-xs text-slate-500">
                You may offer all {request.remainingQuantity} {request.unit} or submit a partial-quantity offer.
              </p>
            </div>
            {editingOfferId && (
              <button type="button" onClick={() => setEditingOfferId(null)} className="btn-ghost btn-sm">
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmitOffer} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="offer-qty" className="label">
                  Available Quantity ({request.unit}) <span className="text-red-500">*</span>
                </label>
                <input
                  id="offer-qty"
                  type="number"
                  min="1"
                  max={request.remainingQuantity}
                  required
                  className="input"
                  value={offerForm.offeredQuantity}
                  onChange={(e) => setOfferForm({ ...offerForm, offeredQuantity: e.target.value })}
                />
                <p className="text-[11px] text-slate-400 mt-0.5">Max needed: {request.remainingQuantity} {request.unit}</p>
              </div>

              <div>
                <label htmlFor="offer-price" className="label">
                  Price per {request.unit} (GH₵) <span className="text-red-500">*</span>
                </label>
                <input
                  id="offer-price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  className="input"
                  value={offerForm.pricePerUnit}
                  onChange={(e) => setOfferForm({ ...offerForm, pricePerUnit: e.target.value })}
                  placeholder="0.00"
                />
              </div>

              <div className="bg-cream rounded-xl p-3 border border-cream-border flex flex-col justify-center">
                <span className="text-[11px] text-slate-500 font-semibold">Total Offer Value</span>
                <span className="text-xl font-extrabold text-brand-forest">
                  GH₵ {(Number(offerForm.offeredQuantity || 0) * Number(offerForm.pricePerUnit || 0)).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="offer-grade" className="label">
                  Quality Grade <span className="text-red-500">*</span>
                </label>
                <input
                  id="offer-grade"
                  required
                  className="input"
                  value={offerForm.qualityGrade}
                  onChange={(e) => setOfferForm({ ...offerForm, qualityGrade: e.target.value })}
                  placeholder="e.g. Grade A — Harvested Same Morning"
                />
              </div>

              <div>
                <label htmlFor="offer-farm-loc" className="label">
                  Farm / Depot Location <span className="text-red-500">*</span>
                </label>
                <input
                  id="offer-farm-loc"
                  required
                  className="input"
                  value={offerForm.farmLocation}
                  onChange={(e) => setOfferForm({ ...offerForm, farmLocation: e.target.value })}
                  placeholder="e.g. Ada Irrigated Farms / Techiman"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="offer-delivery-method" className="label">Fulfillment Method</label>
                <select
                  id="offer-delivery-method"
                  className="input"
                  value={offerForm.deliveryMethod}
                  onChange={(e) => setOfferForm({ ...offerForm, deliveryMethod: e.target.value })}
                >
                  <option value="DELIVERY">Farmer Delivery to Vendor</option>
                  <option value="PICKUP">Vendor Pickup at Farm / Depot</option>
                </select>
              </div>

              <div>
                <label htmlFor="offer-est-date" className="label">
                  Estimated Delivery / Ready Date <span className="text-red-500">*</span>
                </label>
                <input
                  id="offer-est-date"
                  type="date"
                  required
                  className="input"
                  value={offerForm.estimatedDeliveryDate}
                  onChange={(e) => setOfferForm({ ...offerForm, estimatedDeliveryDate: e.target.value })}
                />
              </div>

              <div>
                <label htmlFor="offer-arrangements" className="label">
                  Availability &amp; Delivery Terms <span className="text-red-500">*</span>
                </label>
                <input
                  id="offer-arrangements"
                  required
                  className="input"
                  value={offerForm.deliveryArrangements}
                  onChange={(e) => setOfferForm({ ...offerForm, deliveryArrangements: e.target.value })}
                  placeholder="e.g. Ready by 5:30 AM via farm van"
                />
              </div>
            </div>

            <div>
              <label htmlFor="offer-notes" className="label">Notes (optional)</label>
              <textarea
                id="offer-notes"
                rows={2}
                className="input resize-none"
                value={offerForm.notes}
                onChange={(e) => setOfferForm({ ...offerForm, notes: e.target.value })}
                placeholder="Any packaging details, harvest batch notes, or payment preferences..."
              />
            </div>

            <ImageUploader
              label="Produce Photos (optional)"
              value={offerForm.attachments}
              onChange={(attachments) => setOfferForm({ ...offerForm, attachments })}
            />

            <div className="flex justify-end pt-2">
              <button
                id="submit-supply-offer-btn"
                type="submit"
                disabled={offerSubmitting}
                className="btn-primary btn-lg"
              >
                {offerSubmitting ? (
                  <Spinner size="sm" />
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    {editingOfferId ? 'Save Updated Offer' : 'Submit Supply Offer'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OFFERS COMPARISON & NEGOTIATION SECTION */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {isFarmer ? 'Your Supply Offer & Negotiation' : `Incoming Farmer Offers (${sortedOffers.length})`}
            </h2>
            {!isFarmer && (
              <p className="text-xs text-slate-500">
                Compare farmer verification, completed deliveries, price per unit, quality grade, and delivery terms. You can accept multiple offers up to {request.requestedQuantity} {request.unit}.
              </p>
            )}
          </div>

          {!isFarmer && sortedOffers.length > 1 && (
            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-slate-400" />
              <select
                aria-label="Sort offers"
                className="input py-1.5 text-base sm:text-xs w-48"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="price_asc">Lowest Price / Unit</option>
                <option value="qty_desc">Highest Offered Quantity</option>
                <option value="date_asc">Earliest Delivery Date</option>
                <option value="trust_desc">Most Completed Orders</option>
              </select>
            </div>
          )}
        </div>

        {sortedOffers.length === 0 ? (
          <div className="card p-8 text-center text-slate-500 text-sm">
            {isFarmer
              ? 'You have not submitted an offer for this request yet.'
              : 'No supply offers have been submitted yet. Verified farmers have been notified.'}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {sortedOffers.map((offer) => {
              const farmerProfile = offer.farmer?.profile || {};
              const canVendorDecide =
                isVendorOwner &&
                isApproved &&
                ['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status) &&
                isOpenForOffers;
              const canFarmerModify =
                isFarmer &&
                offer.farmerId === user?.id &&
                ['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status);
              const maxAcceptable = Math.min(offer.offeredQuantity, request.remainingQuantity);
              const acceptQtyVal = acceptQtyMap[offer.id] ?? maxAcceptable;
              const isThreadOpen = openThreadId === offer.id || offer.messages?.length > 0;
              const linkedOrder = offer.allocation?.order;
              const isBusy = actionBusyId === offer.id;

              return (
                <div key={offer.id} className="card p-5 flex flex-col gap-4">
                  {/* Offer Top Row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-extrabold text-slate-900 text-base">
                          {farmerProfile.businessName || 'Verified Farmer'}
                        </h3>
                        <RequestStatusBadge status={offer.status} />
                        {offer.farmer?.approvalStatus === 'APPROVED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck className="w-3 h-3" /> Verified Farmer
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-cream text-brand-forest border border-cream-border">
                          <Award className="w-3 h-3" /> {offer.farmerCompletedOrders || 0} completed orders
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Farm Location: <strong>{offer.farmLocation}</strong>
                        {farmerProfile.contactName ? ` · Contact: ${farmerProfile.contactName}` : ''}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xl font-extrabold text-brand-forest">
                        GH₵ {Number(offer.pricePerUnit).toFixed(2)}
                        <span className="text-xs font-normal text-slate-500"> / {request.unit}</span>
                      </p>
                      <p className="text-xs font-semibold text-slate-600">
                        {offer.offeredQuantity} {request.unit} · Total: GH₵ {Number(offer.totalValue).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Comparison Attributes Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-surface-muted rounded-xl p-3.5 text-xs border border-surface-border">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Quality Grade</p>
                      <p className="font-semibold text-slate-800 mt-0.5">{offer.qualityGrade}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Delivery Arrangements</p>
                      <p className="font-semibold text-slate-800 mt-0.5 inline-flex items-center gap-1">
                        {offer.deliveryMethod === 'DELIVERY' ? (
                          <Truck className="w-3.5 h-3.5 text-brand shrink-0" />
                        ) : (
                          <Store className="w-3.5 h-3.5 text-brand shrink-0" />
                        )}
                        {offer.deliveryArrangements}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Est. Delivery Date</p>
                      <p className="font-semibold text-slate-800 mt-0.5">{formatDate(offer.estimatedDeliveryDate)}</p>
                    </div>
                  </div>

                  {offer.notes && (
                    <p className="text-xs text-slate-600">
                      <strong>Farmer notes:</strong> {offer.notes}
                    </p>
                  )}

                  {/* Farmer Attached Produce Photos */}
                  {offer.attachments?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {offer.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.dataUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-20 h-16 rounded-lg overflow-hidden border border-surface-border hover:ring-2 hover:ring-brand"
                        >
                          <img src={att.dataUrl} alt={att.fileName} className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Linked Procurement Order Banner */}
                  {linkedOrder && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                      <span className="font-semibold inline-flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-brand" />
                        Accepted for {offer.allocation.allocatedQuantity} {request.unit} — Order{' '}
                        <span className="font-mono">{linkedOrder.reference}</span> ({linkedOrder.status})
                      </span>
                      <Link to={`/orders/${linkedOrder.id}`} className="btn-primary btn-sm">
                        Open Procurement Order
                      </Link>
                    </div>
                  )}

                  {/* Action Controls */}
                  <div className="pt-3 border-t border-surface-border/70 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenThreadId(openThreadId === offer.id ? null : offer.id)}
                        className="btn-secondary btn-sm"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Negotiate ({offer.messages?.length || 0})
                      </button>

                      {canFarmerModify && (
                        <>
                          <button type="button" onClick={() => startEditOffer(offer)} className="btn-secondary btn-sm">
                            <Edit3 className="w-3.5 h-3.5" /> Edit Offer
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleWithdrawOffer(offer)}
                            className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                          >
                            <Undo2 className="w-3.5 h-3.5" /> Withdraw
                          </button>
                        </>
                      )}
                    </div>

                    {canVendorDecide && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs text-slate-500 flex items-center gap-1.5">
                          Qty:
                          <input
                            type="number"
                            min="1"
                            max={maxAcceptable}
                            value={acceptQtyVal}
                            onChange={(e) =>
                              setAcceptQtyMap((prev) => ({ ...prev, [offer.id]: e.target.value }))
                            }
                            className="input w-20 py-1.5 px-2 text-base sm:text-xs"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRejectOffer(offer)}
                          className="btn-sm px-3 py-1.5 rounded-lg font-semibold border border-red-200 text-red-600 hover:bg-red-50 inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          type="button"
                          id={`accept-offer-${offer.id}`}
                          disabled={isBusy}
                          onClick={() => handleAcceptOffer(offer)}
                          className="btn-primary btn-sm"
                        >
                          {isBusy ? (
                            <Spinner size="sm" />
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Accept &amp; Create Order
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Negotiation Thread */}
                  {isThreadOpen && (
                    <div className="mt-1 bg-surface-muted rounded-xl p-4 border border-surface-border flex flex-col gap-3">
                      <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Negotiation Messages
                      </p>

                      {offer.messages?.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No messages yet. Start a negotiation below to discuss price, quantity, or delivery schedule.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1">
                          {offer.messages.map((m) => {
                            const isMine = m.senderId === user?.id;
                            return (
                              <div
                                key={m.id}
                                className={`p-3 rounded-xl text-xs max-w-[85%] ${
                                  isMine
                                    ? 'bg-brand text-white self-end'
                                    : 'bg-white border border-surface-border text-slate-800 self-start'
                                }`}
                              >
                                <p className={`font-bold text-[11px] mb-0.5 ${isMine ? 'text-emerald-100' : 'text-brand-forest'}`}>
                                  {m.sender?.profile?.businessName || m.sender?.role}
                                </p>
                                <p className="leading-relaxed">{m.message}</p>
                                {(m.proposedPrice || m.proposedQuantity) && (
                                  <p className={`mt-1 text-[11px] font-semibold ${isMine ? 'text-emerald-100' : 'text-brand'}`}>
                                    Proposal:
                                    {m.proposedQuantity ? ` ${m.proposedQuantity} ${request.unit}` : ''}
                                    {m.proposedPrice ? ` @ GH₵ ${Number(m.proposedPrice).toFixed(2)}/${request.unit}` : ''}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status) && (isVendorOwner || offer.farmerId === user?.id) && (
                        <form onSubmit={(e) => handleSendMessage(e, offer.id)} className="flex flex-col gap-2 pt-2 border-t border-surface-border">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              className="input py-1.5 text-base sm:text-xs"
                              placeholder="Counter price / unit (optional GH₵)"
                              value={msgDraft.proposedPrice}
                              onChange={(e) => setMsgDraft({ ...msgDraft, proposedPrice: e.target.value })}
                            />
                            <input
                              type="number"
                              min="1"
                              className="input py-1.5 text-base sm:text-xs"
                              placeholder={`Counter quantity (optional ${request.unit})`}
                              value={msgDraft.proposedQuantity}
                              onChange={(e) => setMsgDraft({ ...msgDraft, proposedQuantity: e.target.value })}
                            />
                          </div>
                          <div className="flex gap-2">
                            <input
                              required
                              className="input py-2 text-base sm:text-xs flex-1"
                              placeholder="Write a negotiation message..."
                              value={msgDraft.message}
                              onChange={(e) => setMsgDraft({ ...msgDraft, message: e.target.value })}
                            />
                            <button
                              type="submit"
                              disabled={actionBusyId === `msg-${offer.id}`}
                              className="btn-primary btn-sm shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" /> Send
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
