"""
==============================================================================
ANDHRA SOFT TECH — AST EXTRACTOR
SUBSCRIPTION LIFECYCLE, LEAD QUOTA MANAGEMENT & USAGE ACCOUNTING
==============================================================================
Location: backend/app/services/subscription_service.py
==============================================================================
"""

import time
import uuid
import threading
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional, List
from ..config.firebase import get_firestore_db
from .plan_service import PlanService

# Concurrency lock to prevent simultaneous extraction requests from exceeding quota
_quota_lock = threading.Lock()


class AllowanceResult(dict):
    """
    Dictionary that supports unpacking as a 3-tuple:
    can_extract, remaining_leads, reason = check_user_allowance(...)
    """
    def __iter__(self):
        yield self.get('can_extract', False)
        yield self.get('remaining_leads', 0)
        yield self.get('reason', '')


class SubscriptionService:
    @staticmethod
    def get_current_subscription(user_id: str) -> Optional[Dict[str, Any]]:
        """
        Retrieves user's active subscription.
        Checks for expiration; if expired, transitions status to 'expired'.
        Attaches current quota metrics (total, used, remaining, regular, bonus).
        """
        db = get_firestore_db()
        if db is None:
            return None

        try:
            for doc in db.collection('subscriptions').stream():
                data = doc.to_dict() or {}
                if data.get('user_id') == user_id and data.get('status') == 'active':
                    data['id'] = doc.id
                    data['subscriptionId'] = doc.id

                    # Check expiration
                    expires_at = data.get('expires_at')
                    if expires_at:
                        try:
                            exp_dt = datetime.fromisoformat(expires_at.replace('Z', '+00:00'))
                            if datetime.now(timezone.utc) > exp_dt:
                                data['status'] = 'expired'
                                data['subscriptionStatus'] = 'expired'
                                db.collection('subscriptions').document(doc.id).update({
                                    "status": "expired",
                                    "subscriptionStatus": "expired",
                                    "updated_at": datetime.now(timezone.utc).isoformat()
                                })
                                return None
                        except Exception:
                            pass

                    # Attach plan metadata & ensure quota fields are populated
                    plan_id = str(data.get('plan_id') or 'starter')
                    plan = PlanService.get_plan_by_id(plan_id)
                    if plan:
                        data['plan_details'] = plan
                        data['plan_name'] = plan.get('name', plan_id.capitalize())
                        data['planName'] = data['plan_name']

                    def _safe_int(val: Any, default: int = 0) -> int:
                        if val is None:
                            return default
                        try:
                            return int(val)
                        except (ValueError, TypeError):
                            return default

                    default_total = (plan.get('total_leads') if plan else 30000) or 30000
                    total_limit = _safe_int(data.get('total_lead_limit') or data.get('totalLeadLimit'), _safe_int(default_total, 30000))
                    used_leads = _safe_int(data.get('used_leads') or data.get('usedLeads'), 0)
                    remaining_leads = max(0, total_limit - used_leads)

                    data['total_lead_limit'] = total_limit
                    data['totalLeadLimit'] = total_limit
                    data['used_leads'] = used_leads
                    data['usedLeads'] = used_leads
                    data['remaining_leads'] = remaining_leads
                    data['remainingLeads'] = remaining_leads

                    default_reg = (plan.get('regular_leads') if plan else total_limit) or total_limit
                    regular_limit = _safe_int(data.get('regular_lead_limit') or data.get('regularLeadLimit'), _safe_int(default_reg, total_limit))
                    data['regular_lead_limit'] = regular_limit
                    data['regularLeadLimit'] = regular_limit

                    default_bonus = (plan.get('bonus_leads') if plan else 0) or 0
                    bonus_limit = _safe_int(data.get('bonus_lead_limit') or data.get('bonusLeadLimit'), _safe_int(default_bonus, 0))
                    data['bonus_lead_limit'] = bonus_limit
                    data['bonusLeadLimit'] = bonus_limit
                    data['has_active_subscription'] = True

                    return data
        except Exception as e:
            print(f"[SubscriptionService] Get current subscription error: {e}")

        return None

    @staticmethod
    def activate_subscription(
        user_id: str,
        plan_id: str,
        billing_cycle: str = 'monthly',
        amount_paise: int = 0,
        order_id: str = '',
        payment_id: str = ''
    ) -> Dict[str, Any]:
        """
        Activates a paid plan for the user upon verified payment.
        Expires/replaces any previous active subscription.
        Stores exact lead limits, regular leads, bonus leads, used leads (0),
        and remaining leads equal to total quota.
        """
        db = get_firestore_db()
        now = datetime.now(timezone.utc)

        plan = PlanService.get_plan_by_id(plan_id)
        if not amount_paise and plan:
            amount_paise = plan.get('yearly_price_paise', 0) if billing_cycle == 'yearly' else plan.get('monthly_price_paise', 0)

        if not order_id:
            order_id = f"order_act_{uuid.uuid4().hex[:12]}"
        if not payment_id:
            payment_id = f"pay_act_{uuid.uuid4().hex[:12]}"

        # 1. Archive previous active subscriptions for this user
        try:
            for doc in db.collection('subscriptions').stream():
                d = doc.to_dict() or {}
                if d.get('user_id') == user_id and d.get('status') == 'active':
                    db.collection('subscriptions').document(doc.id).update({
                        "status": "cancelled",
                        "subscriptionStatus": "cancelled",
                        "cancelled_at": now.isoformat(),
                        "cancellation_reason": "Upgraded or renewed"
                    })
        except Exception as e:
            print(f"[SubscriptionService] Cancel previous sub notice: {e}")

        # 2. Calculate expiration
        if billing_cycle == 'yearly':
            expires_at = (now + timedelta(days=365)).isoformat()
        else:
            expires_at = (now + timedelta(days=30)).isoformat()

        plan = PlanService.get_plan_by_id(plan_id)
        plan_name = plan.get('name', plan_id.capitalize()) if plan else plan_id.capitalize()
        price_inr = plan.get('price_inr', round(amount_paise / 100)) if plan else round(amount_paise / 100)
        limits = plan.get('limits', {}) if plan else {}

        # Resolve exact limits
        total_lead_limit = int(plan.get('total_leads') or limits.get('total_lead_limit') or limits.get('extraction_limit', 30000))
        regular_lead_limit = int(plan.get('regular_leads') or limits.get('regular_lead_limit', total_lead_limit))
        bonus_lead_limit = int(plan.get('bonus_leads') or limits.get('bonus_lead_limit', 0))

        sub_id = f"sub_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"
        sub_doc = {
            "id": sub_id,
            "subscriptionId": sub_id,
            "user_id": user_id,
            "userId": user_id,
            "plan_id": plan_id,
            "planId": plan_id,
            "plan_name": plan_name,
            "planName": plan_name,
            "billing_cycle": billing_cycle,
            "amount_paise": amount_paise,
            "price": price_inr,
            "price_inr": price_inr,
            "regular_lead_limit": regular_lead_limit,
            "regularLeadLimit": regular_lead_limit,
            "bonus_lead_limit": bonus_lead_limit,
            "bonusLeadLimit": bonus_lead_limit,
            "total_lead_limit": total_lead_limit,
            "totalLeadLimit": total_lead_limit,
            "used_leads": 0,
            "usedLeads": 0,
            "remaining_leads": total_lead_limit,
            "remainingLeads": total_lead_limit,
            "status": "active",
            "subscriptionStatus": "active",
            "payment_status": "paid",
            "paymentStatus": "paid",
            "started_at": now.isoformat(),
            "purchase_date": now.isoformat(),
            "purchaseDate": now.isoformat(),
            "expires_at": expires_at,
            "cancelled_at": None,
            "razorpay_order_id": order_id,
            "razorpay_payment_id": payment_id,
            "paymentReference": payment_id,
            "created_at": now.isoformat(),
            "updated_at": now.isoformat()
        }

        db.collection('subscriptions').document(sub_id).set(sub_doc)
        return sub_doc

    @staticmethod
    def check_user_allowance(user_id: str, requested_count: int = 0) -> AllowanceResult:
        """
        Calculates and verifies the user's active plan and extraction allowance.
        Enforces that customers cannot extract beyond their remaining lead quota.
        """
        sub = SubscriptionService.get_current_subscription(user_id)
        if not sub or sub.get('status') != 'active':
            return AllowanceResult({
                "has_active_subscription": False,
                "can_extract": False,
                "allowed": False,
                "remaining_leads": 0,
                "total_lead_limit": 0,
                "used_leads": 0,
                "regular_lead_limit": 0,
                "bonus_lead_limit": 0,
                "plan_id": None,
                "plan_name": "No Active Subscription",
                "price": 0,
                "permitted_count": 0,
                "reason": "no_active_subscription",
                "message": "An active subscription plan is required to extract leads."
            })

        total_limit = int(sub.get('total_lead_limit') or sub.get('totalLeadLimit') or 30000)
        used_leads = int(sub.get('used_leads') or sub.get('usedLeads') or 0)
        remaining_leads = max(0, total_limit - used_leads)

        if remaining_leads <= 0:
            return AllowanceResult({
                "has_active_subscription": True,
                "can_extract": False,
                "allowed": False,
                "remaining_leads": 0,
                "total_lead_limit": total_limit,
                "used_leads": used_leads,
                "regular_lead_limit": int(sub.get('regular_lead_limit') or sub.get('regularLeadLimit') or total_limit),
                "bonus_lead_limit": int(sub.get('bonus_lead_limit') or sub.get('bonusLeadLimit') or 0),
                "plan_id": sub.get('plan_id'),
                "plan_name": sub.get('plan_name'),
                "price": sub.get('price') or sub.get('price_inr'),
                "permitted_count": 0,
                "reason": "PLAN_LIMIT_REACHED",
                "message": "You have used all the leads included in your current plan. Please upgrade or purchase another plan to continue."
            })

        permitted_count = min(requested_count, remaining_leads) if requested_count > 0 else remaining_leads

        return AllowanceResult({
            "has_active_subscription": True,
            "can_extract": True,
            "allowed": True,
            "remaining_leads": remaining_leads,
            "total_lead_limit": total_limit,
            "total_leads": total_limit,
            "totalLeads": total_limit,
            "used_leads": used_leads,
            "regular_lead_limit": int(sub.get('regular_lead_limit') or sub.get('regularLeadLimit') or total_limit),
            "bonus_lead_limit": int(sub.get('bonus_lead_limit') or sub.get('bonusLeadLimit') or 0),
            "plan_id": sub.get('plan_id'),
            "plan_name": sub.get('plan_name'),
            "price": sub.get('price') or sub.get('price_inr'),
            "permitted_count": permitted_count,
            "reason": "active_subscription",
            "message": f"Active plan '{sub.get('plan_name')}' with {remaining_leads:,} leads remaining."
        })

    @staticmethod
    def record_lead_extraction_usage(
        user_id: str,
        extraction_id: str = '',
        successful_unique_count: int = 0,
        requested_count: int = 0,
        duplicate_count: int = 0,
        failed_count: int = 0,
        status: str = "completed",
        **kwargs
    ) -> Dict[str, Any]:
        """
        Atomically records delivered unique leads against the active subscription quota.
        Deduplicates usage: ONLY successful unique leads are charged.
        Duplicates, invalid records, and failed extractions DO NOT consume quota.
        Maintains extraction_usage history and updates customer balance.
        """
        if 'unique_leads_extracted' in kwargs:
            successful_unique_count = int(kwargs['unique_leads_extracted'])
        if 'collection_id' in kwargs and not extraction_id:
            extraction_id = str(kwargs['collection_id'])
        if not extraction_id:
            extraction_id = f"ext_{uuid.uuid4().hex[:8]}"

        with _quota_lock:
            db = get_firestore_db()
            sub = SubscriptionService.get_current_subscription(user_id)
            if not sub:
                raise ValueError(f"No active subscription found for user '{user_id}'.")

            sub_id = sub['id']
            total_limit = int(sub.get('total_lead_limit') or sub.get('totalLeadLimit') or 30000)
            current_used = int(sub.get('used_leads') or sub.get('usedLeads') or 0)

            # Billable count is strictly successful unique leads delivered
            # Never charge more than remaining quota
            remaining_before = max(0, total_limit - current_used)
            billable_count = max(0, min(successful_unique_count, remaining_before))

            new_used = current_used + billable_count
            new_remaining = max(0, total_limit - new_used)

            now_iso = datetime.now(timezone.utc).isoformat()

            # 1. Update subscription in Firestore
            updates = {
                "used_leads": new_used,
                "usedLeads": new_used,
                "remaining_leads": new_remaining,
                "remainingLeads": new_remaining,
                "updated_at": now_iso
            }
            db.collection('subscriptions').document(sub_id).update(updates)
            sub.update(updates)

            # 2. Record detailed usage entry in extraction_usage & extraction_history
            usage_id = f"use_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"
            usage_entry = {
                "id": usage_id,
                "extractionId": extraction_id,
                "extraction_id": extraction_id,
                "userId": user_id,
                "user_id": user_id,
                "subscriptionId": sub_id,
                "subscription_id": sub_id,
                "planId": sub.get('plan_id'),
                "plan_id": sub.get('plan_id'),
                "requestedLeads": requested_count or successful_unique_count,
                "successfulUniqueLeads": billable_count,
                "successful_unique_leads": billable_count,
                "unique_leads_extracted": billable_count,
                "duplicateLeads": duplicate_count,
                "duplicate_leads": duplicate_count,
                "failedLeads": failed_count,
                "failed_leads": failed_count,
                "remainingAfter": new_remaining,
                "remaining_after": new_remaining,
                "extractionStatus": status,
                "status": status,
                "extractionDate": now_iso,
                "timestamp": now_iso,
                "created_at": now_iso
            }

            try:
                db.collection('extraction_usage').document(usage_id).set(usage_entry)
                db.collection('extraction_history').document(usage_id).set(usage_entry)
            except Exception as e:
                print(f"[SubscriptionService] Record usage history notice: {e}")

            return {
                "allowed": True,
                "can_extract": True,
                "subscription": sub,
                "usage_entry": usage_entry,
                "billable_count": billable_count,
                "used_leads": new_used,
                "remaining_leads": new_remaining
            }

    @staticmethod
    def admin_adjust_lead_quota(
        subscription_id: str,
        adjustment_delta: int = 0,
        reason: str = '',
        admin_uid: str = 'admin',
        admin_email: str = 'admin@andhrasofttech.com',
        **kwargs
    ) -> Dict[str, Any]:
        """
        Allows an administrator to manually adjust a customer's lead limit.
        Records an immutable entry in admin_audit_logs.
        """
        if not adjustment_delta and 'adjustment_delta' in kwargs:
            adjustment_delta = int(kwargs['adjustment_delta'])
        if not reason and 'reason' in kwargs:
            reason = str(kwargs['reason'])
        if 'admin_uid' in kwargs:
            admin_uid = str(kwargs['admin_uid'])
        if 'admin_email' in kwargs:
            admin_email = str(kwargs['admin_email'])

        if not reason or not reason.strip():
            raise ValueError("A reason is mandatory for administrative quota adjustment.")

        with _quota_lock:
            db = get_firestore_db()
            doc = db.collection('subscriptions').document(subscription_id).get()
            if not doc or not getattr(doc, 'exists', True) or not doc.to_dict():
                raise ValueError(f"Subscription '{subscription_id}' not found.")

            sub_data = doc.to_dict() or {}
            old_total = int(sub_data.get('total_lead_limit') or sub_data.get('totalLeadLimit') or 30000)
            old_remaining = int(sub_data.get('remaining_leads') or sub_data.get('remainingLeads') or old_total)
            used = int(sub_data.get('used_leads') or sub_data.get('usedLeads') or 0)

            new_total = max(used, old_total + adjustment_delta)
            new_remaining = max(0, new_total - used)

            now_iso = datetime.now(timezone.utc).isoformat()
            updates = {
                "total_lead_limit": new_total,
                "totalLeadLimit": new_total,
                "remaining_leads": new_remaining,
                "remainingLeads": new_remaining,
                "last_admin_adjustment": {
                    "adjusted_by_uid": admin_uid,
                    "adjusted_by_email": admin_email,
                    "adjustment_delta": adjustment_delta,
                    "reason": reason.strip(),
                    "timestamp": now_iso,
                    "previous_total": old_total,
                    "new_total": new_total
                },
                "updated_at": now_iso
            }
            db.collection('subscriptions').document(subscription_id).update(updates)
            sub_data.update(updates)

            # Log to audit_service / admin_audit_logs
            from .audit_service import AuditService
            AuditService.log_action(
                admin_uid=admin_uid,
                admin_email=admin_email,
                action="ADJUST_LEAD_QUOTA",
                resource_type="subscription",
                resource_id=subscription_id,
                details={
                    "subscription_id": subscription_id,
                    "customer_uid": sub_data.get('user_id'),
                    "adjustment_delta": adjustment_delta,
                    "previous_total": old_total,
                    "new_total": new_total,
                    "previous_remaining": old_remaining,
                    "new_remaining": new_remaining,
                    "reason": reason.strip()
                }
            )

            return sub_data

    @staticmethod
    def cancel_subscription(user_id: str, subscription_id: Optional[str] = None) -> bool:
        """Cancels an active subscription without deleting customer data."""
        db = get_firestore_db()
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            for doc in db.collection('subscriptions').stream():
                d = doc.to_dict() or {}
                if d.get('user_id') == user_id and d.get('status') == 'active':
                    if not subscription_id or doc.id == subscription_id:
                        db.collection('subscriptions').document(doc.id).update({
                            "status": "cancelled",
                            "subscriptionStatus": "cancelled",
                            "cancelled_at": now_iso,
                            "updated_at": now_iso
                        })
                        return True
        except Exception as e:
            print(f"[SubscriptionService] Cancel error: {e}")
        return False

    @staticmethod
    def get_user_subscription_history(user_id: str) -> List[Dict[str, Any]]:
        """Returns all subscription records for the user."""
        db = get_firestore_db()
        subs = []
        try:
            for doc in db.collection('subscriptions').stream():
                d = doc.to_dict() or {}
                if d.get('user_id') == user_id:
                    d['id'] = doc.id
                    subs.append(d)
        except Exception as e:
            print(f"[SubscriptionService] User sub history error: {e}")

        subs.sort(key=lambda x: str(x.get('started_at', '')), reverse=True)
        return subs

    @staticmethod
    def get_user_extraction_history(user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
        """Returns customer's extraction usage records."""
        db = get_firestore_db()
        history = []
        try:
            for doc in db.collection('extraction_usage').stream():
                d = doc.to_dict() or {}
                if d.get('user_id') == user_id or d.get('userId') == user_id:
                    d['id'] = doc.id
                    history.append(d)
        except Exception as e:
            print(f"[SubscriptionService] Extraction history notice: {e}")

        history.sort(key=lambda x: str(x.get('timestamp') or x.get('created_at', '')), reverse=True)
        return history[:limit]

    @staticmethod
    def get_all_subscriptions(limit: int = 200, status_filter: Optional[str] = None) -> List[Dict[str, Any]]:
        """Admin helper to view and filter subscriptions with full lead metrics."""
        db = get_firestore_db()
        subs = []
        try:
            for doc in db.collection('subscriptions').stream():
                d = doc.to_dict() or {}
                d['id'] = doc.id
                d['subscriptionId'] = doc.id
                if not status_filter or d.get('status') == status_filter:
                    # Guarantee lead limit fields are present
                    total = int(d.get('total_lead_limit') or d.get('totalLeadLimit') or 30000)
                    used = int(d.get('used_leads') or d.get('usedLeads') or 0)
                    d['total_lead_limit'] = total
                    d['totalLeadLimit'] = total
                    d['used_leads'] = used
                    d['usedLeads'] = used
                    d['remaining_leads'] = max(0, total - used)
                    d['remainingLeads'] = d['remaining_leads']
                    subs.append(d)
        except Exception as e:
            print(f"[SubscriptionService] Get all subs error: {e}")

        subs.sort(key=lambda x: str(x.get('started_at', '')), reverse=True)
        return subs[:limit]

    @staticmethod
    def get_cycle_usage(user_id: str, cycle_start_iso: Optional[str] = None) -> int:
        """Calculates total unique valid vendor records extracted by user."""
        sub = SubscriptionService.get_current_subscription(user_id)
        if sub:
            return int(sub.get('used_leads') or sub.get('usedLeads') or 0)

        db = get_firestore_db()
        count = 0
        try:
            for doc in db.collection('vendors').stream():
                d = doc.to_dict() or {}
                if d.get('user_id') == user_id and d.get('status') == 'valid':
                    if cycle_start_iso:
                        created_at = d.get('created_at', '')
                        if created_at >= cycle_start_iso:
                            count += 1
                    else:
                        count += 1
        except Exception as e:
            print(f"[SubscriptionService] Cycle usage count notice: {e}")
        return count
