import { redirect } from 'next/navigation';
import { MemberShell } from '@/components/MemberShell';
import { serverMember } from '@/lib/serverMember';
import { expiry, loginPath } from '@/lib/member';
import { SignOut } from './SignOut';

export const metadata = { title: '我的账号', robots: { index: false } };

export default async function Account() {
  const { user, pro, remaining } = await serverMember();
  if (!user) redirect(loginPath('/account'));
  return <MemberShell title="我的账号">
    <p className="break-all">{user.email}</p>
    <div className="space-y-2 rounded-xl bg-cream p-5">
      <h2 className="text-xl font-bold">{pro ? 'RemoteCN Pro' : '免费账号'}</h2>
      <p>{pro ? '不限次数查看完整职位' : '今日剩余 ' + remaining + ' / 3 个完整职位'}</p>
      <p className="text-sm text-muted-foreground">{pro && user.proUntil ? expiry(user.proUntil) + ' 到期（北京时间）' : '北京时间零点重置，当天重复查看同一职位不扣次数。'}</p>
    </div>
    <a className="btn-primary w-full py-3" href="/pro">{pro ? '续费 Pro' : '开通 Pro'} · ¥9.90 / 30 天</a>
    <div className="flex justify-between text-sm"><a className="text-link" href="/">浏览职位</a><SignOut /></div>
  </MemberShell>;
}
