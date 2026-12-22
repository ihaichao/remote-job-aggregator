'use client';

import { useEffect, useState } from 'react';
import { expiry, loginPath, Member, post } from '@/lib/member';

export function Checkout({ initial, returning }: { initial: Member; returning: boolean }) {
  const [member, setMember] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(returning);
  const until = member.user?.proUntil;

  // A checkout redirect isn't proof of payment. Only display server-confirmed access.
  useEffect(() => {
    if (!returning || !initial.user) return;
    let count = 0;
    let stopped = false;
    const timer = setInterval(async () => {
      if (++count >= 10) { clearInterval(timer); setWaiting(false); }
      try {
        const res = await fetch('/api/member', { cache: 'no-store' });
        if (!res.ok || stopped) return;
        const updated: Member = await res.json();
        setMember(updated);
        if (updated.pro && updated.user?.proUntil !== initial.user?.proUntil) {
          clearInterval(timer);
          setWaiting(false);
          window.dispatchEvent(new Event('member-update'));
        }
      } catch { /* retry on next tick */ }
    }, 2000);
    return () => { stopped = true; clearInterval(timer); };
  }, [returning, initial]);

  async function buy() {
    setBusy(true);
    setError('');
    try {
      const res = await post('billing/checkout');
      if (res.status === 401) return location.assign(loginPath('/pro'));
      if (res.status === 503) {
        setBusy(false);
        return setError('微信支付暂未开放，请稍后再试。');
      }
      if (!res.ok) throw new Error();
      const { url } = await res.json();
      location.assign(url);
    } catch {
      setBusy(false);
      setError('暂时无法发起支付，请稍后再试。');
    }
  }

  if (!member.user) {
    return (
      <a className="btn-primary w-full py-3" href={loginPath(returning ? '/pro?checkout=return' : '/pro')}>
        登录后开通 Pro
      </a>
    );
  }

  if (returning) {
    return (
      <>
        {member.pro && until && (
          <p className="text-sm font-medium text-green-800">Pro 有效期至 {expiry(until)}（北京时间）</p>
        )}
        <div role="status" className="space-y-4 text-sm">
          <p>
            {member.pro
              ? 'Pro 已生效。如刚刚续费，请核对上方到期时间。'
              : waiting
                ? '正在同步会员状态，请勿重复付款。'
                : '如已付款但有效期未更新，请稍后刷新或联系客服，请勿重复付款。'}
          </p>
          <a href={member.pro ? '/' : '/account'} className="btn-primary w-full py-3">
            {member.pro ? '浏览职位' : '查看账号状态'}
          </a>
        </div>
      </>
    );
  }

  if (member.pro) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-green-200 bg-green-50/70 px-4 py-3 text-sm text-green-900">
          <p className="font-semibold">✓ 已开通 RemoteCN Pro</p>
          {until && <p className="mt-1 text-xs text-green-800">有效期至 {expiry(until)}（北京时间）</p>}
        </div>
        <a href="/" className="btn-primary w-full py-3">
          浏览全部职位
        </a>
        <a
          href="/account"
          className="block w-full rounded-[10px] border border-line py-2.5 text-center text-sm font-medium text-ink transition hover:bg-cream"
        >
          查看我的账号
        </a>
      </div>
    );
  }

  return (
    <>
      {!member.checkoutEnabled ? (
        <p role="status" className="text-sm text-muted-foreground">
          微信支付暂未开放，仍可使用每日免费额度。
        </p>
      ) : (
        <button disabled={busy} className="btn-primary w-full py-3 disabled:opacity-60" onClick={buy}>
          {busy ? '正在前往收银台…' : '微信支付 ¥9.90'}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
