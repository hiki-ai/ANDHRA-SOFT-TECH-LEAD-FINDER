/**
 * Customer User Start Collection Page
 * Location: frontend/src/pages/user/UserStartCollection.jsx
 * Enforces subscription-based lead extraction limits with live balance display.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  PlayCircle,
  Layers,
  MapPin,
  Tag,
  Hash,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Database,
  ShieldCheck,
  TrendingUp,
  Info,
  Gift,
} from 'lucide-react';
import { collectionService } from '@/services/collectionService';
import { billingService } from '@/services/billingService';
import { presetService } from '@/services/presetService';
import { columnService } from '@/services/columnService';
import {
  CANONICAL_REQUIRED_DATA_PRESET,
  buildRequiredDataColumns,
  validateAndNormalizePreset,
} from '@/utils/tableSchema';
import { CollectionColumnSelector } from '@/components/collections/CollectionColumnSelector';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Loader } from '@/components/common/Loader';
import { useToast } from '@/context/ToastContext';

const USER_DRAFT_KEY = 'ast_user_start_collection_draft_v1';

export function UserStartCollection() {
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [targetCount, setTargetCount] = useState(100);
  const [source, setSource] = useState('google_places');
  const [presetId, setPresetId] = useState('preset_required_data');
  const [presets, setPresets] = useState([CANONICAL_REQUIRED_DATA_PRESET]);
  const [customColumns, setCustomColumns] = useState([]);
  const [selectedColumnsByPreset, setSelectedColumnsByPreset] = useState(() => {
    try {
      const raw = sessionStorage.getItem(USER_DRAFT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    let isMounted = true;
    async function loadAllowance() {
      try {
        const data = await billingService.getUserDashboard();
        if (isMounted) {
          setDashboardData(data);
          const remaining = data.remaining_leads !== undefined
            ? data.remaining_leads
            : (data.trial_remaining !== undefined ? data.trial_remaining : 30);

          if (remaining > 0) {
            setTargetCount(Math.min(100, remaining));
          } else {
            setTargetCount(0);
          }
        }
      } catch (err) {
        console.error('[UserStartCollection] Allowance check error:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadAllowance();

    presetService.getPresets()
      .then((res) => {
        const list = res?.data || res || [];
        const normalized = (Array.isArray(list) ? list : [])
          .filter((p) => !(p.id === 'preset_furniture_leads' && (p.is_system !== false || p.name === 'Furniture Leads')))
          .map((p) => validateAndNormalizePreset(p));
        if (isMounted && normalized.length > 0) {
          setPresets(normalized);
          const defPreset = normalized.find(
            (p) => p.id === 'preset_required_data' || p.name === 'Required Data' || p.is_default
          );
          if (defPreset) setPresetId(defPreset.id);
        }
      })
      .catch(() => {});

    columnService.getColumns()
      .then((cols) => {
        if (isMounted && Array.isArray(cols)) setCustomColumns(cols);
      })
      .catch(() => {});

    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(USER_DRAFT_KEY, JSON.stringify(selectedColumnsByPreset));
    } catch {
      // ignore
    }
  }, [selectedColumnsByPreset]);

  const activePreset = useMemo(() => {
    return (
      presets.find((p) => p.id === presetId) ||
      presets.find((p) => p.id === 'preset_required_data' || p.is_default) ||
      presets[0] ||
      CANONICAL_REQUIRED_DATA_PRESET
    );
  }, [presets, presetId]);

  const presetDefaultEnabled = useMemo(() => {
    const cols = activePreset?.columns || buildRequiredDataColumns();
    return cols.filter((c) => c.is_enabled);
  }, [activePreset]);

  const selectedColumns = useMemo(() => {
    const override = selectedColumnsByPreset[activePreset.id];
    const base = Array.isArray(override) && override.length > 0 ? override : presetDefaultEnabled;
    if (base.some((c) => c.key === 'business_name')) {
      return base.map((c, idx) => ({
        ...c,
        position: idx,
        is_enabled: true,
        is_required: c.key === 'business_name' ? true : Boolean(c.is_required),
      }));
    }
    const req = buildRequiredDataColumns().find((c) => c.key === 'business_name');
    return [{ ...req, position: 0, is_enabled: true, is_required: true }, ...base];
  }, [selectedColumnsByPreset, activePreset, presetDefaultEnabled]);

  const isColumnsCustomized = useMemo(() => {
    return (
      selectedColumns.map((c) => c.key).join(',') !==
      presetDefaultEnabled.map((c) => c.key).join(',')
    );
  }, [selectedColumns, presetDefaultEnabled]);

  const d = dashboardData || {};
  const currentPlan = d.current_plan || (d.has_active_subscription ? 'Premium Plan' : 'Free Trial');
  const totalLimit = Number(d.total_lead_limit || (d.has_trial ? d.trial_limit : 30));
  const regularLimit = Number(d.regular_lead_limit || totalLimit);
  const bonusLimit = Number(d.bonus_lead_limit || 0);
  const usedLeads = Number(d.used_leads !== undefined ? d.used_leads : (d.trial_used || 0));
  const remainingLeads = Number(
    d.remaining_leads !== undefined
      ? d.remaining_leads
      : (d.trial_remaining !== undefined ? d.trial_remaining : Math.max(0, totalLimit - usedLeads))
  );

  const isExhausted = remainingLeads <= 0;
  const numericCount = parseInt(targetCount, 10) || 0;
  const isExceeding = numericCount > remainingLeads && remainingLeads > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isExhausted) {
      setError('You have used all the leads included in your current plan. Please upgrade or purchase another plan to continue.');
      return;
    }

    if (!category.trim() || !location.trim()) {
      setError('Please provide both an industry category and location.');
      return;
    }

    if (numericCount <= 0) {
      setError('Please specify a positive number of leads to extract.');
      return;
    }

    if (numericCount > remainingLeads) {
      setError(`You have only ${remainingLeads.toLocaleString()} leads remaining in your current plan. Your extraction request exceeds your available limit.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await collectionService.createCollection({
        category: category.trim(),
        location: location.trim(),
        target_count: numericCount,
        source,
        preset_id: activePreset.id,
        preset_columns: selectedColumns,
      });

      if (res.data?.adjustment_notice) {
        toast.info(res.data.adjustment_notice);
      } else {
        toast.success('Collection job dispatched successfully!');
      }
      navigate('/app/collections');
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Failed to start collection.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader size="lg" text="Verifying extraction allowance and active quota..." />
      </div>
    );
  }

  const usagePercent = totalLimit > 0 ? Math.min(100, Math.round((usedLeads / totalLimit) * 100)) : 0;

  return (
    <div className="space-y-8 max-w-3xl animate-in fade-in duration-200">
      {/* Header */}
      <div className="pb-6 border-b border-surface-200">
        <h1 className="text-2xl font-black text-surface-900 tracking-tight">
          Launch Lead Extraction
        </h1>
        <p className="text-xs text-surface-500 mt-1">
          Initiate verified business lead extraction with real-time subscription quota protection and deduplication.
        </p>
      </div>

      {/* Live Quota & Allowance Balance Card */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-surface-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-surface-500">
                Subscription Quota Status
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                isExhausted
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}>
                {isExhausted ? 'Quota Exhausted' : 'Active Quota'}
              </span>
            </div>
            <h2 className="text-xl font-black text-surface-900 mt-1 flex items-center gap-2">
              <span>{currentPlan}</span>
              {bonusLimit > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 text-[11px] font-bold">
                  <Gift className="w-3.5 h-3.5" />
                  +10,000 Bonus Leads
                </span>
              )}
            </h2>
          </div>

          <Link to="/app/pricing">
            <Button size="sm" variant={isExhausted ? 'primary' : 'outline'} iconRight={Sparkles}>
              {isExhausted ? 'Upgrade Plan' : 'View All Plans'}
            </Button>
          </Link>
        </div>

        {/* 4 Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center sm:text-left">
          <div className="p-3.5 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
              Total Limit
            </span>
            <span className="text-lg font-black text-surface-900 mt-1 block">
              {totalLimit.toLocaleString()}
            </span>
            <span className="text-[10px] text-surface-500">
              {bonusLimit > 0 ? `${regularLimit.toLocaleString()} + ${bonusLimit.toLocaleString()} bonus` : 'Allotted leads'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
              Extracted Leads
            </span>
            <span className="text-lg font-black text-indigo-600 mt-1 block">
              {usedLeads.toLocaleString()}
            </span>
            <span className="text-[10px] text-surface-500">
              Unique verified
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
              Remaining Leads
            </span>
            <span className={`text-lg font-black mt-1 block ${
              isExhausted ? 'text-rose-600' : 'text-emerald-600'
            }`}>
              {remainingLeads.toLocaleString()}
            </span>
            <span className="text-[10px] text-surface-500">
              Available balance
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-50 border border-surface-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block">
              Max This Session
            </span>
            <span className="text-lg font-black text-brand-600 mt-1 block">
              {remainingLeads.toLocaleString()}
            </span>
            <span className="text-[10px] text-surface-500">
              Permitted limit
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div>
          <div className="flex justify-between text-[11px] font-semibold text-surface-500 mb-1.5">
            <span>Quota Consumed: {usagePercent}%</span>
            <span>{remainingLeads.toLocaleString()} leads remaining</span>
          </div>
          <div className="w-full bg-surface-100 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${
                isExhausted
                  ? 'bg-rose-500'
                  : usagePercent > 85
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${usagePercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* If Quota Exhausted: Prominent Warning Banner with Direct Upgrade */}
      {isExhausted ? (
        <div className="p-8 rounded-3xl bg-rose-50 border border-rose-200 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-rose-950">
            Plan Lead Limit Reached (0 Leads Remaining)
          </h3>
          <p className="text-xs text-rose-800 max-w-md mx-auto leading-relaxed">
            You have used all the leads included in your current plan. Please upgrade or purchase another plan to continue.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link to="/app/pricing">
              <Button size="lg" variant="primary" iconRight={Sparkles}>
                Upgrade or Purchase Plan
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        /* Extraction Form */
        <div className="bg-white rounded-3xl p-8 border border-surface-200 shadow-xs">
          {error && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Real-time Exceeding Warning Banner */}
          {isExceeding && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span className="text-xs leading-relaxed">
                  You have only <strong>{remainingLeads.toLocaleString()}</strong> leads remaining in your current plan. Your extraction request exceeds your available limit.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTargetCount(remainingLeads)}
                className="text-xs font-bold text-amber-800 bg-amber-200/80 hover:bg-amber-200 px-3 py-1.5 rounded-lg shrink-0 transition-colors"
              >
                Set to Max ({remainingLeads.toLocaleString()})
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-surface-700 tracking-wide uppercase">
                Table Preset
              </label>
              <select
                value={activePreset.id}
                onChange={(e) => setPresetId(e.target.value)}
                className="w-full h-10 px-3.5 bg-white border border-surface-200 rounded-xl text-xs text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.is_default ? ' (Default)' : p.is_system ? ' (System)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <CollectionColumnSelector
              activePreset={activePreset}
              selectedColumns={selectedColumns}
              onChangeSelectedColumns={(cols) =>
                setSelectedColumnsByPreset((prev) => ({
                  ...prev,
                  [activePreset.id]: cols,
                }))
              }
              customColumns={customColumns}
              onCustomColumnCreated={(col) =>
                setCustomColumns((prev) =>
                  prev.some((c) => c.key === col.key) ? prev : [...prev, col]
                )
              }
              onResetToPreset={() =>
                setSelectedColumnsByPreset((prev) => {
                  const next = { ...prev };
                  delete next[activePreset.id];
                  return next;
                })
              }
              isCustomized={isColumnsCustomized}
            />

            <Input
              label="Business Category / Industry"
              type="text"
              placeholder="e.g. Furniture Manufacturers, Hotels, Hospitals, Gyms"
              iconLeft={Tag}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
            />

            <Input
              label="Geographic Location (City, State, Region)"
              type="text"
              placeholder="e.g. Visakhapatnam, Rajahmundry, Vijayawada, Hyderabad"
              iconLeft={MapPin}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 tracking-wide uppercase">
                  Data Source Connector
                </label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full h-10 px-3.5 bg-white border border-surface-200 rounded-xl text-xs text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                >
                  <option value="google_places">Google Maps / Google Places API</option>
                  <option value="justdial">Justdial Business Directory</option>
                  <option value="magicpin">Magicpin Merchant Network</option>
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-surface-700 tracking-wide uppercase">
                    Target Unique Leads
                  </label>
                  <span className="text-[10px] text-surface-500 font-medium">
                    Max: {remainingLeads.toLocaleString()}
                  </span>
                </div>
                <input
                  type="number"
                  min="1"
                  max={remainingLeads}
                  value={targetCount}
                  onChange={(e) => setTargetCount(e.target.value)}
                  className={`w-full h-10 px-3.5 bg-white border rounded-xl text-xs text-surface-900 focus:outline-none focus:ring-2 ${
                    isExceeding
                      ? 'border-amber-400 focus:ring-amber-400/20 focus:border-amber-500'
                      : 'border-surface-200 focus:ring-brand-500/20 focus:border-brand-500'
                  }`}
                  required
                />
                <span className="text-[10px] text-surface-400 block mt-1">
                  Remaining plan balance: {remainingLeads.toLocaleString()} leads available.
                </span>
              </div>
            </div>

            <div className="pt-4">
              <Button
                fullWidth
                size="lg"
                variant="primary"
                type="submit"
                iconRight={PlayCircle}
                isLoading={submitting}
                disabled={isExceeding || isExhausted || numericCount <= 0}
              >
                Launch Lead Extraction Job
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default UserStartCollection;
