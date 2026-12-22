import type { Job } from './api';

export interface Member {
  user: {
    id: string;
    email: string;
    name: string;
    image?: string | null;
    proUntil: string | null;
    createdAt?: string | null;
  } | null;
  remaining: number;
  checkoutEnabled?: boolean;
  pro: boolean;
}

export interface ProOrderRecord {
  id: string;
  paymentId: string | null;
  paidAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface TodayViewedJob {
  id: number;
  title: string;
  company?: string | null;
  regionLimit: string;
  workType: string;
}

export interface AccountDetails extends Member {
  providers: string[];
  orders: ProOrderRecord[];
  todayViewedJobs: TodayViewedJob[];
}

// Only allow known internal destinations. Never pass arbitrary redirects to OAuth.
export function returnPath(next?: string) {
  if (!next || /[\\\x00-\x1f]/.test(next)) return '/';
  return /^\/(?:jobs\/\d+|category\/[a-z0-9-]+|account|pro)?(?:\?.*)?$/.test(next) ? next : '/';
}

export function loginPath(next: string) {
  return '/login?next=' + encodeURIComponent(returnPath(next));
}

export async function post(path: string, body: object = {}) {
  return fetch('/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), cache: 'no-store',
  });
}

export type Unlock = Job | 'login' | 'quota' | 'missing' | 'failed';

export async function unlockJob(id: number): Promise<Unlock> {
  try {
    const res = await post('jobs/' + id + '/unlock');
    if (res.status === 401) return 'login';
    if (res.status === 402) return 'quota';
    if (res.status === 404) return 'missing';
    if (res.ok) return await res.json();
  } catch { /* retry from the detail page */ }
  return 'failed';
}

export function expiry(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short',
  });
}
