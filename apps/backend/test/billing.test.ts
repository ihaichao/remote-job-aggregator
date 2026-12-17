import { createHmac, randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service';
import { BillingController } from '../src/billing/billing.module';
import { BillingService } from '../src/billing/billing.service';
import { billingConfig, validPurchase, verifyWebhook } from '../src/billing/dodo';

const secret = Buffer.alloc(32, 47);
const env = {
  DODO_PAYMENTS_MODE: 'test',
  DODO_PAYMENTS_TEST_PRODUCT_ID: 'pdt_test',
  DODO_PAYMENTS_TEST_API_KEY: 'test-token',
  DODO_PAYMENTS_TEST_WEBHOOK_SECRET: 'whsec_' + secret.toString('base64'),
};
const config = billingConfig(env);
const payment = {
  status: 'succeeded', payment_id: 'pay_1', checkout_session_id: 'cks_1',
  payment_method_type: 'we_chat_pay', currency: 'CNY', total_amount: 990,
  product_cart: [{ product_id: config.productId, quantity: 1 }],
};

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('Dodo checkout and webhook', () => {
  it('fails closed without configuration, a webhook key, or production isolation', () => {
    expect(() => billingConfig({})).toThrow();
    expect(() => billingConfig({ ...env, DODO_PAYMENTS_TEST_WEBHOOK_SECRET: '' })).toThrow();
    expect(() => billingConfig({ ...env, NODE_ENV: 'production' })).toThrow();
    expect(() => billingConfig({ ...env, BETTER_AUTH_URL: 'https://remotecn.com' })).toThrow();
  });

  it('rejects anonymous and cross-origin checkout without calling Dodo', async () => {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    vi.stubEnv('BETTER_AUTH_URL', config.origin);
    const checkout = vi.fn();
    const current = vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ id: 'u' });
    const controller = new BillingController({ current } as any, { checkout } as any);
    const req = { headers: { origin: 'https://elsewhere.example' } } as any;
    await expect(controller.checkout(req)).rejects.toMatchObject({ status: 401 });
    await expect(controller.checkout(req)).rejects.toMatchObject({ status: 403 });
    expect(checkout).not.toHaveBeenCalled();
  });

  it('verifies the original bytes, signed timestamp, message ID and signature version', () => {
    const raw = Buffer.from('{ "type": "payment.succeeded" }');
    const now = Math.floor(Date.now() / 1000);
    function headers(ts: number) {
      const mac = createHmac('sha256', secret).update('msg.' + ts + '.').update(raw).digest('base64');
      return { 'webhook-id': 'msg', 'webhook-timestamp': String(ts), 'webhook-signature': 'v1,bad v1,' + mac };
    }
    expect(() => verifyWebhook(headers(now), raw, config.secret)).not.toThrow();
    expect(() => verifyWebhook(headers(now), Buffer.from('{}'), secret)).toThrow();
    expect(() => verifyWebhook(headers(now - 301), raw, secret)).toThrow();
    expect(() => verifyWebhook(headers(now + 301), raw, secret)).toThrow();
    expect(() => verifyWebhook({}, raw, secret)).toThrow();
    expect(() => verifyWebhook({ ...headers(now), 'webhook-id': 'other' }, raw, secret)).toThrow();
    expect(() => verifyWebhook({ ...headers(now), 'webhook-signature': 'v2,xxx' }, raw, secret)).toThrow();
  });

  it('creates a fixed WeChat-only checkout and binds the session to the signed-in user', async () => {
    const create = vi.fn();
    const service = new BillingService({ proOrder: { create } } as unknown as PrismaService);
    const url = 'https://test.checkout.dodopayments.com/session';
    const api = vi.fn().mockResolvedValue(Response.json({ session_id: 'cks_1', checkout_url: url }));
    vi.stubGlobal('fetch', api);
    expect(await service.checkout({ id: 'u', email: 'u@example.com' }, config)).toEqual({ url });
    expect(api.mock.calls[0][0]).toBe('https://test.dodopayments.com/checkouts');
    expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({
      allowed_payment_method_types: ['we_chat_pay'], billing_currency: 'CNY',
      product_cart: payment.product_cart, return_url: 'http://localhost:3000/pro?checkout=return',
      feature_flags: { allow_currency_selection: false, allow_discount_code: false },
    });
    expect(create).toHaveBeenCalledWith({ data: { userId: 'u', sessionId: 'cks_1', productId: config.productId } });
  });

  it('rejects the wrong amount, currency, status, channel and cart', () => {
    expect(validPurchase(payment, config.productId)).toBe(true);
    for (const patch of [
      { total_amount: 989 }, { currency: 'USD' }, { status: 'processing' }, { payment_method_type: 'visa' },
      { product_cart: [] }, { product_cart: [{ product_id: config.productId, quantity: 2 }] },
      { product_cart: [{ product_id: 'other', quantity: 1 }] },
    ]) expect(validPurchase({ ...payment, ...patch }, config.productId)).toBe(false);
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('Pro orders in PostgreSQL', () => {
  it('serializes concurrent renewals, ignores replay and remembers refunds even before success', async () => {
    const db = new PrismaService({ datasourceUrl: process.env.TEST_DATABASE_URL });
    const service = new BillingService(db);
    const id = randomUUID();
    const session = (n: number) => 'cks_' + id + '_' + n;
    const pay = (n: number, type = 'payment.succeeded') => service.handle(type, 'pay_' + id + '_' + n, config);
    const expiry = async () => (await db.user.findUniqueOrThrow({ where: { id } })).proUntil?.getTime();
    vi.stubGlobal('fetch', async (url: string) => {
      const paymentId = url.split('/').pop();
      return Response.json({ ...payment, payment_id: paymentId, checkout_session_id: paymentId.replace('pay_', 'cks_') });
    });
    try {
      await db.user.create({ data: { id, name: 'Test', email: id + '@example.test',
        proOrders: { create: [1, 2, 3].map(n => ({ sessionId: session(n), productId: config.productId })) },
      } });
      const start = Date.now();
      await Promise.all([pay(1), pay(2), pay(1), pay(2), pay(4)]);
      const until = await expiry();
      const term = 30 * 86400000;
      expect(until).toBeGreaterThanOrEqual(start + 2 * term);
      expect(until).toBeLessThanOrEqual(Date.now() + 2 * term);
      await pay(3, 'refund.succeeded');
      await pay(3);
      expect(await expiry()).toBe(until);
      await Promise.all([pay(1, 'refund.succeeded'), pay(1, 'refund.succeeded'), pay(1)]);
      expect(await expiry()).toBeLessThanOrEqual(Date.now() + term);
      await pay(2, 'dispute.lost');
      expect(await expiry()).toBeUndefined();
    } finally {
      await db.proOrder.deleteMany({ where: { userId: id } });
      await db.user.deleteMany({ where: { id } });
      await db.$disconnect();
    }
  });
});
