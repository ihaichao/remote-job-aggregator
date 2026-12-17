import { headers } from 'next/headers';
import { cache } from 'react';
import type { Member } from './member';

export const requestCookie = () => headers().get('cookie') || '';

export const serverMember = cache(async (): Promise<Member> => {
  const cookie = requestCookie();
  if (!cookie) return { user: null, remaining: 0, pro: false };
  const base = process.env.INTERNAL_API_URL || 'http://localhost:4000/api';
  const res = await fetch(base + '/member', { headers: { cookie }, cache: 'no-store' });
  if (!res.ok) throw new Error('暂时无法获取账号状态');
  return res.json();
});
