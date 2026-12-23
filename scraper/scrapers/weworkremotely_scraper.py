"""
WeWorkRemotely RSS Scraper

Fetches recent remote engineering/DevOps jobs from WeWorkRemotely's official
category RSS feeds and keeps roles open worldwide or to Asia/APAC/China.
"""

import asyncio
import html
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Dict, List, Optional
from urllib.parse import urlsplit, urlunsplit

import httpx

from utils.ai_classifier import AIClassifier
from utils.job_details import html_to_markdown
from utils.retention import is_past_retention

_PARTTIME_RE = re.compile(r'contract|part[\s-]?time|freelance|intern', re.I)
_WORLDWIDE_RE = re.compile(r'anywhere|worldwide|global', re.I)
_ASIA_RE = re.compile(r'\b(asia|apac|china)\b', re.I)
_NON_ASIA_ONLY_RE = re.compile(
    r'\b(usa|us|u\.s\.|united states|canada|uk|u\.k\.|europe|eu|emea|latam|latin america|north america|oceania|australia)\s+only\b',
    re.I,
)


def _strip_query(url: str) -> str:
    parts = urlsplit(url.strip())
    return urlunsplit((parts.scheme, parts.netloc, parts.path, '', ''))


class WeWorkRemotelyScraper:
    """Scraper for WeWorkRemotely programming and DevOps RSS feeds"""

    FEEDS = [
        "https://weworkremotely.com/categories/remote-programming-jobs.rss",
        "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss",
        "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss",
        "https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss",
        "https://weworkremotely.com/categories/remote-devops-sysadmin-jobs.rss",
    ]
    MAX_AGE_DAYS = 30

    def __init__(self, db=None):
        self.ai_classifier = AIClassifier()
        self.db = db

    async def scrape(self) -> List[Dict]:
        all_jobs: List[Dict] = []
        seen_urls = set()
        cutoff = datetime.now(timezone.utc) - timedelta(days=self.MAX_AGE_DAYS)

        headers = {
            "User-Agent": "remotecn.com job aggregator (+https://remotecn.com)",
            "Accept": "application/rss+xml, application/xml, text/xml",
        }

        async with httpx.AsyncClient(headers=headers, timeout=30.0, follow_redirects=True) as client:
            for feed_url in self.FEEDS:
                try:
                    response = await client.get(feed_url)
                    response.raise_for_status()
                    root = ET.fromstring(response.text)
                except Exception as e:
                    print(f"  WeWorkRemotely feed error ({feed_url}): {e}")
                    continue

                feed_new: List[Dict] = []
                for item in root.findall('.//item'):
                    job = self._parse_item(item, cutoff)
                    if not job:
                        continue
                    if job['original_url'] in seen_urls:
                        continue
                    seen_urls.add(job['original_url'])
                    if is_past_retention(job['date_posted']):
                        continue
                    if self.db and self.db.job_exists(job['title'], job['original_url']):
                        continue
                    feed_new.append(job)

                for job in feed_new:
                    job['category'] = await self.ai_classifier.classify_category(
                        job['title'], job.get('description', '')
                    )
                all_jobs.extend(feed_new)
                feed_name = feed_url.rstrip('/').split('/')[-1]
                print(f"  WeWorkRemotely {feed_name}: {len(feed_new)} new jobs")
                await asyncio.sleep(0.5)

        return all_jobs

    def _parse_region(self, raw_region: str) -> Optional[str]:
        region = (raw_region or '').strip()
        if not region or _WORLDWIDE_RE.search(region):
            return 'worldwide'
        if _NON_ASIA_ONLY_RE.search(region):
            return None
        if _ASIA_RE.search(region):
            return 'CN'
        return None

    def _parse_item(self, item: ET.Element, cutoff: Optional[datetime] = None) -> Optional[Dict]:
        raw_title = html.unescape((item.findtext('title') or '').strip())
        if not raw_title:
            return None

        region = self._parse_region(item.findtext('region') or '')
        if not region:
            return None

        guid = (item.findtext('guid') or '').strip()
        link = (item.findtext('link') or '').strip()
        url = _strip_query(guid if guid.startswith('http') else link)
        if not url:
            return None

        pub_date = (item.findtext('pubDate') or '').strip()
        if not pub_date:
            return None
        try:
            posted = parsedate_to_datetime(pub_date)
            if posted.tzinfo is None:
                posted = posted.replace(tzinfo=timezone.utc)
            posted = posted.astimezone(timezone.utc)
        except Exception:
            return None

        if cutoff and posted < cutoff:
            return None

        if ':' in raw_title:
            company_part, title_part = raw_title.split(':', 1)
            company = company_part.strip() or 'Unknown'
            title = title_part.strip() or raw_title
        else:
            company = 'Unknown'
            title = raw_title

        job_type = (item.findtext('type') or '').strip()
        work_type = 'parttime' if _PARTTIME_RE.search(job_type) or _PARTTIME_RE.search(title) else 'fulltime'

        slug = url.rstrip('/').split('/')[-1]
        description = html_to_markdown(item.findtext('description') or '')

        return {
            'source_id': f"wwr-{slug}",
            'title': title[:255],
            'company': company[:255],
            'tags': [],
            'region_limit': region,
            'work_type': work_type,
            'source_site': 'weworkremotely',
            'original_url': url,
            'apply_url': None,
            'description': description,
            'date_posted': posted.isoformat(),
        }


if __name__ == "__main__":
    async def test():
        jobs = await WeWorkRemotelyScraper().scrape()
        print(f"Scraped {len(jobs)} jobs")
        for job in jobs[:5]:
            print(f"- {job['title']} @ {job['company']} [{job['region_limit']}] ({job['date_posted']})")

    asyncio.run(test())
