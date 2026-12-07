"""
==============================================================================
ANDHRA SOFT TECH — AST EXTRACTOR
CUSTOMER USER PROFILE, DASHBOARD & QUOTA TELEMETRY ROUTES
==============================================================================
Location: backend/app/routes/user_routes.py
==============================================================================
"""

from flask import Blueprint, jsonify, request, g
from ..middleware.firebase_auth import require_user_auth
from ..config.firebase import get_firestore_db
from ..services.subscription_service import SubscriptionService
from ..services.trial_service import TrialService

user_bp = Blueprint('user', __name__, url_prefix='/api/user')

@user_bp.route('/profile', methods=['GET'])
@require_user_auth
def get_user_profile():
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    if not user_id:
        return jsonify({"success": False, "error": {"code": "AUTH_REQUIRED", "message": "User not authenticated"}}), 401

    db = get_firestore_db()
    profile = {}
    if db is not None:
        try:
            user_doc = db.collection('users').document(user_id).get()
            profile = user_doc.to_dict() if user_doc and getattr(user_doc, 'exists', True) else {}
        except Exception as e:
            print(f"[UserRoutes] Profile lookup notice: {e}")

    return jsonify({
        "success": True,
        "data": {
            "uid": user_id,
            "email": profile.get('email') or user.get('email', ''),
            "fullName": profile.get('fullName') or user.get('displayName', 'Valued Customer'),
            "role": profile.get('role', 'user'),
            "status": profile.get('status', 'active'),
            "createdAt": profile.get('createdAt') or profile.get('created_at')
        }
    })

@user_bp.route('/dashboard', methods=['GET'])
@require_user_auth
def get_user_dashboard():
    """
    Returns authentic dashboard summary metrics for the logged-in customer.
    Confidential: returns data STRICTLY for this user.
    """
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    if not user_id:
        return jsonify({"success": False, "error": {"code": "AUTH_REQUIRED", "message": "User not authenticated"}}), 401

    # 1. Active Subscription
    sub = SubscriptionService.get_current_subscription(user_id)

    # 2. Free Trial Status
    trial = TrialService.get_user_trial(user_id)

    # 3. User's Collections Stats
    db = get_firestore_db()
    total_collections = 0
    successful_collections = 0
    user_records_count = 0

    if db is not None:
        try:
            for doc in db.collection('collections').stream():
                d = doc.to_dict() or {}
                if d.get('user_id') == user_id:
                    total_collections += 1
                    if d.get('status') == 'completed':
                        successful_collections += 1
                    user_records_count += int(d.get('valid_count', 0) or d.get('valid', 0) or 0)
        except Exception as e:
            print(f"[UserDashboard] Collections stream notice: {e}")

    # Build response cards
    current_plan_name = "Free Plan"
    sub_status = "none"
    expiry_date = None
    plan_price = 0
    total_lead_limit = 0
    regular_lead_limit = 0
    bonus_lead_limit = 0
    used_leads = 0
    remaining_leads = 0
    usage_percentage = 0.0
    purchase_date = None
    payment_status = "none"

    if sub and sub.get('status') == 'active':
        current_plan_name = sub.get('plan_name') or sub.get('planName') or str(sub.get('plan_id', '')).capitalize()
        sub_status = "active"
        expiry_date = sub.get('expires_at')
        plan_price = int(sub.get('price') or sub.get('price_inr') or 0)
        total_lead_limit = int(sub.get('total_lead_limit') or sub.get('totalLeadLimit') or 30000)
        regular_lead_limit = int(sub.get('regular_lead_limit') or sub.get('regularLeadLimit') or total_lead_limit)
        bonus_lead_limit = int(sub.get('bonus_lead_limit') or sub.get('bonusLeadLimit') or 0)
        used_leads = int(sub.get('used_leads') or sub.get('usedLeads') or 0)
        remaining_leads = max(0, total_lead_limit - used_leads)
        usage_percentage = round((used_leads / total_lead_limit) * 100, 1) if total_lead_limit > 0 else 0.0
        purchase_date = sub.get('purchase_date') or sub.get('purchaseDate') or sub.get('started_at')
        payment_status = sub.get('payment_status') or sub.get('paymentStatus') or 'paid'
    elif trial and trial.get('trial_status') == 'active':
        current_plan_name = "Free Trial (30 Records)"
        sub_status = "trial_active"
        expiry_date = trial.get('trial_expires_at')
        total_lead_limit = int(trial.get('trial_limit', 30))
        used_leads = int(trial.get('trial_used', 0))
        remaining_leads = max(0, total_lead_limit - used_leads)
        usage_percentage = round((used_leads / total_lead_limit) * 100, 1) if total_lead_limit > 0 else 0.0
    elif trial and trial.get('trial_status') == 'completed':
        current_plan_name = "Free Trial (Completed)"
        sub_status = "trial_completed"
        total_lead_limit = int(trial.get('trial_limit', 30))
        used_leads = total_lead_limit
        remaining_leads = 0
        usage_percentage = 100.0
    elif trial and trial.get('trial_status') == 'expired':
        current_plan_name = "Free Trial (Expired)"
        sub_status = "trial_expired"

    trial_used = trial.get('trial_used', 0) if trial else 0
    trial_limit = trial.get('trial_limit', 30) if trial else 30
    trial_remaining = max(0, trial_limit - trial_used) if trial else trial_limit

    return jsonify({
        "success": True,
        "data": {
            "current_plan": current_plan_name,
            "plan_name": current_plan_name,
            "plan_price": plan_price,
            "subscription_status": sub_status,
            "payment_status": payment_status,
            "has_active_subscription": bool(sub and sub.get('status') == 'active'),
            "has_trial": bool(trial),
            "trial_status": trial.get('trial_status', 'not_started') if trial else 'not_started',
            "trial_used": trial_used,
            "trial_limit": trial_limit,
            "trial_remaining": trial_remaining,
            "total_lead_limit": total_lead_limit,
            "totalLeadLimit": total_lead_limit,
            "regular_lead_limit": regular_lead_limit,
            "regularLeadLimit": regular_lead_limit,
            "bonus_lead_limit": bonus_lead_limit,
            "bonusLeadLimit": bonus_lead_limit,
            "used_leads": used_leads,
            "usedLeads": used_leads,
            "remaining_leads": remaining_leads,
            "remainingLeads": remaining_leads,
            "usage_percentage": usage_percentage,
            "total_collections": total_collections,
            "successful_collections": successful_collections,
            "total_leads_collected": user_records_count,
            "plan_expiry_date": expiry_date,
            "purchase_date": purchase_date,
            "subscription": sub,
            "trial": {
                "trial_status": trial.get('trial_status') if trial else 'not_started',
                "trial_used": trial_used,
                "trial_remaining": trial_remaining,
                "trial_limit": trial_limit,
                "trial_started_at": trial.get('trial_started_at') if trial else None,
                "trial_expires_at": trial.get('trial_expires_at') if trial else None,
            } if trial else None
        }
    })

