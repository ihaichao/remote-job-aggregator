'use client';

import { useState } from 'react';
import { post } from '@/lib/member';
import { LIST_SNAPSHOT_KEY } from '@/lib/backNavigation';

export function SignOut() {
  const [failed, setFailed] = useState(false);
  async function logout() {
    try {
      const res = await post('auth/sign-out');
      if (!res.ok) throw new Error();
      try { sessionStorage.removeItem(LIST_SNAPSHOT_KEY); } catch { /* storage blocked */ }
      location.replace('/');
    } catch { setFailed(true); }
  }
  return <button onClick={logout}>{failed ? '退出失败，点击重试' : '退出登录'}</button>;
}
