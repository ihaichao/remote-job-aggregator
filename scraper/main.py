#!/usr/bin/env python3
"""
Remote Job Scraper - Main entry point

Usage:
  python main.py              # Run with database (requires DATABASE_URL)
  python main.py --test       # Run in test mode (no database required)
  python main.py --json       # Output results as JSON to stdout
"""

import asyncio
import argparse
import json
import os
import sys
from datetime import datetime
from dotenv import load_dotenv

from scrapers import (
    V2EXScraper, RWFAScraper, EleduckScraper,
    HimalayasScraper, RuanyfScraper, RebaseScraper,
    WeWorkRemotelyScraper, JobicyScraper, WorkingNomadsScraper, HNHiringScraper,
)

# Load .env from root directory
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '..', '.env'))

# Construct DATABASE_URL if not set (for local development)
if not os.getenv('DATABASE_URL') and os.getenv('POSTGRES_PASSWORD'):
    os.environ['DATABASE_URL'] = f"postgresql://postgres:{os.getenv('POSTGRES_PASSWORD')}@localhost:5432/remote_jobs"


async def scrape_all(db=None):
    """Run all scrapers and collect jobs"""
    scrapers = [
        ('V2EX', V2EXScraper(db=db)),
        ('RWFA', RWFAScraper(db=db)),
        ('Eleduck', EleduckScraper(db=db)),
        ('Himalayas', HimalayasScraper(db=db)),
        ('WeWorkRemotely', WeWorkRemotelyScraper(db=db)),
        ('Jobicy', JobicyScraper(db=db)),
        ('Working Nomads', WorkingNomadsScraper(db=db)),
        ('Hacker News', HNHiringScraper(db=db)),
        ('ruanyf/weekly', RuanyfScraper(db=db)),
        ('Rebase', RebaseScraper(db=db)),
    ]

    all_jobs = []

    for name, scraper in scrapers:
        print(f"Scraping {name}...", file=sys.stderr)
        try:
            jobs = await scraper.scrape()
            all_jobs.extend(jobs)
            print(f"  {name}: {len(jobs)} jobs found", file=sys.stderr)
        except Exception as e:
            print(f"  {name} failed: {e}", file=sys.stderr)

        # Delay between scrapers
        await asyncio.sleep(1)

    return all_jobs



async def main():
    parser = argparse.ArgumentParser(description='Remote Job Scraper')
    parser.add_argument('--test', action='store_true', help='Run in test mode (no database)')
    parser.add_argument('--json', action='store_true', help='Output results as JSON')
    args = parser.parse_args()

    # Production mode: DB-aware scraping (dedup before AI calls)
    if not args.test and not args.json:
        await main_production()
        return

    print(f"\n{'=' * 50}", file=sys.stderr)
    print(f"  Remote Job Scraper - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", file=sys.stderr)
    print(f"{'=' * 50}\n", file=sys.stderr)

    # Test/JSON mode: no DB needed
    jobs = await scrape_all()

    print(f"\nTotal: {len(jobs)} jobs scraped", file=sys.stderr)

    if args.json:
        # Output as JSON
        print(json.dumps(jobs, ensure_ascii=False, indent=2, default=str))
    elif args.test:
        # Test mode - just print summary
        print("\n[Test Mode] Jobs scraped successfully. Use --json to see full output.", file=sys.stderr)

        # Show sample
        print("\nSample jobs:", file=sys.stderr)
        for job in jobs[:3]:
            print(f"  - [{job['source_site']}] {job['title']} @ {job['company']}", file=sys.stderr)


async def main_production():
    """Production mode: create DB first, pass to scrapers for dedup, then insert"""
    from utils import DatabaseClient
    from utils.ai_classifier import AIClassifier

    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        print("Error: DATABASE_URL environment variable not set", file=sys.stderr)
        sys.exit(1)

    db = DatabaseClient(database_url)

    print(f"\n{'=' * 50}", file=sys.stderr)
    print(f"  Remote Job Scraper - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", file=sys.stderr)
    print(f"{'=' * 50}\n", file=sys.stderr)

    jobs = await scrape_all(db=db)
    print(f"\nTotal: {len(jobs)} new jobs scraped", file=sys.stderr)

    classifier = AIClassifier()
    inserted = 0
    for job in jobs:
        try:
            if db.job_exists(job['title'], job['original_url']):
                continue
            try:
                job['ai_analysis'] = await classifier.analyze_job(
                    job['title'], job.get('description'), job.get('company'),
                    job.get('region_limit', 'worldwide'), job.get('work_type', 'fulltime'),
                    job.get('source_site', ''))
            except Exception as exc:
                print(f"Skipping analysis: {type(exc).__name__}", file=sys.stderr)
            result = db.insert_job(job)
            if result:
                inserted += 1
        except Exception as e:
            print(f"Error inserting job: {e}", file=sys.stderr)

    await classifier.close()
    db.close()
    print(f"\nInserted {inserted} new jobs (skipped {len(jobs) - inserted} duplicates)", file=sys.stderr)


if __name__ == '__main__':
    asyncio.run(main())
