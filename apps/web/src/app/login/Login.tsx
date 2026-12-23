'use client';

import { useState } from 'react';
import { Github } from 'lucide-react';
import { MemberShell } from '@/components/MemberShell';
import { loginPath, post } from '@/lib/member';

const titles = {
  login: '登录 RemoteCN', signup: '注册账号', forgot: '找回密码',
  reset: '设置新密码', verify: '请验证邮箱',
};
type Mode = keyof typeof titles;
const outline = 'flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-3 font-medium hover:bg-cream';
const field = 'mt-1.5 block w-full rounded-xl border border-line px-4 py-3 text-base outline-none focus:border-ink';

export function Login({ next, reset, token, failed }: {
  next: string; reset: boolean; token: string; failed: boolean;
}) {
  const [mode, setMode] = useState<Mode>(reset && token ? 'reset' : reset ? 'forgot' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed || (reset && !token) ? '链接已失效或授权失败，请重试。' : '');
  const [note, setNote] = useState('');
  const login = mode === 'login';
  const signup = mode === 'signup';

  function change(target: Mode, message = '') {
    setMode(target);
    setError('');
    setNote(message);
    setPassword('');
    if (reset) history.replaceState(null, '', loginPath(next));
  }

  async function submit(provider?: 'google' | 'github') {
    if (busy) return;
    setError('');
    setNote('');
    setBusy(true);
    try {
      const callbackURL = location.origin + next;
      const address = email.trim();
      const credentials = { email: address, password, callbackURL };
      const request = (path: string, data: object) => post('auth/' + path, data);
      const res = provider ? await request('sign-in/social', {
        provider, callbackURL, errorCallbackURL: location.origin + loginPath(next),
      }) : login ? await request('sign-in/email', credentials)
        : signup ? await request('sign-up/email', { ...credentials, name: address.split('@')[0] })
        : mode === 'forgot' ? await request('request-password-reset', { email: address, redirectTo: location.origin + '/login?mode=reset' })
        : mode === 'reset' ? await request('reset-password', { token, newPassword: password })
        : await request('send-verification-email', { email: address, callbackURL });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) return setError('操作太频繁，请稍后再试。');
      if (!res.ok) {
        if (data.code === 'EMAIL_NOT_VERIFIED') return change('verify');
        if (provider) return setError('授权登录暂不可用，请稍后重试或使用邮箱登录。');
        if (login && res.status === 401) return setError('邮箱或密码不正确。');
        if (mode === 'reset') return setError('重置链接已失效，请重新申请。');
        return setError('操作失败，请检查信息后重试，或联系 support@remotecn.com。');
      }
      if (provider) {
        if (!data.url) throw new Error();
        location.assign(data.url);
      } else if (login) location.replace(next);
      else if (signup) change('verify');
      else if (mode === 'forgot') change('login', '如果该邮箱已注册，你将收到密码重置链接。');
      else if (mode === 'reset') change('login', '密码已更新，请重新登录。');
      else setNote('验证邮件已重新发送，请检查收件箱和垃圾邮件。');
    } catch {
      setError('暂时无法连接，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  return <MemberShell title={titles[mode]}>
    {(login || signup) && <>
      <p className="text-sm leading-6 text-muted-foreground">登录后可搜索、筛选和加载更多职位，每天免费查看 1 个完整职位。</p>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <button className={outline} disabled={busy} onClick={() => submit('github')}><Github size={18} />GitHub</button>
        <button className={outline} disabled={busy} onClick={() => submit('google')}><b className="text-base text-blue-600" aria-hidden>G</b>Google</button>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground"><hr className="flex-1" />或使用邮箱<hr className="flex-1" /></div>
    </>}
    {mode === 'verify' && <p className="break-words text-sm leading-6">请查看 {email} 的收件箱，点击验证链接完成登录。如果没收到邮件，请检查垃圾邮件或重新发送；若该邮箱曾通过 GitHub / Google 登录过，请直接返回登录页使用对应方式登录。</p>}
    <form className="space-y-4 text-sm" onSubmit={e => { e.preventDefault(); submit(); }}>
      {mode !== 'verify' && mode !== 'reset' && <label className="block">邮箱
        <input className={field} type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
      </label>}
      {(login || signup || mode === 'reset') && <label className="block">{mode === 'reset' ? '新密码' : '密码'}
        <input className={field} type="password" autoComplete={login ? 'current-password' : 'new-password'}
          minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} placeholder="至少 8 位" />
      </label>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {note && <p role="status" className="text-green-800">{note}</p>}
      <button disabled={busy} className="btn-primary w-full py-3 disabled:opacity-60">{busy ? '请稍候…' : login ? '登录' : signup ? '注册账号' : mode === 'forgot' ? '发送重置链接' : mode === 'reset' ? '保存新密码' : '重新发送验证邮件'}</button>
    </form>
    <div className="flex justify-between text-sm font-medium">
      <button disabled={busy} className="hover:underline" onClick={() => change(login ? 'signup' : 'login')}>{login ? '注册账号' : '返回登录'}</button>
      {(login || mode === 'reset') && <button disabled={busy} className="hover:underline" onClick={() => change('forgot')}>忘记密码？</button>}
    </div>
    <p className="text-xs leading-5 text-muted-foreground">继续即表示同意 <a className="underline" href="/terms">服务条款</a> 和 <a className="underline" href="/privacy">隐私政策</a>。</p>
  </MemberShell>;
}
