import type { Metadata } from 'next'
import { PageShell } from '@/components/PageShell'
import { CONTACT_EMAIL } from '@/lib/site'

export const metadata: Metadata = {
  title: '隐私政策',
  description: 'RemoteCN 隐私政策：我们收集哪些信息、如何使用 Cookie，以及登录、支付和统计服务的说明。',
  alternates: { canonical: '/privacy' },
}

export default function PrivacyPage() {
  return (
    <PageShell title="隐私政策">
      <p>最后更新：2026 年 12 月 17 日</p>
      <p>
        RemoteCN（remotecn.com，下称「本站」）重视你的隐私。本政策说明你访问本站时，哪些信息会被收集，以及这些信息如何被使用。
      </p>

      <h2>我们收集的信息</h2>
      <p>
        游客可以浏览首页首批职位。注册登录时我们会保存邮箱、昵称、登录会话及必要的认证信息。邮箱密码以哈希形式保存；使用 GitHub 或 Google 登录时，我们会接收授权的基本资料和账号标识。验证与密码重置邮件通过 Resend 发送。</p>
      <p>为计算每日免费额度，我们记录账号、日期和已解锁的职位编号，在下次消耗免费额度时清除往日记录。购买 Pro 时会向 Dodo Payments 提供邮箱以创建结账会话。本站记录订单标识、支付状态和会员有效期，不保存微信支付密码。</p>
      <p>和大多数网站一样，服务器会自动记录一些访问日志，
        例如 IP 地址、浏览器类型、访问时间和访问的页面，这些日志仅用于排查故障和防止滥用。
      </p>

      <h2>Cookie 的使用</h2>
      <p>
        Cookie 是网站保存在你浏览器里的小文件。本站使用必要的 Cookie 保持登录状态，
        Google Analytics 也会使用 Cookie 进行访问统计。
      </p>

      <h2>Google Analytics（访问统计）</h2>
      <p>
        我们使用 Google Analytics 了解网站的访问量和使用情况，例如哪些页面更受欢迎，以便改进网站。
        Google Analytics 会通过 Cookie 收集匿名的统计数据，不会让我们识别出具体的个人。
      </p>

      <h2>外部链接</h2>
      <p>
        职位详情页会链接到原始招聘页面（如 V2EX、电鸭社区等）。这些网站有各自的隐私政策，本站无法控制，建议你在访问时自行查阅。
      </p>

      <h2>如何拒绝 Cookie</h2>
      <p>你可以在浏览器设置中禁用或删除 Cookie。禁用必要 Cookie 会影响登录和职位详情浏览。</p>

      <h2>政策更新</h2>
      <p>我们可能会不定期更新本政策，更新后会修改本页顶部的日期。</p>

      <h2>联系我们</h2>
      <p>
        如果你对本政策有任何疑问，请发邮件到 <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>。
      </p>

      <h2>English Summary (Privacy Policy)</h2>
      <ul>
        <li>
          <strong>Information We Collect:</strong> When you create an account, we store your email address, display name,
          hashed password (or OAuth provider identifiers for GitHub/Google), session cookies, daily job-view quota records,
          and Pro order metadata (order ID, payment status, membership expiry). We do not store WeChat Pay credentials or
          payment card details.
        </li>
        <li>
          <strong>Third-Party Services:</strong> We use GitHub and Google for optional OAuth sign-in, Resend for
          transactional verification and password-reset emails, Dodo Payments to process Pro checkouts and refunds, and
          Google Analytics for aggregated traffic analytics.
        </li>
        <li>
          <strong>Cookies &amp; Retention:</strong> Essential cookies maintain your authenticated session. Daily free-quota
          records from previous days are automatically purged on subsequent quota usage.
        </li>
        <li>
          <strong>Your Rights &amp; Contact:</strong> You may request access to or deletion of your account data at any
          time by emailing <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </li>
      </ul>
    </PageShell>
  )
}
