import { notFound, redirect } from 'next/navigation';
import { GuideCards } from '@/components/EditorialPage';
import { JobCard } from '@/components/JobCard';
import { guidesForCategories } from '@/lib/guides';
import { getServerRelatedJobs, type JobSummary } from '@/lib/api';
import { requestCookie } from '@/lib/serverMember';
import { loginPath } from '@/lib/member';
import { Detail } from './Detail';

export const metadata = { title: '职位详情', robots: { index: false, follow: true } };

export default async function JobPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!/^[1-9]\d*$/.test(params.id) || id > 2147483647) notFound();
  const cookie = requestCookie();
  const login = loginPath('/jobs/' + id);
  if (!cookie) redirect(login);
  const base = process.env.INTERNAL_API_URL || 'http://localhost:4000/api';
  const res = await fetch(base + '/jobs/' + id, { headers: { cookie }, cache: 'no-store' });
  if (res.status === 401) redirect(login);
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error('暂时无法加载职位');
  const summary: JobSummary = await res.json();
  const related = await getServerRelatedJobs(id, cookie);
  return <Detail key={id} id={id}>
    {related.length > 0 && <section><h2 className="section-title">同方向其他在招远程岗位</h2>
      <div className="grid gap-3 md:grid-cols-2">{related.map(item => <JobCard key={item.id} job={item} />)}</div>
    </section>}
    <GuideCards title="相关远程求职指南" guides={guidesForCategories(summary.category)} />
  </Detail>;
}
