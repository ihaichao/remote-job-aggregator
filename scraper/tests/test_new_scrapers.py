import xml.etree.ElementTree as ET
from datetime import datetime, timezone

from scrapers.weworkremotely_scraper import WeWorkRemotelyScraper
from scrapers.jobicy_scraper import JobicyScraper
from scrapers.workingnomads_scraper import WorkingNomadsScraper
from scrapers.hn_hiring_scraper import HNHiringScraper


def test_wwr_parses_worldwide_and_asia_and_skips_us_only():
    scraper = WeWorkRemotelyScraper()
    now_rfc = datetime.now(timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")

    ww_item = ET.fromstring(f"""
        <item>
          <title>Acme Corp: Senior Go Engineer</title>
          <region>Anywhere in the World</region>
          <type>Full-Time</type>
          <pubDate>{now_rfc}</pubDate>
          <guid>https://weworkremotely.com/remote-jobs/acme-senior-go-engineer</guid>
          <link>https://weworkremotely.com/remote-jobs/acme-senior-go-engineer?utm_source=rss</link>
          <description>&lt;p&gt;Build distributed systems in Go.&lt;/p&gt;</description>
        </item>
    """)
    parsed = scraper._parse_item(ww_item)
    assert parsed is not None
    assert parsed["company"] == "Acme Corp"
    assert parsed["title"] == "Senior Go Engineer"
    assert parsed["region_limit"] == "worldwide"
    assert parsed["work_type"] == "fulltime"
    assert parsed["source_site"] == "weworkremotely"
    assert parsed["original_url"] == "https://weworkremotely.com/remote-jobs/acme-senior-go-engineer"
    assert "distributed systems" in parsed["description"]

    asia_item = ET.fromstring(f"""
        <item>
          <title>Beta Labs: Frontend Contract Engineer</title>
          <region>Asia Only</region>
          <type>Contract</type>
          <pubDate>{now_rfc}</pubDate>
          <guid>https://weworkremotely.com/remote-jobs/beta-frontend</guid>
          <description>&lt;p&gt;React &amp; TypeScript.&lt;/p&gt;</description>
        </item>
    """)
    asia_parsed = scraper._parse_item(asia_item)
    assert asia_parsed is not None
    assert asia_parsed["region_limit"] == "CN"
    assert asia_parsed["work_type"] == "parttime"

    us_item = ET.fromstring(f"""
        <item>
          <title>USCo: Backend Engineer</title>
          <region>USA Only</region>
          <type>Full-Time</type>
          <pubDate>{now_rfc}</pubDate>
          <guid>https://weworkremotely.com/remote-jobs/usco-backend</guid>
          <description>&lt;p&gt;US residents only.&lt;/p&gt;</description>
        </item>
    """)
    assert scraper._parse_item(us_item) is None


def test_jobicy_parses_anywhere_and_apac():
    scraper = JobicyScraper()
    now_iso = datetime.now(timezone.utc).isoformat()

    ww = scraper._parse_job({
        "id": 150994,
        "url": "https://jobicy.com/jobs/150994-go-engineer",
        "jobTitle": "Software Engineer &amp; Platform",
        "companyName": "Canonical",
        "jobType": ["Full-Time"],
        "jobGeo": "Anywhere",
        "jobDescription": "<p>Work on container images.</p>",
        "pubDate": now_iso,
    }, fallback_geo="anywhere")
    assert ww is not None
    assert ww["title"] == "Software Engineer & Platform"
    assert ww["region_limit"] == "worldwide"
    assert ww["source_id"] == "jobicy-150994"
    assert ww["source_site"] == "jobicy"

    cn = scraper._parse_job({
        "id": 150995,
        "url": "https://jobicy.com/jobs/150995-ml-intern",
        "jobTitle": "AI Engineer",
        "companyName": "CloudCo",
        "jobType": ["Contract"],
        "jobGeo": "APAC",
        "jobDescription": "<p>Build LLM agents.</p>",
        "pubDate": now_iso,
    }, fallback_geo="apac")
    assert cn is not None
    assert cn["region_limit"] == "CN"
    assert cn["work_type"] == "parttime"


def test_workingnomads_filters_category_and_region():
    scraper = WorkingNomadsScraper()
    now_iso = datetime.now(timezone.utc).isoformat()

    valid = scraper._parse_job({
        "url": "https://www.workingnomads.com/job/go/2115893/",
        "title": "Senior Data Engineer",
        "company_name": "DataCo",
        "category_name": "Development",
        "tags": "python, aws, snowflake, python",
        "location": "Europe, APAC, USA",
        "pub_date": now_iso,
        "description": "<p>Build pipelines.</p>",
    })
    assert valid is not None
    assert valid["region_limit"] == "CN"
    assert valid["tags"] == ["python", "aws", "snowflake"]
    assert valid["source_site"] == "workingnomads"

    non_dev = scraper._parse_job({
        "url": "https://www.workingnomads.com/job/go/2115894/",
        "title": "Sales Rep",
        "company_name": "SalesCo",
        "category_name": "Sales",
        "tags": "",
        "location": "Anywhere",
        "pub_date": now_iso,
        "description": "<p>Sell things.</p>",
    })
    assert non_dev is None

    us_only = scraper._parse_job({
        "url": "https://www.workingnomads.com/job/go/2115895/",
        "title": "Backend Engineer",
        "company_name": "USCo",
        "category_name": "Development",
        "tags": "go",
        "location": "USA",
        "pub_date": now_iso,
        "description": "<p>Go services.</p>",
    })
    assert us_only is None


def test_hn_hiring_parses_worldwide_and_rejects_us_only():
    scraper = HNHiringScraper()
    now_iso = datetime.now(timezone.utc).isoformat()

    ww = scraper._parse_comment({
        "objectID": "50717001",
        "created_at": now_iso,
        "comment_text": (
            "<p>AcmeAI (https://acme.ai) | Senior Full-Stack Engineer | Remote (Worldwide) | Full-time</p>"
            "<p>We build developer tools with TypeScript, Rust, and Postgres. "
            "Async-first team hiring engineers globally with competitive salary.</p>"
        ),
    })
    assert ww is not None
    assert ww["company"] == "AcmeAI"
    assert ww["title"] == "Senior Full-Stack Engineer"
    assert ww["region_limit"] == "worldwide"
    assert ww["source_site"] == "hn"
    assert ww["original_url"] == "https://news.ycombinator.com/item?id=50717001"

    us_only = scraper._parse_comment({
        "objectID": "50717002",
        "created_at": now_iso,
        "comment_text": (
            "<p>USStartup | Backend Engineer | Remote (US only)</p>"
            "<p>We serve worldwide customers using Go and Kubernetes, hiring US-based engineers.</p>"
        ),
    })
    assert us_only is None
