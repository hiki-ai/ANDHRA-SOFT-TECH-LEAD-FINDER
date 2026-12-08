"""
==============================================================================
ANDHRA SOFT TECH — LEAD FINDER
TABLE PRESET & COLUMN DEFINITION MODEL
==============================================================================
Location: backend/app/models/table_preset.py

Defines schema for customizable table presets, default column definitions,
and initial preset templates (Required Data & All Columns).
==============================================================================
"""

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

# Supported data types
VALID_DATA_TYPES = [
    'text',
    'phone',
    'email',
    'url',
    'number',
    'rating',
    'date',
    'boolean',
]

OPTIONAL_IMAGE_COLUMN_KEYS = {
    'image_2_url',
    'image_3_url',
    'image_count',
}

# Exact 18 default column keys for the Required Data preset (in order)
REQUIRED_DATA_COLUMN_KEYS: List[str] = [
    "business_name",
    "category",
    "phone_number",
    "alternate_phone",
    "email",
    "website",
    "full_address",
    "city",
    "district",
    "state",
    "pincode",
    "google_rating",
    "total_reviews",
    "google_maps_url",
    "latitude",
    "longitude",
    "business_status",
    "image_url",
]

# Canonical Standard Columns mapping to database/vendor fields
DEFAULT_COLUMNS: List[Dict[str, Any]] = [
    {
        "key": "business_name",
        "name": "business_name",
        "label": "Business Name",
        "data_type": "text",
        "position": 0,
        "is_enabled": True,
        "is_required": True,
        "is_custom": False,
        "description": "Official business or company name",
    },
    {
        "key": "category",
        "name": "category",
        "label": "Category",
        "data_type": "text",
        "position": 1,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Primary industry classification",
    },
    {
        "key": "phone_number",
        "name": "phone_number",
        "label": "Phone Number",
        "data_type": "phone",
        "position": 2,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Primary contact telephone or mobile number",
    },
    {
        "key": "alternate_phone",
        "name": "alternate_phone",
        "label": "Alternate Phone",
        "data_type": "phone",
        "position": 3,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Secondary telephone number if provided",
    },
    {
        "key": "email",
        "name": "email",
        "label": "Email",
        "data_type": "email",
        "position": 4,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Electronic mail contact address",
    },
    {
        "key": "website",
        "name": "website",
        "label": "Website",
        "data_type": "url",
        "position": 5,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Official company website or web profile",
    },
    {
        "key": "full_address",
        "name": "full_address",
        "label": "Full Address",
        "data_type": "text",
        "position": 6,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Complete formatted street address",
    },
    {
        "key": "city",
        "name": "city",
        "label": "City",
        "data_type": "text",
        "position": 7,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "City or municipality",
    },
    {
        "key": "district",
        "name": "district",
        "label": "District",
        "data_type": "text",
        "position": 8,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "District or county administrative division",
    },
    {
        "key": "state",
        "name": "state",
        "label": "State",
        "data_type": "text",
        "position": 9,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "State or administrative region",
    },
    {
        "key": "pincode",
        "name": "pincode",
        "label": "Pincode",
        "data_type": "text",
        "position": 10,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Postal / ZIP code",
    },
    {
        "key": "google_rating",
        "name": "google_rating",
        "label": "Google Rating",
        "data_type": "rating",
        "position": 11,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Customer feedback average score (0 to 5)",
    },
    {
        "key": "total_reviews",
        "name": "total_reviews",
        "label": "Total Reviews",
        "data_type": "number",
        "position": 12,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Total count of public reviews",
    },
    {
        "key": "google_maps_url",
        "name": "google_maps_url",
        "label": "Google Maps URL",
        "data_type": "url",
        "position": 13,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Direct Google Maps listing link",
    },
    {
        "key": "latitude",
        "name": "latitude",
        "label": "Latitude",
        "data_type": "number",
        "position": 14,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Geographic latitude coordinate",
    },
    {
        "key": "longitude",
        "name": "longitude",
        "label": "Longitude",
        "data_type": "number",
        "position": 15,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Geographic longitude coordinate",
    },
    {
        "key": "business_status",
        "name": "business_status",
        "label": "Business Status",
        "data_type": "text",
        "position": 16,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Operational status (e.g., OPERATIONAL, CLOSED_TEMPORARILY)",
    },
    {
        "key": "image_url",
        "name": "image_url",
        "label": "Image URL",
        "data_type": "url",
        "position": 17,
        "is_enabled": True,
        "is_required": False,
        "is_custom": False,
        "description": "Primary shop/business photo URL",
    },
    # Additional standard columns available in Add / Select More Columns
    {
        "key": "source",
        "name": "source",
        "label": "Source",
        "data_type": "text",
        "position": 18,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Source provider name",
    },
    {
        "key": "source_id",
        "name": "source_id",
        "label": "Source ID",
        "data_type": "text",
        "position": 19,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Provider external record identifier (place_id)",
    },
    {
        "key": "status",
        "name": "status",
        "label": "Status",
        "data_type": "text",
        "position": 20,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Lead verification status (valid, duplicate, invalid)",
    },
    {
        "key": "data_quality_score",
        "name": "data_quality_score",
        "label": "Data Quality",
        "data_type": "number",
        "position": 21,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Automated data completeness score (0-100)",
    },
    {
        "key": "created_at",
        "name": "created_at",
        "label": "Created At",
        "data_type": "date",
        "position": 22,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Record creation timestamp",
    },
    {
        "key": "updated_at",
        "name": "updated_at",
        "label": "Updated At",
        "data_type": "date",
        "position": 23,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Record last updated timestamp",
    },
    {
        "key": "image_2_url",
        "name": "image_2_url",
        "label": "Image 2 URL",
        "data_type": "url",
        "position": 24,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Second available Google Places shop photo",
    },
    {
        "key": "image_3_url",
        "name": "image_3_url",
        "label": "Image 3 URL",
        "data_type": "url",
        "position": 25,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Third available Google Places shop photo",
    },
    {
        "key": "image_count",
        "name": "image_count",
        "label": "Image Count",
        "data_type": "number",
        "position": 26,
        "is_enabled": False,
        "is_required": False,
        "is_custom": False,
        "description": "Number of Google Places photos resolved, up to three",
    },
]


