/**
 * Admin Subscriptions Management Page
 * Location: frontend/src/pages/admin/AdminSubscriptions.jsx
 * Displays all customer subscriptions with full lead quota metrics (Total, Used, Remaining, Bonus)
 * and enables manual quota adjustments with audit reason logging.
 */

import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Sliders,
  Gift,
  ShieldAlert,
  X,
} from 'lucide-react';
import { billingService } from '@/services/billingService';
import { Loader } from '@/components/common/Loader';
import { Button } from '@/components/common/Button';
import { useToast } from '@/context/ToastContext';

export function AdminSubscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Quota Adjustment Modal State
  const [selectedSub, setSelectedSub] = useState(null);
  const [adjustDelta, setAdjustDelta] = useState(5000);
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [modalError, setModalError] = useState('');

  const toast = useToast();

  const loadSubscriptions = async () => {
    try {
      const data = await billingService.getAdminSubscriptions(statusFilter);
      setSubscriptions(data);
    } catch (err) {
      console.error('[AdminSubscriptions] Error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscriptions();
  }, [statusFilter]);

  const handleOpenAdjustModal = (sub) => {
    setSelectedSub(sub);
    setAdjustDelta(1000);
    setAdjustReason('');
    setModalError('');
  };

  const handleCloseAdjustModal = () => {
    setSelectedSub(null);
    setModalError('');
  };

  const handleSaveAdjustment = async (e) => {
    e.preventDefault();
    setModalError('');

    const delta = parseInt(adjustDelta, 10);
    if (isNaN(delta) || delta === 0) {
      setModalError('Please enter a non-zero integer adjustment value.');
      return;
    }

    if (!adjustReason.trim()) {
      setModalError('A reason is mandatory for audit logging.');
      return;
    }

    setAdjusting(true);
    try {
      const res = await billingService.adminAdjustSubscriptionQuota(selectedSub.id, {
        adjustment_delta: delta,
        reason: adjustReason.trim(),
      });
      toast.success(res.message || `Successfully adjusted quota by ${delta > 0 ? '+' : ''}${delta} leads.`);
      handleCloseAdjustModal();
      await loadSubscriptions();
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Failed to adjust quota.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setAdjusting(false);
    }
  };

  const filtered = subscriptions.filter((s) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.user_id && s.user_id.toLowerCase().includes(q)) ||
      (s.userId && s.userId.toLowerCase().includes(q)) ||
      (s.plan_id && s.plan_id.toLowerCase().includes(q)) ||
      (s.id && s.id.toLowerCase().includes(q)) ||
      (s.plan_name && s.plan_name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-surface-200">
        <div>
          <h1 className="text-2xl font-black text-surface-900 tracking-tight">
            Customer Subscriptions & Quota Management
          </h1>
          <p className="text-xs text-surface-500 mt-1">
            Monitor customer subscriptions, lead quotas (30k, 60k, 100k), and perform audited manual quota adjustments.
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 bg-white border border-surface-200 rounded-xl text-xs font-semibold text-surface-700 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            <option value="">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Search Input */}
      <div className="max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 text-surface-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by customer UID, subscription ID, or plan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-10 pr-4 bg-white border border-surface-200 rounded-xl text-xs text-surface-900 placeholder:text-surface-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 shadow-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader size="lg" text="Loading customer subscriptions..." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-surface-200">
          <CreditCard className="w-8 h-8 text-surface-300 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-surface-900">No Subscriptions Found</h4>
          <p className="text-xs text-surface-500 mt-1">No matching subscription records found in Firestore.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-surface-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-50 border-b border-surface-200 text-surface-500 uppercase tracking-wider text-[10px] font-bold">
                <tr>
                  <th className="px-5 py-3.5">Customer UID</th>
                  <th className="px-5 py-3.5">Plan & Price</th>
                  <th className="px-5 py-3.5">Total Limit</th>
                  <th className="px-5 py-3.5">Used Leads</th>
                  <th className="px-5 py-3.5">Remaining</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Activated</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {filtered.map((s) => {
                  const total = Number(s.total_lead_limit || s.totalLeadLimit || 0);
                  const regular = Number(s.regular_lead_limit || s.regularLeadLimit || total);
                  const bonus = Number(s.bonus_lead_limit || s.bonusLeadLimit || 0);
                  const used = Number(s.used_leads !== undefined ? s.used_leads : (s.usedLeads || 0));
                  const remaining = Number(
                    s.remaining_leads !== undefined
                      ? s.remaining_leads
                      : (s.remainingLeads !== undefined ? s.remainingLeads : Math.max(0, total - used))
                  );
                  const price = s.price || (s.amount_paise ? s.amount_paise / 100 : 0);

                  return (
                    <tr key={s.id} className="hover:bg-surface-50/50">
                      <td className="px-5 py-4">
                        <div className="font-mono text-xs font-semibold text-surface-900 truncate max-w-[140px]" title={s.user_id || s.userId}>
                          {s.user_id || s.userId}
                        </div>
                        <div className="font-mono text-[10px] text-surface-400 truncate max-w-[140px]">
                          {s.id}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-bold text-surface-900 flex items-center gap-1.5">
                          <span>{s.plan_name || s.planName || s.plan_id}</span>
                          {bonus > 0 && (
                            <span className="p-0.5 rounded bg-purple-100 text-purple-700" title="+10k Bonus Leads">
                              <Gift className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-surface-500 font-semibold mt-0.5">
                          ₹{Number(price).toLocaleString('en-IN')} / {s.billing_cycle || 'month'}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-bold text-surface-900 font-mono">
                          {total.toLocaleString()}
                        </div>
                        {bonus > 0 && (
                          <div className="text-[10px] text-purple-700 font-medium">
                            {regular.toLocaleString()} + {bonus.toLocaleString()} bonus
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 font-mono font-bold text-indigo-600">
                        {used.toLocaleString()}
                      </td>

                      <td className="px-5 py-4">
                        <span className={`font-mono font-bold text-xs ${
                          remaining <= 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}>
                          {remaining.toLocaleString()}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                            s.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : s.status === 'cancelled'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-surface-100 text-surface-600'
                          }`}
                        >
                          {s.status}
                        </span>
                        {s.payment_status === 'paid' && (
                          <span className="block text-[10px] font-semibold text-emerald-600 mt-1">
                            Paid
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-surface-600 text-[11px]">
                        {s.started_at || s.purchase_date || s.purchaseDate
                          ? new Date(s.started_at || s.purchase_date || s.purchaseDate).toLocaleDateString('en-IN')
                          : 'N/A'}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          iconLeft={Sliders}
                          onClick={() => handleOpenAdjustModal(s)}
                        >
                          Adjust Quota
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Quota Adjustment Modal */}
      {selectedSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-950/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-surface-200 shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-surface-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-surface-900">
                    Adjust Lead Quota
                  </h3>
                  <p className="text-[11px] text-surface-500">
                    Customer: <span className="font-mono text-surface-700">{selectedSub.user_id || selectedSub.userId}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={handleCloseAdjustModal}
                className="p-1 rounded-lg text-surface-400 hover:text-surface-600 hover:bg-surface-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveAdjustment} className="mt-5 space-y-4">
              {/* Current Balances */}
              <div className="grid grid-cols-3 gap-3 p-3.5 rounded-2xl bg-surface-50 border border-surface-100 text-center">
                <div>
                  <span className="text-[10px] uppercase font-bold text-surface-400 block">Current Total</span>
                  <span className="text-sm font-black text-surface-900 mt-0.5 block font-mono">
                    {Number(selectedSub.total_lead_limit || selectedSub.totalLeadLimit || 0).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-surface-400 block">Used Leads</span>
                  <span className="text-sm font-black text-indigo-600 mt-0.5 block font-mono">
                    {Number(selectedSub.used_leads !== undefined ? selectedSub.used_leads : (selectedSub.usedLeads || 0)).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-surface-400 block">Remaining</span>
                  <span className="text-sm font-black text-emerald-600 mt-0.5 block font-mono">
                    {Number(selectedSub.remaining_leads !== undefined ? selectedSub.remaining_leads : (selectedSub.remainingLeads || 0)).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Adjustment Delta Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 tracking-wide uppercase">
                  Quota Adjustment (+/- Leads)
                </label>
                <input
                  type="number"
                  step="100"
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="e.g. 5000 to add, -2000 to deduct"
                  className="w-full h-10 px-3.5 bg-white border border-surface-200 rounded-xl text-xs font-mono font-bold text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  required
                />
                <span className="text-[10px] text-surface-400 block">
                  Positive values add leads to total and remaining allowance. Negative values reduce them.
                </span>
              </div>

              {/* Reason Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 tracking-wide uppercase">
                  Reason for Adjustment (Mandatory for Audit Trail)
                </label>
                <textarea
                  rows={3}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Courtesy compensation for failed third-party directory query"
                  className="w-full p-3 bg-white border border-surface-200 rounded-xl text-xs text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 resize-none"
                  required
                />
              </div>

              {/* Preview */}
              <div className="p-3 rounded-xl bg-brand-50/50 border border-brand-100 text-xs text-brand-900 flex items-center justify-between">
                <span>New Remaining Allowance:</span>
                <span className="font-mono font-bold text-sm">
                  {Math.max(
                    0,
                    Number(selectedSub.remaining_leads !== undefined ? selectedSub.remaining_leads : (selectedSub.remainingLeads || 0)) +
                    (parseInt(adjustDelta, 10) || 0)
                  ).toLocaleString()} Leads
                </span>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCloseAdjustModal}
                  disabled={adjusting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={adjusting}
                >
                  Save Quota Adjustment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminSubscriptions;
