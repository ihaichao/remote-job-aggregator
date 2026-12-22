'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { post } from '@/lib/member';
import { LIST_SNAPSHOT_KEY } from '@/lib/backNavigation';

export function SignOut() {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function logout() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const res = await post('auth/sign-out');
      if (!res.ok) throw new Error();
      try { sessionStorage.removeItem(LIST_SNAPSHOT_KEY); } catch { /* storage blocked */ }
      location.replace('/');
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={logout}
      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-medium text-ink transition hover:border-ink hover:bg-cream disabled:opacity-60"
    >
      <LogOut className="h-4 w-4 text-muted-foreground" />
      <span>{failed ? '退出失败，点击重试' : busy ? '正在退出…' : '退出登录'}</span>
    </button>
  );
}
