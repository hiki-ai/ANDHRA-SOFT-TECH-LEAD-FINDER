"""
==============================================================================
ANDHRA SOFT TECH — AST EXTRACTOR
PREMIUM SUBSCRIPTION PLANS MODEL & SEED
==============================================================================
Location: backend/app/models/plan.py
==============================================================================
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

INITIAL_PLANS = [
    {
        "plan_id": "starter",
        "name": "Starter Plan",
        "description": "Essential lead extraction for small businesses and individual lead generators.",
        "monthly_price_paise": 200000,  # ₹2,000
        "yearly_price_paise": 2000000,  # ₹20,000 (10 months equivalent)
        "price_inr": 2000,
        "monthly_price_inr": 2000.0,
        "yearly_price_inr": 20000.0,
        "discount_label": "Save 17%",
        "regular_leads": 30000,
        "bonus_leads": 0,
        "total_leads": 30000,
        "features": [
            "30,000 lead extraction records",
            "Google Maps / Places API verified source connector",
            "CSV & Excel (XLSX) full data export",
            "Automated phone & address normalization",
            "Real-time duplicate detection & quality scoring",
            "Standard email & chat support"
        ],
        "limits": {
            "extraction_limit": 30000,
            "regular_lead_limit": 30000,
            "bonus_lead_limit": 0,
            "total_lead_limit": 30000,
            "collection_limit": 50,
            "preset_limit": 5,
            "team_members": 2,
            "can_export": True,
            "can_analytics": True
        },
        "is_active": True,
        "is_popular": False,
        "display_order": 1,
        "cta_text": "Choose Starter"
    },
    {
        "plan_id": "growth",
        "name": "Growth Plan",
        "description": "High-velocity lead acquisition for growing agencies and marketing teams.",
        "monthly_price_paise": 400000,  # ₹4,000
        "yearly_price_paise": 4000000,  # ₹40,000
        "price_inr": 4000,
        "monthly_price_inr": 4000.0,
        "yearly_price_inr": 40000.0,
        "discount_label": "Save 17%",
        "regular_leads": 60000,
        "bonus_leads": 0,
        "total_leads": 60000,
        "features": [
            "60,000 lead extraction records",
            "High-speed multi-category extraction pipelines",
            "Google Maps, Justdial & Magicpin verified connectors",
            "Unlimited CSV & Excel exports",
            "Custom column schema designer & table presets",
            "Automated deduplication & lead verification",
            "Priority technical support & API access"
        ],
        "limits": {
            "extraction_limit": 60000,
            "regular_lead_limit": 60000,
            "bonus_lead_limit": 0,
            "total_lead_limit": 60000,
            "collection_limit": 150,
            "preset_limit": 25,
            "team_members": 10,
            "can_export": True,
            "can_analytics": True
        },
        "is_active": True,
        "is_popular": True,
        "display_order": 2,
        "cta_text": "Choose Growth"
    },
    {
        "plan_id": "business",
        "name": "Business Plan",
        "description": "Maximum scale enterprise extraction with 10,000 Free Bonus Leads.",
        "monthly_price_paise": 600000,  # ₹6,000
        "yearly_price_paise": 6000000,  # ₹60,000
        "price_inr": 6000,
        "monthly_price_inr": 6000.0,
        "yearly_price_inr": 60000.0,
        "discount_label": "Save 17%",
        "regular_leads": 90000,
        "bonus_leads": 10000,
        "total_leads": 100000,
        "bonus_offer_highlight": "90,000 LEADS + 10,000 FREE BONUS LEADS",
        "features": [
            "100,000 total lead extraction records (90,000 + 10,000 Bonus)",
            "Special Offer: 10,000 FREE Bonus Leads included",
            "All official data source connectors with unlimited concurrency",
            "Unlimited custom column presets & advanced table editing",
            "Deep multi-field duplicate detection and scoring",
            "Dedicated account manager & 24/7 priority SLA support",
            "Full enterprise export bandwidth & team collaboration"
        ],
        "limits": {
            "extraction_limit": 100000,
            "regular_lead_limit": 90000,
            "bonus_lead_limit": 10000,
            "total_lead_limit": 100000,
            "collection_limit": -1,
            "preset_limit": -1,
            "team_members": 25,
            "can_export": True,
            "can_analytics": True
        },
        "is_active": True,
        "is_popular": False,
        "display_order": 3,
        "cta_text": "Choose Business"
    }
]

@dataclass
class Plan:
    plan_id: str
    name: str
    description: str
    monthly_price_paise: int
    yearly_price_paise: int
    features: List[str] = field(default_factory=list)
    limits: Dict[str, Any] = field(default_factory=dict)
    is_active: bool = True
    is_popular: bool = False
    display_order: int = 99
    cta_text: str = "Select Plan"
    discount_label: Optional[str] = None
    bonus_offer_highlight: Optional[str] = None
    regular_leads: int = 0
    bonus_leads: int = 0
    total_leads: int = 0
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self) -> Dict[str, Any]:
        return {
            "plan_id": self.plan_id,
            "name": self.name,
            "description": self.description,
            "monthly_price_paise": self.monthly_price_paise,
            "yearly_price_paise": self.yearly_price_paise,
            "monthly_price_inr": round(self.monthly_price_paise / 100, 2),
            "yearly_price_inr": round(self.yearly_price_paise / 100, 2),
            "price_inr": round(self.monthly_price_paise / 100, 2),
            "discount_label": self.discount_label,
            "features": self.features,
            "limits": self.limits,
            "regular_leads": self.regular_leads,
            "bonus_leads": self.bonus_leads,
            "total_leads": self.total_leads,
            "bonus_offer_highlight": self.bonus_offer_highlight,
            "is_active": self.is_active,
            "is_popular": self.is_popular,
            "display_order": self.display_order,
            "cta_text": self.cta_text,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }
