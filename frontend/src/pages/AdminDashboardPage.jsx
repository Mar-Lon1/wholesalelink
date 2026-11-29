import { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Sprout,
  Store,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Eye,
  X,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Package,
  ClipboardList,
  RotateCcw,
} from 'lucide-react';
import { adminAPI } from '../services/api';
import { PageLoader } from '../components/Spinner';
import Spinner from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';

const STATUS_STYLES = {
  PENDING: 'bg-amber-100 text-amber-800 border border-amber-200',
  APPROVED: 'bg-green-100 text-green-800 border border-green-200',
  REJECTED: 'bg-red-100 text-red-800 border border-red-200',
};

const ROLE_LABELS = {
  WHOLESALER: 'Farmer / Wholesaler',
  RETAILER: 'Food Vendor',
};

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminDashboardPage() {
  const [counts, setCounts] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Review Modal & Confirmation Pop-up state
  const [selectedUser, setSelectedUser] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingId, setSubmittingId] = useState(null);
  const [popupNotice, setPopupNotice] = useState(null);

  const loadOverview = useCallback(async () => {
    const res = await adminAPI.overview();
    setCounts(res.data.data.counts);
  }, []);

  const loadUsers = useCallback(async () => {
    setTableLoading(true);
    try {
      const params = { page, limit: 20 };
      if (statusFilter) params.status = statusFilter;
      if (roleFilter) params.role = roleFilter;
      if (search.trim()) params.search = search.trim();

      const res = await adminAPI.listUsers(params);
      setUsers(res.data.data.users);
      setPagination(res.data.data.pagination);
    } finally {
      setTableLoading(false);
    }
  }, [page, statusFilter, roleFilter, search]);

  useEffect(() => {
    setLoading(true);
    setError('');
    loadOverview()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [loadOverview]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setError('');
      loadUsers().catch((err) => setError(err.message));
    }, 200);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  function openReviewModal(account) {
    setSelectedUser(account);
    setRejectionReason(account.rejectionReason || '');
  }

  function closeReviewModal() {
    setSelectedUser(null);
    setRejectionReason('');
  }

  async function handleDecision(account, nextStatus, reasonText) {
    setSubmittingId(account.id);
    setError('');
    setFeedback('');
    try {
      const payload = { status: nextStatus };
      if (nextStatus === 'REJECTED' && reasonText?.trim()) {
        payload.rejectionReason = reasonText.trim();
      }
      const res = await adminAPI.updateApproval(account.id, payload);
      const updatedUser = res.data.data.user;
      const businessName =
        updatedUser.profile?.businessName || account.profile?.businessName || updatedUser.email;
      const roleLabel = ROLE_LABELS[updatedUser.role] || updatedUser.role;

      const popupConfig =
        nextStatus === 'APPROVED'
          ? {
              variant: 'approved',
              title: 'User Approved',
              message: `You have approved ${businessName} (${roleLabel}). They can now ${
                updatedUser.role === 'WHOLESALER'
                  ? 'post and manage farm produce listings.'
                  : 'request and place orders for farm produce.'
              }`,
            }
          : nextStatus === 'REJECTED'
          ? {
              variant: 'rejected',
              title: 'User Rejected',
              message: `You have rejected ${businessName} (${roleLabel}).${
                updatedUser.rejectionReason ? ` Reason: ${updatedUser.rejectionReason}` : ''
              }`,
            }
          : {
              variant: 'pending',
              title: 'Reset to Pending',
              message: `${businessName} (${roleLabel}) has been moved back to pending review.`,
            };

      setFeedback(popupConfig.message);
      setPopupNotice(popupConfig);

      // Close review modal so the confirmation pop-up is clearly visible
      if (selectedUser && selectedUser.id === updatedUser.id) {
        closeReviewModal();
      }

      // Refresh counts & table
      await Promise.all([loadOverview(), loadUsers()]);
    } catch (err) {
      setError(err.message || 'Failed to update approval status');
    } finally {
      setSubmittingId(null);
    }
  }

  if (loading && !counts) {
    return (
      <div className="page-container">
        <PageLoader />
      </div>
    );
  }

  const farmers = counts?.farmers || { total: 0, pending: 0, approved: 0, rejected: 0 };
  const vendors = counts?.vendors || { total: 0, pending: 0, approved: 0, rejected: 0 };

  return (
    <div className="page-container flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand/10 text-brand">
              <ShieldCheck className="w-3.5 h-3.5" /> Admin Oversight
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Farmer & Food Vendor Approval Console
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Monitor total registered farmers and vendors, review sign-up applications, and approve accounts before they can post or request farm produce.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Farmers Count */}
        <div className="card p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Farmers / Wholesalers
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </div>
          </div>
          <p id="stat-farmers-total" className="text-3xl font-bold text-slate-900">
            {farmers.total}
          </p>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
            <span className="px-2 py-0.5 rounded-full bg-green-50 text-green-700">
              {farmers.approved} Approved
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
              {farmers.pending} Pending
            </span>
            {farmers.rejected > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                {farmers.rejected} Rejected
              </span>
            )}
          </div>
        </div>

        {/* Food Vendors Count */}
        <div className="card p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Food Vendors / Retailers
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
          </div>
          <p id="stat-vendors-total" className="text-3xl font-bold text-slate-900">
            {vendors.total}
          </p>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
            <span className="px-2 py-0.5 rounded-full bg-green-50 text-green-700">
              {vendors.approved} Approved
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
              {vendors.pending} Pending
            </span>
            {vendors.rejected > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                {vendors.rejected} Rejected
              </span>
            )}
          </div>
        </div>

        {/* Pending Queue */}
        <button
          type="button"
          id="filter-pending-card"
          onClick={() => {
            setStatusFilter(statusFilter === 'PENDING' ? '' : 'PENDING');
            setPage(1);
          }}
          className={`card p-5 flex flex-col gap-2 text-left transition-all hover:shadow-md ${
            statusFilter === 'PENDING' ? 'ring-2 ring-amber-500 bg-amber-50/40' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Awaiting Review
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p id="stat-pending-total" className="text-3xl font-bold text-amber-600">
            {counts?.pendingApprovals ?? 0}
          </p>
          <p className="text-xs text-slate-500">
            Click to {statusFilter === 'PENDING' ? 'show all accounts' : 'filter pending sign-ups'}
          </p>
        </button>

        {/* Marketplace Activity */}
        <div className="card p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Marketplace Activity
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline gap-4 mt-0.5">
            <div>
              <p className="text-2xl font-bold text-slate-900">{counts?.activeProducts ?? 0}</p>
              <p className="text-[11px] text-slate-500">Active Listings</p>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div>
              <p className="text-2xl font-bold text-slate-900">{counts?.totalOrders ?? 0}</p>
              <p className="text-[11px] text-slate-500">Produce Orders</p>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback & Errors */}
      {feedback && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && <ErrorMessage message={error} />}

      {/* Filters & Search */}
      <div className="card p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        {/* Status Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: '', label: `All (${counts?.totalAccounts ?? 0})` },
            { value: 'PENDING', label: `Pending (${counts?.pendingApprovals ?? 0})` },
            { value: 'APPROVED', label: `Approved (${farmers.approved + vendors.approved})` },
            { value: 'REJECTED', label: `Rejected (${farmers.rejected + vendors.rejected})` },
          ].map((tab) => (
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
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Role & Search */}
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-lg">
          <select
            id="admin-role-filter"
            className="input sm:w-48"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Roles</option>
            <option value="WHOLESALER">Farmers / Wholesalers</option>
            <option value="RETAILER">Food Vendors / Retailers</option>
          </select>

          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              id="admin-user-search"
              className="input pl-9"
              placeholder="Search business, contact, email, phone..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {/* Users Table */}
      {tableLoading ? (
        <PageLoader />
      ) : users.length === 0 ? (
        <div className="card p-12 text-center text-slate-400 flex flex-col items-center gap-2">
          <ShieldCheck className="w-10 h-10 text-slate-300" />
          <p className="font-semibold text-slate-700">No matching accounts found</p>
          <p className="text-sm text-slate-500">
            Try clearing your search or switching the status/role filters above.
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm divide-y divide-surface-border">
              <thead className="bg-surface-muted text-xs uppercase text-slate-500 font-semibold tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Business & Email</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Contact & Location</th>
                  <th className="px-4 py-3.5">Signed Up</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border bg-white">
                {users.map((acct) => {
                  const isBusy = submittingId === acct.id;
                  const p = acct.profile || {};
                  return (
                    <tr key={acct.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">
                          {p.businessName || 'Unnamed Business'}
                        </div>
                        <div className="text-xs text-slate-500">{acct.email}</div>
                        {p.supplierType && (
                          <div className="text-[11px] text-emerald-700 mt-0.5 line-clamp-1">
                            {p.supplierType}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`badge ${
                            acct.role === 'WHOLESALER'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-blue-50 text-blue-800 border border-blue-200'
                          }`}
                        >
                          {ROLE_LABELS[acct.role] || acct.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800 font-medium text-xs">{p.contactName || '—'}</div>
                        <div className="text-xs text-slate-500">{p.phone || '—'}</div>
                        <div className="text-xs text-slate-400 line-clamp-1">{p.location || '—'}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDate(acct.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`badge ${STATUS_STYLES[acct.approvalStatus] || 'bg-slate-100 text-slate-600'}`}
                        >
                          {acct.approvalStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            id={`review-user-${acct.id}`}
                            onClick={() => openReviewModal(acct)}
                            className="btn-secondary btn-sm flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> Review
                          </button>
                          {acct.approvalStatus === 'PENDING' && (
                            <button
                              type="button"
                              id={`quick-approve-${acct.id}`}
                              disabled={isBusy}
                              onClick={() => handleDecision(acct, 'APPROVED')}
                              className="btn-primary btn-sm flex items-center gap-1"
                            >
                              {isBusy ? (
                                <Spinner size="sm" />
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Accept
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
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

      {/* Sign-Up Information Review Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={closeReviewModal}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden z-10">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-surface-border flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`badge ${
                      selectedUser.role === 'WHOLESALER'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-blue-50 text-blue-800 border border-blue-200'
                    }`}
                  >
                    {ROLE_LABELS[selectedUser.role]}
                  </span>
                  <span className={`badge ${STATUS_STYLES[selectedUser.approvalStatus]}`}>
                    {selectedUser.approvalStatus}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-1.5">
                  {selectedUser.profile?.businessName || 'Unnamed Business'}
                </h2>
                <p className="text-xs text-slate-500">
                  Review sign-up details before granting marketplace permissions
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-muted p-4 rounded-xl border border-surface-border">
                <div className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Email</p>
                    <p className="text-slate-800 font-medium break-all">{selectedUser.email}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Phone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Phone</p>
                    <p className="text-slate-800 font-medium">{selectedUser.profile?.phone || '—'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Contact Person</p>
                    <p className="text-slate-800 font-medium">{selectedUser.profile?.contactName || '—'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Registered On</p>
                    <p className="text-slate-800 font-medium">{formatDate(selectedUser.createdAt)}</p>
                  </div>
                </div>
                <div className="sm:col-span-2 flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      {selectedUser.role === 'WHOLESALER' ? 'Farm / Market Depot Location' : 'Kitchen / Vendor Location'}
                    </p>
                    <p className="text-slate-800 font-medium">{selectedUser.profile?.location || '—'}</p>
                  </div>
                </div>
              </div>

              {selectedUser.profile?.supplierType && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Produce Specialty</p>
                  <p className="text-slate-800 mt-1">{selectedUser.profile.supplierType}</p>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Business Description</p>
                <p className="text-slate-700 mt-1 bg-slate-50 border border-surface-border rounded-xl p-3">
                  {selectedUser.profile?.description || 'No description provided during sign-up.'}
                </p>
              </div>

              {/* Activity & Permission Info */}
              <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-4 py-3 border border-surface-border">
                <span className="flex items-center gap-1.5">
                  {selectedUser.role === 'WHOLESALER' ? (
                    <>
                      <Package className="w-4 h-4 text-brand" />
                      <strong>{selectedUser._count?.products ?? 0}</strong> harvest listings
                    </>
                  ) : (
                    <>
                      <ClipboardList className="w-4 h-4 text-brand" />
                      <strong>{selectedUser._count?.orders ?? 0}</strong> produce orders
                    </>
                  )}
                </span>
                <span>
                  {selectedUser.reviewedAt
                    ? `Last reviewed ${formatDate(selectedUser.reviewedAt)}`
                    : 'Not yet reviewed'}
                </span>
              </div>

              {/* Permission Grant Summary */}
              <div className="text-xs rounded-xl p-3 bg-emerald-50 border border-emerald-200 text-emerald-900">
                <strong>Accepting this account</strong> will allow{' '}
                <strong>{selectedUser.profile?.businessName}</strong> to{' '}
                {selectedUser.role === 'WHOLESALER'
                  ? 'post and manage farm produce listings and appear in the public Farmers & Hubs directory.'
                  : 'request and place orders for farm produce directly from approved farmers.'}
              </div>

              {/* Rejection Reason Input */}
              <div>
                <label htmlFor="rejection-reason" className="label">
                  Rejection Reason / Note <span className="text-slate-400 font-normal">(optional, shown to applicant if rejected)</span>
                </label>
                <textarea
                  id="rejection-reason"
                  rows={2}
                  className="input resize-none"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Please provide a verifiable farm location or active phone number..."
                />
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="px-6 py-4 border-t border-surface-border bg-surface-muted flex flex-wrap items-center justify-between gap-2">
              {selectedUser.approvalStatus !== 'PENDING' ? (
                <button
                  type="button"
                  disabled={submittingId === selectedUser.id}
                  onClick={() => handleDecision(selectedUser, 'PENDING')}
                  className="btn-ghost btn-sm text-slate-600 flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset to Pending
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  id="modal-reject-btn"
                  disabled={submittingId === selectedUser.id}
                  onClick={() => handleDecision(selectedUser, 'REJECTED', rejectionReason)}
                  className="btn-sm px-3.5 py-2 rounded-lg font-semibold border border-red-200 bg-white text-red-600 hover:bg-red-50 flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" /> Reject
                </button>
                <button
                  type="button"
                  id="modal-approve-btn"
                  disabled={submittingId === selectedUser.id}
                  onClick={() => handleDecision(selectedUser, 'APPROVED')}
                  className="btn-primary btn-sm px-4 py-2 flex items-center gap-1.5"
                >
                  {submittingId === selectedUser.id ? (
                    <Spinner size="sm" />
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Accept & Approve
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Confirmation Pop-up Dialog */}
      {popupNotice && (
        <div
          id="admin-action-popup"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setPopupNotice(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 z-10 text-center flex flex-col items-center gap-3">
            <button
              type="button"
              aria-label="Close confirmation pop-up"
              onClick={() => setPopupNotice(null)}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>

            <div
              className={`w-14 h-14 rounded-full flex items-center justify-center ${
                popupNotice.variant === 'approved'
                  ? 'bg-green-100 text-green-600'
                  : popupNotice.variant === 'rejected'
                  ? 'bg-red-100 text-red-600'
                  : 'bg-amber-100 text-amber-600'
              }`}
            >
              {popupNotice.variant === 'approved' ? (
                <CheckCircle2 className="w-8 h-8" />
              ) : popupNotice.variant === 'rejected' ? (
                <XCircle className="w-8 h-8" />
              ) : (
                <Clock className="w-8 h-8" />
              )}
            </div>

            <h3 className="text-lg font-bold text-slate-900">{popupNotice.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{popupNotice.message}</p>

            <button
              type="button"
              id="admin-popup-ok-btn"
              onClick={() => setPopupNotice(null)}
              className="btn-primary w-full mt-2"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
