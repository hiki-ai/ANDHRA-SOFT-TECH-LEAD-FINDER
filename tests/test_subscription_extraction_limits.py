"""
==============================================================================
ANDHRA SOFT TECH — AST EXTRACTOR
SUBSCRIPTION-BASED LEAD EXTRACTION LIMITS & QUOTA MANAGEMENT TEST SUITE
==============================================================================
Location: tests/test_subscription_extraction_limits.py

Automated test suite verifying:
1. Exact 3 Subscription Plans (Starter: ₹2,000 / 30k, Growth: ₹4,000 / 60k,
   Business: ₹6,000 / 100k [90k regular + 10k bonus]).
2. Backend Quota Initialization & Allowance Checks.
3. Target Count Clamping when request exceeds available remaining leads.
4. Quota Exhaustion & 403 PLAN_LIMIT_REACHED enforcement.
5. Accurate Accounting: unique valid leads deducted, duplicates skipped,
   failed extractions consume 0 leads.
6. Atomic Thread-Safe Concurrency (locking preventing race conditions).
7. Admin Manual Quota Adjustments (+/- leads) with mandatory audit reason logging.
8. Customer Isolation & Confidentiality (User A vs User B).
==============================================================================
"""

import os
import sys
import json
import unittest
import threading
from concurrent.futures import ThreadPoolExecutor

backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'backend'))
worker_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'worker'))

if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)
if worker_dir not in sys.path:
    sys.path.append(worker_dir)

from app import create_app
from app.config.settings import Settings
from app.config.firebase import get_firestore_db
from app.services.plan_service import PlanService
from app.services.subscription_service import SubscriptionService


