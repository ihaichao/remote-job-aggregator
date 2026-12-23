"""
Working Nomads Scraper

Fetches recent remote development, DevOps, and data jobs open worldwide or to
APAC/Asia/China from Working Nomads' public exposed_jobs JSON endpoint.
"""

import hashlib
import html
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

import httpx

from utils.ai_classifier import AIClassifier
from utils.job_details import html_to_markdown
from utils.retention import is_past_retention

_WORLDWIDE_RE = re.compile(r'\b(anywhere|worldwide|global)\b', re.I)
_APAC_RE = re.compile(r'\b(apac|asia[\s-]?pacific|china|east asia)\b', re.I)
_PARTTIME_RE = re.compile(r'part[\s-]?time|contract|freelance|intern', re.I)


class WorkingNomadsScraper:
    """Scraper for workingnomads.com public jobs JSON API"""

    API_URL = "https://www.workingnomads.com/api/exposed_jobs/"
    DEV_CATEGORIES = {'development', 'system administration', 'data'}
    MAX_AGE_DAYS = 45

    def __init__(self, db=None):
        self.ai_classifier = AIClassifier()
        self.db = db

    async def scrape(self) -> List[Dict]:
        all_jobs: List[Dict] = []
        seen_urls = set()
        cutoff = datetime.now(timezone.utc) - timedelta(days=self.MAX_AGE_DAYS)

        headers = {
            "User-Agent": "remotecn.com job aggregator (+https://remotecn.com)",
            "Accept": "application/json",
        }

        async with httpx.AsyncClient(headers=headers, timeout=30.0, follow_redirects=True) as client:
            try:
                response = await client.get(self.API_URL)
                response.raise_for_status()
                items = response.json()
            except Exception as e:
                print(f"  Working Nomads API error: {e}")
                return []

        if not isinstance(items, list):
            return []

        new_jobs: List[Dict] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            job = self._parse_job(item, cutoff=cutoff)
            if not job:
                continue
            if job['original_url'] in seen_urls:
                continue
            seen_urls.add(job['original_url'])
            if is_past_retention(job['date_posted']):
                continue
            if self.db and self.db.job_exists(job['title'], job['original_url']):
                continue
            new_jobs.append(job)

        for job in new_jobs:
            job['category'] = await self.ai_classifier.classify_category(
                job['title'], job.get('description', '')
            )
        all_jobs.extend(new_jobs)
        print(f"  Working Nomads: {len(new_jobs)} new jobs")
        return all_jobs

    def _is_dev_category(self, category_name: str) -> bool:
        cat = (category_name or '').strip().lower()
        return cat in self.DEV_CATEGORIES or any(k in cat for k in ('dev', 'engineer', 'data', 'sysadmin'))

    def _parse_region(self, raw_location: str) -> Optional[str]:
        loc = (raw_location or '').strip()
        if not loc or _WORLDWIDE_RE.search(loc):
            return 'worldwide'
        if _APAC_RE.search(loc):
            return 'CN'
        # Plain "Asia" counts unless it's exclusively "Western Asia (Middle East)"
        if re.search(r'\basia\b', loc, re.I) and not re.search(r'western asia', loc, re.I):
            return 'CN'
        return None

    def _parse_job(self, item: Dict, cutoff: Optional[datetime] = None) -> Optional[Dict]:
        if not self._is_dev_category(item.get('category_name') or ''):
            return None

        region = self._parse_region(item.get('location') or '')
        if not region:
            return None

        title = html.unescape((item.get('title') or '').strip())
        url = (item.get('url') or '').strip()
        pub_date = (item.get('pub_date') or '').strip()
        if not title or not url or not pub_date:
            return None

        try:
            posted = datetime.fromisoformat(pub_date.replace('Z', '+00:00'))
            if posted.tzinfo is None:
                posted = posted.replace(tzinfo=timezone.utc)
            posted = posted.astimezone(timezone.utc)
        except ValueError:
            return None

        if cutoff and posted < cutoff:
            return None

        raw_tags = item.get('tags') or ''
        tags = list(dict.fromkeys(
            t.strip()[:40] for t in raw_tags.split(',') if t.strip()
        ))[:8]

        slug = url.rstrip('/').split('/')[-1]
        if not slug or len(slug) > 64:
            slug = hashlib.md5(url.encode('utf-8')).hexdigest()[:12]

        company = html.unescape((item.get('company_name') or 'Unknown').strip()) or 'Unknown'
        work_type = 'parttime' if _PARTTIME_RE.search(title) else 'fulltime'

        return {
            'source_id': f"workingnomads-{slug}",
            'title': title[:255],
            'company': company[:255],
            'tags': tags,
            'region_limit': region,
            'work_type': work_type,
            'source_site': 'workingnomads',
            'original_url': url,
            'apply_url': None,
            'description': html_to_markdown(item.get('description') or ''),
            'date_posted': posted.isoformat(),
        }


if __name__ == "__main__":
    import asyncio

    async def test():
        jobs = await WorkingNomadsScraper().scrape()
        print(f"Scraped {len(jobs)} jobs")
        for job in jobs[:5]:
            print(f"- {job['title']} @ {job['company']} [{job['region_limit']}] ({job['date_posted']})")

    asyncio.run(test())
