"""
==============================================================================
ANDHRA SOFT TECH — LEAD FINDER
COLLECTION WORKER SERVICE
==============================================================================
Location: worker/services/collection_worker.py

Orchestrates complete lead collection lifecycle:
- Validates connector authorization & configuration
- Streams records from official sources
- Normalizes, validates, scores, and deduplicates
- Batches writes to Cloud Firestore
- Maintains accurate job telemetry without simulated progress
==============================================================================
"""

import time
import uuid
from datetime import datetime, timezone
from typing import Optional, Set

try:
    from collectors.source_manager import SourceManager
    from processors.normalizer import RecordNormalizer
    from processors.google_places_photo_mapper import GooglePlacesPhotoMapper
    from processors.validator import RecordValidator
    from processors.deduplicator import RecordDeduplicator
    from services.progress_service import ProgressService
except (ImportError, ValueError):
    from ..collectors.source_manager import SourceManager
    from ..processors.normalizer import RecordNormalizer
    from ..processors.google_places_photo_mapper import GooglePlacesPhotoMapper
    from ..processors.validator import RecordValidator
    from ..processors.deduplicator import RecordDeduplicator
    from .progress_service import ProgressService


class CollectionWorker:
    def __init__(self, db=None):
        self.source_manager = SourceManager()
        self.progress_service = ProgressService(db=db)

    def process_job(
        self,
        job_id: str,
        category: str,
        location: str,
        target_count: int = 1000,
        source: str = "google_places",
        preset_id: Optional[str] = None,
        preset_columns: Optional[list] = None,
        user_id: Optional[str] = None
    ):
        """
        Processes a real lead collection job lifecycle:
        pending -> running -> completed / failed / paused / cancelled
        """
        db = self.progress_service.get_db()

        # Helper to check if job was cancelled or paused
        def should_stop() -> bool:
            if db is None:
                return False
            try:
                doc = db.collection('collections').document(job_id).get()
                if doc and doc.to_dict():
                    status = doc.to_dict().get('status')
                    return status in ('paused', 'cancelled')
            except Exception:
                pass
            return False

        # Load preset snapshot from Firestore job document if not passed directly
        if (not preset_id or not preset_columns) and db is not None:
            try:
                c_doc = db.collection('collections').document(job_id).get()
                if c_doc and c_doc.to_dict():
                    cd = c_doc.to_dict()
                    preset_id = preset_id or cd.get('preset_id')
                    preset_columns = preset_columns or cd.get('preset_columns')
                    user_id = user_id or cd.get('user_id')
            except Exception as e:
                print(f"[CollectionWorker] Preset snapshot preload notice: {e}")

        # 1. Resolve source connector
        try:
            connector = self.source_manager.get_connector(source)
        except Exception as e:
            self._fail_job(job_id, f"Invalid source connector: {e}")
            return

        # 2. Check source configuration and authorization
        if not connector.is_configured():
            status_info = connector.get_status()
            error_msg = f"{status_info.get('status', 'NOT_CONFIGURED').upper()}: {status_info.get('message', 'Source connector is not configured.')}"
            self._fail_job(job_id, error_msg)
            return

        # 3. Mark job as running
        now_iso = datetime.now(timezone.utc).isoformat()
        self.progress_service.update_job_progress(job_id, {
            "status": "running",
            "started_at": now_iso,
            "source": source,
            "source_name": connector.get_source_name(),
            "current_source": connector.get_source_name(),
            "preset_id": preset_id,
            "preset_columns": preset_columns,
            "updated_at": now_iso,
        })

        # 4. Fetch existing dedupe keys to prevent duplicate insertions
        existing_keys: Set[str] = set()
        if db is not None:
            try:
                for doc in db.collection('vendors').stream():
                    d = doc.to_dict() or {}
                    k = d.get('dedupe_key')
                    if k:
                        existing_keys.add(k)
            except Exception as e:
                print(f"[CollectionWorker] Dedupe preload notice: {e}")

        # 5. Stream and process records
        batch = []
        found_count = 0
        valid_count = 0
        duplicate_count = 0
        failed_count = 0
        trial_limit_reached = False
        plan_limit_reached = False

        # Determine set of selected column keys from preset snapshot
        selected_keys = set()
        custom_fields_template = {}
        if preset_columns and isinstance(preset_columns, list):
            for col in preset_columns:
                if col.get('is_enabled', True):
                    k = col.get('key') or col.get('name')
                    if k:
                        selected_keys.add(k)
                        if col.get('is_custom'):
                            custom_fields_template[k] = ""
        else:
            # Canonical fallback to standard 18 Required Data columns
            selected_keys = {
                "business_name", "category", "phone_number", "alternate_phone", "email",
                "website", "full_address", "city", "district", "state", "pincode",
                "google_rating", "total_reviews", "google_maps_url", "latitude",
                "longitude", "business_status", "image_url",
            }

        search_options = {"should_stop": should_stop, "selected_columns": preset_columns}
        source_id = connector.get_source_id() if hasattr(connector, "get_source_id") else ""
        if source_id == "google_places":
            provider_column_keys = {
                "business_name", "category", "phone", "phone_number", "address", "full_address",
                "city", "district", "state", "pincode", "website", "rating", "google_rating",
                "review_count", "total_reviews", "google_maps_url", "source_url", "latitude",
                "longitude", "business_status", "place_id", "source_id",
            }
            search_options["selected_columns"] = [
                column for column in (preset_columns or [])
                if (
                    isinstance(column, dict)
                    and (column.get("key") or column.get("name")) in provider_column_keys
                ) or (isinstance(column, str) and column in provider_column_keys)
            ]
            search_options["include_photos"] = bool(
                selected_keys.intersection((*GooglePlacesPhotoMapper.IMAGE_FIELDS, "image_url", "image_count"))
            )

        try:
            for raw_record in connector.search(category, location, target_count, **search_options):
                if should_stop():
                    print(f"[CollectionWorker] Job {job_id} halted due to pause/cancellation.")
                    return

                found_count += 1
                mapped_record = raw_record
                image_fields = (*GooglePlacesPhotoMapper.IMAGE_FIELDS, "image_count")
                if source_id == "google_places" and selected_keys.intersection((*image_fields, "image_url")):
                    mapped_record = GooglePlacesPhotoMapper.map_record(raw_record, connector.fetch_photo_uri)

                normalized = RecordNormalizer.normalize(mapped_record)
                is_valid, reason = RecordValidator.validate(normalized)

                b_name = normalized.get('business_name', '')
                phone = normalized.get('phone', '')
                city = normalized.get('city', '')

                dedupe_key = RecordDeduplicator.create_dedupe_key(b_name, phone, city)
                quality_score = RecordValidator.calculate_quality_score(normalized)

                if dedupe_key in existing_keys:
                    duplicate_count += 1
                    status = 'duplicate'
                elif not is_valid:
                    failed_count += 1
                    status = 'invalid'
                else:
                    valid_count += 1
                    status = 'valid'
                    existing_keys.add(dedupe_key)
                    if user_id:
                        try:
                            # 1. Check paid subscription first
                            try:
                                from app.services.subscription_service import SubscriptionService
                            except ImportError:
                                import sys, os
                                backend_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'backend'))
                                if backend_path not in sys.path:
                                    sys.path.insert(0, backend_path)
                                from app.services.subscription_service import SubscriptionService

                            sub = SubscriptionService.get_current_subscription(user_id)
                            if sub and sub.get('status') == 'active':
                                # Deduct unique valid lead from paid subscription quota
                                SubscriptionService.record_lead_extraction_usage(
                                    user_id=user_id,
                                    extraction_id=job_id,
                                    successful_unique_count=1,
                                    requested_count=target_count,
                                    duplicate_count=0,
                                    failed_count=0,
                                    status="in_progress"
                                )
                                current_sub = SubscriptionService.get_current_subscription(user_id)
                                if current_sub and current_sub.get('remaining_leads', 0) <= 0:
                                    plan_limit_reached = True
                            else:
                                # 2. Free trial fallback
                                from app.services.trial_service import TrialService
                                trial = TrialService.get_user_trial(user_id)
                                if trial and trial.get('trial_status') == 'active':
                                    TrialService.record_trial_unique_records(user_id, [dedupe_key])
                                    t_current = TrialService.get_user_trial(user_id)
                                    if t_current and t_current.get('trial_remaining', 0) <= 0:
                                        trial_limit_reached = True
                        except Exception as t_err:
                            print(f"[CollectionWorker] Quota accounting notice: {t_err}")

                doc_id = f"ven_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"

                # 1. Essential internal system metadata (always preserved for system integrity)
                vendor_doc = {
                    "id": doc_id,
                    "collection_id": job_id,
                    "user_id": user_id,
                    "preset_id": preset_id,
                    "dedupe_key": dedupe_key,
                    "status": status,
                    "data_quality_score": quality_score,
                    "source": connector.get_source_name(),
                    "source_id": raw_record.get('place_id') or raw_record.get('id', ''),
                    "place_id": raw_record.get('place_id') or raw_record.get('id', ''),
                    "source_url": normalized.get('source_url', '') if ('website' in selected_keys or 'source_url' in selected_keys) else '',
                    "custom_fields": dict(custom_fields_template),
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }

                # 2. Selected vendor fields: persist only configured columns
                vendor_doc["business_name"] = b_name
                vendor_doc["normalized_name"] = normalized.get('normalized_name', b_name.upper())

                if "category" in selected_keys:
                    vendor_doc["category"] = normalized.get('category', category)
                if "phone" in selected_keys:
                    vendor_doc["phone"] = phone
                if "phone_number" in selected_keys:
                    vendor_doc["phone_number"] = normalized.get('phone_number', phone)
                if "alternate_phone" in selected_keys:
                    vendor_doc["alternate_phone"] = normalized.get('alternate_phone', '')
                if "address" in selected_keys:
                    vendor_doc["address"] = normalized.get('address', '')
                if "full_address" in selected_keys:
                    vendor_doc["full_address"] = normalized.get('full_address', normalized.get('address', ''))
                if "city" in selected_keys:
                    vendor_doc["city"] = city
                if "district" in selected_keys:
                    vendor_doc["district"] = normalized.get('district', '')
                if "state" in selected_keys:
                    vendor_doc["state"] = normalized.get('state', 'Andhra Pradesh')
                if "pincode" in selected_keys:
                    vendor_doc["pincode"] = normalized.get('pincode', '')
                if "website" in selected_keys:
                    vendor_doc["website"] = normalized.get('website', '')
                if "email" in selected_keys:
                    # Stored empty without fabricating unavailable email data
                    vendor_doc["email"] = normalized.get('email', '')
                if "rating" in selected_keys:
                    vendor_doc["rating"] = float(normalized.get('rating', 0.0) or 0.0)
                if "google_rating" in selected_keys:
                    vendor_doc["google_rating"] = normalized.get('google_rating', '')
                if "review_count" in selected_keys:
                    vendor_doc["review_count"] = int(normalized.get('review_count', 0) or 0)
                if "total_reviews" in selected_keys:
                    vendor_doc["total_reviews"] = normalized.get('total_reviews', '')
                if "google_maps_url" in selected_keys:
                    vendor_doc["google_maps_url"] = normalized.get('google_maps_url', '')
                if "latitude" in selected_keys:
                    vendor_doc["latitude"] = normalized.get('latitude', '')
                if "longitude" in selected_keys:
                    vendor_doc["longitude"] = normalized.get('longitude', '')
                if "business_status" in selected_keys:
                    vendor_doc["business_status"] = normalized.get('business_status', '')
                if "image_url" in selected_keys:
                    vendor_doc["image_url"] = normalized.get('image_url') or normalized.get('image_1_url') or ''
                for image_field in image_fields:
                    if image_field in selected_keys:
                        value = normalized.get(image_field)
                        vendor_doc[image_field] = int(value or 0) if image_field == "image_count" else value
                        if image_field in vendor_doc["custom_fields"]:
                            vendor_doc["custom_fields"][image_field] = vendor_doc[image_field]

                batch.append(vendor_doc)

                if plan_limit_reached:
                    if batch:
                        self.progress_service.commit_batch(job_id, batch)
                        batch = []
                    now_pause_iso = datetime.now(timezone.utc).isoformat()
                    self.progress_service.update_job_progress(job_id, {
                        "status": "paused",
                        "error_message": "You have used all the leads included in your current plan. Please upgrade or purchase another plan to continue.",
                        "found": found_count,
                        "found_count": found_count,
                        "valid": valid_count,
                        "valid_count": valid_count,
                        "duplicate": duplicate_count,
                        "duplicate_count": duplicate_count,
                        "failed": failed_count,
                        "failed_count": failed_count,
                        "progress": 100,
                        "updated_at": now_pause_iso,
                    })
                    print(f"[CollectionWorker] Job {job_id} paused: Plan lead limit reached.")
                    return

                if trial_limit_reached:
                    if batch:
                        self.progress_service.commit_batch(job_id, batch)
                        batch = []
                    now_pause_iso = datetime.now(timezone.utc).isoformat()
                    self.progress_service.update_job_progress(job_id, {
                        "status": "paused",
                        "error_message": "Free Trial limit of 30 unique records reached. Please upgrade to a premium plan to continue extraction.",
                        "found": found_count,
                        "found_count": found_count,
                        "valid": valid_count,
                        "valid_count": valid_count,
                        "duplicate": duplicate_count,
                        "duplicate_count": duplicate_count,
                        "failed": failed_count,
                        "failed_count": failed_count,
                        "progress": 100,
                        "updated_at": now_pause_iso,
                    })
                    print(f"[CollectionWorker] Job {job_id} paused: Free Trial limit reached.")
                    return

                # Batch commit every 50 records or target reached
                if len(batch) >= 50 or found_count >= target_count:
                    self.progress_service.commit_batch(job_id, batch)
                    batch = []
                    progress_pct = min(100, int((found_count / target_count) * 100)) if target_count > 0 else 0
                    now_update_iso = datetime.now(timezone.utc).isoformat()
                    self.progress_service.update_job_progress(job_id, {
                        "found": found_count,
                        "found_count": found_count,
                        "valid": valid_count,
                        "valid_count": valid_count,
                        "duplicate": duplicate_count,
                        "duplicate_count": duplicate_count,
                        "failed": failed_count,
                        "failed_count": failed_count,
                        "progress": progress_pct,
                        "updated_at": now_update_iso,
                    })

                if found_count >= target_count:
                    break

            # Commit remaining batch
            if batch:
                self.progress_service.commit_batch(job_id, batch)

            # Check final job state
            if should_stop():
                return

            completed_iso = datetime.now(timezone.utc).isoformat()
            progress_pct = min(100, int((found_count / target_count) * 100)) if target_count > 0 else 100
            self.progress_service.update_job_progress(job_id, {
                "status": "completed",
                "found": found_count,
                "found_count": found_count,
                "valid": valid_count,
                "valid_count": valid_count,
                "duplicate": duplicate_count,
                "duplicate_count": duplicate_count,
                "failed": failed_count,
                "failed_count": failed_count,
                "progress": progress_pct,
                "completed_at": completed_iso,
                "updated_at": completed_iso,
            })
            print(f"[CollectionWorker] Job {job_id} completed: {found_count} found, {valid_count} valid, {duplicate_count} duplicate.")

            # Record final summary in extraction_usage if subscribed
            if user_id:
                try:
                    from app.services.subscription_service import SubscriptionService
                    sub = SubscriptionService.get_current_subscription(user_id)
                    if sub and sub.get('status') == 'active':
                        db = self.progress_service.get_db()
                        if db is not None:
                            for doc in db.collection('extraction_usage').stream():
                                d = doc.to_dict() or {}
                                if d.get('extraction_id') == job_id and d.get('user_id') == user_id:
                                    db.collection('extraction_usage').document(doc.id).update({
                                        "extractionStatus": "completed",
                                        "status": "completed",
                                        "duplicateLeads": duplicate_count,
                                        "duplicate_leads": duplicate_count,
                                        "failedLeads": failed_count,
                                        "failed_leads": failed_count,
                                        "updated_at": completed_iso
                                    })
                except Exception as ex_fin_err:
                    print(f"[CollectionWorker] Final usage record notice: {ex_fin_err}")

        except Exception as e:
            self._fail_job(job_id, str(e))

    def _fail_job(self, job_id: str, error_message: str):
        now_iso = datetime.now(timezone.utc).isoformat()
        self.progress_service.update_job_progress(job_id, {
            "status": "failed",
            "error_message": error_message,
            "completed_at": now_iso,
            "updated_at": now_iso,
        })
        print(f"[CollectionWorker] Job {job_id} marked as failed: {error_message}")