class TestSubscriptionExtractionLimits(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Settings.TESTING = True
        cls.app = create_app('testing')
        cls.client = cls.app.test_client()

        cls.admin_headers = {
            "Authorization": "Bearer test_admin_token",
            "Content-Type": "application/json"
        }
        cls.user1_headers = {
            "Authorization": "Bearer test_user_token",
            "Content-Type": "application/json"
        }
        cls.user2_headers = {
            "Authorization": "Bearer test_user_2_token",
            "Content-Type": "application/json"
        }

    # -------------------------------------------------------------------------
    # TEST 1: Verify the 3 Exact Pricing Plans & Lead Limits
    # -------------------------------------------------------------------------
    def test_01_verify_three_pricing_plans_and_limits(self):
        """Verify Starter (30k / ₹2k), Growth (60k / ₹4k), Business (100k / ₹6k)."""
        res = self.client.get('/api/plans')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        plans = data.get('data', [])

        plan_map = {p['plan_id']: p for p in plans}
        self.assertIn('starter', plan_map)
        self.assertIn('growth', plan_map)
        self.assertIn('business', plan_map)

        # 1. Starter Plan: ₹2,000 / 30,000 leads
        starter = plan_map['starter']
        self.assertEqual(starter['monthly_price_paise'], 200000)
        self.assertEqual(starter['monthly_price_inr'], 2000.0)
        self.assertEqual(starter['total_leads'], 30000)
        self.assertEqual(starter['regular_leads'], 30000)
        self.assertEqual(starter['bonus_leads'], 0)

        # 2. Growth Plan: ₹4,000 / 60,000 leads
        growth = plan_map['growth']
        self.assertEqual(growth['monthly_price_paise'], 400000)
        self.assertEqual(growth['monthly_price_inr'], 4000.0)
        self.assertEqual(growth['total_leads'], 60000)
        self.assertEqual(growth['regular_leads'], 60000)
        self.assertEqual(growth['bonus_leads'], 0)

        # 3. Business Plan: ₹6,000 / 100,000 leads (90k + 10k bonus)
        business = plan_map['business']
        self.assertEqual(business['monthly_price_paise'], 600000)
        self.assertEqual(business['monthly_price_inr'], 6000.0)
        self.assertEqual(business['total_leads'], 100000)
        self.assertEqual(business['regular_leads'], 90000)
        self.assertEqual(business['bonus_leads'], 10000)
        self.assertIn("10,000 FREE BONUS LEADS", business.get('bonus_offer_highlight', ''))

    # -------------------------------------------------------------------------
    # TEST 2: Subscription Activation & Quota Balances
    # -------------------------------------------------------------------------
    def test_02_subscription_activation_quota_balances(self):
        """Test activating Starter, Growth, Business subscriptions initializes exact limits."""
        # 1. Starter Activation
        sub_starter = SubscriptionService.activate_subscription(
            user_id="test_quota_user_starter",
            plan_id="starter",
            billing_cycle="monthly",
            payment_id="pay_test_starter_123"
        )
        self.assertEqual(sub_starter['total_lead_limit'], 30000)
        self.assertEqual(sub_starter['used_leads'], 0)
        self.assertEqual(sub_starter['remaining_leads'], 30000)
        self.assertEqual(sub_starter['bonus_lead_limit'], 0)
        self.assertEqual(sub_starter['payment_status'], 'paid')

        # 2. Growth Activation
        sub_growth = SubscriptionService.activate_subscription(
            user_id="test_quota_user_growth",
            plan_id="growth",
            billing_cycle="monthly",
            payment_id="pay_test_growth_123"
        )
        self.assertEqual(sub_growth['total_lead_limit'], 60000)
        self.assertEqual(sub_growth['used_leads'], 0)
        self.assertEqual(sub_growth['remaining_leads'], 60000)

        # 3. Business Activation
        sub_biz = SubscriptionService.activate_subscription(
            user_id="test_quota_user_biz",
            plan_id="business",
            billing_cycle="monthly",
            payment_id="pay_test_biz_123"
        )
        self.assertEqual(sub_biz['total_lead_limit'], 100000)
        self.assertEqual(sub_biz['regular_lead_limit'], 90000)
        self.assertEqual(sub_biz['bonus_lead_limit'], 10000)
        self.assertEqual(sub_biz['used_leads'], 0)
        self.assertEqual(sub_biz['remaining_leads'], 100000)

    # -------------------------------------------------------------------------
    # TEST 3: Allowance Checking & Request Clamping
    # -------------------------------------------------------------------------
    def test_03_allowance_checking_and_clamping(self):
        """Test backend pre-extraction allowance check and target count clamping."""
        user_id = "test_user_uid"  # Maps to test_user_token
        # Activate Starter Plan (30,000 leads)
        SubscriptionService.activate_subscription(
            user_id=user_id,
            plan_id="starter",
            billing_cycle="monthly",
            payment_id="pay_user1_activation"
        )

        # Check allowance via service
        allowed, remaining, reason = SubscriptionService.check_user_allowance(user_id)
        self.assertTrue(allowed)
        self.assertEqual(remaining, 30000)

        # Check allowance via API endpoint GET /api/user/allowance
        res = self.client.get('/api/user/allowance', headers=self.user1_headers)
        self.assertEqual(res.status_code, 200)
        data = res.get_json().get('data', {})
        self.assertTrue(data.get('allowed'))
        self.assertEqual(data.get('remaining_leads'), 30000)
        self.assertEqual(data.get('total_leads'), 30000)

        # Clamping test: Customer requests 50,000 leads but only has 30,000 remaining.
        # Collection route must clamp target_count to 30,000 and include adjustment_notice.
        res_create = self.client.post(
            '/api/collections',
            headers=self.user1_headers,
            data=json.dumps({
                "category": "Hotels & Resorts",
                "location": "Visakhapatnam",
                "target_count": 50000,
                "source": "google_places"
            })
        )
        self.assertEqual(res_create.status_code, 201)
        job_data = res_create.get_json().get('data', {})
        self.assertEqual(job_data.get('target_count'), 30000, "Must clamp target_count to remaining quota balance")
        self.assertIn("has been adjusted to", job_data.get('adjustment_notice', ''))

    # -------------------------------------------------------------------------
    # TEST 4: Unique Valid Leads Deducted & Deduplication Ignores Duplicates
    # -------------------------------------------------------------------------
    def test_04_quota_deduction_and_deduplication(self):
        """Verify only unique delivered leads consume quota; duplicates consume 0."""
        user_id = "test_dedupe_user"
        SubscriptionService.activate_subscription(
            user_id=user_id,
            plan_id="starter",
            billing_cycle="monthly"
        )

        # Deduct 5 unique leads
        result = SubscriptionService.record_lead_extraction_usage(
            user_id=user_id,
            unique_leads_extracted=5,
            collection_id="col_test_1",
            category="Furniture",
            location="Vijayawada"
        )
        self.assertTrue(result['allowed'])
        self.assertEqual(result['used_leads'], 5)
        self.assertEqual(result['remaining_leads'], 29995)

        # Failed extraction or duplicate deduction of 0 unique leads must NOT decrement quota
        result_zero = SubscriptionService.record_lead_extraction_usage(
            user_id=user_id,
            unique_leads_extracted=0,
            collection_id="col_test_failed",
            category="Furniture",
            location="Vijayawada"
        )
        self.assertEqual(result_zero['used_leads'], 5, "Duplicate/empty extractions must NOT consume quota")
        self.assertEqual(result_zero['remaining_leads'], 29995)

        # Verify audit history is logged
        history = SubscriptionService.get_user_extraction_history(user_id)
        self.assertTrue(len(history) >= 1)
        extracted_total = sum(h.get('unique_leads_extracted', 0) for h in history)
        self.assertEqual(extracted_total, 5)

    # -------------------------------------------------------------------------
    # TEST 5: Quota Exhaustion & 403 PLAN_LIMIT_REACHED
    # -------------------------------------------------------------------------
    def test_05_quota_exhaustion_blocks_extraction(self):
        """When quota is 0, backend must block extraction with 403 PLAN_LIMIT_REACHED."""
        user_id = "test_user_token_exhausted"
        # We simulate user headers for this user
        custom_headers = {
            "Authorization": "Bearer test_user_token_exhausted",
            "Content-Type": "application/json"
        }
        SubscriptionService.activate_subscription(
            user_id="test_user_token_exhausted_uid",
            plan_id="starter",
            billing_cycle="monthly"
        )

        # Exhaust all 30,000 leads
        SubscriptionService.record_lead_extraction_usage(
            user_id="test_user_token_exhausted_uid",
            unique_leads_extracted=30000,
            collection_id="col_exhaust"
        )

        allowed, rem, reason = SubscriptionService.check_user_allowance("test_user_token_exhausted_uid")
        self.assertFalse(allowed)
        self.assertEqual(rem, 0)
        self.assertEqual(reason, "PLAN_LIMIT_REACHED")

        # Now attempting to create a collection must return HTTP 403
        res = self.client.post(
            '/api/collections',
            headers={"Authorization": "Bearer test_user_token", "Content-Type": "application/json"},
            data=json.dumps({
                "category": "Gyms",
                "location": "Guntur",
                "target_count": 100
            })
        )
        # test_user has 30,000 leads from test_03, let's exhaust test_user_uid
        SubscriptionService.record_lead_extraction_usage(
            user_id="test_user_uid",
            unique_leads_extracted=30000,
            collection_id="col_exhaust_user1"
        )
        res_blocked = self.client.post(
            '/api/collections',
            headers=self.user1_headers,
            data=json.dumps({
                "category": "Gyms",
                "location": "Guntur",
                "target_count": 100
            })
        )
        self.assertEqual(res_blocked.status_code, 403)
        err = res_blocked.get_json().get('error', {})
        self.assertEqual(err.get('code'), 'PLAN_LIMIT_REACHED')
        self.assertIn("You have used all the leads included in your current plan", err.get('message', ''))

    # -------------------------------------------------------------------------
    # TEST 6: Atomic Concurrency (Thread Safety / Quota Lock)
    # -------------------------------------------------------------------------
    def test_06_atomic_concurrency_safe_deduction(self):
        """Simultaneous concurrent requests do NOT cause race conditions or over-deduction."""
        user_id = "test_concurrent_user"
        SubscriptionService.activate_subscription(
            user_id=user_id,
            plan_id="growth",  # 60,000 leads
            billing_cycle="monthly"
        )

        # Launch 20 concurrent threads each extracting 100 unique leads = 2,000 leads total
        threads_count = 20
        leads_per_thread = 100

        def worker_task(thread_id):
            return SubscriptionService.record_lead_extraction_usage(
                user_id=user_id,
                unique_leads_extracted=leads_per_thread,
                collection_id=f"concurrent_job_{thread_id}"
            )

        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [executor.submit(worker_task, i) for i in range(threads_count)]
            for f in futures:
                f.result()

        sub = SubscriptionService.get_current_subscription(user_id)
        expected_used = threads_count * leads_per_thread  # 20 * 100 = 2000
        self.assertEqual(sub['used_leads'], expected_used, "Thread-safe atomic deduction must match exact total")
        self.assertEqual(sub['remaining_leads'], 60000 - expected_used)

    # -------------------------------------------------------------------------
    # TEST 7: Admin Manual Quota Adjustment & Audit Logging
    # -------------------------------------------------------------------------
    def test_07_admin_quota_adjustment_and_audit(self):
        """Admin can adjust quota with mandatory reason; logs to admin_audit_logs."""
        user_id = "test_admin_adj_user"
        sub = SubscriptionService.activate_subscription(
            user_id=user_id,
            plan_id="starter",  # 30,000 leads
            billing_cycle="monthly"
        )
        sub_id = sub['id']

        # 1. Reject if reason is missing (400)
        res_no_reason = self.client.post(
            f'/api/admin/subscriptions/{sub_id}/adjust-quota',
            headers=self.admin_headers,
            data=json.dumps({"adjustment_delta": 5000, "reason": ""})
        )
        self.assertEqual(res_no_reason.status_code, 400)
        self.assertEqual(res_no_reason.get_json().get('error', {}).get('code'), 'VALIDATION_ERROR')

        # 2. Reject if ordinary user calls admin adjustment endpoint (403)
        res_forbidden = self.client.post(
            f'/api/admin/subscriptions/{sub_id}/adjust-quota',
            headers=self.user1_headers,
            data=json.dumps({"adjustment_delta": 5000, "reason": "Attempt by customer"})
        )
        self.assertEqual(res_forbidden.status_code, 403)

        # 3. Success: Admin increases quota by +5,000 leads
        res_success = self.client.post(
            f'/api/admin/subscriptions/{sub_id}/adjust-quota',
            headers=self.admin_headers,
            data=json.dumps({
                "adjustment_delta": 5000,
                "reason": "Courtesy bonus for enterprise promotion campaign"
            })
        )
        self.assertEqual(res_success.status_code, 200)
        adj_data = res_success.get_json().get('data', {})
        self.assertEqual(adj_data['total_lead_limit'], 35000)
        self.assertEqual(adj_data['remaining_leads'], 35000)

        # 4. Verify immutable audit log in Firestore
        db = get_firestore_db()
        found_audit = False
        if db is not None:
            try:
                for doc in db.collection('admin_audit_logs').stream():
                    d = doc.to_dict() or {}
                    if d.get('action') == 'ADJUST_LEAD_QUOTA' and d.get('subscription_id') == sub_id:
                        found_audit = True
                        self.assertEqual(d.get('adjustment_delta'), 5000)
                        self.assertEqual(d.get('reason'), "Courtesy bonus for enterprise promotion campaign")
                        break
            except Exception as e:
                print(f"Notice: audit stream: {e}")
        self.assertTrue(found_audit, "Immutable audit record must be written to admin_audit_logs")

    # -------------------------------------------------------------------------
    # TEST 8: Customer Isolation & Confidentiality
    # -------------------------------------------------------------------------
    def test_08_customer_data_isolation(self):
        """User A cannot access User B's allowance, history, or subscriptions."""
        # User 1 has subscription
        sub1 = SubscriptionService.activate_subscription(
            user_id="test_user_uid",
            plan_id="business",
            billing_cycle="monthly"
        )
        # Record usage for User 1
        SubscriptionService.record_lead_extraction_usage(
            user_id="test_user_uid",
            unique_leads_extracted=100,
            collection_id="user1_col"
        )

        # User 2 dashboard & allowance must NOT reveal User 1's numbers
        res_u2_dash = self.client.get('/api/user/dashboard', headers=self.user2_headers)
        self.assertEqual(res_u2_dash.status_code, 200)
        u2_data = res_u2_dash.get_json().get('data', {})
        # User 2 has not subscribed, should be Free Plan or separate
        self.assertNotEqual(u2_data.get('used_leads'), 100, "Customer data isolation breached!")

        # User 2 history must be empty, not contain User 1's history
        res_u2_hist = self.client.get('/api/user/extraction-history', headers=self.user2_headers)
        self.assertEqual(res_u2_hist.status_code, 200)
        u2_history = res_u2_hist.get_json().get('data', [])
        self.assertEqual(len(u2_history), 0, "Customer B was able to see Customer A's extraction history!")


if __name__ == '__main__':
    print("=" * 80)
    print("RUNNING AST EXTRACTOR SUBSCRIPTION-BASED LEAD EXTRACTION LIMIT TEST SUITE")
    print("=" * 80)
    suite = unittest.TestLoader().loadTestsFromTestCase(TestSubscriptionExtractionLimits)
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(suite)
    if not result.wasSuccessful():
        sys.exit(1)
