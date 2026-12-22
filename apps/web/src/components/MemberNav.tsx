'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Crown, LogOut, User as UserIcon } from 'lucide-react';
import { LIST_SNAPSHOT_KEY } from '@/lib/backNavigation';
import { post, type Member } from '@/lib/member';

const GUEST: Member = { user: null, remaining: 0, pro: false };

function initialLetter(name?: string, email?: string) {
  const source = (name || email || 'U').trim();
  return source ? source[0].toUpperCase() : 'U';
}

export function MemberNav() {
  const [member, setMember] = useState<Member | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const update = () => fetch('/api/member', { cache: 'no-store' })
      .then(res => res.ok ? res.json() : GUEST)
      .then((data: Member) => {
        if (active) {
          setMember(data);
          setImgFailed(false);
        }
      })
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

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const res = await post('auth/sign-out');
      if (!res.ok) throw new Error();
      try { sessionStorage.removeItem(LIST_SNAPSHOT_KEY); } catch { /* storage blocked */ }
      location.replace('/');
    } catch {
      setSigningOut(false);
    }
  }

  const user = member?.user;
  const showAvatarImg = !!user?.image && !imgFailed;

  return (
    <>
      <Link href="/pro" className="hover:text-ink/70 transition-colors">
        定价
      </Link>
      {member === undefined ? (
        <span
          aria-hidden
          className="inline-block h-9 w-[92px] rounded-[10px] bg-ink/10 select-none"
        />
      ) : user ? (
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="账号菜单"
            aria-expanded={open}
            aria-haspopup="menu"
            className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-ink bg-orange text-sm font-bold text-ink transition hover:translate-y-[0.5px] focus:outline-none focus:ring-2 focus:ring-ink/30"
          >
            {showAvatarImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.image!}
                alt={user.name || user.email}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <span>{initialLetter(user.name, user.email)}</span>
            )}
            {member.pro && (
              <span
                title="RemoteCN Pro"
                className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-ink bg-orange text-[9px] font-bold text-ink"
              >
                <Crown className="h-2.5 w-2.5" />
              </span>
            )}
          </button>

          {open && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 origin-top-right rounded-2xl border border-line bg-white p-2 text-ink shadow-lg animate-dropdown-in z-30"
            >
              <div className="border-b border-line px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-ink">{user.name || 'RemoteCN 用户'}</p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      member.pro ? 'bg-orange/20 text-ink' : 'bg-cream text-muted-foreground'
                    }`}
                  >
                    {member.pro ? 'Pro' : '免费版'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{user.email}</p>
              </div>

              <div className="py-1">
                <Link
                  role="menuitem"
                  href="/account"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink transition hover:bg-cream"
                >
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                  <span>我的账号</span>
                </Link>
                <Link
                  role="menuitem"
                  href="/pro"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink transition hover:bg-cream"
                >
                  <Crown className="h-4 w-4 text-muted-foreground" />
                  <span>{member.pro ? 'Pro 权益' : '升级 Pro'}</span>
                </Link>
              </div>

              <div className="border-t border-line pt-1">
                <button
                  role="menuitem"
                  type="button"
                  disabled={signingOut}
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-destructive transition hover:bg-destructive/5 disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{signingOut ? '正在退出…' : '退出登录'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <Link className="btn-primary px-3.5 py-1.5 text-sm" href="/login">
          登录 / 注册
        </Link>
      )}
    </>
  );
}
