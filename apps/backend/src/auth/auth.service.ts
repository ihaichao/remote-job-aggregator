import { Injectable } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { PrismaService } from '../prisma/prisma.service';

export async function sendAuthEmail(to: string, url: string, subject: string, customText?: string) {
  if (!process.env.RESEND_API_KEY) throw new Error('Missing RESEND_API_KEY');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'RemoteCN <support@remotecn.com>',
      to: [to],
      subject: 'RemoteCN · ' + subject,
      text: customText || ('请打开以下链接' + subject + '：\n\n' + url + '\n\n如果你没有发起此操作，请忽略这封邮件。'),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('Resend email failed:', response.status, detail.slice(0, 300));
    throw new Error('Resend email failed: ' + response.status);
  }
}

function createAuth(prisma: PrismaService) {
  const env = process.env;
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('BETTER_AUTH_SECRET requires at least 32 characters');
  const origin = new URL(env.BETTER_AUTH_URL || 'http://localhost:3000').origin;
  if (env.NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Set BETTER_AUTH_URL to the public HTTPS origin');
  }
  return betterAuth({
    appName: 'RemoteCN',
    baseURL: origin,
    secret,
    trustedOrigins: [origin],
    database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
    advanced: { disableOriginCheck: false, ipAddress: { ipAddressHeaders: ['x-real-ip'] } },
    account: { encryptOAuthTokens: true },
    disabledPaths: ['/get-access-token', '/refresh-token', '/account-info', '/link-social', '/unlink-account'],
    // Never accept a membership expiration from signup or profile updates.
    user: { additionalFields: { proUntil: { type: 'date', required: false, input: false } } },
    socialProviders: {
      ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && {
        github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET },
      }),
      ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && {
        google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
      }),
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => sendAuthEmail(user.email, url, '重置密码'),
      onExistingUserSignUp: ({ user }) => sendAuthEmail(
        user.email,
        origin + '/login',
        '该邮箱已注册',
        `你刚刚尝试使用此邮箱注册 RemoteCN 账号，但该邮箱已注册过（可能曾通过 GitHub、Google 或邮箱密码登录）。\n\n请直接前往以下页面登录：\n${origin}/login\n\n如忘记密码，可在登录页点击「忘记密码」重置。如果你没有发起此操作，请忽略这封邮件。`,
      ),
    },
    emailVerification: {
      autoSignInAfterVerification: true,
      sendOnSignUp: true,
      sendVerificationEmail: ({ user, url }) => sendAuthEmail(user.email, url, '验证邮箱'),
    },
  });
}

@Injectable()
export class AuthService {
  private readonly auth = createAuth(this.prisma);
  readonly handler = toNodeHandler(this.auth.handler);

  constructor(private readonly prisma: PrismaService) {}

  async current(headers: IncomingHttpHeaders): Promise<{
    id: string; email: string; name: string; image: string | null; proUntil: Date | null; createdAt: Date | null;
  } | null> {
    if (!headers.cookie) return null;
    // Read the current database record on every request, including after refunds.
    const session = await this.auth.api.getSession({
      headers: fromNodeHeaders({ cookie: headers.cookie }),
      query: { disableCookieCache: true, disableRefresh: true },
    });
    if (!session?.user.emailVerified) return null;
    const { id, email, name, image, proUntil, createdAt } = session.user;
    return { id, email, name, image: image ?? null, proUntil: proUntil ?? null, createdAt: createdAt ?? null };
  }
}
