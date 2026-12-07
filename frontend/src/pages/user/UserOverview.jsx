/**
 * Customer User Dashboard Overview Page
 * Location: frontend/src/pages/user/UserOverview.jsx
 * Displays active subscription plan, ₹2,000 / ₹4,000 / ₹6,000 pricing,
 * regular + bonus lead quotas (30k, 60k, 100k), and extraction progress.
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  Sparkles,
  Layers,
  CheckCircle2,
  Calendar,
  ArrowRight,
  PlayCircle,
  AlertTriangle,
  Receipt,
  Clock,
  ShieldCheck,
  Zap,
  Gift,
  TrendingUp,
} from 'lucide-react';
import { billingService } from '@/services/billingService';
import { Button } from '@/components/common/Button';
import { Loader } from '@/components/common/Loader';
import { useToast } from '@/context/ToastContext';

export function UserOverview() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const loadStats = async () => {
    try {
      const data = await billingService.getUserDashboard();
      setDashboardData(data);
    } catch (err) {
      console.error('[UserOverview] Load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader size="lg" text="Loading your dashboard statistics..." />
      </div>
    );
  }

  const d = dashboardData || {};
  const isSubActive = d.has_active_subscription;
  const isTrialActive = !isSubActive && d.trial_status === 'active';
  const isTrialCompleted = !isSubActive && d.trial_status === 'completed';

  const planName = d.current_plan || (isSubActive ? 'Premium Plan' : 'Free Trial');
  const planPrice = Number(d.plan_price || 0);
  const totalLimit = Number(d.total_lead_limit || (d.has_trial ? d.trial_limit : 30));
  const regularLimit = Number(d.regular_lead_limit || totalLimit);
  const bonusLimit = Number(d.bonus_lead_limit || 0);
  const usedLeads = Number(d.used_leads !== undefined ? d.used_leads : (d.trial_used || 0));
  const remainingLeads = Number(
    d.remaining_leads !== undefined
      ? d.remaining_leads
      : (d.trial_remaining !== undefined ? d.trial_remaining : Math.max(0, totalLimit - usedLeads))
  );
  const usagePercentage = Number(
    d.usage_percentage !== undefined
      ? d.usage_percentage
      : (totalLimit > 0 ? Math.min(100, Math.round((usedLeads / totalLimit) * 100)) : 0)
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-surface-200">
        <div>
          <h1 className="text-2xl font-black text-surface-900 tracking-tight">
            Customer Dashboard
          </h1>
          <p className="text-xs text-surface-500 mt-1">
            Welcome to your AST Extractor workspace. Monitor your subscription, lead quotas, and active extractions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/app/start-collection">
            <Button size="sm" variant="primary" iconLeft={PlayCircle}>
              Start Collection
            </Button>
          </Link>
          <Link to="/app/pricing">
            <Button size="sm" variant="outline" iconLeft={Sparkles}>
              View Plans
            </Button>
          </Link>
        </div>
      </div>

      {/* Trial Notification Banners */}
      {isTrialActive && (
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-indigo-900">
                Free Trial Active: {remainingLeads} / {totalLimit} Unique Leads Remaining
              </h4>
              <p className="text-xs text-indigo-700 mt-0.5">
                You have extracted {usedLeads} unique business leads. Upgrade to unlock up to 100,000 verified leads.
              </p>
            </div>
          </div>
          <Link to="/app/pricing">
            <Button size="sm" variant="primary" iconRight={ArrowRight}>
              Upgrade to Premium
            </Button>
          </Link>
        </div>
      )}

      {isTrialCompleted && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-900">
                Free Trial Completed (30/30 Records Reached)
              </h4>
              <p className="text-xs text-amber-700 mt-0.5">
                You have used all 30 unique records available in your Free Trial. Upgrade to Starter (30k), Growth (60k), or Business (100k) to continue.
              </p>
            </div>
          </div>
          <Link to="/app/pricing">
            <Button size="sm" variant="primary" iconRight={Sparkles}>
              Upgrade Plan Now
            </Button>
          </Link>
        </div>
      )}

      {/* Dedicated Subscription & Quota Usage Overview Section */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-surface-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 border border-brand-200">
                Subscription & Quota Overview
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                isSubActive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-surface-100 text-surface-600 border border-surface-200'
              }`}>
                {isSubActive ? 'Active Subscription' : 'Free Tier'}
              </span>
              {d.payment_status === 'paid' && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Payment Verified
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-surface-900 mt-2 flex flex-wrap items-center gap-3">
              <span>{planName}</span>
              {planPrice > 0 && (
                <span className="text-lg font-bold text-surface-600">
                  (₹{planPrice.toLocaleString('en-IN')})
                </span>
              )}
              {bonusLimit > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-100 text-purple-800 text-xs font-black border border-purple-200 shadow-xs">
                  <Gift className="w-3.5 h-3.5" />
                  90,000 LEADS + 10,000 FREE BONUS LEADS
                </span>
              )}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/app/start-collection">
              <Button size="sm" variant="primary" iconLeft={PlayCircle}>
                Launch Extraction
              </Button>
            </Link>
            <Link to="/app/pricing">
              <Button size="sm" variant="outline" iconRight={Sparkles}>
                {isSubActive ? 'Change Plan' : 'Upgrade Plan'}
              </Button>
            </Link>
          </div>
        </div>

        {/* 4 Main Quota Balance Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-surface-400 block">
              Total Lead Allowance
            </span>
            <div className="text-2xl font-black text-surface-900 mt-1">
              {totalLimit.toLocaleString()}
            </div>
            <span className="text-[11px] text-surface-500 mt-0.5 block">
              {bonusLimit > 0
                ? `${regularLimit.toLocaleString()} regular + ${bonusLimit.toLocaleString()} bonus`
                : 'Allocated leads'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-surface-400 block">
              Extracted Unique Leads
            </span>
            <div className="text-2xl font-black text-indigo-600 mt-1">
              {usedLeads.toLocaleString()}
            </div>
            <span className="text-[11px] text-surface-500 mt-0.5 block">
              Successfully delivered
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-surface-400 block">
              Remaining Leads
            </span>
            <div className={`text-2xl font-black mt-1 ${
              remainingLeads <= 0 ? 'text-rose-600' : 'text-emerald-600'
            }`}>
              {remainingLeads.toLocaleString()}
            </div>
            <span className="text-[11px] text-surface-500 mt-0.5 block">
              Available for extraction
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-surface-400 block">
              Plan Price & Cycle
            </span>
            <div className="text-2xl font-black text-surface-900 mt-1">
              {planPrice > 0 ? `₹${planPrice.toLocaleString('en-IN')}` : '₹0'}
            </div>
            <span className="text-[11px] text-surface-500 mt-0.5 block">
              {isSubActive ? 'Monthly billing' : 'Free trial'}
            </span>
          </div>
        </div>

        {/* Progress Bar & Visual Indicator */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-surface-600">
            <span>Lead Usage: {usedLeads.toLocaleString()} / {totalLimit.toLocaleString()} leads ({usagePercentage}%)</span>
            <span className={remainingLeads <= 0 ? 'text-rose-600 font-bold' : 'text-surface-600'}>
              {remainingLeads <= 0 ? 'Quota fully utilized' : `${remainingLeads.toLocaleString()} leads remaining`}
            </span>
          </div>
          <div className="w-full bg-surface-100 rounded-full h-3 overflow-hidden">
            <div
              className={`h-3 rounded-full transition-all duration-300 ${
                remainingLeads <= 0
                  ? 'bg-rose-500'
                  : usagePercentage > 85
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, usagePercentage)}%` }}
            />
          </div>
        </div>

        {/* Purchase & Renewal Timeline */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-surface-100 text-xs">
          <div>
            <span className="text-surface-400 font-semibold block text-[10px] uppercase tracking-wider">
              Purchase Date
            </span>
            <span className="text-surface-900 font-bold mt-0.5 block">
              {d.purchase_date
                ? new Date(d.purchase_date).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'N/A'}
            </span>
          </div>

          <div>
            <span className="text-surface-400 font-semibold block text-[10px] uppercase tracking-wider">
              Plan Expiry / Renewal Date
            </span>
            <span className="text-surface-900 font-bold mt-0.5 block">
              {d.plan_expiry_date
                ? new Date(d.plan_expiry_date).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : isSubActive
                ? 'Automatic Monthly Renewal'
                : 'No paid expiration'}
            </span>
          </div>

          <div>
            <span className="text-surface-400 font-semibold block text-[10px] uppercase tracking-wider">
              Payment Status
            </span>
            <span className="text-surface-900 font-bold mt-0.5 block capitalize">
              {d.payment_status || (isSubActive ? 'Paid' : 'N/A')}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Supporting Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl p-5 border border-surface-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-surface-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Total Collections</span>
            <Layers className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-surface-900">
            {d.total_collections || 0}
          </div>
          <div className="mt-3 text-[11px] font-semibold text-brand-600">
            <Link to="/app/collections" className="hover:underline flex items-center gap-1">
              <span>View collections</span>
              <span>→</span>
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-surface-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-surface-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Successful Jobs</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-surface-900">
            {d.successful_collections || 0}
          </div>
          <div className="mt-3 text-[11px] text-surface-500">
            Completed without errors
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-surface-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-surface-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Unique Leads Extracted</span>
            <TrendingUp className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-black text-surface-900">
            {(d.total_leads_collected || usedLeads || 0).toLocaleString()}
          </div>
          <div className="mt-3 text-[11px] text-surface-500">
            Across all saved collections
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-surface-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-surface-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Subscription Health</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-surface-900 capitalize">
            {isSubActive ? (
              <span className="text-emerald-600">Active</span>
            ) : isTrialActive ? (
              <span className="text-indigo-600">Trial Active</span>
            ) : isTrialCompleted ? (
              <span className="text-amber-600">Trial Completed</span>
            ) : (
              <span className="text-surface-600">Free Account</span>
            )}
          </div>
          <div className="mt-3 text-[11px] text-surface-500">
            {isSubActive ? 'Fully verified' : 'Upgrade to remove limits'}
          </div>
        </div>
      </div>

      {/* Quick Workflows Panel */}
      <div className="bg-white rounded-2xl p-6 border border-surface-200 shadow-xs">
        <h3 className="text-sm font-bold text-surface-900 uppercase tracking-wider mb-4">
          Quick Workflows
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            to="/app/start-collection"
            className="p-4 rounded-xl border border-surface-200 hover:border-brand-500 hover:bg-brand-50/30 transition-all flex items-start gap-3 group"
          >
            <div className="w-9 h-9 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0 group-hover:bg-brand-600 group-hover:text-white transition-colors">
              <PlayCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-surface-900 group-hover:text-brand-700">
                Launch Lead Collection
              </div>
              <div className="text-[11px] text-surface-500 mt-0.5">
                Extract vendors by category and city
              </div>
            </div>
          </Link>

          <Link
            to="/app/collections"
            className="p-4 rounded-xl border border-surface-200 hover:border-indigo-500 hover:bg-indigo-50/30 transition-all flex items-start gap-3 group"
          >
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-surface-900 group-hover:text-indigo-700">
                Download Datasets
              </div>
              <div className="text-[11px] text-surface-500 mt-0.5">
                Export native Excel (XLSX) spreadsheets
              </div>
            </div>
          </Link>

          <Link
            to="/app/pricing"
            className="p-4 rounded-xl border border-surface-200 hover:border-purple-500 hover:bg-purple-50/30 transition-all flex items-start gap-3 group"
          >
            <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 group-hover:bg-purple-600 group-hover:text-white transition-colors">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-surface-900 group-hover:text-purple-700">
                Upgrade & Billing
              </div>
              <div className="text-[11px] text-surface-500 mt-0.5">
                Starter (₹2k), Growth (₹4k), Business (₹6k)
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default UserOverview;
