import { BadGatewayException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { billingConfig, dodo, Payment, validPurchase } from './dodo';

const TERM = 30 * 86400000;
const reversals = new Set(['refund.succeeded', 'dispute.lost', 'dispute.accepted']);

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async checkout(user: { id: string; email: string }, config: ReturnType<typeof billingConfig>) {
    const { productId, origin } = config;
    const session = await dodo<{ session_id: string; checkout_url: string }>(config, '/checkouts', {
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: { email: user.email },
      billing_currency: 'CNY',
      allowed_payment_method_types: ['we_chat_pay'],
      feature_flags: { allow_currency_selection: false, allow_discount_code: false, allow_customer_editing_email: false },
      return_url: origin + '/pro?checkout=return',
    });
    if (!session.session_id || !/^https:\/\/(test\.)?checkout\.dodopayments\.com\//.test(session.checkout_url)) {
      throw new BadGatewayException();
    }
    // Only release checkout URLs once the server-side binding is durable.
    await this.prisma.proOrder.create({ data: { userId: user.id, productId, sessionId: session.session_id } });
    return { url: session.checkout_url };
  }

  async handle(type: string, paymentId: string, config: ReturnType<typeof billingConfig>) {
    if (type !== 'payment.succeeded' && !reversals.has(type)) return;
    if (typeof paymentId !== 'string' || !/^pay_[a-zA-Z0-9_-]+$/.test(paymentId)) return;

    // Fetch the canonical record even for refund-first delivery. Seersay shares
    // this merchant account, so never use customer email to attribute payments.
    const payment = await dodo<Payment>(config, '/payments/' + paymentId);
    if (payment.payment_id !== paymentId) throw new BadGatewayException();
    if (!payment.checkout_session_id) return;
    const sessionId = payment.checkout_session_id;
    const owner = await this.prisma.proOrder.findUnique({ where: { sessionId } });
    if (!owner) return;
    const revoke = reversals.has(type) || payment.refund_status === 'full';
    if (!revoke && !validPurchase(payment, owner.productId)) throw new BadGatewayException();

    await this.prisma.$transaction(async tx => {
      // Serialize deliveries across all checkouts for this account. Read the
      // order again after locking to observe concurrent success and refunds.
      const userId = owner.userId;
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const order = await tx.proOrder.findUniqueOrThrow({ where: { sessionId } });
      if (order.revokedAt || (order.paymentId && order.paymentId !== paymentId)) return;
      if (!revoke && order.paidAt) return;
      await tx.proOrder.update({
        where: { id: order.id },
        data: { paymentId, ...(revoke ? { revokedAt: new Date() } : { paidAt: new Date() }) },
      });
      // Replay remaining grants to handle refunds of older, stacked renewals.
      const grants = await tx.proOrder.findMany({
        where: { userId, paidAt: { not: null }, revokedAt: null },
        orderBy: { paidAt: 'asc' }, select: { paidAt: true },
      });
      const until = grants.reduce((end, grant) => Math.max(end, grant.paidAt.getTime()) + TERM, 0);
      await tx.user.update({ where: { id: userId }, data: { proUntil: until ? new Date(until) : null } });
    });
  }
}
