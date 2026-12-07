/**
 * Customer User Usage Statistics Page
 * Location: frontend/src/pages/user/UserUsage.jsx
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Layers,
  Database,
  CheckCircle2,
  AlertCircle,
  PlayCircle,
  ArrowRight,
  Sparkles,
  Gift,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { billingService } from '@/services/billingService';
import { collectionService } from '@/services/collectionService';
import { Loader } from '@/components/common/Loader';
import { Button } from '@/components/common/Button';

export function UserUsage() {
  const [dashboardData, setDashboardData] = useState(null);
  const [collections, setCollections] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [dash, colls, hist] = await Promise.all([
          billingService.getUserDashboard(),
          collectionService.listCollections().catch(() => []),
          billingService.getUserExtractionHistory().catch(() => []),
        ]);
        if (isMounted) {
          setDashboardData(dash);
          setCollections(colls);
          setHistory(hist);
        }
      } catch (err) {
        console.error('[UserUsage] Error loading statistics:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => { isMounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader size="lg" text="Calculating lead quota and usage statistics..." />
      </div>
    );
  }

  const d = dashboardData || {};
  const isSub = d.has_active_subscription;
  const totalLimit = Number(d.total_lead_limit || (d.has_trial ? d.trial_limit : 30));
  const regularLimit = Number(d.regular_lead_limit || totalLimit);
  const bonusLimit = Number(d.bonus_lead_limit || 0);
  const usedLeads = Number(d.used_leads !== undefined ? d.used_leads : (d.trial_used || 0));
  const remainingLeads = Number(
    d.remaining_leads !== undefined
      ? d.remaining_leads
      : (d.trial_remaining !== undefined ? d.trial_remaining : Math.max(0, totalLimit - usedLeads))
  );
  const usagePercent = totalLimit > 0 ? Math.min(100, Math.round((usedLeads / totalLimit) * 100)) : 0;

  // Compute source-wise distribution
  const sourceStats = {};
  collections.forEach((c) => {
    const sName = c.source_name || c.source || 'Google Maps / Places API';
    sourceStats[sName] = (sourceStats[sName] || 0) + (c.valid_count || c.valid || 0);
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-surface-200">
        <div>
          <h1 className="text-2xl font-black text-surface-900 tracking-tight">
            Usage & Quota Telemetry
          </h1>
          <p className="text-xs text-surface-500 mt-1">
            Real-time tracking of allowed extraction records, verified unique leads, and remaining plan capacity.
          </p>
        </div>

        <Link to="/app/pricing">
          <Button size="sm" variant="primary" iconRight={Sparkles}>
            Increase Limits
          </Button>
        </Link>
      </div>

      {/* Primary Quota Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs">
          <span className="text-xs font-bold text-surface-400 uppercase tracking-wider block">
            Total Allowed Quota
          </span>
          <div className="text-3xl font-black text-surface-900 mt-2">
            {totalLimit.toLocaleString()} Leads
          </div>
          <span className="text-[11px] text-surface-500 mt-1 block">
            {bonusLimit > 0
              ? `${regularLimit.toLocaleString()} regular + ${bonusLimit.toLocaleString()} bonus leads`
              : (isSub ? 'Allocated subscription quota' : 'Free Trial allowance')}
          </span>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs">
          <span className="text-xs font-bold text-surface-400 uppercase tracking-wider block">
            Extracted Unique Leads
          </span>
          <div className="text-3xl font-black text-indigo-600 mt-2">
            {usedLeads.toLocaleString()} Leads
          </div>
          <span className="text-[11px] text-surface-500 mt-1 block">
            Successfully delivered records
          </span>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs">
          <span className="text-xs font-bold text-surface-400 uppercase tracking-wider block">
            Remaining Quota Balance
          </span>
          <div className={`text-3xl font-black mt-2 ${
            remainingLeads <= 0 ? 'text-rose-600' : 'text-emerald-600'
          }`}>
            {remainingLeads.toLocaleString()} Leads
          </div>
          <span className="text-[11px] text-surface-500 mt-1 block">
            Available for immediate extraction
          </span>
        </div>
      </div>

      {/* Quota Progress Bar */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-surface-700">
          <span>Overall Lead Allowance Consumed</span>
          <span>{usagePercent}% ({usedLeads.toLocaleString()} / {totalLimit.toLocaleString()} leads)</span>
        </div>
        <div className="w-full bg-surface-100 rounded-full h-3 overflow-hidden">
          <div
            className={`h-3 rounded-full transition-all duration-300 ${
              remainingLeads <= 0
                ? 'bg-rose-500'
                : usagePercent > 85
                ? 'bg-amber-500'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${usagePercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-surface-500">
          <span>0 Leads</span>
          <span>{remainingLeads.toLocaleString()} leads remaining</span>
          <span>{totalLimit.toLocaleString()} Leads</span>
        </div>
      </div>

      {/* Extraction History Telemetry */}
      {history && history.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs">
          <h3 className="text-sm font-bold text-surface-900 uppercase tracking-wider mb-4">
            Recent Extraction Deductions & Audit Logs
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-100 text-[10px] uppercase font-bold text-surface-400">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Category & Location</th>
                  <th className="py-2.5 px-3 text-right">Extracted Unique Leads</th>
                  <th className="py-2.5 px-3 text-right">Quota Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {history.slice(0, 10).map((h, idx) => (
                  <tr key={h.id || idx} className="hover:bg-surface-50/50">
                    <td className="py-2.5 px-3 text-surface-600 font-mono text-[11px]">
                      {h.timestamp ? new Date(h.timestamp).toLocaleDateString('en-IN') : 'Recent'}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-surface-900">
                      {h.category || 'Lead Extraction'} - {h.location || 'India'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-indigo-600">
                      +{Number(h.unique_leads_extracted || h.extracted_count || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-600">
                      {Number(h.remaining_quota_after || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Source-wise Breakdown */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs">
        <h3 className="text-sm font-bold text-surface-900 uppercase tracking-wider mb-4">
          Source Connector Breakdown
        </h3>
        {Object.keys(sourceStats).length === 0 ? (
          <p className="text-xs text-surface-500">No collection jobs run yet.</p>
        ) : (
          <div className="space-y-4">
            {Object.entries(sourceStats).map(([src, count]) => (
              <div key={src} className="flex items-center justify-between text-xs p-3.5 rounded-xl bg-surface-50 border border-surface-200/60">
                <span className="font-semibold text-surface-800">{src}</span>
                <span className="font-mono font-bold text-surface-900">{count.toLocaleString()} verified leads</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default UserUsage;
