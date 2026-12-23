import { HttpException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JobStats } from './job-stats';

// Keep list, related and metadata queries on the same public field allowlist.
const summary = {
  id: true, title: true, company: true, category: true, tags: true, regionLimit: true,
  workType: true, sourceSite: true, datePosted: true, isActive: true, createdAt: true, updatedAt: true,
} satisfies Prisma.JobSelect;

export const DAILY_LIMIT = 1;
const dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
export const quotaDay = (now = new Date()) => dayFormatter.format(now);
const STATS_TTL_MS = 5 * 60 * 1000;
const STATS_REGIONS = ['worldwide', 'CN'];
const STATS_WORK_TYPES = ['fulltime', 'parttime'];

@Injectable()
export class JobsService {
  private statsCache: { value: JobStats; expiresAt: number } | null = null;
  private insightsCache: { value: any; expiresAt: number } | null = null;

  constructor(private prisma: PrismaService) {}

  async findAll(filters: {
    category?: string;
    regionLimit?: string;
    workType?: string;
    keyword?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page || 1;
    const limit = Math.min(filters.limit || 20, 100); // Max 100 per page
    const skip = (page - 1) * limit;

    const where: any = { isActive: true };

    if (filters.category) where.category = { has: filters.category };
    if (filters.regionLimit) where.regionLimit = filters.regionLimit;
    if (filters.workType) where.workType = filters.workType;
    const keyword = filters.keyword?.trim();
    if (keyword) {
      // Match the title, tags, or aiAnalysis.techStack ignoring case
      const tagMatches = await this.prisma.$queryRaw<{ id: number }[]>(Prisma.sql`
        SELECT id FROM jobs
        WHERE is_active AND (
          EXISTS (SELECT 1 FROM unnest(tags) t WHERE lower(t) = lower(${keyword}))
          OR (
            jsonb_typeof(ai_analysis->'techStack') = 'array'
            AND EXISTS (
              SELECT 1 FROM jsonb_array_elements_text(ai_analysis->'techStack') t
              WHERE lower(trim(t)) = lower(${keyword})
            )
          )
        )
      `);
      where.OR = [
        { title: { contains: keyword, mode: 'insensitive' } },
        { id: { in: tagMatches.map((row) => row.id) } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.job.findMany({
        where,
        orderBy: [{ datePosted: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
        select: summary,
      }),
      this.prisma.job.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    return this.prisma.job.findUnique({ where: { id, isActive: true }, select: summary });
  }

  async remaining(userId: string) {
    const used = await this.prisma.jobView.count({ where: { userId, day: quotaDay() } });
    return Math.max(0, DAILY_LIMIT - used);
  }

  async unlock(userId: string, jobId: number) {
    return this.prisma.$transaction(async tx => {
      // Serialize requests for one account across processes, including concurrent renewals.
      const [user] = await tx.$queryRaw<{ proUntil: Date | null }[]>`
        SELECT "proUntil" FROM users WHERE id = ${userId} FOR UPDATE
      `;
      if (!user) throw new UnauthorizedException();
      const job = await tx.job.findUnique({
        where: { id: jobId, isActive: true },
        select: { ...summary, description: true, originalUrl: true, applyUrl: true, aiAnalysis: true, aiAnalyzedAt: true },
      });
      if (!job) throw new NotFoundException();
      if (user.proUntil && user.proUntil > new Date()) return job;

      const day = quotaDay();
      const views = await tx.jobView.findMany({ where: { userId, day }, select: { jobId: true } });
      if (views.some(view => view.jobId === jobId)) return job;
      if (views.length >= DAILY_LIMIT) throw new HttpException('Daily limit reached', 402);
      await tx.jobView.create({ data: { userId, day, jobId } });
      // No persistent browsing history is required beyond the current day.
      await tx.jobView.deleteMany({ where: { userId, day: { lt: day } } });
      return job;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async accountDetails(userId: string) {
    const [accounts, orders, views] = await Promise.all([
      this.prisma.account.findMany({ where: { userId }, select: { providerId: true } }),
      this.prisma.proOrder.findMany({
        where: { userId, paidAt: { not: null } },
        orderBy: { paidAt: 'desc' },
        take: 10,
        select: { id: true, paymentId: true, paidAt: true, revokedAt: true, createdAt: true },
      }),
      this.prisma.jobView.findMany({
        where: { userId, day: quotaDay() },
        select: { jobId: true },
      }),
    ]);
    const jobIds = views.map((v) => v.jobId);
    const todayViewedJobs = jobIds.length
      ? await this.prisma.job.findMany({
          where: { id: { in: jobIds }, isActive: true },
          select: { id: true, title: true, company: true, regionLimit: true, workType: true },
        })
      : [];
    const providers = Array.from(new Set(accounts.map((a) => a.providerId)));
    return { providers, orders, todayViewedJobs };
  }

  async findRelated(id: number) {
    const job = await this.prisma.job.findUnique({ where: { id, isActive: true }, select: { category: true } });
    if (!job) return null;
    return this.prisma.job.findMany({
      where: { isActive: true, id: { not: id }, category: { hasSome: job.category } },
      orderBy: [{ aiAnalyzedAt: { sort: 'desc', nulls: 'last' } }, { datePosted: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
      take: 5,
      select: summary,
    });
  }

  async getInsights() {
    if (this.insightsCache && this.insightsCache.expiresAt > Date.now()) return this.insightsCache.value;

    const [stats, sources, analyzedCount, tags, recentTrend] = await Promise.all([
      this.getStats(),
      this.prisma.job.groupBy({ by: ['sourceSite'], where: { isActive: true }, _count: true }),
      this.prisma.job.count({ where: { isActive: true, aiAnalysis: { not: Prisma.AnyNull } } }),
      this.prisma.$queryRaw<{ tag: string; count: number }[]>(Prisma.sql`
        WITH all_tags AS (
          SELECT id, trim(tag) AS tag
          FROM jobs CROSS JOIN unnest(tags) AS tag
          WHERE is_active AND trim(tag) <> ''
          UNION
          SELECT id, trim(tag) AS tag
          FROM jobs CROSS JOIN LATERAL jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(ai_analysis->'techStack') = 'array' THEN ai_analysis->'techStack' ELSE '[]'::jsonb END
          ) AS tag
          WHERE is_active AND trim(tag) <> ''
        )
        SELECT min(tag) AS tag, count(DISTINCT id)::int AS count
        FROM all_tags
        GROUP BY lower(tag)
        ORDER BY count DESC, min(tag)
        LIMIT 20
      `),
      this.prisma.$queryRaw<{ label: string; count: number }[]>(Prisma.sql`
        WITH weeks AS (SELECT generate_series(date_trunc('week', current_date) - interval '7 weeks',
          date_trunc('week', current_date), interval '1 week') AS start)
        SELECT to_char(start, 'YYYY-MM-DD') AS label, count(j.id)::int AS count
        FROM weeks LEFT JOIN jobs j ON j.is_active AND coalesce(j.date_posted, j.date_scraped) >= start
          AND coalesce(j.date_posted, j.date_scraped) < start + interval '1 week'
        GROUP BY start ORDER BY start
      `),
    ]);
    const value = {
      ...stats,
      sources: Object.fromEntries(sources.map((row) => [row.sourceSite, row._count])),
      analyzedCount,
      topTags: tags,
      recentTrend,
    };
    this.insightsCache = { value, expiresAt: Date.now() + STATS_TTL_MS };
    return value;
  }

  async getStats(): Promise<JobStats> {
    if (this.statsCache && this.statsCache.expiresAt > Date.now()) return this.statsCache.value;

    const where = { isActive: true };
    const [total, categoryRows, regionRows, workTypeRows, latest] = await Promise.all([
      this.prisma.job.count({ where }),
      this.prisma.$queryRaw<{ category: string; count: bigint }[]>(Prisma.sql`
        SELECT c AS category, count(*) AS count FROM jobs, unnest(category) c
        WHERE is_active GROUP BY c
      `),
      this.prisma.job.groupBy({ by: ['regionLimit'], where, _count: { _all: true } }),
      this.prisma.job.groupBy({ by: ['workType'], where, _count: { _all: true } }),
      this.prisma.job.aggregate({ where, _max: { updatedAt: true } }),
    ]);

    const categories: Record<string, number> = {};
    for (const row of categoryRows) {
      if (row.category !== 'other') categories[row.category] = Number(row.count);
    }
    const pick = (rows: any[], key: string, allowed: string[]) =>
      Object.fromEntries(rows.filter((r) => allowed.includes(r[key])).map((r) => [r[key], r._count._all]));

    const value: JobStats = {
      total,
      categories,
      regions: pick(regionRows, 'regionLimit', STATS_REGIONS),
      workTypes: pick(workTypeRows, 'workType', STATS_WORK_TYPES),
      lastSyncedAt: latest._max.updatedAt ? latest._max.updatedAt.toISOString() : null,
    };
    this.statsCache = { value, expiresAt: Date.now() + STATS_TTL_MS };
    return value;
  }
}
