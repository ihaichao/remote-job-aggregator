import { BadGatewayException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

export function billingConfig(env = process.env) {
  const mode = env.DODO_PAYMENTS_MODE;
  const origin = new URL(env.BETTER_AUTH_URL || 'http://localhost:3000').origin;
  const key = 'DODO_PAYMENTS_' + mode?.toUpperCase();
  const apiKey = env[key + '_API_KEY'];
  const productId = env[key + '_PRODUCT_ID'];
  const secret = Buffer.from((env[key + '_WEBHOOK_SECRET'] || '').replace(/^whsec_/, ''), 'base64');
  if (!apiKey || !productId || secret.length < 16 ||
    (mode !== 'test' && mode !== 'live') ||
    (mode === 'test' && (env.NODE_ENV === 'production' || new URL(origin).hostname.endsWith('remotecn.com'))) ||
    (mode === 'live' && origin !== 'https://remotecn.com')) {
    throw new ServiceUnavailableException('支付暂未开放');
  }
  return { origin, mode, apiKey, productId, secret };
}

export function checkoutEnabled() {
  try {
    billingConfig();
    return true;
  } catch {
    return false;
  }
}

type Config = ReturnType<typeof billingConfig>;

export async function dodo<T>(config: Config, path: string, body?: object): Promise<T> {
  try {
    const response = await fetch('https://' + config.mode + '.dodopayments.com' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (response.ok) return await response.json() as T;
  } catch {
    // Don't expose upstream responses or API credentials.
  }
  throw new BadGatewayException('支付服务暂不可用');
}

// Standard Webhooks signs the original bytes, not re-serialized JSON.
export function verifyWebhook(headers: IncomingHttpHeaders, raw: Buffer, secret: Buffer) {
  const id = headers['webhook-id'];
  const time = headers['webhook-timestamp'];
  const signatures = headers['webhook-signature'];
  if (!raw || typeof id !== 'string' || !id || typeof time !== 'string' || !/^\d+$/.test(time) ||
      Math.abs(Math.floor(Date.now() / 1000) - Number(time)) > 300 || typeof signatures !== 'string') {
    throw new UnauthorizedException();
  }
  const expected = createHmac('sha256', secret).update(id + '.' + time + '.').update(raw).digest();
  const valid = signatures.split(' ').some(sig => {
    if (!sig.startsWith('v1,')) return false;
    const bytes = Buffer.from(sig.slice(3), 'base64');
    return expected.length === bytes.length && timingSafeEqual(expected, bytes);
  });
  if (!valid) throw new UnauthorizedException();
}

export interface Payment {
  payment_id: string;
  checkout_session_id?: string;
  currency: string;
  total_amount: number;
  product_cart?: { product_id: string; quantity: number }[];
  status: string;
  payment_method_type?: string;
  refund_status?: 'full' | 'partial' | null;
}

export function validPurchase(payment: Payment, productId: string) {
  const cart = payment.product_cart;
  return payment.status === 'succeeded' && payment.currency === 'CNY' && payment.total_amount === 990 &&
    (!payment.payment_method_type || payment.payment_method_type.replace(/_/g, '') === 'wechatpay') &&
    Array.isArray(cart) && cart.length === 1 && cart[0]?.product_id === productId && cart[0].quantity === 1;
}
