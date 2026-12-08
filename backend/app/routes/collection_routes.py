import time
from datetime import datetime, timezone
from flask import Blueprint, jsonify, request, g
from ..middleware.firebase_auth import require_auth, require_user_auth
from ..config.firebase import get_firestore_db
from ..config.settings import Settings

collection_bp = Blueprint('collections', __name__, url_prefix='/api/v1/collections')

@collection_bp.route('', methods=['GET'])
@require_user_auth
def list_collections():
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    is_admin = user.get('role') == 'admin'

    db = get_firestore_db()
    col_ref = db.collection('collections')

    collections = []
    try:
        docs = col_ref.stream()
        for doc in docs:
            data = doc.to_dict()
            if not data:
                continue
            # Data privacy isolation: non-admin user only sees their own collections
            if not is_admin and data.get('user_id') and data.get('user_id') != user_id:
                continue
            data['id'] = doc.id
            if not data.get('source_name'):
                data['source_name'] = data.get('current_source') or (
                    'Google Maps / Google Places API' if data.get('source') == 'google_places'
                    else (data.get('source') or 'Google Maps / Google Places API')
                )
            collections.append(data)
    except Exception as e:
        print(f"[CollectionRoutes] List error: {e}")

    # Sort descending by started_at if present
    collections.sort(key=lambda x: x.get('started_at', ''), reverse=True)

    return jsonify({
        "success": True,
        "data": collections
    })

@collection_bp.route('/<collection_id>', methods=['GET'])
@require_user_auth
def get_collection(collection_id):
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    is_admin = user.get('role') == 'admin'

    db = get_firestore_db()
    doc = db.collection('collections').document(collection_id).get()

    if not doc or not doc.to_dict():
        return jsonify({"success": False, "error": {"code": "NOT_FOUND", "message": "Collection not found"}}), 404

    data = doc.to_dict()
    # Data privacy check
    if not is_admin and data.get('user_id') and data.get('user_id') != user_id:
        return jsonify({"success": False, "error": {"code": "FORBIDDEN", "message": "Access denied to this collection"}}), 403

    data['id'] = doc.id
    if not data.get('source_name'):
        data['source_name'] = data.get('current_source') or (
            'Google Maps / Google Places API' if data.get('source') == 'google_places'
            else (data.get('source') or 'Google Maps / Google Places API')
        )
    return jsonify({
        "success": True,
        "data": data
    })

