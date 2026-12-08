import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../common/Modal';
import { SearchableSelect } from '../common/SearchableSelect';
import { Select } from '../common/Select';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useToast } from '../../context/ToastContext';
import {
  Play,
  ShieldAlert,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Lock,
  TableProperties,
  ExternalLink,
} from 'lucide-react';
import { collectionService } from '../../services/collectionService';
import { sourceService } from '../../services/sourceService';
import { presetService } from '../../services/presetService';
import { columnService } from '../../services/columnService';
import { categoryService, MASTER_CATEGORIES } from '../../services/categoryService';
import {
  CANONICAL_REQUIRED_DATA_PRESET,
  buildRequiredDataColumns,
  validateAndNormalizePreset,
  isFieldSupportedBySource,
} from '../../utils/tableSchema';
import { CollectionColumnSelector } from '../collections/CollectionColumnSelector';

const DRAFT_STORAGE_KEY = 'ast_collection_modal_draft_v1';

const LOCATIONS = [
  'Rajahmundry, Andhra Pradesh',
  'Visakhapatnam, Andhra Pradesh',
  'Vijayawada, Andhra Pradesh',
  'Guntur, Andhra Pradesh',
  'Kakinada, Andhra Pradesh',
  'Tirupati, Andhra Pradesh',
  'Nellore, Andhra Pradesh',
  'Kurnool, Andhra Pradesh',
  'Hyderabad, Telangana',
  'Bengaluru, Karnataka',
];

const SOURCE_OPTIONS = [
  { value: 'google_places', label: 'Google Maps / Google Places API (Official Maps Platform)' },
  { value: 'justdial', label: 'Justdial (Enterprise Partner License Required)' },
  { value: 'magicpin', label: 'Magicpin (Merchant Partner License Required)' },
];

function loadSavedDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function saveDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function ensureMandatoryBusinessName(cols) {
  const list = Array.isArray(cols) ? cols.filter((c) => c && c.key) : [];
  if (list.some((c) => c.key === 'business_name')) {
    return list.map((c, idx) => ({
      ...c,
      position: idx,
      is_enabled: true,
      is_required: c.key === 'business_name' ? true : Boolean(c.is_required),
    }));
  }
  const businessNameCol = buildRequiredDataColumns().find((c) => c.key === 'business_name');
  return [
    { ...businessNameCol, position: 0, is_enabled: true, is_required: true },
    ...list.map((c, idx) => ({ ...c, position: idx + 1, is_enabled: true })),
  ];
}

