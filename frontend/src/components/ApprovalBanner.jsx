import { Link } from 'react-router-dom';
import { Clock, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ApprovalBanner() {
  const { user } = useAuth();

  if (!user || user.role === 'ADMIN' || user.approvalStatus === 'APPROVED') {
    return null;
  }

  const isFarmer = user.role === 'WHOLESALER';
  const actionLabel = isFarmer ? 'post or manage farm produce listings' : 'request or order farm produce';

  if (user.approvalStatus === 'REJECTED') {
    return (
      <div
        id="approval-rejected-banner"
        className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3 text-red-900"
      >
        <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        <div className="flex-1 text-sm">
          <p className="font-semibold">Account Application Not Approved</p>
          <p className="text-red-800 mt-0.5">
            An administrator reviewed your sign-up details and did not approve your account yet. You cannot {actionLabel} until approved.
          </p>
          {user.rejectionReason && (
            <p className="mt-2 px-3 py-2 rounded-lg bg-white/80 border border-red-200 text-xs text-red-900">
              <span className="font-semibold">Admin note:</span> {user.rejectionReason}
            </p>
          )}
          <div className="mt-2">
            <Link to="/profile" className="text-xs font-semibold text-red-700 underline hover:text-red-900">
              Review & update your business profile →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      id="approval-pending-banner"
      className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-amber-900"
    >
      <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
      <div className="flex-1 text-sm">
        <p className="font-semibold">Account Pending Admin Approval</p>
        <p className="text-amber-800 mt-0.5">
          Your sign-up information has been submitted for administrator review. Once accepted, you will be able to {actionLabel}.
        </p>
        <div className="mt-2">
          <Link to="/profile" className="text-xs font-semibold text-amber-800 underline hover:text-amber-950">
            Verify your sign-up details in Profile →
          </Link>
        </div>
      </div>
    </div>
  );
}