def build_required_data_columns() -> List[Dict[str, Any]]:
    """
    Constructs the ordered column definitions for the 'Required Data' default preset.
    Includes all 18 default columns enabled in exact order, with Business Name mandatory.
    Additional standard columns are included in disabled state so they can be toggled on.
    """
    columns = []

    for idx, key in enumerate(REQUIRED_DATA_COLUMN_KEYS):
        base = next((c for c in DEFAULT_COLUMNS if c["key"] == key), None)
        if base:
            col = dict(base)
            col["position"] = idx
            col["is_enabled"] = True
            col["is_required"] = (key == "business_name")
            columns.append(col)

    cur_pos = len(REQUIRED_DATA_COLUMN_KEYS)
    for base in DEFAULT_COLUMNS:
        if base["key"] not in REQUIRED_DATA_COLUMN_KEYS:
            col = dict(base)
            col["position"] = cur_pos
            col["is_enabled"] = False
            col["is_required"] = False
            columns.append(col)
            cur_pos += 1

    return columns


def build_all_columns() -> List[Dict[str, Any]]:
    """Constructs standard columns, leaving secondary photo enrichment opt-in."""
    columns = []
    for idx, base in enumerate(DEFAULT_COLUMNS):
        col = dict(base)
        col["position"] = idx
        col["is_enabled"] = base["key"] not in OPTIONAL_IMAGE_COLUMN_KEYS
        col["is_required"] = (base["key"] == "business_name")
        columns.append(col)
    return columns


# Canonical System Presets
INITIAL_PRESETS: List[Dict[str, Any]] = [
    {
        "id": "preset_required_data",
        "name": "Required Data",
        "description": "Standard lead extraction preset with 18 essential business, contact, location, rating, and media fields.",
        "is_system": True,
        "is_default": True,
        "columns": build_required_data_columns(),
        "enabled_columns": list(REQUIRED_DATA_COLUMN_KEYS),
        "required_columns": ["business_name"],
        "extraction_config": {
            "source": "google_places",
            "enforce_required": True,
        },
        "export_config": {
            "include_headers": True,
            "format": "xlsx",
        },
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-01T00:00:00Z",
    },
    {
        "id": "preset_all_columns",
        "name": "All Columns (Standard)",
        "description": "Complete vendor schema with optional extra photos and audit fields enabled.",
        "is_system": True,
        "is_default": False,
        "columns": build_all_columns(),
        "enabled_columns": [
            c["key"] for c in DEFAULT_COLUMNS
            if c["key"] not in OPTIONAL_IMAGE_COLUMN_KEYS
        ],
        "required_columns": ["business_name"],
        "extraction_config": {
            "source": "google_places",
            "enforce_required": True,
        },
        "export_config": {
            "include_headers": True,
            "format": "xlsx",
        },
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-01T00:00:00Z",
    },
]


@dataclass
class TablePreset:
    name: str
    id: str = field(default_factory=lambda: f"preset_{uuid.uuid4().hex[:8]}")
    description: Optional[str] = ""
    columns: List[Dict[str, Any]] = field(default_factory=list)
    enabled_columns: List[str] = field(default_factory=list)
    required_columns: List[str] = field(default_factory=list)
    extraction_config: Dict[str, Any] = field(default_factory=dict)
    export_config: Dict[str, Any] = field(default_factory=dict)
    is_system: bool = False
    is_default: bool = False
    user_id: Optional[str] = None
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self) -> Dict[str, Any]:
        return {k: v for k, v in self.__dict__.items() if not k.startswith('_')}