export function QuickCollectionModal({ isOpen, onClose, onJobCreated }) {
  const initialDraft = useMemo(() => loadSavedDraft(), []);

  const [category, setCategory] = useState(initialDraft.category || '');
  const [categoriesList, setCategoriesList] = useState(MASTER_CATEGORIES);
  const [location, setLocation] = useState(initialDraft.location || '');
  const [targetCount, setTargetCount] = useState(initialDraft.targetCount || '500');
  const [source, setSource] = useState(initialDraft.source || 'google_places');
  const [sourcesStatus, setSourcesStatus] = useState({});

  // Presets & dynamic schema configuration
  const [presets, setPresets] = useState([CANONICAL_REQUIRED_DATA_PRESET]);
  const [selectedPresetId, setSelectedPresetId] = useState(
    initialDraft.selectedPresetId || 'preset_required_data'
  );
  const [selectedColumnsByPreset, setSelectedColumnsByPreset] = useState(
    initialDraft.selectedColumnsByPreset || {}
  );
  const [customColumns, setCustomColumns] = useState([]);
  const [capabilities, setCapabilities] = useState({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const toast = useToast();
  const navigate = useNavigate();

  // Persist draft across modal close/reopen and tab switches
  useEffect(() => {
    saveDraft({
      selectedPresetId,
      selectedColumnsByPreset,
      category,
      location,
      targetCount,
      source,
    });
  }, [selectedPresetId, selectedColumnsByPreset, category, location, targetCount, source]);

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;

    categoryService.getCategories()
      .then((cats) => {
        if (isMounted && Array.isArray(cats) && cats.length > 0) {
          setCategoriesList(cats);
        }
      })
      .catch((err) => {
        console.warn('[QuickCollectionModal] Could not fetch categories:', err);
      });

    sourceService.getSources()
      .then((res) => {
        const list = res?.data || res;
        if (isMounted && Array.isArray(list)) {
          const map = {};
          list.forEach((s) => { map[s.id] = s; });
          setSourcesStatus(map);
        }
      })
      .catch((err) => {
        console.warn('[QuickCollectionModal] Could not fetch sources:', err);
      });

    columnService.getColumns()
      .then((cols) => {
        if (isMounted && Array.isArray(cols)) {
          setCustomColumns(cols);
        }
      })
      .catch((err) => {
        console.warn('[QuickCollectionModal] Could not fetch custom columns:', err);
      });

    presetService.getPresets()
      .then((res) => {
        const list = res?.data || res || [];
        const caps = res?.source_capabilities || {};
        if (isMounted) {
          const normalized = (Array.isArray(list) ? list : [])
            .filter((p) => !(p.id === 'preset_furniture_leads' && (p.is_system !== false || p.name === 'Furniture Leads')))
            .map((p) => validateAndNormalizePreset(p));

          const finalPresets = normalized.length > 0
            ? normalized
            : [validateAndNormalizePreset(CANONICAL_REQUIRED_DATA_PRESET)];

          setPresets(finalPresets);
          setCapabilities(caps);

          setSelectedPresetId((prevId) => {
            if (prevId && finalPresets.some((p) => p.id === prevId)) {
              return prevId;
            }
            const reqPreset = finalPresets.find(
              (p) => p.id === 'preset_required_data' || p.name === 'Required Data' || p.is_default
            );
            return reqPreset ? reqPreset.id : finalPresets[0].id;
          });
        }
      })
      .catch((err) => {
        console.warn('[QuickCollectionModal] Could not fetch presets:', err);
      });

    return () => { isMounted = false; };
  }, [isOpen]);

  // Selected preset resolution
  const activePreset = useMemo(() => {
    return (
      presets.find((p) => p.id === selectedPresetId) ||
      presets.find((p) => p.id === 'preset_required_data' || p.is_default) ||
      presets[0] ||
      CANONICAL_REQUIRED_DATA_PRESET
    );
  }, [presets, selectedPresetId]);

  const presetDefaultEnabled = useMemo(() => {
    const cols = activePreset?.columns || buildRequiredDataColumns();
    return ensureMandatoryBusinessName(cols.filter((c) => c.is_enabled));
  }, [activePreset]);

  const selectedColumns = useMemo(() => {
    const override = selectedColumnsByPreset[activePreset?.id];
    if (Array.isArray(override) && override.length > 0) {
      return ensureMandatoryBusinessName(override);
    }
    return presetDefaultEnabled;
  }, [selectedColumnsByPreset, activePreset, presetDefaultEnabled]);

  const isColumnsCustomized = useMemo(() => {
    const a = selectedColumns.map((c) => c.key).join(',');
    const b = presetDefaultEnabled.map((c) => c.key).join(',');
    return a !== b;
  }, [selectedColumns, presetDefaultEnabled]);

  const handleChangeSelectedColumns = (nextCols) => {
    const sanitized = ensureMandatoryBusinessName(nextCols);
    setSelectedColumnsByPreset((prev) => ({
      ...prev,
      [activePreset.id]: sanitized,
    }));
  };

  const handleResetColumnsToPreset = () => {
    setSelectedColumnsByPreset((prev) => {
      const next = { ...prev };
      delete next[activePreset.id];
      return next;
    });
    toast.info(`Reset selected columns to '${activePreset.name}' defaults.`);
  };

  const handleCustomColumnCreated = (newCol) => {
    setCustomColumns((prev) => {
      if (prev.some((c) => c.key === newCol.key)) return prev;
      return [...prev, newCol];
    });
  };

  // Capability checks against the currently selected columns
  const capabilityAudit = useMemo(() => {
    const blockingErrors = [];
    const warnings = [];

    selectedColumns.forEach((col) => {
      const isSupported = isFieldSupportedBySource(capabilities, source, col);

      if (!isSupported) {
        if (col.is_required) {
          blockingErrors.push(
            `Required column '${col.label}' is not supported by ${source === 'google_places' ? 'Google Places API' : source}.`
          );
        } else {
          warnings.push(
            `Column '${col.label}' is not provided by ${source === 'google_places' ? 'Google Places API' : source} and will remain blank.`
          );
        }
      }
    });

    return {
      isValid: blockingErrors.length === 0,
      blockingErrors,
      warnings,
    };
  }, [capabilities, source, selectedColumns]);

  const validate = () => {
    const errs = {};
    if (!category.trim()) errs.category = 'Please select or enter a business category.';
    if (!location.trim()) errs.location = 'Please select or enter a target location.';
    const num = parseInt(targetCount, 10);
    if (isNaN(num) || num < 1 || num > 50000) {
      errs.targetCount = 'Target must be between 1 and 50,000 vendors.';
    }

    if (!capabilityAudit.isValid) {
      errs.preset = capabilityAudit.blockingErrors[0];
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleStart = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    const cleanCategory = category.trim();
    try {
      categoryService.saveCategory(cleanCategory).catch((err) => {
        console.warn('[QuickCollectionModal] Category persistence notice:', err);
      });

      const res = await collectionService.startCollection({
        category: cleanCategory,
        location: location.trim(),
        target_count: parseInt(targetCount, 10),
        source,
        preset_id: activePreset.id,
        preset_columns: selectedColumns,
      });

      const newJob = res?.data || res;
      if (newJob?.status === 'failed') {
        toast.warning(newJob?.error_message || 'Job created but could not start due to connector requirements.');
      } else {
        toast.success(`Collection job initiated for ${cleanCategory} in ${location}.`);
      }
      if (onJobCreated) onJobCreated(newJob);
      onClose();
    } catch (err) {
      console.error('[QuickCollectionModal] Error starting collection:', err);
      toast.error(err?.message || 'Failed to initiate collection job on backend.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedSourceLabel =
    SOURCE_OPTIONS.find((s) => s.value === source)?.label.split(' (')[0] || source;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Start New Lead Collection"
      subtitle="Configure preset fields, target category, geographic location, and collection volume."
      maxWidth="lg"
    >
      <form onSubmit={handleStart} className="space-y-4">
        {/* 1. Table Preset */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-surface-700 tracking-wide uppercase">
              Table Preset
            </label>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/table-editor');
              }}
              className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <TableProperties className="w-3.5 h-3.5" />
              <span>Configure in Table Editor</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </button>
          </div>
          <Select
            placeholder="Select a table preset..."
            value={activePreset.id}
            onChange={(e) => setSelectedPresetId(e.target.value)}
            options={presets.map((p) => ({
              value: p.id,
              label: `${p.name}${p.is_default ? ' (Default)' : p.is_system ? ' (System)' : ''}`,
            }))}
            helperText="Defines the default column schema for collection and Excel export."
          />
        </div>

        {/* 2. Default Selected Columns + 3. ADD / SELECT MORE COLUMNS Dropdown */}
        <CollectionColumnSelector
          activePreset={activePreset}
          selectedColumns={selectedColumns}
          onChangeSelectedColumns={handleChangeSelectedColumns}
          customColumns={customColumns}
          onCustomColumnCreated={handleCustomColumnCreated}
          onResetToPreset={handleResetColumnsToPreset}
          isCustomized={isColumnsCustomized}
        />

        {/* 4. Business Category */}
        <SearchableSelect
          label="Business Category"
          placeholder="Select or enter category (e.g., Furniture, Hospitals, Dental Clinics)..."
          options={categoriesList}
          value={category}
          onChange={(val) => {
            setCategory(val);
            if (errors.category) setErrors((prev) => ({ ...prev, category: null }));
          }}
          error={errors.category}
          helperText="Select a standard industry or enter any custom business category."
        />

        {/* 5. Location / Region */}
        <SearchableSelect
          label="Location / Region"
          placeholder="Select or enter city (e.g., Rajahmundry, Visakhapatnam)..."
          options={LOCATIONS}
          value={location}
          onChange={(val) => {
            setLocation(val);
            if (errors.location) setErrors((prev) => ({ ...prev, location: null }));
          }}
          error={errors.location}
          helperText="Geographic boundary for vendor search."
        />

        {/* 6. Target Number of Vendors & 7. Collection Data Source */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Target Number of Vendors"
            type="number"
            min="1"
            max="50000"
            value={targetCount}
            onChange={(e) => {
              setTargetCount(e.target.value);
              if (errors.targetCount) setErrors((prev) => ({ ...prev, targetCount: null }));
            }}
            placeholder="e.g. 500"
            error={errors.targetCount}
            helperText="Max 50,000 per single collection batch."
          />

          <Select
            label="Collection Data Source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            options={SOURCE_OPTIONS}
            helperText="Select authorized provider API connector."
          />
        </div>

        {/* 8. Cost, Policy & Extraction Capability Settings */}
        {capabilityAudit.warnings.length > 0 && (
          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Source Capability Notice:</p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                {capabilityAudit.warnings.slice(0, 3).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
                {capabilityAudit.warnings.length > 3 && (
                  <li>+{capabilityAudit.warnings.length - 3} more optional/custom fields will remain blank.</li>
                )}
              </ul>
              <p className="text-[10px] text-amber-700 italic">
                Unavailable or custom fields are never fabricated and remain blank for manual enrichment.
              </p>
            </div>
          </div>
        )}

        {!capabilityAudit.isValid && (
          <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Extraction Blocked — Unsupported Required Fields:</p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                {capabilityAudit.blockingErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
              <p className="text-[10px] text-rose-700">
                To proceed, mark these columns as optional in the Table Editor or switch to a compatible data source.
              </p>
            </div>
          </div>
        )}

        {(() => {
          const currentSourceInfo = sourcesStatus[source];
          const status = currentSourceInfo?.status || (source === 'google_places' ? 'not_configured' : 'authorization_required');

          if (status === 'active') {
            return (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Google Places API Active:</strong> Official Google Maps Platform connector is configured on Render. Capped at max 60 places per text search query.
                </p>
              </div>
            );
          } else if (status === 'authorization_required') {
            return (
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-200 flex items-start gap-2.5 text-xs text-indigo-800">
                <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Authorization Required:</strong> {currentSourceInfo?.message || 'This source requires an official enterprise partnership agreement or licensed commercial feed.'}
                </p>
              </div>
            );
          } else if (status === 'quota_exceeded') {
            return (
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Quota Exceeded:</strong> Google Places API quota exceeded or billing not active on Google Cloud Platform.
                </p>
              </div>
            );
          } else {
            return (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Not Configured:</strong> {currentSourceInfo?.message || 'GOOGLE_MAPS_API_KEY is not configured in the server environment. Please set GOOGLE_MAPS_API_KEY in your Render environment variables to activate this connector.'}
                </p>
              </div>
            );
          }
        })()}

        <div className="p-3 bg-surface-50 rounded-xl border border-surface-200/80 flex items-start gap-2.5 text-xs text-surface-600">
          <ShieldAlert className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Data collection strictly routes through permitted connectors, respecting rate-limits, field-mask optimizations, and Google Maps Platform policies.
          </p>
        </div>

        {/* 9. Collection Summary */}
        <div className="p-3 rounded-xl bg-surface-50 border border-surface-200/90 text-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 mb-2">
            Collection Summary
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <div>
              <span className="text-surface-400 block">Preset</span>
              <span className="font-semibold text-surface-800 truncate block">{activePreset.name}</span>
            </div>
            <div>
              <span className="text-surface-400 block">Selected Columns</span>
              <span className="font-semibold text-brand-700">{selectedColumns.length} fields</span>
            </div>
            <div>
              <span className="text-surface-400 block">Target Volume</span>
              <span className="font-semibold text-surface-800">{Number(targetCount || 0).toLocaleString()} vendors</span>
            </div>
            <div>
              <span className="text-surface-400 block">Category</span>
              <span className="font-semibold text-surface-800 truncate block">{category.trim() || 'Not set'}</span>
            </div>
            <div>
              <span className="text-surface-400 block">Location</span>
              <span className="font-semibold text-surface-800 truncate block">{location.trim() || 'Not set'}</span>
            </div>
            <div>
              <span className="text-surface-400 block">Data Source</span>
              <span className="font-semibold text-surface-800 truncate block">{selectedSourceLabel}</span>
            </div>
          </div>
        </div>

        {/* 10. Start Collection Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-100">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={!capabilityAudit.isValid}
            iconLeft={Play}
          >
            Start Collection
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default QuickCollectionModal;
