/**
 * ==============================================================================
 * ANDHRA SOFT TECH — LEAD FINDER
 * TABLE PRESET & COLUMN SCHEMA VALIDATION AND CAPABILITY UTILITIES
 * ==============================================================================
 * Location: frontend/src/utils/tableSchema.js
 *
 * Provides schema validation, column normalization, canonical preset defaults,
 * and null-safe source capability audits.
 * ==============================================================================
 */

// Permitted data types for lead columns
export const VALID_DATA_TYPES = [
  'text',
  'phone',
  'email',
  'url',
  'number',
  'rating',
  'date',
  'boolean',
];

// Exact 18 default column keys for Required Data preset (in exact order)
export const REQUIRED_DATA_COLUMN_KEYS = [
  'business_name',
  'category',
  'phone_number',
  'alternate_phone',
  'email',
  'website',
  'full_address',
  'city',
  'district',
  'state',
  'pincode',
  'google_rating',
  'total_reviews',
  'google_maps_url',
  'latitude',
  'longitude',
  'business_status',
  'image_url',
];

// Canonical Standard Columns mapping 1-to-1 with Cloud Firestore vendor schema
export const DEFAULT_COLUMNS = [
  {
    key: 'business_name',
    name: 'business_name',
    label: 'Business Name',
    data_type: 'text',
    position: 0,
    is_enabled: true,
    is_required: true,
    is_custom: false,
    description: 'Official business or company name',
  },
  {
    key: 'category',
    name: 'category',
    label: 'Category',
    data_type: 'text',
    position: 1,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Primary industry classification',
  },
  {
    key: 'phone_number',
    name: 'phone_number',
    label: 'Phone Number',
    data_type: 'phone',
    position: 2,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Primary contact telephone or mobile number',
  },
  {
    key: 'alternate_phone',
    name: 'alternate_phone',
    label: 'Alternate Phone',
    data_type: 'phone',
    position: 3,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Secondary telephone number if provided',
  },
  {
    key: 'email',
    name: 'email',
    label: 'Email',
    data_type: 'email',
    position: 4,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Electronic mail contact address',
  },
  {
    key: 'website',
    name: 'website',
    label: 'Website',
    data_type: 'url',
    position: 5,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Official company website or web profile',
  },
  {
    key: 'full_address',
    name: 'full_address',
    label: 'Full Address',
    data_type: 'text',
    position: 6,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Complete formatted street address',
  },
  {
    key: 'city',
    name: 'city',
    label: 'City',
    data_type: 'text',
    position: 7,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'City or municipality',
  },
  {
    key: 'district',
    name: 'district',
    label: 'District',
    data_type: 'text',
    position: 8,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'District or county administrative division',
  },
  {
    key: 'state',
    name: 'state',
    label: 'State',
    data_type: 'text',
    position: 9,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'State or administrative region',
  },
  {
    key: 'pincode',
    name: 'pincode',
    label: 'Pincode',
    data_type: 'text',
    position: 10,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Postal / ZIP code',
  },
  {
    key: 'google_rating',
    name: 'google_rating',
    label: 'Google Rating',
    data_type: 'rating',
    position: 11,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Customer feedback average score (0 to 5)',
  },
  {
    key: 'total_reviews',
    name: 'total_reviews',
    label: 'Total Reviews',
    data_type: 'number',
    position: 12,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Total count of public reviews',
  },
  {
    key: 'google_maps_url',
    name: 'google_maps_url',
    label: 'Google Maps URL',
    data_type: 'url',
    position: 13,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Direct Google Maps listing link',
  },
  {
    key: 'latitude',
    name: 'latitude',
    label: 'Latitude',
    data_type: 'number',
    position: 14,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Geographic latitude coordinate',
  },
  {
    key: 'longitude',
    name: 'longitude',
    label: 'Longitude',
    data_type: 'number',
    position: 15,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Geographic longitude coordinate',
  },
  {
    key: 'business_status',
    name: 'business_status',
    label: 'Business Status',
    data_type: 'text',
    position: 16,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Operational status (e.g., OPERATIONAL, CLOSED_TEMPORARILY)',
  },
  {
    key: 'image_url',
    name: 'image_url',
    label: 'Image URL',
    data_type: 'url',
    position: 17,
    is_enabled: true,
    is_required: false,
    is_custom: false,
    description: 'Primary shop/business photo URL',
  },
  // Additional standard columns available in Add / Select More Columns
  {
    key: 'source',
    name: 'source',
    label: 'Source',
    data_type: 'text',
    position: 18,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Source provider name',
  },
  {
    key: 'source_id',
    name: 'source_id',
    label: 'Source ID',
    data_type: 'text',
    position: 19,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Provider external record identifier (place_id)',
  },
  {
    key: 'status',
    name: 'status',
    label: 'Status',
    data_type: 'text',
    position: 20,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Lead verification status (valid, duplicate, invalid)',
  },
  {
    key: 'data_quality_score',
    name: 'data_quality_score',
    label: 'Data Quality',
    data_type: 'number',
    position: 21,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Automated data completeness score (0-100)',
  },
  {
    key: 'created_at',
    name: 'created_at',
    label: 'Created At',
    data_type: 'date',
    position: 22,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Record creation timestamp',
  },
  {
    key: 'updated_at',
    name: 'updated_at',
    label: 'Updated At',
    data_type: 'date',
    position: 23,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Record last updated timestamp',
  },
  {
    key: 'image_2_url',
    name: 'image_2_url',
    label: 'Image 2 URL',
    data_type: 'url',
    position: 24,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Second available Google Places shop photo',
  },
  {
    key: 'image_3_url',
    name: 'image_3_url',
    label: 'Image 3 URL',
    data_type: 'url',
    position: 25,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Third available Google Places shop photo',
  },
  {
    key: 'image_count',
    name: 'image_count',
    label: 'Image Count',
    data_type: 'number',
    position: 26,
    is_enabled: false,
    is_required: false,
    is_custom: false,
    description: 'Number of Google Places photos resolved, up to three',
  },
];

