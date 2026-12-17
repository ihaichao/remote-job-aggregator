import { afterEach, expect, it, vi } from 'vitest';
import { returnPath, loginPath, unlockJob, post } from './member';
import { getServerJobs, getServerRelatedJobs } from './api';

afterEach(() => { vi.unstubAllGlobals(); });

it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '/api/auth/sign-out', '/pro\n', '/jobs/1/../../login'])('rejects unsafe login target %j', target => {
  expect(returnPath(target)).toBe('/');
});

it.each(['/jobs/42', '/account', '/pro', '/?keyword=C%2B%2B&page=2', '/category/fullstack'])('preserves %s across login', target => {
  const url = new URL(loginPath(target), 'https://remotecn.com');
  expect(url.pathname).toBe('/login');
  expect(url.searchParams.get('next')).toBe(target);
});

it.each([[401, 'login'], [402, 'quota'], [404, 'missing'], [500, 'failed']] as const)('maps unlock %i to %s without rendering a job', async (status, result) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"id":42}', { status })));
  await expect(unlockJob(42)).resolves.toBe(result);
});

it('uses uncached same-origin POST for viewing full jobs and creating checkout sessions', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{"id":42}'));
  vi.stubGlobal('fetch', fetch);
  await expect(unlockJob(42)).resolves.toEqual({ id: 42 });
  await post('billing/checkout');
  for (const url of ['/api/jobs/42/unlock', '/api/billing/checkout']) {
    expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ method: 'POST', cache: 'no-store' }));
  }
});

it('forwards request cookies only to private backend reads, without shared cache or quota usage', async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response('[]')));
  vi.stubGlobal('fetch', fetch);
  await getServerJobs({ keyword: 'react' }, 'session=a');
  await getServerRelatedJobs(42, 'session=b');
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [i, [url, config]] of fetch.mock.calls.entries()) {
    expect(url).not.toContain('/unlock');
    expect(config).toEqual({ headers: { cookie: i ? 'session=b' : 'session=a' }, cache: 'no-store' });
  }
});
