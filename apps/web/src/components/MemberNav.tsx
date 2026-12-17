'use client';

import { useEffect, useState } from 'react';
import type { Member } from '@/lib/member';

export function MemberNav() {
  const [member, setMember] = useState<Member>();
  useEffect(() => {
    const update = () => fetch('/api/member', { cache: 'no-store' })
      .then(res => res.ok ? res.json() : null).then(setMember).catch(() => setMember(undefined));
    update();
    window.addEventListener('member-update', update);
    window.addEventListener('focus', update);
    return () => {
      window.removeEventListener('member-update', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return <>
    <a href="/pro" className="font-bold hover:underline">Pro</a>
    <a className="rounded-full bg-ink px-3 py-1.5 font-medium text-white" href={member?.user ? '/account' : '/login'}>
      {member?.user ? member.pro ? '我的 Pro' : '我的账号 · 剩 ' + member.remaining + ' 次' : '登录 / 注册'}
    </a>
  </>;
}