@user_bp.route('/allowance', methods=['GET'])
@require_user_auth
def get_user_allowance():
    """Returns real-time lead extraction allowance for the logged-in customer."""
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    if not user_id:
        return jsonify({"success": False, "error": {"code": "AUTH_REQUIRED", "message": "User not authenticated"}}), 401

    allowance = SubscriptionService.check_user_allowance(user_id)
    if not allowance.get('has_active_subscription'):
        trial = TrialService.get_user_trial(user_id)
        if trial and trial.get('trial_status') == 'active':
            remaining = int(trial.get('trial_remaining', 0))
            return jsonify({
                "success": True,
                "data": {
                    "has_active_subscription": False,
                    "is_trial": True,
                    "can_extract": remaining > 0,
                    "remaining_leads": remaining,
                    "total_lead_limit": int(trial.get('trial_limit', 30)),
                    "used_leads": int(trial.get('trial_used', 0)),
                    "regular_lead_limit": int(trial.get('trial_limit', 30)),
                    "bonus_lead_limit": 0,
                    "plan_name": "Free Trial (30 Records)",
                    "price": 0,
                    "permitted_count": remaining,
                    "message": f"Free trial active: {remaining} leads remaining."
                }
            })

    return jsonify({
        "success": True,
        "data": allowance
    })

@user_bp.route('/extraction-history', methods=['GET'])
@require_user_auth
def get_user_extraction_history():
    """Returns paginated/recent extraction usage history for the logged-in customer."""
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    if not user_id:
        return jsonify({"success": False, "error": {"code": "AUTH_REQUIRED", "message": "User not authenticated"}}), 401

    limit_param = request.args.get('limit', 50)
    try:
        limit_val = int(limit_param)
    except (ValueError, TypeError):
        limit_val = 50

    history = SubscriptionService.get_user_extraction_history(user_id, limit=limit_val)
    return jsonify({
        "success": True,
        "data": history
    })
