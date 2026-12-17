import type { MetadataRoute } from 'next';
import { categorySlugs } from '@/lib/categories';
import { getGuides } from '@/lib/guides';
import { BASE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = ['', '/pro', '/guides', '/insights', '/about', '/contact', '/privacy', '/terms',
    ...categorySlugs.map(s => `/category/${s}`), ...getGuides().map(g => `/guides/${g.slug}`),
  ].map(path => ({ url: BASE_URL + path }));
  // Job details require authentication and must not be advertised as public pages.
  return entries;
}
