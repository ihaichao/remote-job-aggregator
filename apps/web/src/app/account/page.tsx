import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowUpRight, CheckCircle2, Crown, Mail, Receipt, ShieldCheck } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { serverAccountDetails } from '@/lib/serverMember';
import { expiry, loginPath } from '@/lib/member';
import { displayCompany } from '@/lib/api';
import { WORK_TYPE_LABELS, getRegionLabel } from '@/lib/constants';
import { CONTACT_EMAIL } from '@/lib/site';
import { SignOut } from './SignOut';

export const metadata = { title: '我的账号', robots: { index: false } };

const PROVIDER_LABELS: Record<string, string> = {
  google: 'Google',
  github: 'GitHub',
  credential: '邮箱密码',
};

function formatDate(value?: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function daysLeft(until?: string | null) {
  if (!until) return 0;
  const diff = new Date(until).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

function avatarInitial(name?: string, email?: string) {
  const src = (name || email || 'U').trim();
  return src ? src[0].toUpperCase() : 'U';
}

export default async function Account() {
  const details = await serverAccountDetails();
  if (!details?.user) redirect(loginPath('/account'));

  const { user, pro, remaining, providers, orders, todayViewedJobs } = details;
  const usedToday = Math.max(0, 3 - remaining);
  const leftDays = pro ? daysLeft(user.proUntil) : 0;

  return (
    <div className="flex min-h-screen flex-col text-ink">
      <SiteHeader />
      <main className="flex-1 bg-gradient-to-b from-peach to-cream px-4 py-10 sm:py-14">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Profile header card */}
          <section className="rounded-[22px] border border-line bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-14 w-14 flex-none items-center justify-center overflow-hidden rounded-full border-2 border-ink bg-orange text-xl font-bold text-ink">
                  {user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.image}
                      alt={user.name || user.email}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{avatarInitial(user.name, user.email)}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
                      {user.name || 'RemoteCN 用户'}
                    </h1>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        pro ? 'border border-ink bg-orange text-ink' : 'bg-cream text-muted-foreground'
                      }`}
                    >
                      {pro && <Crown className="h-3 w-3" />}
                      {pro ? 'RemoteCN Pro' : '免费账号'}
                    </span>
                  </div>
                  <p className="mt-1 break-all text-sm text-muted-foreground">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link href="/" className="btn-primary px-4 py-2 text-sm">
                  浏览职位
                </Link>
                <SignOut />
              </div>
            </div>

            <div className="mt-6 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ShieldCheck className="h-4 w-4 flex-none text-ink/70" />
                <span>登录方式：</span>
                <span className="flex flex-wrap gap-1.5">
                  {(providers.length ? providers : ['credential']).map((p) => (
                    <span key={p} className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-medium text-ink">
                      {PROVIDER_LABELS[p] || p}
                    </span>
                  ))}
                </span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground sm:justify-end">
                <span>加入时间：</span>
                <span className="font-medium text-ink">{formatDate(user.createdAt)}</span>
              </div>
            </div>
          </section>

          {/* Membership & quota card */}
          <section className="rounded-[22px] border border-line bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-tight">会员权益与额度</h2>
              {pro && user.proUntil && (
                <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800">
                  剩余约 {leftDays} 天
                </span>
              )}
            </div>

            {pro ? (
              <div className="mt-4 space-y-5">
                <div className="rounded-2xl bg-cream p-5">
                  <p className="text-base font-bold text-ink">RemoteCN Pro 生效中</p>
                  {user.proUntil && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      有效期至 <strong className="font-medium text-ink">{expiry(user.proUntil)}</strong>（北京时间）· 到期不自动续费
                    </p>
                  )}
                  <ul className="mt-4 grid gap-2 text-sm text-ink/90 sm:grid-cols-2">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 flex-none text-green-700" />
                      <span>不限次数查看全部完整职位</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 flex-none text-green-700" />
                      <span>完整中文 AI 岗位解读与适配度分析</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 flex-none text-green-700" />
                      <span>解锁全部职位原帖与投递链接</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 flex-none text-green-700" />
                      <span>不限搜索、筛选与加载更多</span>
                    </li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                <div className="rounded-2xl bg-cream p-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">今日免费完整职位额度</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                        剩余 {remaining} <span className="text-sm font-normal text-muted-foreground">/ 3 次</span>
                      </p>
                    </div>
                    <Link href="/pro" className="btn-primary px-4 py-2 text-sm">
                      升级 Pro · ¥9.90
                    </Link>
                  </div>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-orange transition-all"
                      style={{ width: `${Math.min(100, (usedToday / 3) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2.5 text-xs text-muted-foreground">
                    已使用 {usedToday} 次 · 北京时间每日 00:00 重置，当天重复查看同一职位不额外扣次。
                  </p>
                </div>

                {todayViewedJobs.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-ink">今日已解锁职位（当天重看不扣次）</h3>
                    <div className="divide-y divide-line rounded-2xl border border-line">
                      {todayViewedJobs.map((job) => {
                        const company = displayCompany(job.company);
                        return (
                          <Link
                            key={job.id}
                            href={`/jobs/${job.id}`}
                            className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition hover:bg-cream/60"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-ink">{job.title}</p>
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                {[company, getRegionLabel(job.regionLimit), WORK_TYPE_LABELS[job.workType] || job.workType]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                            <ArrowUpRight className="h-4 w-4 flex-none text-muted-foreground" />
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Order history card */}
          <section className="rounded-[22px] border border-line bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
                <Receipt className="h-5 w-5 text-ink/75" />
                <span>购买记录</span>
              </h2>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-ink hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>订单帮助：{CONTACT_EMAIL}</span>
              </a>
            </div>

            {orders.length === 0 ? (
              <div className="mt-4 rounded-2xl bg-cream/60 px-5 py-6 text-center text-sm text-muted-foreground">
                暂无历史订单记录。
                {!pro && (
                  <Link href="/pro" className="ml-1.5 font-medium text-ink underline decoration-orange underline-offset-4">
                    查看 Pro 定价方案
                  </Link>
                )}
              </div>
            ) : (
              <div className="mt-4 divide-y divide-line rounded-2xl border border-line">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col gap-2 px-4 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">RemoteCN Pro · 30 天</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            order.revokedAt
                              ? 'bg-muted text-muted-foreground'
                              : 'bg-green-50 text-green-800'
                          }`}
                        >
                          {order.revokedAt ? '已退款 / 已撤销' : '已支付'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        支付时间：{order.paidAt ? expiry(order.paidAt) : '—'}
                        {order.paymentId && <span className="ml-2 font-mono">单号 {order.paymentId}</span>}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-ink">¥9.90</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
