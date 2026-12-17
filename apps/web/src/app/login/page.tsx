import { Login } from './Login';
import { returnPath } from '@/lib/member';

export const metadata = {
  title: '登录与注册', robots: { index: false }, referrer: 'no-referrer' as const,
};

export default function LoginPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const { token, mode, error, next } = searchParams;
  return <Login next={returnPath(typeof next === 'string' ? next : '/')}
    reset={mode === 'reset'} token={typeof token === 'string' ? token : ''} failed={!!error} />;
}
