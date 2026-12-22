import {
  BadRequestException, Controller, ForbiddenException, Get, Header, Headers, HttpCode,
  NotFoundException, Param, Post, Query, UnauthorizedException,
} from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import { AuthService } from '../auth/auth.service';
import { checkoutEnabled } from '../billing/dodo';
import { JobsService } from './jobs.service';

function positive(value: string, max = 2147483647) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > max) {
    throw new BadRequestException();
  }
  return Number(value);
}

@Controller('member')
export class MemberController {
  constructor(private auth: AuthService, private jobs: JobsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async member(@Headers() headers: IncomingHttpHeaders) {
    const user = await this.auth.current(headers);
    const pro = !!user?.proUntil && user.proUntil > new Date();
    return { user, pro, checkoutEnabled: checkoutEnabled(), remaining: user ? await this.jobs.remaining(user.id) : 0 };
  }

  @Get('details')
  @Header('Cache-Control', 'private, no-store')
  async details(@Headers() headers: IncomingHttpHeaders) {
    const user = await this.auth.current(headers);
    if (!user) throw new UnauthorizedException();
    const pro = !!user.proUntil && user.proUntil > new Date();
    const [remaining, extra] = await Promise.all([
      this.jobs.remaining(user.id),
      this.jobs.accountDetails(user.id),
    ]);
    return { user, pro, checkoutEnabled: checkoutEnabled(), remaining, ...extra };
  }
}

@Controller('jobs')
export class JobsController {
  constructor(private jobs: JobsService, private auth: AuthService) {}

  private async requireUser(headers: IncomingHttpHeaders) {
    const user = await this.auth.current(headers);
    if (!user) throw new UnauthorizedException();
    return user;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async findAll(@Headers() headers: IncomingHttpHeaders, @Query() query: Record<string, string>) {
    const { category, regionLimit, workType, keyword } = query;
    const page = positive(query.page ?? '1', 100000);
    const limit = positive(query.limit ?? '20', 100);
    const filters = [category, regionLimit, workType, keyword];
    if (filters.some(v => v != null && (typeof v !== 'string' || v.length > 255))) throw new BadRequestException();
    if (page > 1 || limit > 20 || filters.some(Boolean)) await this.requireUser(headers);
    return this.jobs.findAll({ category, regionLimit, workType, keyword, page, limit });
  }

  @Get('stats')
  stats() {
    return this.jobs.getStats();
  }

  @Get('insights')
  insights() {
    return this.jobs.getInsights();
  }

  @Get(':id/related')
  @Header('Cache-Control', 'private, no-store')
  async related(@Headers() headers: IncomingHttpHeaders, @Param('id') id: string) {
    await this.requireUser(headers);
    const jobs = await this.jobs.findRelated(positive(id));
    if (!jobs) throw new NotFoundException();
    return jobs;
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async findOne(@Headers() headers: IncomingHttpHeaders, @Param('id') id: string) {
    await this.requireUser(headers);
    const job = await this.jobs.findOne(positive(id));
    if (!job) throw new NotFoundException();
    return job;
  }

  @Post(':id/unlock')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  async unlock(@Headers() headers: IncomingHttpHeaders, @Param('id') id: string) {
    const user = await this.requireUser(headers);
    const origin = new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000').origin;
    if (headers.origin !== origin) throw new ForbiddenException();
    return this.jobs.unlock(user.id, positive(id));
  }
}
