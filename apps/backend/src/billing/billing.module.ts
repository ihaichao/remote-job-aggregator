import { Controller, ForbiddenException, HttpCode, Module, Post, RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { AuthService } from '../auth/auth.service';
import { BillingService } from './billing.service';
import { billingConfig, verifyWebhook } from './dodo';

@Controller('billing')
export class BillingController {
  constructor(private readonly auth: AuthService, private readonly billing: BillingService) {}

  @Post('checkout')
  @HttpCode(200)
  async checkout(@Req() req: IncomingMessage) {
    const user = await this.auth.current(req.headers);
    if (!user) throw new UnauthorizedException();
    const config = billingConfig();
    if (req.headers.origin !== config.origin) throw new ForbiddenException();
    return this.billing.checkout(user, config);
  }

  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<IncomingMessage>) {
    const config = billingConfig();
    verifyWebhook(req.headers, req.rawBody, config.secret);
    const event = JSON.parse(req.rawBody.toString());
    await this.billing.handle(event.type, event.data?.payment_id, config);
    return { received: true };
  }
}

@Module({ controllers: [BillingController], providers: [BillingService] })
export class BillingModule {}
