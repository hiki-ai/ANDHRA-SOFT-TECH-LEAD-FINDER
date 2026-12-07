"""
==============================================================================
ANDHRA SOFT TECH — AST EXTRACTOR
PLAN SERVICE
==============================================================================
Location: backend/app/services/plan_service.py
==============================================================================
"""

from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from ..config.firebase import get_firestore_db
from ..models.plan import INITIAL_PLANS, Plan


class PlanService:
    @staticmethod
    def initialize_plans():
        """Idempotently seeds default plans into Cloud Firestore if not already present."""
        db = get_firestore_db()
        if db is None:
            return
        plans_col = db.collection('plans')
        try:
            # 1. Seed canonical 3 plans (Starter, Growth, Business) if not present
            for p in INITIAL_PLANS:
                p_id = p['plan_id']
                doc = plans_col.document(p_id).get()
                if not doc or not getattr(doc, 'exists', True) or not doc.to_dict():
                    data = dict(p)
                    data['updated_at'] = datetime.now(timezone.utc).isoformat()
                    plans_col.document(p_id).set(data)
                else:
                    existing_data = doc.to_dict() or {}
                    if 'total_leads' not in existing_data or not existing_data.get('total_leads'):
                        plans_col.document(p_id).update({
                            "total_leads": p.get('total_leads', 30000),
                            "regular_leads": p.get('regular_leads', 30000),
                            "bonus_leads": p.get('bonus_leads', 0),
                            "bonus_offer_highlight": p.get('bonus_offer_highlight', '')
                        })

            # 2. Deactivate any obsolete/legacy placeholder plans (e.g. old basic/pro)
            for legacy_id in ('basic', 'pro'):
                doc = plans_col.document(legacy_id).get()
                if doc and getattr(doc, 'exists', False) and doc.to_dict():
                    if doc.to_dict().get('is_active', True):
                        plans_col.document(legacy_id).update({
                            "is_active": False,
                            "updated_at": datetime.now(timezone.utc).isoformat()
                        })
        except Exception as e:
            print(f"[PlanService] Initialize plans notice: {e}")

    @staticmethod
    def get_active_plans() -> List[Dict[str, Any]]:
        """Returns all active plans ordered by display_order for public pricing."""
        PlanService.initialize_plans()
        db = get_firestore_db()
        if db is None:
            return [dict(p) for p in INITIAL_PLANS if p.get('is_active', True)]

        plans = []
        total_docs = 0
        try:
            for doc in db.collection('plans').stream():
                total_docs += 1
                data = doc.to_dict() or {}
                if data.get('is_active', True):
                    data['id'] = doc.id
                    if 'plan_id' not in data:
                        data['plan_id'] = doc.id
                    plans.append(data)
        except Exception as e:
            print(f"[PlanService] Fetch active plans error: {e}")
            return [dict(p) for p in INITIAL_PLANS if p.get('is_active', True)]

        # Fallback only if database was completely empty
        if total_docs == 0:
            plans = [dict(p) for p in INITIAL_PLANS if p.get('is_active', True)]

        def _plan_sort_key(item: Dict[str, Any]) -> int:
            val = item.get('display_order', 99)
            if isinstance(val, int):
                return val
            if isinstance(val, str) and val.isdigit():
                return int(val)
            return 99

        plans.sort(key=_plan_sort_key)
        return plans

    @staticmethod
    def get_all_plans() -> List[Dict[str, Any]]:
        """Returns all plans (including inactive/archived) for Admin management."""
        PlanService.initialize_plans()
        db = get_firestore_db()
        if db is None:
            return [dict(p) for p in INITIAL_PLANS]

        plans = []
        total_docs = 0
        try:
            for doc in db.collection('plans').stream():
                total_docs += 1
                data = doc.to_dict() or {}
                data['id'] = doc.id
                if 'plan_id' not in data:
                    data['plan_id'] = doc.id
                plans.append(data)
        except Exception as e:
            print(f"[PlanService] Fetch all plans error: {e}")
            return [dict(p) for p in INITIAL_PLANS]

        if total_docs == 0:
            plans = [dict(p) for p in INITIAL_PLANS]

        def _all_plans_sort_key(item: Dict[str, Any]) -> int:
            val = item.get('display_order', 99)
            if isinstance(val, int):
                return val
            if isinstance(val, str) and val.isdigit():
                return int(val)
            return 99

        plans.sort(key=_all_plans_sort_key)
        return plans

    @staticmethod
    def get_plan_by_id(plan_id: str) -> Optional[Dict[str, Any]]:
        PlanService.initialize_plans()
        db = get_firestore_db()
        if db is None:
            matched = next((p for p in INITIAL_PLANS if p['plan_id'] == plan_id), None)
            return dict(matched) if matched else None

        try:
            doc = db.collection('plans').document(plan_id).get()
            if doc and getattr(doc, 'exists', True):
                d = doc.to_dict()
                if d is not None:
                    d['id'] = doc.id
                    if 'plan_id' not in d:
                        d['plan_id'] = doc.id
                    return d
        except Exception as e:
            print(f"[PlanService] Get plan error: {e}")

        # Check fallback with legacy aliases
        matched = next((p for p in INITIAL_PLANS if p['plan_id'] == plan_id), None)
        if not matched:
            alias_map = {'basic': 'starter', 'pro': 'growth'}
            if plan_id in alias_map:
                matched = next((p for p in INITIAL_PLANS if p['plan_id'] == alias_map[plan_id]), None)
        return dict(matched) if matched else None

    @staticmethod
    def save_plan(plan_data: Dict[str, Any], check_duplicate: bool = False) -> Dict[str, Any]:
        """Creates or updates a plan. Preserves monetary values in integer paise and INR."""
        db = get_firestore_db()
        if db is None:
            raise RuntimeError("Cloud Firestore database client is unavailable.")

        plan_id = str(plan_data.get('plan_id') or '').strip().lower()
        if not plan_id:
            raise ValueError("Plan identifier is required")

        if check_duplicate:
            existing = PlanService.get_plan_by_id(plan_id)
            if existing:
                raise ValueError(f"A plan with identifier '{plan_id}' already exists. Please choose a unique identifier.")

        raw_m = plan_data.get('monthly_price_paise', 0)
        monthly_price_paise = raw_m if isinstance(raw_m, int) else (int(raw_m) if str(raw_m).isdigit() else 0)

        raw_y = plan_data.get('yearly_price_paise', 0)
        yearly_price_paise = raw_y if isinstance(raw_y, int) else (int(raw_y) if str(raw_y).isdigit() else 0)

        m_inr = plan_data.get('monthly_price_inr')
        if not monthly_price_paise and m_inr is not None:
            try:
                monthly_price_paise = round(float(m_inr) * 100)
            except (ValueError, TypeError):
                monthly_price_paise = 0
        y_inr = plan_data.get('yearly_price_inr')
        if not yearly_price_paise and y_inr is not None:
            try:
                yearly_price_paise = round(float(y_inr) * 100)
            except (ValueError, TypeError):
                yearly_price_paise = 0

        existing_doc = db.collection('plans').document(plan_id).get()
        existing = existing_doc.to_dict() if existing_doc and getattr(existing_doc, 'exists', False) else {}

        name = str(plan_data.get('name') or plan_data.get('display_name') or existing.get('name') or plan_id.capitalize()).strip()

        def _safe_int(val: Any, default: int = 0) -> int:
            if val is None:
                return default
            try:
                return int(val)
            except (ValueError, TypeError):
                return default

        limits = dict(plan_data.get('limits') or existing.get('limits') or {})
        total_leads = _safe_int(plan_data.get('total_leads') or limits.get('extraction_limit') or existing.get('total_leads'), 30000)
        limits['extraction_limit'] = total_leads

        regular_leads = _safe_int(plan_data.get('regular_leads') or existing.get('regular_leads'), total_leads)
        bonus_val = plan_data.get('bonus_leads') if plan_data.get('bonus_leads') is not None else existing.get('bonus_leads')
        bonus_leads = _safe_int(bonus_val, 0)
        bonus_offer_highlight = str(plan_data.get('bonus_offer_highlight') or existing.get('bonus_offer_highlight', '')).strip()

        doc_data = {
            "plan_id": plan_id,
            "name": name,
            "display_name": name,
            "description": str(plan_data.get('description') or existing.get('description') or '').strip(),
            "monthly_price_paise": monthly_price_paise,
            "monthly_price_inr": round(monthly_price_paise / 100, 2),
            "yearly_price_paise": yearly_price_paise,
            "yearly_price_inr": round(yearly_price_paise / 100, 2),
            "discount_label": str(plan_data.get('discount_label') or existing.get('discount_label') or 'Save 17%').strip(),
            "features": list(plan_data.get('features') or existing.get('features') or []),
            "limits": limits,
            "total_leads": total_leads,
            "regular_leads": regular_leads,
            "bonus_leads": bonus_leads,
            "bonus_offer_highlight": bonus_offer_highlight,
            "is_active": bool(plan_data.get('is_active', existing.get('is_active', True))),
            "is_popular": bool(plan_data.get('is_popular', existing.get('is_popular', False))),
            "display_order": int(plan_data.get('display_order', existing.get('display_order', 1))),
            "cta_text": str(plan_data.get('cta_text') or existing.get('cta_text') or 'Choose Plan').strip(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }

        db.collection('plans').document(plan_id).set(doc_data)
        doc_data['id'] = plan_id
        return doc_data

    @staticmethod
    def archive_plan(plan_id: str) -> bool:
        """Archives a plan by setting is_active=False. Does NOT delete historical data."""
        db = get_firestore_db()
        if db is None:
            return False
        plan = PlanService.get_plan_by_id(plan_id)
        if not plan:
            return False
        db.collection('plans').document(plan_id).update({
            "is_active": False,
            "updated_at": datetime.now(timezone.utc).isoformat()
        })
        return True
