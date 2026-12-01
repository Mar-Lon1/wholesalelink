import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Send, Save } from 'lucide-react';
import { productsAPI, requestsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ApprovalBanner from '../components/ApprovalBanner';
import ImageUploader from '../components/ImageUploader';
import ErrorMessage from '../components/ErrorMessage';
import Spinner, { PageLoader } from '../components/Spinner';

const CATEGORY_OPTIONS = [
  'Fresh Vegetables & Peppers',
  'Tubers & Roots',
  'Plantains & Bananas',
  'Leafy Greens & Fresh Herbs',
  'Fresh Fruits & Citrus',
  'Poultry & Farm-Dressed Birds',
  'Butchery & Fresh Meat',
  'Eggs & Fresh Farm Dairy',
  'Cooking Oils & Essentials',
  'Local Grains & Legumes',
  'Spices & Fresh Aromatics',
  'Other Farm Produce',
];

const UNIT_OPTIONS = [
  'Wooden Crate',
  'Maxi Sack (100kg)',
  'Mini Sack (50kg)',
  '50kg Bag',
  'Large Bunch',
  '100 Tubers',
  'Basket',
  'Bundle (50 Stems)',
  'Crate of 30 Eggs',
  'Carton (10 Birds)',
  '10kg Meat Carton',
  'Yellow Gallon (25L)',
  'Gallon (5L)',
  'kg',
];

function toDateInputValue(iso, offsetDays = 0) {
  const d = iso ? new Date(iso) : new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function ProduceRequestFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const isApproved = user?.approvalStatus === 'APPROVED';

  const [catalogProducts, setCatalogProducts] = useState([]);
  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    catalogProductId: '',
    produceName: '',
    category: CATEGORY_OPTIONS[0],
    requestedQuantity: 5,
    unit: UNIT_OPTIONS[0],
    preferredPrice: '',
    deliveryLocation: user?.profile?.location || '',
    deliveryDate: toDateInputValue(null, 5),
    offerDeadline: toDateInputValue(null, 3),
    qualityRequirements: '',
    instructions: '',
    attachments: [],
  });

  useEffect(() => {
    productsAPI
      .list({ limit: 48 })
      .then((res) => setCatalogProducts(res.data.data.products || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEditing) return;
    setLoading(true);
    requestsAPI
      .getById(id)
      .then((res) => {
        const r = res.data.data.request;
        setForm({
          catalogProductId: r.catalogProductId || '',
          produceName: r.produceName,
          category: r.category,
          requestedQuantity: r.requestedQuantity,
          unit: r.unit,
          preferredPrice: r.preferredPrice ? String(r.preferredPrice) : '',
          deliveryLocation: r.deliveryLocation,
          deliveryDate: toDateInputValue(r.deliveryDate),
          offerDeadline: toDateInputValue(r.offerDeadline),
          qualityRequirements: r.qualityRequirements || '',
          instructions: r.instructions || '',
          attachments: [],
        });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, isEditing]);

  function handleSelectCatalogProduct(productId) {
    if (!productId) {
      setForm((prev) => ({ ...prev, catalogProductId: '' }));
      return;
    }
    const found = catalogProducts.find((p) => p.id === productId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      catalogProductId: found.id,
      produceName: found.name,
      category: found.category,
      unit: found.unit,
      preferredPrice: prev.preferredPrice || String(found.price),
    }));
  }

  async function handleSubmit(statusTarget) {
    setError('');
    const qty = Number.parseInt(form.requestedQuantity, 10);
    if (!form.produceName.trim()) return setError('Please specify the agricultural produce name.');
    if (Number.isNaN(qty) || qty < 1) return setError('Required quantity must be at least 1.');
    if (!form.deliveryLocation.trim()) return setError('Please specify a delivery location.');
    if (!form.offerDeadline || !form.deliveryDate) return setError('Please set both offer deadline and delivery date.');

    const payload = {
      catalogProductId: form.catalogProductId || null,
      produceName: form.produceName.trim(),
      category: form.category,
      requestedQuantity: qty,
      unit: form.unit.trim(),
      preferredPrice: form.preferredPrice ? Number(form.preferredPrice) : null,
      deliveryLocation: form.deliveryLocation.trim(),
      deliveryDate: new Date(`${form.deliveryDate}T18:00:00Z`).toISOString(),
      offerDeadline: new Date(`${form.offerDeadline}T23:59:59Z`).toISOString(),
      qualityRequirements: form.qualityRequirements.trim() || null,
      instructions: form.instructions.trim() || null,
      status: statusTarget,
      ...(form.attachments.length > 0 && {
        attachments: form.attachments.map((a) => ({ fileName: a.fileName, dataUrl: a.dataUrl })),
      }),
    };

    setSubmitting(true);
    try {
      if (isEditing) {
        await requestsAPI.update(id, payload);
        navigate(`/requests/${id}`);
      } else {
        const res = await requestsAPI.create(payload);
        navigate(`/requests/${res.data.data.request.id}`);
      }
    } catch (err) {
      setError(err.message || 'Failed to save produce request');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoader />;

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <ApprovalBanner />

      <Link to="/requests" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft className="w-4 h-4" /> Back to my produce requests
      </Link>

      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {isEditing ? 'Edit Produce Request' : 'Request Farm Produce'}
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Specify the produce, quantity, quality grading, and delivery schedule you need. Verified farmers will respond with full or partial supply offers.
        </p>
      </div>

      <div className="card p-6 sm:p-7">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit('OPEN');
          }}
          className="flex flex-col gap-5"
        >
          <ErrorMessage message={error} />

          {/* Catalogue Product Selector */}
          <div>
            <label htmlFor="req-catalog-product" className="label">
              Select from Existing Product Catalogue <span className="text-slate-400 font-normal">(optional quick-fill)</span>
            </label>
            <select
              id="req-catalog-product"
              className="input"
              value={form.catalogProductId}
              onChange={(e) => handleSelectCatalogProduct(e.target.value)}
            >
              <option value="">Custom produce request (enter manually below)</option>
              {catalogProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.category} ({p.unit})
                </option>
              ))}
            </select>
          </div>

          {/* Produce Name & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-produce-name" className="label">
                Produce Name <span className="text-red-500">*</span>
              </label>
              <input
                id="req-produce-name"
                required
                className="input"
                value={form.produceName}
                onChange={(e) => setForm({ ...form, produceName: e.target.value })}
                placeholder="e.g. Navrongo Fresh Red Tomatoes"
              />
            </div>

            <div>
              <label htmlFor="req-category" className="label">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                id="req-category"
                className="input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Quantity, Unit, Preferred Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="req-quantity" className="label">
                Required Quantity <span className="text-red-500">*</span>
              </label>
              <input
                id="req-quantity"
                type="number"
                min="1"
                required
                className="input"
                value={form.requestedQuantity}
                onChange={(e) => setForm({ ...form, requestedQuantity: e.target.value })}
              />
            </div>

            <div>
              <label htmlFor="req-unit" className="label">
                Measurement Unit <span className="text-red-500">*</span>
              </label>
              <input
                id="req-unit"
                list="unit-presets"
                required
                className="input"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="e.g. Wooden Crate"
              />
              <datalist id="unit-presets">
                {UNIT_OPTIONS.map((u) => <option key={u} value={u} />)}
              </datalist>
            </div>

            <div>
              <label htmlFor="req-preferred-price" className="label">
                Preferred Price / Unit (GH₵) <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="req-preferred-price"
                type="number"
                step="0.01"
                min="0.01"
                className="input"
                value={form.preferredPrice}
                onChange={(e) => setForm({ ...form, preferredPrice: e.target.value })}
                placeholder="e.g. 300.00"
              />
            </div>
          </div>

          {/* Delivery Location, Delivery Date, Offer Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <label htmlFor="req-location" className="label">
                Delivery Location <span className="text-red-500">*</span>
              </label>
              <input
                id="req-location"
                required
                className="input"
                value={form.deliveryLocation}
                onChange={(e) => setForm({ ...form, deliveryLocation: e.target.value })}
                placeholder="e.g. Madina Zongo Junction, Accra"
              />
            </div>

            <div>
              <label htmlFor="req-deadline" className="label">
                Offer Submission Deadline <span className="text-red-500">*</span>
              </label>
              <input
                id="req-deadline"
                type="date"
                required
                className="input"
                value={form.offerDeadline}
                onChange={(e) => setForm({ ...form, offerDeadline: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="req-delivery-date" className="label">
                Required Delivery Date <span className="text-red-500">*</span>
              </label>
              <input
                id="req-delivery-date"
                type="date"
                required
                className="input"
                value={form.deliveryDate}
                onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
              />
            </div>
          </div>

          {/* Quality & Grading */}
          <div>
            <label htmlFor="req-quality" className="label">
              Quality &amp; Grading Requirements <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="req-quality"
              className="input"
              value={form.qualityRequirements}
              onChange={(e) => setForm({ ...form, qualityRequirements: e.target.value })}
              placeholder="e.g. Grade A firm ripe tomatoes, minimal bruising, sorted in standard wooden crates"
            />
          </div>

          {/* Additional Instructions */}
          <div>
            <label htmlFor="req-instructions" className="label">
              Additional Instructions <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              id="req-instructions"
              rows={3}
              className="input resize-none"
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder="e.g. Early morning delivery preferred before 6:00 AM. Partial deliveries accepted from verified farms."
            />
          </div>

          {/* Reference Images */}
          <ImageUploader
            label="Reference Images (optional)"
            value={form.attachments}
            onChange={(attachments) => setForm({ ...form, attachments })}
          />

          {/* Actions */}
          <div className="pt-4 border-t border-surface-border flex flex-wrap items-center justify-end gap-3">
            <Link to="/requests" className="btn-secondary">
              Cancel
            </Link>
            <button
              type="button"
              id="save-draft-request-btn"
              disabled={submitting || !isApproved}
              onClick={() => handleSubmit('DRAFT')}
              className="btn-secondary"
            >
              <Save className="w-4 h-4" /> Save as Draft
            </button>
            <button
              type="submit"
              id="publish-request-btn"
              disabled={submitting || !isApproved}
              className="btn-primary min-w-[160px]"
            >
              {submitting ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <Send className="w-4 h-4" /> {isEditing ? 'Save & Publish' : 'Publish Request'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
