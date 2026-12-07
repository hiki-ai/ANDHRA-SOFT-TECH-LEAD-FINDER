/**
 * Customer User Subscription Management Page
 * Location: frontend/src/pages/user/UserSubscription.jsx
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Sparkles,
  Calendar,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Check,
  XCircle,
  Clock,
  Gift,
  Layers,
} from 'lucide-react';
import { billingService } from '@/services/billingService';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Loader } from '@/components/common/Loader';
import { useToast } from '@/context/ToastContext';

export function UserSubscription() {
  const [subData, setSubData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  const loadSubscription = async () => {
    try {
      const data = await billingService.getCurrentSubscription();
      setSubData(data);
    } catch (err) {
      console.error('[UserSubscription] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscription();
  }, []);

  const handleCancelSubscription = async () => {
    setCancelling(true);
    try {
      await billingService.cancelSubscription(subData?.id);
      toast.info('Subscription has been cancelled.');
      setCancelModalOpen(false);
      await loadSubscription();
    } catch (err) {
      toast.error(err.message || 'Failed to cancel subscription.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader size="lg" text="Loading subscription details..." />
      </div>
    );
  }

  const hasActiveSub = subData && subData.has_active_subscription && subData.status === 'active';
  const planDetails = subData?.plan_details || {};
  const isYearly = subData?.billing_cycle === 'yearly';

  const totalLimit = Number(subData?.total_lead_limit || subData?.totalLeadLimit || 30000);
  const regularLimit = Number(subData?.regular_lead_limit || subData?.regularLeadLimit || totalLimit);
  const bonusLimit = Number(subData?.bonus_lead_limit || subData?.bonusLeadLimit || 0);
  const usedLeads = Number(subData?.used_leads !== undefined ? subData.used_leads : (subData?.usedLeads || 0));
  const remainingLeads = Number(
    subData?.remaining_leads !== undefined
      ? subData.remaining_leads
      : (subData?.remainingLeads !== undefined ? subData.remainingLeads : Math.max(0, totalLimit - usedLeads))
  );
  const usagePercent = totalLimit > 0 ? Math.min(100, Math.round((usedLeads / totalLimit) * 100)) : 0;
  const priceDisplay = subData?.price || (subData?.amount_paise ? subData.amount_paise / 100 : 0);

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-surface-200">
        <div>
          <h1 className="text-2xl font-black text-surface-900 tracking-tight">
            My Subscription
          </h1>
          <p className="text-xs text-surface-500 mt-1">
            Review your active plan, lead extraction quota, renewal dates, and billing details.
          </p>
        </div>

        <Link to="/app/pricing">
          <Button size="sm" variant="primary" iconRight={Sparkles}>
            {hasActiveSub ? 'Upgrade / Change Plan' : 'Explore Paid Plans'}
          </Button>
        </Link>
      </div>

      {/* Main Subscription Card */}
      {hasActiveSub ? (
        <div className="bg-white rounded-3xl p-8 border border-surface-200 shadow-card space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-surface-100">
            <div>
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active Subscription
                </span>
                <span className="text-xs text-surface-400 capitalize">
                  {subData.billing_cycle || 'Monthly'} Billing
                </span>
                {subData.payment_status === 'paid' && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Payment Verified
                  </span>
                )}
              </div>

              <h2 className="text-3xl font-black text-surface-900 mt-3 flex items-center gap-3">
                <span>{subData.plan_name || subData.planName || 'Premium Plan'}</span>
                {bonusLimit > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-100 text-purple-800 text-xs font-black border border-purple-200">
                    <Gift className="w-3.5 h-3.5" />
                    90,000 LEADS + 10,000 FREE BONUS LEADS
                  </span>
                )}
              </h2>
              <p className="text-xs text-surface-600 mt-1">
                {planDetails.description || 'Full lead extraction access with custom presets and automated deduplication.'}
              </p>
            </div>

            <div className="text-left md:text-right">
              <div className="text-3xl font-black text-surface-900">
                ₹{Number(priceDisplay).toLocaleString('en-IN')}
              </div>
              <span className="text-xs text-surface-500">
                Per {isYearly ? 'Year' : 'Month'} (Billed via Razorpay)
              </span>
            </div>
          </div>

          {/* Quota Metric Highlights */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
                Total Lead Allowance
              </span>
              <div className="text-xl font-black text-surface-900 mt-1">
                {totalLimit.toLocaleString()}
              </div>
              <span className="text-[10px] text-surface-500 mt-0.5 block">
                {bonusLimit > 0 ? `${regularLimit.toLocaleString()} + ${bonusLimit.toLocaleString()} bonus` : 'Allotted leads'}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
                Extracted Leads
              </span>
              <div className="text-xl font-black text-indigo-600 mt-1">
                {usedLeads.toLocaleString()}
              </div>
              <span className="text-[10px] text-surface-500 mt-0.5 block">
                Unique delivered
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
                Remaining Leads
              </span>
              <div className={`text-xl font-black mt-1 ${
                remainingLeads <= 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}>
                {remainingLeads.toLocaleString()}
              </div>
              <span className="text-[10px] text-surface-500 mt-0.5 block">
                Available to extract
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
                Quota Utilization
              </span>
              <div className="text-xl font-black text-brand-600 mt-1">
                {usagePercent}%
              </div>
              <span className="text-[10px] text-surface-500 mt-0.5 block">
                Of total allowance
              </span>
            </div>
          </div>

          {/* Quota Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-surface-600">
              <span>{usedLeads.toLocaleString()} of {totalLimit.toLocaleString()} leads consumed</span>
              <span>{remainingLeads.toLocaleString()} leads remaining</span>
            </div>
            <div className="w-full bg-surface-100 rounded-full h-2.5 overflow-hidden">
              <div
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  remainingLeads <= 0
                    ? 'bg-rose-500'
                    : usagePercent > 85
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
          </div>

          {/* Dates & Timeline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 py-4 border-t border-surface-100 text-xs">
            <div>
              <span className="text-surface-400 font-semibold block uppercase tracking-wider text-[10px]">
                Subscription Started
              </span>
              <span className="text-surface-900 font-bold mt-1 block">
                {subData.started_at || subData.purchase_date || subData.purchaseDate
                  ? new Date(subData.started_at || subData.purchase_date || subData.purchaseDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'N/A'}
              </span>
            </div>

            <div>
              <span className="text-surface-400 font-semibold block uppercase tracking-wider text-[10px]">
                Current Billing Expiry / Renewal
              </span>
              <span className="text-surface-900 font-bold mt-1 block">
                {subData.expires_at
                  ? new Date(subData.expires_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'Automatic Monthly Renewal'}
              </span>
            </div>

            <div>
              <span className="text-surface-400 font-semibold block uppercase tracking-wider text-[10px]">
                Payment Reference ID
              </span>
              <span className="text-surface-700 font-mono text-[11px] mt-1 block truncate">
                {subData.razorpay_payment_id || subData.razorpay_order_id || 'Direct'}
              </span>
            </div>
          </div>

          {/* Included Features */}
          <div className="py-4 border-t border-surface-100">
            <h4 className="text-xs font-bold text-surface-800 uppercase tracking-wider mb-4">
              Plan Features Included:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(planDetails.features || [
                'Google Maps / Places API access',
                'CSV & Excel export without limits',
                'Deduplication & scoring',
                'Table Editor & column presets',
              ]).map((feat, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs text-surface-700">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 flex flex-wrap items-center justify-between gap-4 border-t border-surface-100">
            <div className="flex items-center gap-3">
              <Link to="/app/pricing">
                <Button size="sm" variant="primary" iconRight={ArrowRight}>
                  Upgrade / Change Plan
                </Button>
              </Link>
              <Link to="/app/start-collection">
                <Button size="sm" variant="outline">
                  Extract Leads
                </Button>
              </Link>
            </div>

            <button
              onClick={() => setCancelModalOpen(true)}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
            >
              Cancel Subscription
            </button>
          </div>
        </div>
      ) : (
        /* Free Plan Fallback Card */
        <div className="bg-white rounded-3xl p-8 border border-surface-200 shadow-xs">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-surface-100 text-surface-700 border border-surface-200 mb-4">
              <span>Standard Free Account</span>
            </div>
            <h3 className="text-2xl font-black text-surface-900">
              No Active Paid Subscription
            </h3>
            <p className="mt-2 text-xs text-surface-600 leading-relaxed">
              You are currently on the Free plan. To unlock high extraction volumes (Starter: 30k leads, Growth: 60k leads, Business: 100k leads with 10k bonus), upgrade to one of our three premium subscription plans.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link to="/app/pricing">
                <Button size="lg" variant="primary" iconRight={ArrowRight}>
                  Upgrade to Premium
                </Button>
              </Link>
              <Link to="/app/start-collection">
                <Button size="lg" variant="outline">
                  Test Lead Extraction
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Cancellation */}
      <ConfirmDialog
        isOpen={cancelModalOpen}
        title="Cancel Subscription?"
        message="Are you sure you want to cancel your subscription? You will retain access until the end of your billing cycle. Your collected leads and presets will remain safely preserved."
        confirmText="Yes, Cancel Subscription"
        cancelText="Keep Subscription"
        confirmVariant="danger"
        isLoading={cancelling}
        onConfirm={handleCancelSubscription}
        onCancel={() => setCancelModalOpen(false)}
      />
    </div>
  );
}

export default UserSubscription;
