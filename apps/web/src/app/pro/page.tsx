import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { CONTACT_EMAIL } from '@/lib/site';
import { serverMember } from '@/lib/serverMember';
import { Checkout } from './Checkout';

export const metadata = {
  title: 'RemoteCN Pro 定价方案',
  description: 'RemoteCN 免费版与 Pro 会员定价结构对比：¥9.90 / 30 天含税一次性购买，支持无限查看完整远程职位详情与 AI 中文解读。',
  alternates: { canonical: '/pro' },
};

export default async function Pro({ searchParams }: { searchParams: { checkout?: string } }) {
  const member = await serverMember();
  return (
    <div className="flex min-h-screen flex-col text-ink">
      <SiteHeader />
      <main className="flex-1 bg-gradient-to-b from-peach to-cream px-4 py-10 sm:py-14">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">RemoteCN Pro 定价方案</h1>
            <p className="text-sm leading-6 text-ink/75 sm:text-base">
              免费账号每日可用基础额度，按需购买 30 天 Pro 通行证，不设自动续费。
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="flex flex-col justify-between rounded-[22px] border border-line bg-white p-6 shadow-sm sm:p-7">
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Free · 免费账号</p>
                  <p className="mt-1">
                    <b className="text-4xl tracking-tight">¥0</b>
                    <span className="ml-1 text-sm text-muted-foreground">/ 永久免费</span>
                  </p>
                </div>
                <ul className="space-y-2.5 text-sm leading-6 text-ink/85">
                  <li>✓ 浏览全部远程开发职位列表、搜索与筛选</li>
                  <li>✓ 每日免费查看 3 个不同完整职位详情</li>
                  <li>✓ 含中文 AI 岗位解读与原帖投递链接</li>
                  <li>✓ 同日重复查看同一职位不额外扣次</li>
                  <li>✓ 免费阅读远程求职指南与行业数据洞察</li>
                </ul>
              </div>
              <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-muted-foreground">
                免费额度按北京时间每日 00:00 自动重置。
              </p>
            </section>

            <section className="flex flex-col justify-between space-y-5 rounded-[22px] border-2 border-ink bg-white p-6 shadow-sm sm:p-7">
              <div className="space-y-4">
                <div className="rounded-xl bg-cream p-4">
                  <p className="text-sm font-medium text-orange">Pro · 首发体验价（含税）</p>
                  <p className="mt-1">
                    <b className="text-4xl tracking-tight">¥9.90</b>
                    <span className="ml-1 text-sm text-muted-foreground">/ 30 天</span>
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">一次性购买 · 到期不自动续费</p>
                </div>
                <ul className="space-y-2.5 text-sm leading-6 text-ink/90">
                  <li>✓ 无限次数查看全部完整远程职位详情</li>
                  <li>✓ 无限次数查看中文 AI 岗位解读与适配度分析</li>
                  <li>✓ 解锁全部职位原帖与投递链接</li>
                  <li>✓ 提前续费将在当前到期时间上顺延 30 天</li>
                </ul>
              </div>

              <div className="space-y-3">
                <Checkout initial={member} returning={searchParams.checkout === 'return'} />
                <p className="text-xs leading-5 text-muted-foreground">
                  由 Dodo Payments 提供微信支付。付款即表示同意
                  <Link className="mx-1 underline underline-offset-2" href="/terms">
                    服务条款与退款政策
                  </Link>
                  及
                  <Link className="ml-1 underline underline-offset-2" href="/privacy">
                    隐私政策
                  </Link>
                  。
                </p>
              </div>
            </section>
          </div>

          <section className="rounded-[18px] border border-line bg-white/90 p-5 text-xs leading-6 text-muted-foreground sm:p-6">
            <h2 className="mb-2 text-sm font-semibold text-ink">Pricing &amp; Billing Summary (English)</h2>
            <p>
              <strong>Free Plan (CNY 0):</strong> Search and filter remote developer jobs, view up to 3 full job listings
              per day (reset daily at 00:00 UTC+8), and read public remote career guides and market insights.
            </p>
            <p className="mt-1.5">
              <strong>RemoteCN Pro (CNY 9.90 / 30 days, tax-inclusive):</strong> One-time payment (no recurring
              auto-renewal) unlocking unlimited full job details, AI Chinese summaries, and direct application links for 30
              days. Payments are processed by Dodo Payments via WeChat Pay. See our{' '}
              <Link className="underline underline-offset-2" href="/terms">
                Terms of Service &amp; Refund Policy
              </Link>{' '}
              and{' '}
              <Link className="underline underline-offset-2" href="/privacy">
                Privacy Policy
              </Link>
              . Support:{' '}
              <a className="underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
