"""
Jobicy Scraper

Fetches recent remote engineering and data jobs open worldwide or to APAC/China
from Jobicy's public v2 JSON API (no API key required).
"""

import asyncio
import html
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

import httpx

from utils.ai_classifier import AIClassifier
from utils.job_details import html_to_markdown
from utils.retention import is_past_retention

_PARTTIME_RE = re.compile(r'part[\s-]?time|contract|freelance|intern', re.I)
_WORLDWIDE_RE = re.compile(r'anywhere|worldwide|global', re.I)


class JobicyScraper:
    """Scraper for jobicy.com using its public JSON API"""

    API_URL = "https://jobicy.com/api/v2/remote-jobs"
    GEOS = ("anywhere", "apac", "china")
    INDUSTRIES = ("dev", "engineering", "data-science")
    MAX_AGE_DAYS = 45

    def __init__(self, db=None):
        self.ai_classifier = AIClassifier()
        self.db = db

    async def scrape(self) -> List[Dict]:
        all_jobs: List[Dict] = []
        seen_ids = set()
        cutoff = datetime.now(timezone.utc) - timedelta(days=self.MAX_AGE_DAYS)

        headers = {
            "User-Agent": "remotecn.com job aggregator (+https://remotecn.com)",
            "Accept": "application/json",
        }

        async with httpx.AsyncClient(headers=headers, timeout=30.0, follow_redirects=True) as client:
            for geo in self.GEOS:
                for industry in self.INDUSTRIES:
                    try:
                        response = await client.get(
                            self.API_URL,
                            params={"count": 50, "geo": geo, "industry": industry},
                        )
                        response.raise_for_status()
                        items = response.json().get("jobs") or []
                    except Exception as e:
                        print(f"  Jobicy API error (geo={geo}, industry={industry}): {e}")
                        continue

                    batch_new: List[Dict] = []
                    for item in items:
                        job = self._parse_job(item, fallback_geo=geo, cutoff=cutoff)
                        if not job:
                            continue
                        if job['source_id'] in seen_ids:
                            continue
                        seen_ids.add(job['source_id'])
                        if is_past_retention(job['date_posted']):
                            continue
                        if self.db and self.db.job_exists(job['title'], job['original_url']):
                            continue
                        batch_new.append(job)

                    for job in batch_new:
                        job['category'] = await self.ai_classifier.classify_category(
                            job['title'], job.get('description', '')
                        )
                    all_jobs.extend(batch_new)
                    if batch_new:
                        print(f"  Jobicy ({geo}/{industry}): {len(batch_new)} new jobs")
                    await asyncio.sleep(0.5)

        return all_jobs

    def _parse_job(
        self,
        item: Dict,
        fallback_geo: str = "anywhere",
        cutoff: Optional[datetime] = None,
    ) -> Optional[Dict]:
        job_id = item.get('id')
        title = html.unescape((item.get('jobTitle') or '').strip())
        url = (item.get('url') or '').strip()
        pub_date = (item.get('pubDate') or '').strip()
        if not job_id or not title or not url or not pub_date:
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

        geo_text = (item.get('jobGeo') or fallback_geo or '').strip()
        region = 'worldwide' if _WORLDWIDE_RE.search(geo_text) else 'CN'

        raw_types = item.get('jobType') or []
        type_text = ' '.join(raw_types) if isinstance(raw_types, list) else str(raw_types)
        work_type = 'parttime' if _PARTTIME_RE.search(type_text) or _PARTTIME_RE.search(title) else 'fulltime'

        company = html.unescape((item.get('companyName') or 'Unknown').strip()) or 'Unknown'
        description = html_to_markdown(item.get('jobDescription') or '') or html.unescape(
            (item.get('jobExcerpt') or '').strip()
        )

        return {
            'source_id': f"jobicy-{job_id}",
            'title': title[:255],
            'company': company[:255],
            'tags': [],
            'region_limit': region,
            'work_type': work_type,
            'source_site': 'jobicy',
            'original_url': url,
            'apply_url': None,
            'description': description,
            'date_posted': posted.isoformat(),
        }


if __name__ == "__main__":
    async def test():
        jobs = await JobicyScraper().scrape()
        print(f"Scraped {len(jobs)} jobs")
        for job in jobs[:5]:
            print(f"- {job['title']} @ {job['company']} [{job['region_limit']}] ({job['date_posted']})")

    asyncio.run(test())
