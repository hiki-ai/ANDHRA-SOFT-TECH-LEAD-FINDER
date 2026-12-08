import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Check,
  ChevronDown,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import { DEFAULT_COLUMNS, VALID_DATA_TYPES } from '../../utils/tableSchema';
import { columnService } from '../../services/columnService';
import { useToast } from '../../context/ToastContext';

const CUSTOM_TYPE_OPTIONS = [
  { value: 'text', label: 'Text' },
  { value: 'phone', label: 'Phone' },
  { value: 'email', label: 'Email' },
  { value: 'url', label: 'URL' },
  { value: 'number', label: 'Number' },
];

export function sanitizeFieldKey(label) {
  return String(label || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function isValidFieldKey(key) {
  return /^[a-z][a-z0-9_]*$/.test(String(key || ''));
}

export function CollectionColumnSelector({
  activePreset,
  selectedColumns = [],
  onChangeSelectedColumns,
  customColumns = [],
  onCustomColumnCreated,
  onResetToPreset,
  isCustomized = false,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState('text');
  const [customError, setCustomError] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const dropdownRef = useRef(null);
  const toast = useToast();

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [dropdownOpen]);

  // Build unified pool of all available columns:
  // 1. Standard columns (DEFAULT_COLUMNS + any non-custom columns from activePreset)
  // 2. Saved custom columns (from customColumns collection + custom columns in activePreset/selectedColumns)
  const { standardPool, customPool } = useMemo(() => {
    const stdMap = new Map();
    const custMap = new Map();

    DEFAULT_COLUMNS.forEach((col) => {
      stdMap.set(col.key, { ...col, is_custom: false });
    });

    if (activePreset?.columns && Array.isArray(activePreset.columns)) {
      activePreset.columns.forEach((col) => {
        if (!col?.key) return;
        if (col.is_custom || !stdMap.has(col.key)) {
          if (!stdMap.has(col.key)) {
            custMap.set(col.key, { ...col, is_custom: true });
          }
        } else {
          stdMap.set(col.key, { ...stdMap.get(col.key), ...col, is_custom: false });
        }
      });
    }

    (customColumns || []).forEach((col) => {
      const k = col?.key || col?.name;
      if (!k || stdMap.has(k)) return;
      custMap.set(k, {
        key: k,
        name: k,
        label: col.label || col.name || k,
        data_type: VALID_DATA_TYPES.includes(col.data_type || col.type) ? (col.data_type || col.type) : 'text',
        is_enabled: true,
        is_required: Boolean(col.is_required),
        is_custom: true,
        description: col.description || 'Saved custom column',
      });
    });

    (selectedColumns || []).forEach((col) => {
      if (!col?.key) return;
      if (col.is_custom && !custMap.has(col.key) && !stdMap.has(col.key)) {
        custMap.set(col.key, { ...col, is_custom: true });
      }
    });

    return {
      standardPool: Array.from(stdMap.values()),
      customPool: Array.from(custMap.values()),
    };
  }, [activePreset, customColumns, selectedColumns]);

  const selectedKeySet = useMemo(
    () => new Set((selectedColumns || []).map((c) => c.key)),
    [selectedColumns]
  );

  const filteredStandard = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return standardPool;
    return standardPool.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.key.toLowerCase().includes(q)
    );
  }, [standardPool, searchQuery]);

  const filteredCustom = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customPool;
    return customPool.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.key.toLowerCase().includes(q)
    );
  }, [customPool, searchQuery]);

  const handleToggleColumn = (col) => {
    if (!col?.key) return;
    // Business Name is mandatory and cannot be deselected
    if (col.key === 'business_name') return;

    if (selectedKeySet.has(col.key)) {
      const next = selectedColumns.filter((c) => c.key !== col.key);
      onChangeSelectedColumns(
        next.map((c, idx) => ({ ...c, position: idx, is_enabled: true }))
      );
    } else {
      // Prevent duplicates strictly
      if (selectedColumns.some((c) => c.key === col.key || c.label.toLowerCase() === col.label.toLowerCase())) {
        return;
      }
      const next = [
        ...selectedColumns,
        {
          ...col,
          is_enabled: true,
          is_required: col.key === 'business_name' ? true : Boolean(col.is_required),
          position: selectedColumns.length,
        },
      ];
      onChangeSelectedColumns(next);
    }
  };

  const handleRemoveColumn = (key) => {
    if (!key || key === 'business_name') return;
    const next = selectedColumns
      .filter((c) => c.key !== key)
      .map((c, idx) => ({ ...c, position: idx, is_enabled: true }));
    onChangeSelectedColumns(next);
  };

  const handleCreateCustomColumn = async () => {
    setCustomError('');
    const cleanLabel = customName.trim();
    if (!cleanLabel) {
      setCustomError('Custom column name is required.');
      return;
    }

    const generatedKey = sanitizeFieldKey(cleanLabel);
    if (!isValidFieldKey(generatedKey)) {
      setCustomError(
        'Column name must start with a letter and produce a valid alphanumeric field key.'
      );
      return;
    }

    // Prevent case-insensitive duplicate names and keys across standard, custom, and selected pools
    const allExisting = [...standardPool, ...customPool, ...(selectedColumns || [])];
    const duplicate = allExisting.find(
      (c) =>
        String(c.key || '').toLowerCase() === generatedKey ||
        String(c.label || '').trim().toLowerCase() === cleanLabel.toLowerCase()
    );
    if (duplicate) {
      setCustomError(`A column named '${duplicate.label || cleanLabel}' already exists.`);
      return;
    }

    const newColumn = {
      key: generatedKey,
      name: generatedKey,
      label: cleanLabel,
      data_type: customType,
      type: customType,
      position: standardPool.length + customPool.length,
      is_enabled: true,
      is_visible: true,
      is_required: false,
      is_custom: true,
      description: 'Custom field stored in Firestore custom_fields',
    };

    setSavingCustom(true);
    try {
      const res = await columnService.createColumn(newColumn);
      const savedCol = {
        ...newColumn,
        ...(res?.data || {}),
        key: generatedKey,
        label: cleanLabel,
        is_custom: true,
        is_enabled: true,
      };

      if (onCustomColumnCreated) {
        onCustomColumnCreated(savedCol);
      }

      // Immediately select the new custom column in this collection
      if (!selectedKeySet.has(savedCol.key)) {
        onChangeSelectedColumns([
          ...selectedColumns,
          { ...savedCol, position: selectedColumns.length },
        ]);
      }

      setCustomName('');
      setCustomType('text');
      setShowCustomForm(false);
      toast.success(`Custom column '${cleanLabel}' created and added.`);
    } catch (err) {
      setCustomError(err?.message || 'Failed to save custom column.');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* 2. Default Selected Columns Container */}
      <div className="p-3 bg-surface-50 rounded-xl border border-surface-200/90 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-surface-600">
              Selected Columns ({selectedColumns.length})
            </span>
            {activePreset?.name && (
              <span className="text-[10px] font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-100">
                {activePreset.name}
              </span>
            )}
          </div>

          {isCustomized && onResetToPreset && (
            <button
              type="button"
              onClick={onResetToPreset}
              className="text-[11px] font-semibold text-surface-500 hover:text-brand-600 inline-flex items-center gap-1 cursor-pointer transition-colors"
              title="Restore preset default columns"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset to preset</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
          {selectedColumns.map((col, idx) => {
            const isMandatory = col.key === 'business_name';
            return (
              <span
                key={col.key}
                className={`inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg border shadow-2xs transition-colors ${
                  isMandatory
                    ? 'bg-brand-50/70 border-brand-200 text-brand-900'
                    : col.is_custom
                    ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900'
                    : 'bg-white border-surface-200 text-surface-700'
                }`}
              >
                <span className="text-surface-400 font-mono text-[10px]">#{idx + 1}</span>
                <span className="font-medium">{col.label}</span>
                {col.is_custom && (
                  <span className="text-[9px] font-bold uppercase px-1 py-0.2 rounded bg-indigo-100 text-indigo-700">
                    Custom
                  </span>
                )}
                {isMandatory ? (
                  <Lock className="w-3 h-3 text-brand-600 shrink-0" title="Mandatory field (cannot be deselected)" />
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRemoveColumn(col.key)}
                    className="text-surface-400 hover:text-rose-600 rounded p-0.5 cursor-pointer transition-colors"
                    title={`Remove ${col.label}`}
                    aria-label={`Remove ${col.label}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* 3. Dynamic ADD / SELECT MORE COLUMNS Dropdown */}
      <div className="space-y-1.5" ref={dropdownRef}>
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-surface-700 tracking-wide uppercase">
            ADD / SELECT MORE COLUMNS
          </label>
          <button
            type="button"
            onClick={() => {
              setDropdownOpen(true);
              setShowCustomForm((prev) => !prev);
              setCustomError('');
            }}
            className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Column</span>
          </button>
        </div>

        {/* Dropdown Trigger Button */}
        <button
          type="button"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-expanded={dropdownOpen}
          className="w-full h-10 px-3.5 bg-white border border-surface-200 rounded-xl text-xs text-surface-700 flex items-center justify-between hover:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-colors cursor-pointer"
        >
          <span className="truncate font-medium">
            Search & toggle standard or custom columns ({selectedColumns.length} selected)
          </span>
          <ChevronDown
            className={`w-4 h-4 text-surface-400 shrink-0 transition-transform ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Expandable Searchable Multi-Select Panel */}
        {dropdownOpen && (
          <div className="bg-white border border-surface-200 rounded-xl shadow-lg overflow-hidden animate-in fade-in duration-150">
            {/* Search Input */}
            <div className="p-2.5 border-b border-surface-100 bg-surface-50/60">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search columns by name..."
                  className="w-full h-8 pl-8 pr-7 bg-white border border-surface-200 rounded-lg text-xs text-surface-800 placeholder:text-surface-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Columns Checklist */}
            <div className="max-h-52 overflow-y-auto divide-y divide-surface-100">
              {/* Standard Columns Group */}
              <div className="p-2">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-surface-400">
                  Standard Columns ({filteredStandard.length})
                </div>
                {filteredStandard.length === 0 ? (
                  <div className="px-2 py-2 text-xs text-surface-400">
                    No matching standard columns.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredStandard.map((col) => {
                      const isSelected = selectedKeySet.has(col.key);
                      const isMandatory = col.key === 'business_name';
                      return (
                        <button
                          key={col.key}
                          type="button"
                          disabled={isMandatory}
                          onClick={() => handleToggleColumn(col)}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            isMandatory
                              ? 'bg-brand-50/50 text-brand-900 cursor-not-allowed'
                              : isSelected
                              ? 'bg-brand-50 text-brand-800 hover:bg-brand-100/70 cursor-pointer'
                              : 'text-surface-700 hover:bg-surface-50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-brand-600 border-brand-600 text-white'
                                  : 'border-surface-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </span>
                            <span className="truncate font-medium">{col.label}</span>
                          </div>
                          {isMandatory && (
                            <span className="text-[9px] font-bold uppercase text-brand-700 bg-brand-100 px-1.5 py-0.5 rounded shrink-0">
                              Required
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Saved Custom Columns Group */}
              <div className="p-2">
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Saved Custom Columns ({filteredCustom.length})
                  </span>
                </div>
                {filteredCustom.length === 0 ? (
                  <div className="px-2 py-1.5 text-[11px] text-surface-400">
                    {customPool.length === 0
                      ? 'No custom columns saved yet. Add one below.'
                      : 'No matching custom columns.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredCustom.map((col) => {
                      const isSelected = selectedKeySet.has(col.key);
                      return (
                        <button
                          key={col.key}
                          type="button"
                          onClick={() => handleToggleColumn(col)}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-50 text-indigo-900 hover:bg-indigo-100/70'
                              : 'text-surface-700 hover:bg-surface-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'border-surface-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </span>
                            <span className="truncate font-medium">{col.label}</span>
                          </div>
                          <span className="text-[9px] font-semibold uppercase text-indigo-600 bg-indigo-100/80 px-1.5 py-0.5 rounded shrink-0">
                            {col.data_type || 'text'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Inline Add Custom Column Panel */}
            <div className="p-2.5 border-t border-surface-100 bg-surface-50/70 space-y-2">
              {!showCustomForm ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomForm(true);
                    setCustomError('');
                  }}
                  className="w-full py-1.5 px-3 rounded-lg border border-dashed border-brand-300 bg-white text-xs font-semibold text-brand-700 hover:bg-brand-50/50 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Column</span>
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-surface-700 uppercase tracking-wider">
                      New Custom Column
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCustomForm(false);
                        setCustomError('');
                      }}
                      className="text-surface-400 hover:text-surface-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {customError && (
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                      <span>{customError}</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => {
                        setCustomName(e.target.value);
                        if (customError) setCustomError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCustomColumn();
                        }
                      }}
                      placeholder="Column name (e.g. Owner Name, GST Number)"
                      className="flex-1 h-8 px-2.5 bg-white border border-surface-200 rounded-lg text-xs text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    />
                    <select
                      value={customType}
                      onChange={(e) => setCustomType(e.target.value)}
                      className="h-8 px-2 bg-white border border-surface-200 rounded-lg text-xs text-surface-800 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    >
                      {CUSTOM_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingCustom}
                      onClick={handleCreateCustomColumn}
                      className="h-8 px-3 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
                    >
                      {savingCustom ? 'Saving...' : 'Save & Add'}
                    </button>
                  </div>
                  <p className="text-[10px] text-surface-500">
                    Field key preview:{' '}
                    <span className="font-mono text-surface-700">
                      {sanitizeFieldKey(customName) || 'custom_field'}
                    </span>{' '}
                    • Saved to Table Editor custom columns and left blank if provider does not supply a value.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CollectionColumnSelector;