@collection_bp.route('', methods=['POST'])
@require_user_auth
def create_collection():
    user = getattr(g, 'current_user', {})
    user_id = user.get('uid')
    is_admin = user.get('role') == 'admin'

    payload = request.get_json() or {}
    category = payload.get('category')
    location = payload.get('location')
    target_count = int(payload.get('target_count', 1000))
    source = (payload.get('source') or 'google_places').strip().lower()
    preset_id = (payload.get('preset_id') or 'preset_required_data').strip()

    if not category or not location:
        return jsonify({"success": False, "error": {"code": "VALIDATION_ERROR", "message": "Category and location are required"}}), 400

    # Enforce strict subscription & trial extraction limits for customers on backend
    adjustment_notice = None
    if not is_admin and user_id:
        from ..services.subscription_service import SubscriptionService
        allowance = SubscriptionService.check_user_allowance(user_id, requested_count=target_count)

        if allowance.get('has_active_subscription'):
            rem_leads = allowance.get('remaining_leads', 0)
            if not allowance.get('can_extract') or rem_leads <= 0:
                return jsonify({
                    "success": False,
                    "error": {
                        "code": "PLAN_LIMIT_REACHED",
                        "message": "You have used all the leads included in your current plan. Please upgrade or purchase another plan to continue."
                    }
                }), 403

            if target_count > rem_leads:
                adjustment_notice = f"You have only {rem_leads:,} leads remaining in your current plan. Your extraction request exceeds your available limit and has been adjusted to {rem_leads:,} leads."
                target_count = rem_leads
        else:
            # Fall back to free trial
            from ..services.trial_service import TrialService
            can_proceed, remaining, reason = TrialService.check_extraction_allowance(user_id)
            if not can_proceed:
                if reason == "trial_limit_reached":
                    return jsonify({
                        "success": False,
                        "error": {
                            "code": "TRIAL_LIMIT_REACHED",
                            "message": "Free Trial limit of 30 unique records reached. Please upgrade to a premium subscription to extract more leads."
                        }
                    }), 403
                elif reason == "trial_expired":
                    return jsonify({
                        "success": False,
                        "error": {
                            "code": "TRIAL_EXPIRED",
                            "message": "Your Free Trial period has expired. Please upgrade to a premium plan to continue extraction."
                        }
                    }), 403
                else:
                    return jsonify({
                        "success": False,
                        "error": {
                            "code": "SUBSCRIPTION_REQUIRED",
                            "message": "An active subscription plan or free trial is required to start lead extraction."
                        }
                    }), 403

            if target_count > remaining:
                adjustment_notice = f"You have only {remaining:,} records remaining in your free trial. Your extraction request has been adjusted to your available limit."
                target_count = remaining

    db = get_firestore_db()
    job_id = f"col_{int(time.time() * 1000)}"
    now_iso = datetime.now(timezone.utc).isoformat()

    # Resolve preset schema and snapshot
    from ..models.table_preset import INITIAL_PRESETS, build_required_data_columns
    preset_doc = db.collection('tablePresets').document(preset_id).get()
    preset_data = preset_doc.to_dict() if preset_doc and getattr(preset_doc, 'exists', True) else None

    if not preset_data:
        # Match against initial presets or fallback to Required Data (preserving legacy alias)
        lookup_id = 'preset_required_data' if preset_id == 'preset_furniture_leads' else preset_id
        matched = next((p for p in INITIAL_PRESETS if p['id'] == lookup_id), None)
        preset_data = matched or INITIAL_PRESETS[0]
        preset_id = preset_data['id']

    preset_name = preset_data.get('name', 'Required Data')
    # Use client provided column snapshot if valid, otherwise derive enabled columns from preset
    raw_preset_columns = payload.get('preset_columns')
    preset_columns = []
    if isinstance(raw_preset_columns, list) and len(raw_preset_columns) > 0:
        seen_col_keys = set()
        for col in raw_preset_columns:
            if not isinstance(col, dict):
                continue
            col_key = str(col.get('key') or col.get('name') or '').strip()
            if not col_key or col_key in seen_col_keys:
                continue
            if not col.get('is_enabled', True):
                continue
            seen_col_keys.add(col_key)
            preset_columns.append(dict(col))
    if not preset_columns:
        preset_columns = [c for c in preset_data.get('columns', build_required_data_columns()) if c.get('is_enabled', True)]

    # Resolve connector and check availability
    import sys
    import os
    import threading

    worker_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'worker'))
    if os.path.isdir(worker_dir) and worker_dir not in sys.path:
        sys.path.insert(0, worker_dir)

    source_name = "Google Maps / Google Places API"
    connector_ready = False
    connector_error = ""

    try:
        from collectors.source_manager import SourceManager
        sm = SourceManager()
        connector = sm.get_connector(source)
        source_name = connector.get_source_name()
        connector_ready = connector.is_configured()
        if not connector_ready:
            st = connector.get_status()
            connector_error = f"{st.get('status', 'not_configured').upper()}: {st.get('message', 'Connector not configured')}"
    except Exception as e:
        connector_error = f"Source manager error: {str(e)}"

    # Audit source capabilities against required columns of the preset
    try:
        from collectors.source_capabilities import check_source_capabilities
        cap_audit = check_source_capabilities(source, preset_columns)
        if not cap_audit.get('is_valid', True):
            blocking = cap_audit.get('blocking_errors', [])
            return jsonify({
                "success": False,
                "error": {
                    "code": "UNSUPPORTED_REQUIRED_COLUMN",
                    "message": "; ".join(blocking) if blocking else "Required columns are not supported by the selected source.",
                    "details": blocking,
                }
            }), 400
    except Exception as cap_err:
        print(f"[CollectionRoutes] Capability audit notice: {cap_err}")

    # If connector is not configured, do not start worker; return clear failure state (201)
    if not connector_ready:
        job_doc = {
            "id": job_id,
            "user_id": user_id,
            "category": category,
            "location": location,
            "target_count": target_count,
            "source": source,
            "source_name": source_name,
            "current_source": source_name,
            "preset_id": preset_id,
            "preset_name": preset_name,
            "preset_columns": preset_columns,
            "found": 0,
            "found_count": 0,
            "valid": 0,
            "valid_count": 0,
            "duplicate": 0,
            "duplicate_count": 0,
            "failed": 0,
            "failed_count": 0,
            "progress": 0,
            "status": "failed",
            "error_message": connector_error,
            "adjustment_notice": adjustment_notice,
            "started_at": now_iso,
            "completed_at": now_iso,
            "updated_at": now_iso,
        }
        db.collection('collections').document(job_id).set(job_doc)
        return jsonify({
            "success": True,
            "data": job_doc,
            "message": f"Job created but marked failed: {connector_error}"
        }), 201

    job_doc = {
        "id": job_id,
        "user_id": user_id,
        "category": category,
        "location": location,
        "target_count": target_count,
        "source": source,
        "source_name": source_name,
        "current_source": source_name,
        "preset_id": preset_id,
        "preset_name": preset_name,
        "preset_columns": preset_columns,
        "found": 0,
        "found_count": 0,
        "valid": 0,
        "valid_count": 0,
        "duplicate": 0,
        "duplicate_count": 0,
        "failed": 0,
        "failed_count": 0,
        "progress": 0,
        "status": "pending",
        "error_message": None,
        "adjustment_notice": adjustment_notice,
        "started_at": now_iso,
        "completed_at": None,
        "updated_at": now_iso,
    }

    db.collection('collections').document(job_id).set(job_doc)

    # Dispatch to worker service if WORKER_URL is configured, else execute via daemon thread
    if Settings.WORKER_URL:
        try:
            import requests
            from urllib.parse import urljoin
            worker_endpoint = urljoin(Settings.WORKER_URL.rstrip('/') + '/', 'jobs')
            requests.post(
                worker_endpoint,
                json={
                    "job_id": job_id,
                    "user_id": user_id,
                    "category": category,
                    "location": location,
                    "target_count": target_count,
                    "source": source,
                    "preset_id": preset_id,
                    "preset_columns": preset_columns,
                },
                timeout=5
            )
        except Exception as e:
            print(f"[CollectionRoutes] Notice: Worker dispatch over binding failed ({Settings.WORKER_URL}): {e}")
    else:
        def _run_worker():
            try:
                from services.collection_worker import CollectionWorker
                worker = CollectionWorker(db=db)
                worker.process_job(
                    job_id,
                    category,
                    location,
                    target_count,
                    source=source,
                    preset_id=preset_id,
                    preset_columns=preset_columns,
                    user_id=user_id
                )
            except Exception as thread_err:
                print(f"[CollectionRoutes] Worker thread execution error: {thread_err}")
                now_fail_iso = datetime.now(timezone.utc).isoformat()
                try:
                    db.collection('collections').document(job_id).update({
                        "status": "failed",
                        "error_message": f"Worker execution failure: {str(thread_err)}",
                        "completed_at": now_fail_iso,
                        "updated_at": now_fail_iso,
                    })
                except Exception:
                    pass

        threading.Thread(target=_run_worker, daemon=True).start()

    return jsonify({
        "success": True,
        "data": job_doc,
        "message": "Collection job created and queued for processing"
    }), 201

@collection_bp.route('/<collection_id>/pause', methods=['POST'])
@require_user_auth
def pause_collection(collection_id):
    db = get_firestore_db()
    db.collection('collections').document(collection_id).update({"status": "paused"})
    return jsonify({"success": True, "message": "Collection paused"})

@collection_bp.route('/<collection_id>/resume', methods=['POST'])
@require_user_auth
def resume_collection(collection_id):
    db = get_firestore_db()
    db.collection('collections').document(collection_id).update({"status": "running"})
    return jsonify({"success": True, "message": "Collection resumed"})

@collection_bp.route('/<collection_id>/cancel', methods=['POST'])
@require_user_auth
def cancel_collection(collection_id):
    db = get_firestore_db()
    db.collection('collections').document(collection_id).update({"status": "cancelled"})
    return jsonify({"success": True, "message": "Collection cancelled"})
