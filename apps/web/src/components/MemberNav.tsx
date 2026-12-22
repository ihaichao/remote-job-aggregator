'use client';

import { useEffect, useState } from 'react';
import type { Member } from '@/lib/member';

const GUEST: Member = { user: null, remaining: 0, pro: false };

export function MemberNav() {
  const [member, setMember] = useState<Member | undefined>(undefined);
  useEffect(() => {
    let active = true;
    const update = () => fetch('/api/member', { cache: 'no-store' })
      .then(res => res.ok ? res.json() : GUEST)
      .then((data: Member) => { if (active) setMember(data); })
      .catch(() => { if (active) setMember(prev => prev ?? GUEST); });
    update();
    window.addEventListener('member-update', update);
    window.addEventListener('focus', update);
    return () => {
      active = false;
      window.removeEventListener('member-update', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return <>
    <a href="/pro" className="font-bold hover:underline">Pro</a>
    {member === undefined ? (
      <span aria-hidden className="inline-block rounded-full bg-ink/10 px-3 py-1.5 font-medium text-transparent select-none">
        我的账号
      </span>
    ) : (
      <a className="rounded-full bg-ink px-3 py-1.5 font-medium text-white" href={member.user ? '/account' : '/login'}>
        {member.user ? (member.pro ? '我的 Pro' : '我的账号') : '登录 / 注册'}
      </a>
    )}
  </>;
}
