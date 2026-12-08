"""
==============================================================================
ANDHRA SOFT TECH — LEAD FINDER
RECORD NORMALIZER
==============================================================================
Location: worker/processors/normalizer.py
==============================================================================
"""

import re
from typing import Dict, Any


def _format_phone(raw_val: Any) -> str:
    raw_phone = str(raw_val or '').strip()
    clean_digits = re.sub(r'\D', '', raw_phone)
    if len(clean_digits) == 10:
        return f"+91 {clean_digits[:5]} {clean_digits[5:]}"
    if len(clean_digits) > 10 and clean_digits.startswith('91') and len(clean_digits) == 12:
        return f"+91 {clean_digits[2:7]} {clean_digits[7:]}"
    if len(clean_digits) >= 7:
        return raw_phone
    return ''


class RecordNormalizer:
    @staticmethod
    def normalize(record: Dict[str, Any]) -> Dict[str, Any]:
        normalized = record.copy()

        # Business Name Normalization
        raw_name = record.get('business_name')
        if not raw_name:
            d_name = record.get('displayName')
            if isinstance(d_name, dict):
                raw_name = d_name.get('text', '')
            elif d_name:
                raw_name = str(d_name)
            else:
                raw_name = record.get('name', '')
        raw_name = str(raw_name or '').strip()
        normalized['business_name'] = raw_name
        normalized['normalized_name'] = re.sub(r'[^A-Z0-9\s]', '', raw_name.upper()).strip()

        # Primary & Alternate Phone Normalization
        primary_phone = _format_phone(record.get('phone_number') or record.get('phone'))
        normalized['phone'] = primary_phone
        normalized['phone_number'] = primary_phone

        alt_phone = _format_phone(record.get('alternate_phone'))
        normalized['alternate_phone'] = alt_phone

        # Email (never fabricate)
        normalized['email'] = str(record.get('email') or '').strip()

        # Website formatting
        raw_web = str(record.get('website') or record.get('websiteUri') or '').strip()
        if raw_web and not raw_web.startswith(('http://', 'https://')):
            normalized['website'] = f"https://{raw_web}"
        else:
            normalized['website'] = raw_web

        # Address & Location fields
        full_addr = str(record.get('full_address') or record.get('address') or record.get('formattedAddress') or '').strip()
        normalized['address'] = full_addr
        normalized['full_address'] = full_addr

        normalized['city'] = str(record.get('city') or '').strip() or 'Andhra Pradesh'
        normalized['district'] = str(record.get('district') or '').strip()
        normalized['state'] = str(record.get('state') or '').strip() or 'Andhra Pradesh'
        normalized['pincode'] = str(record.get('pincode') or '').strip()
        normalized['category'] = str(record.get('category') or '').strip() or 'General'

        # Ratings, Reviews & Maps Metadata
        raw_rating = record.get('google_rating')
        if raw_rating is None or raw_rating == '':
            raw_rating = record.get('rating')
        if raw_rating is not None and raw_rating != '':
            try:
                rating_val = float(raw_rating)
            except (ValueError, TypeError):
                rating_val = 0.0
        else:
            rating_val = 0.0
        normalized['rating'] = rating_val
        normalized['google_rating'] = rating_val if rating_val else ''

        raw_reviews = record.get('total_reviews')
        if raw_reviews is None or raw_reviews == '':
            raw_reviews = record.get('review_count') or record.get('userRatingCount')
        if raw_reviews is not None and raw_reviews != '':
            try:
                reviews_val = int(raw_reviews)
            except (ValueError, TypeError):
                reviews_val = 0
        else:
            reviews_val = 0
        normalized['review_count'] = reviews_val
        normalized['total_reviews'] = reviews_val if reviews_val else ''

        maps_url = str(
            record.get('google_maps_url')
            or record.get('googleMapsUri')
            or record.get('source_url')
            or ''
        ).strip()
        normalized['google_maps_url'] = maps_url
        if not normalized.get('source_url') and maps_url:
            normalized['source_url'] = maps_url

        lat = record.get('latitude')
        lng = record.get('longitude')
        normalized['latitude'] = lat if (lat is not None and lat != '') else ''
        normalized['longitude'] = lng if (lng is not None and lng != '') else ''
        normalized['business_status'] = str(record.get('business_status') or record.get('businessStatus') or '').strip()

        img_primary = record.get('image_url') or record.get('image_1_url') or ''
        normalized['image_url'] = str(img_primary).strip() if img_primary else ''

        return normalized
