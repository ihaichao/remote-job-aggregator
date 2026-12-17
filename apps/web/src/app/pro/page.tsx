import { MemberShell } from '@/components/MemberShell';
import { serverMember } from '@/lib/serverMember';
import { Checkout } from './Checkout';

export const metadata = { title: 'RemoteCN Pro', alternates: { canonical: '/pro' } };

export default async function Pro({ searchParams }: { searchParams: { checkout?: string } }) {
  const member = await serverMember();
  return <MemberShell title="RemoteCN Pro">
    <div className="rounded-xl bg-cream p-5">
      <p className="text-sm font-medium">首发价 · 含税</p>
      <p className="mt-1"><b className="text-4xl tracking-tight">¥9.90</b> / 30 天</p>
      <p className="mt-3 text-sm leading-6">不限次数查看完整职位、中文 AI 解读（如有）和原帖投递链接。</p>
    </div>
    <p className="text-sm leading-6">一次购买，不自动续费。提前续费会在原有效期上增加 30 天。免费账号每天可查看 3 个完整职位。</p>
    <Checkout initial={member} returning={searchParams.checkout === 'return'} />
    <p className="text-xs leading-5 text-muted-foreground">由 Dodo Payments 提供微信支付。订单问题请联系 <a className="underline" href="mailto:support@remotecn.com">support@remotecn.com</a>。</p>
  </MemberShell>;
}
