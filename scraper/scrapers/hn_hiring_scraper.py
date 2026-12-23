"""
Hacker News "Who is hiring?" Scraper

Fetches top-level hiring posts from the latest monthly "Ask HN: Who is hiring?"
threads via the official HN Algolia API, keeping remote engineering roles that
explicitly welcome worldwide or APAC/Asia/China candidates.
"""

import asyncio
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

import httpx

from utils.ai_classifier import AIClassifier
from utils.github_hiring import extract_work_type, is_tech_role, mentions_remote
from utils.job_details import html_to_markdown
from utils.retention import is_past_retention

_WORLDWIDE_RE = re.compile(r'\b(worldwide|anywhere|global|international)\b', re.I)
_APAC_RE = re.compile(r'\b(apac|asia[\s-]?pacific|asia|china|utc\+8|gmt\+8)\b', re.I)
_RESTRICTED_HEADER_RE = re.compile(
    r'\b(us[\s-]?only|usa[\s-]?only|u\.s\.[\s-]?only|united states only|eu[\s-]?only|europe[\s-]?only|uk[\s-]?only|canada[\s-]?only|north america only|americas only|emea only)\b',
    re.I,
)
_URL_RE = re.compile(r'https?://\S+|\([^)]*\.(?:com|io|ai|dev|co|org|net)\b[^)]*\)', re.I)
_LOCATION_SEG_RE = re.compile(
    r'remote|onsite|hybrid|full[\s-]?time|part[\s-]?time|contract|visa|worldwide|anywhere|global|apac|asia|china|utc|gmt|\$|€|£|salary|equity|http',
    re.I,
)


class HNHiringScraper:
    """Scraper for monthly 'Ask HN: Who is hiring?' threads via Algolia API"""

    SEARCH_BY_DATE_URL = "https://hn.algolia.com/api/v1/search_by_date"
    SEARCH_URL = "https://hn.algolia.com/api/v1/search"
    MAX_STORIES = 2
    MAX_AGE_DAYS = 45

    def __init__(self, db=None):
        self.ai_classifier = AIClassifier()
        self.db = db

    async def scrape(self) -> List[Dict]:
        all_jobs: List[Dict] = []
        cutoff = datetime.now(timezone.utc) - timedelta(days=self.MAX_AGE_DAYS)
        headers = {
            "User-Agent": "remotecn.com job aggregator (+https://remotecn.com)",
            "Accept": "application/json",
        }

        async with httpx.AsyncClient(headers=headers, timeout=30.0, follow_redirects=True) as client:
            try:
                resp = await client.get(
                    self.SEARCH_BY_DATE_URL,
                    params={
                        "query": '"Ask HN: Who is hiring"',
                        "tags": "story,author_whoishiring",
                        "hitsPerPage": self.MAX_STORIES,
                    },
                )
                resp.raise_for_status()
                stories = resp.json().get("hits") or []
            except Exception as e:
                print(f"  HN Who is hiring story search error: {e}")
                return []

            for story in stories:
                story_id = story.get("objectID")
                created_at = story.get("created_at") or ""
                if not story_id or not created_at:
                    continue
                try:
                    story_dt = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
                except ValueError:
                    continue
                if story_dt < cutoff:
                    continue

                try:
                    c_resp = await client.get(
                        self.SEARCH_URL,
                        params={
                            "tags": f"comment,story_{story_id}",
                            "hitsPerPage": 1000,
                        },
                    )
                    c_resp.raise_for_status()
                    comments = c_resp.json().get("hits") or []
                except Exception as e:
                    print(f"  HN story {story_id} comments error: {e}")
                    continue

                new_jobs: List[Dict] = []
                for comment in comments:
                    if str(comment.get("parent_id")) != str(story_id):
                        continue
                    job = self._parse_comment(comment)
                    if not job:
                        continue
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
                print(f"  HN ({story.get('title', story_id)}): {len(new_jobs)} new jobs")
                await asyncio.sleep(0.5)

        return all_jobs

    def _parse_header(self, first_line: str) -> Tuple[str, str]:
        """Extract (company, title) from HN's standard 'Company | Role | Location' first line."""
        parts = [p.strip() for p in re.split(r'\s*\|\s*', first_line) if p.strip()]
        if not parts:
            return 'Unknown', first_line[:255]

        company_raw = _URL_RE.sub('', parts[0]).strip(' -—:：,，*()[]')
        company = company_raw[:120] if 2 <= len(company_raw) <= 80 else 'Unknown'

        # Pick the first pipe-separated segment after company that names a role
        role_parts = []
        for seg in parts[1:]:
            cleaned = _URL_RE.sub('', seg).strip(' -—:：,，')
            if not cleaned:
                continue
            if is_tech_role(cleaned) and len(cleaned) <= 120:
                role_parts.append(cleaned)
                break
        if not role_parts:
            for seg in parts[1:]:
                cleaned = _URL_RE.sub('', seg).strip(' -—:：,，')
                if cleaned and not _LOCATION_SEG_RE.search(cleaned) and len(cleaned) <= 100:
                    role_parts.append(cleaned)
                    break

        if role_parts:
            title = role_parts[0]
        elif company != 'Unknown':
            title = "Remote Software Engineer"
        else:
            title = _URL_RE.sub('', first_line).strip() or first_line
        return company, title[:255]

    def _parse_comment(self, comment: Dict) -> Optional[Dict]:
        object_id = comment.get("objectID")
        raw_html = comment.get("comment_text") or ""
        created_at = comment.get("created_at") or ""
        if not object_id or not raw_html or not created_at:
            return None

        markdown = html_to_markdown(raw_html)
        if len(markdown) < 80:
            return None

        lines = [line.strip() for line in markdown.splitlines() if line.strip()]
        if not lines:
            return None
        first_line = lines[0]

        if not mentions_remote(markdown):
            return None
        if not is_tech_role(markdown):
            return None

        # Check location openness: must welcome worldwide/global or APAC/Asia/China
        has_worldwide = bool(_WORLDWIDE_RE.search(markdown))
        has_apac = bool(_APAC_RE.search(markdown))
        if not has_worldwide and not has_apac:
            return None

        # Skip postings whose header restricts solely to US/EU/UK/Canada unless worldwide/APAC is also in header
        if _RESTRICTED_HEADER_RE.search(first_line) and not (
            _WORLDWIDE_RE.search(first_line) or _APAC_RE.search(first_line)
        ):
            return None

        region = 'worldwide' if has_worldwide else 'CN'
        company, title = self._parse_header(first_line)
        try:
            posted = datetime.fromisoformat(created_at.replace("Z", "+00:00")).astimezone(timezone.utc)
        except ValueError:
            return None

        return {
            'source_id': f"hn-{object_id}",
            'title': title,
            'company': company[:255],
            'tags': [],
            'region_limit': region,
            'work_type': extract_work_type(first_line + "\n" + markdown[:400]),
            'source_site': 'hn',
            'original_url': f"https://news.ycombinator.com/item?id={object_id}",
            'apply_url': None,
            'description': markdown,
            'date_posted': posted.isoformat(),
        }


if __name__ == "__main__":
    async def test():
        jobs = await HNHiringScraper().scrape()
        print(f"Scraped {len(jobs)} jobs")
        for job in jobs[:5]:
            print(f"- {job['title']} @ {job['company']} [{job['region_limit']}] ({job['date_posted']})")

    asyncio.run(test())