/**
 * Constructs the canonical column definitions for the 'Required Data' system preset.
 * Exact 18 enabled columns in order, with Business Name mandatory.
 */
export function buildRequiredDataColumns() {
  const columns = [];

  REQUIRED_DATA_COLUMN_KEYS.forEach((key, idx) => {
    const base = DEFAULT_COLUMNS.find((c) => c.key === key);
    if (base) {
      columns.push({
        ...base,
        position: idx,
        is_enabled: true,
        is_required: key === 'business_name',
      });
    }
  });

  let curPos = REQUIRED_DATA_COLUMN_KEYS.length;
  DEFAULT_COLUMNS.forEach((base) => {
    if (!REQUIRED_DATA_COLUMN_KEYS.includes(base.key)) {
      columns.push({
        ...base,
        position: curPos++,
        is_enabled: false,
        is_required: false,
      });
    }
  });

  return columns;
}

// Canonical Required Data Preset template
export const CANONICAL_REQUIRED_DATA_PRESET = {
  id: 'preset_required_data',
  name: 'Required Data',
  description: 'Standard lead extraction preset with 18 essential business, contact, location, rating, and media fields.',
  is_system: true,
  is_default: true,
  columns: buildRequiredDataColumns(),
  enabled_columns: [...REQUIRED_DATA_COLUMN_KEYS],
  required_columns: ['business_name'],
  extraction_config: {
    source: 'google_places',
    enforce_required: true,
  },
  export_config: {
    include_headers: true,
    format: 'xlsx',
  },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

/**
 * Validates and normalizes an array of column definitions.
 * Handles missing schema, malformed objects, duplicate keys, and missing properties safely.
 */
export function validateAndNormalizeColumns(rawColumns, fallbackColumns = null) {
  if (!Array.isArray(rawColumns) || rawColumns.length === 0) {
    return Array.isArray(fallbackColumns) && fallbackColumns.length > 0
      ? JSON.parse(JSON.stringify(fallbackColumns))
      : buildRequiredDataColumns();
  }

  const seenKeys = new Set();
  const normalized = [];

  rawColumns.forEach((c, idx) => {
    if (!c || typeof c !== 'object') return;

    let key = String(c.key || c.name || c.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!key) {
      key = `column_${idx + 1}`;
    }

    // Ensure unique keys
    let uniqueKey = key;
    let counter = 1;
    while (seenKeys.has(uniqueKey)) {
      uniqueKey = `${key}_${counter++}`;
    }
    seenKeys.add(uniqueKey);

    const label = String(c.label || c.name || uniqueKey).trim() || uniqueKey;
    const rawType = String(c.data_type || c.type || 'text').trim().toLowerCase();
    const dataType = VALID_DATA_TYPES.includes(rawType) ? rawType : 'text';

    const isEnabled = typeof c.is_enabled === 'boolean' ? c.is_enabled : true;
    const isRequired = uniqueKey === 'business_name' ? true : Boolean(c.is_required);
    const isCustom = typeof c.is_custom === 'boolean'
      ? c.is_custom
      : !DEFAULT_COLUMNS.some((d) => d.key === uniqueKey);

    normalized.push({
      key: uniqueKey,
      name: uniqueKey,
      label,
      data_type: dataType,
      position: typeof c.position === 'number' ? c.position : idx,
      is_enabled: isEnabled,
      is_required: isRequired,
      is_custom: isCustom,
      description: typeof c.description === 'string' ? c.description : '',
    });
  });

  if (normalized.length === 0) {
    return Array.isArray(fallbackColumns) && fallbackColumns.length > 0
      ? JSON.parse(JSON.stringify(fallbackColumns))
      : buildRequiredDataColumns();
  }

  // Ensure optional secondary photo columns exist when business_name is present
  const photoColumnKeys = ['image_2_url', 'image_3_url', 'image_count'];
  if (normalized.some((col) => col.key === 'business_name')) {
    DEFAULT_COLUMNS.filter((col) => photoColumnKeys.includes(col.key) && !seenKeys.has(col.key))
      .forEach((col) => {
        normalized.push({
          ...col,
          position: normalized.length,
          is_enabled: false,
          is_required: false,
        });
      });
  }

  return normalized.map((col, idx) => ({
    ...col,
    position: idx,
  }));
}

/**
 * Validates and normalizes a preset configuration object.
 */
export function validateAndNormalizePreset(rawPreset, fallbackColumns = null) {
  if (!rawPreset || typeof rawPreset !== 'object') {
    return JSON.parse(JSON.stringify(CANONICAL_REQUIRED_DATA_PRESET));
  }

  const id = String(rawPreset.id || `preset_${Date.now()}`);
  const name = String(rawPreset.name || 'Custom Table Preset').trim();
  const description = typeof rawPreset.description === 'string' ? rawPreset.description : '';
  const isSystem = Boolean(rawPreset.is_system);
  const isDefault = Boolean(rawPreset.is_default);

  const columns = validateAndNormalizeColumns(rawPreset.columns, fallbackColumns);
  const enabledColumns = columns.filter((c) => c.is_enabled).map((c) => c.key);
  const requiredColumns = columns.filter((c) => c.is_required).map((c) => c.key);

  return {
    ...rawPreset,
    id,
    name,
    description,
    is_system: isSystem,
    is_default: isDefault,
    columns,
    enabled_columns: enabledColumns,
    required_columns: requiredColumns,
    extraction_config: rawPreset.extraction_config || { source: 'google_places', enforce_required: true },
    export_config: rawPreset.export_config || { include_headers: true, format: 'xlsx' },
  };
}

/**
 * Safely inspects whether a column key is supported by a specific data provider connector.
 */
export function isFieldSupportedBySource(capabilities, source = 'google_places', colOrKey = null) {
  const key = typeof colOrKey === 'string' ? colOrKey : colOrKey?.key;
  if (!key) return false;

  const isCustom = typeof colOrKey === 'object' ? Boolean(colOrKey?.is_custom) : false;

  if (capabilities && typeof capabilities === 'object' && source in capabilities) {
    const sourceCaps = capabilities[source];
    if (sourceCaps && typeof sourceCaps === 'object' && key in sourceCaps) {
      return Boolean(sourceCaps[key]?.supported);
    }
  }

  if (isCustom) return false;
  if (key === 'email' || key === 'alternate_phone') return false;
  return true;
}

/**
 * Safely retrieves capability metadata for a column and data provider.
 */
export function getFieldCapabilityInfo(capabilities, source = 'google_places', colOrKey = null) {
  const key = typeof colOrKey === 'string' ? colOrKey : colOrKey?.key;
  if (!key) {
    return {
      supported: false,
      availability: 'unknown',
      reason: 'Invalid column key',
    };
  }

  const isCustom = typeof colOrKey === 'object' ? Boolean(colOrKey?.is_custom) : false;

  if (capabilities && typeof capabilities === 'object' && source in capabilities) {
    const sourceCaps = capabilities[source];
    if (sourceCaps && typeof sourceCaps === 'object' && key in sourceCaps) {
      const cap = sourceCaps[key];
      if (cap && typeof cap === 'object') {
        return {
          supported: Boolean(cap.supported),
          availability: cap.availability || (cap.supported ? 'full' : 'unavailable'),
          reason: cap.reason || '',
          source_field: cap.source_field || '',
          description: cap.description || '',
        };
      }
    }
  }

  if (isCustom) {
    return {
      supported: false,
      availability: 'custom',
      reason: 'Custom attribute: stored in Firestore custom_fields and populated via manual entry or enrichment.',
    };
  }

  if (key === 'email') {
    return {
      supported: false,
      availability: 'unavailable',
      reason: 'Google Maps Platform Places API does not provide electronic mail addresses.',
    };
  }

  if (key === 'alternate_phone') {
    return {
      supported: false,
      availability: 'unavailable',
      reason: 'Google Maps Platform Places API returns a single primary phone number.',
    };
  }

  return {
    supported: true,
    availability: 'full',
    reason: '',
  };
}

const VENDOR_FIELD_ALIASES = {
  phone_number: ['phone'],
  phone: ['phone_number'],
  full_address: ['address'],
  address: ['full_address'],
  google_rating: ['rating'],
  rating: ['google_rating'],
  total_reviews: ['review_count'],
  review_count: ['total_reviews'],
  google_maps_url: ['source_url'],
  source_url: ['google_maps_url'],
  image_url: ['image_1_url'],
  image_1_url: ['image_url'],
  source_id: ['place_id'],
  place_id: ['source_id'],
};

/**
 * Safely resolves a column value from a vendor record, supporting aliases and custom_fields.
 */
export function resolveVendorFieldValue(vendor, colOrKey) {
  if (!vendor || typeof vendor !== 'object') return '—';
  const key = typeof colOrKey === 'string' ? colOrKey : (colOrKey?.key || colOrKey?.name);
  const label = typeof colOrKey === 'object' ? colOrKey?.label : undefined;
  if (!key) return '—';

  const candidates = [key, ...(VENDOR_FIELD_ALIASES[key] || [])];
  for (const k of candidates) {
    const direct = vendor[k];
    if (direct !== undefined && direct !== null && direct !== '') {
      return direct;
    }
    if (vendor.custom_fields && typeof vendor.custom_fields === 'object') {
      const cf = vendor.custom_fields[k];
      if (cf !== undefined && cf !== null && cf !== '') {
        return cf;
      }
    }
  }

  if (label) {
    if (vendor[label] !== undefined && vendor[label] !== null && vendor[label] !== '') {
      return vendor[label];
    }
    if (vendor.custom_fields && typeof vendor.custom_fields === 'object') {
      const cfLabel = vendor.custom_fields[label];
      if (cfLabel !== undefined && cfLabel !== null && cfLabel !== '') {
        return cfLabel;
      }
    }
  }

  return '—';
}
