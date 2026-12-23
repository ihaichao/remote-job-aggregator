import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(new URL('../apps/backend/package.json', import.meta.url));
const { PrismaClient } = require('@prisma/client');
const origin = process.env.BETTER_AUTH_URL;
const dbURL = process.env.TEST_DATABASE_URL;
assert.match(dbURL, /^postgresql:\/\/tester@127\.0\.0\.1:\d+\/postgres$/);
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const db = new PrismaClient({ datasourceUrl: dbURL });
const credentials = { email: 'tester@example.com', password: 'test-only-password' };
const request = (path, cookie = '', data, source = origin) => fetch(origin + '/api/' + path, {
  method: data ? 'POST' : 'GET', headers: { cookie, origin: source, 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});
const unlock = (id, cookie, source) => request('jobs/' + id + '/unlock', cookie, {}, source);
function summary(job) {
  assert.ok(job.title);
  for (const key of ['description', 'aiAnalysis', 'applyUrl', 'originalUrl', 'contentHash']) {
    assert.equal(key in job, false, key);
  }
}

test('membership through Next, Nest and PostgreSQL', async t => {
  t.after(() => db.$disconnect());
  await db.job.createMany({ data: Array.from({ length: 26 }, (_, n) => ({
    title: 'Developer ' + n, company: 'Test', regionLimit: 'worldwide', workType: 'fulltime',
    tags: ['React'], category: ['frontend'], sourceSite: 'v2ex', isActive: n !== 25,
    description: 'PRIVATE_DETAIL_' + n + ' ' + 'Description '.repeat(10),
    originalUrl: 'https://example.org/job/' + n, contentHash: String(n),
  })) });
  const jobs = (await (await request('jobs')).json()).data;
  const ids = jobs.map(j => j.id);
  await t.test('guests only see first 20 summaries, even with direct requests', async () => {
    assert.equal(jobs.length, 20);
    jobs.forEach(summary);
    for (const path of ['?keyword=React', '?category=frontend', '?regionLimit=CN', '?workType=fulltime',
      '?page=2', '?limit=21', '/1', '/1/related']) {
      assert.equal((await request('jobs' + path)).status, 401, path);
    }
    assert.equal((await request('jobs?limit=-10')).status, 400);
    assert.equal((await unlock(1)).status, 401);
    assert.equal((await request('billing/checkout', '', {})).status, 401);
    assert.doesNotMatch(await (await fetch(origin)).text(), /PRIVATE_DETAIL_|example.org\/job/);
  });

  const forged = await request('auth/sign-up/email', '', {
    ...credentials, name: 'Tester', proUntil: '2099-01-01T00:00:00Z',
  });
  assert.equal(forged.status, 400);
  const signup = await request('auth/sign-up/email', '', { ...credentials, name: 'Tester' });
  assert.equal(signup.status, 200, await signup.text());
  assert.equal((await request('auth/sign-in/email', '', credentials)).status, 403);
  const where = { email: credentials.email };
  const link = new URL(readFileSync(process.env.TEST_MAIL, 'utf8'));
  assert.equal(link.origin, origin);
  assert.equal(link.pathname, '/api/auth/verify-email');
  const verified = await fetch(link, { redirect: 'manual' });
  assert.ok(verified.headers.get('set-cookie'));
  const user = await db.user.findUniqueOrThrow({ where });
  assert.equal(user.emailVerified, true);
  assert.equal(user.proUntil, null);
  const login = await request('auth/sign-in/email', '', credentials);
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const member = async () => (await request('member', cookie)).json();

  await t.test('verified session, quota-safe reads and origin check', async () => {
    assert.equal((await member()).remaining, 1);
    assert.equal((await request('jobs?page=2&keyword=React', cookie)).status, 200);
    summary(await (await request('jobs/1', cookie)).json());
    (await (await request('jobs/1/related', cookie)).json()).forEach(summary);
    assert.equal((await unlock(1, cookie, 'https://untrusted.example')).status, 403);
    assert.equal((await unlock(26, cookie)).status, 404);
    assert.equal((await unlock(999, cookie)).status, 404);
    assert.equal((await member()).remaining, 1);
    assert.equal((await request('billing/checkout', cookie, {}, 'https://untrusted.example')).status, 403);
  });

  await t.test('parallel repeats and distinct requests, midnight reset, Pro expiry', async () => {
    const first = await Promise.all(Array.from({ length: 5 }, () => unlock(ids[0], cookie)));
    assert.ok(first.every(r => r.status === 200));
    assert.equal((await member()).remaining, 0);
    assert.equal((await unlock(ids[1], cookie)).status, 402);
    assert.match((await (await unlock(ids[0], cookie)).json()).description, /PRIVATE_DETAIL/);
    await db.jobView.updateMany({ where: { userId: user.id }, data: { day: '2000-01-01' } });
    assert.equal((await member()).remaining, 1);
    const burst = await Promise.all(ids.slice(1, 10).map(id => unlock(id, cookie)));
    assert.equal(burst.filter(r => r.status === 200).length, 1);
    assert.equal(burst.filter(r => r.status === 402).length, 8);
    assert.equal((await member()).remaining, 0);
    await db.user.update({ where, data: { proUntil: new Date(Date.now() + 60000) } });
    assert.equal((await member()).pro, true);
    assert.equal((await unlock(1, cookie)).status, 200);
    await db.user.update({ where, data: { proUntil: new Date(0) } });
    assert.equal((await unlock(1, cookie)).status, 402);
    await db.jobView.updateMany({ where: { userId: user.id }, data: { day: '2000-01-01' } });
    assert.equal((await member()).remaining, 1);
    assert.equal((await request('auth/sign-out', cookie, {})).status, 200);
    assert.equal((await unlock(1, cookie)).status, 401);
  });

  await t.test('Chromium guest gates, login, job detail and paywall', async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      const button = name => page.getByRole('button', { name, exact: true });
      for (const action of ['搜索', '加载更多职位']) {
        await page.goto(origin);
        await button(action).click();
        await page.waitForURL('**/login?**');
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + '/jobs/1');
      await page.waitForURL('**/login?**');
      await page.getByLabel('邮箱', { exact: true }).fill(credentials.email);
      await page.getByLabel('密码', { exact: true }).fill(credentials.password);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await button('登录').click();
      await page.waitForURL(origin + '/jobs/1');
      await page.getByText('Developer 0', { exact: true }).first().waitFor();
      for (const id of [1, 2]) {
        const response = page.waitForResponse(r => r.url().endsWith('/jobs/' + id + '/unlock'));
        await page.goto(origin + '/jobs/' + id);
        assert.equal((await response).status(), id === 2 ? 402 : 200);
      }
      await page.locator('main a[href="/pro"]').last().waitFor();
      assert.doesNotMatch(await page.content(), /PRIVATE_DETAIL_1/);
      await page.goto(origin + '/pro');
      await button('微信支付 ¥9.90').waitFor();
      const order = await page.request.post(origin + '/api/billing/checkout', { headers: { origin }, data: {} });
      assert.equal(order.status(), 200);
      assert.equal((await order.json()).url, 'https://test.checkout.dodopayments.com/test');
      await page.goto(origin + '/pro?checkout=return');
      const status = async () => (await page.request.get(origin + '/api/member')).json();
      assert.equal((await status()).pro, false);
      const send = (type, tamper = false) => {
        const body = JSON.stringify({ type, data: { payment_id: 'pay_test' } }, null, 2);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const key = Buffer.from(process.env.DODO_PAYMENTS_TEST_WEBHOOK_SECRET.slice(6), 'base64');
        const signature = createHmac('sha256', key).update('msg.' + timestamp + '.' + body).digest('base64');
        return fetch(origin + '/api/billing/webhook', {
          method: 'POST', body: body + (tamper ? ' ' : ''),
          headers: { 'content-type': 'application/json', 'webhook-id': 'msg',
            'webhook-timestamp': timestamp, 'webhook-signature': 'v1,' + signature },
        });
      };
      assert.equal((await send('payment.succeeded', true)).status, 401);
      assert.equal((await status()).pro, false);
      assert.equal((await send('payment.succeeded')).status, 200);
      const granted = await status();
      assert.equal(granted.pro, true);
      assert.equal((await send('payment.succeeded')).status, 200);
      assert.equal((await status()).user.proUntil, granted.user.proUntil);
      await page.getByText(/Pro 有效期至/).waitFor();
      await page.getByText(/Pro 已生效/).waitFor();
      // The webhook can arrive before the browser returns from the checkout.
      await page.reload();
      await page.getByText(/Pro 已生效/).waitFor();
      assert.equal(await page.getByText(/正在同步会员状态/).count(), 0);
      await page.goto(origin + '/jobs/2');
      await page.getByRole('heading', { name: 'Developer 1', exact: true }).waitFor();
      assert.equal((await send('refund.succeeded')).status, 200);
      assert.equal((await status()).pro, false);
      await page.reload();
      await page.getByRole('heading', { name: '今日免费次数已用完' }).waitFor();
      await page.goto(origin + '/account');
      await button('退出登录').click();
      await page.waitForURL(origin + '/');
      assert.equal((await status()).user, null);
    } finally { await browser.close(); }
  });
});
