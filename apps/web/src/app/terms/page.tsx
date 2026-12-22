import type { Metadata } from 'next'
import Link from 'next/link'
import { PageShell } from '@/components/PageShell'
import { CONTACT_EMAIL } from '@/lib/site'

export const metadata: Metadata = {
  title: '服务条款与退款政策',
  description: 'RemoteCN 服务条款、免责声明与退款政策：说明平台性质、Pro 会员定价计费、退款规则及知识产权下架流程。',
  alternates: { canonical: '/terms' },
}

export default function TermsPage() {
  return (
    <PageShell title="服务条款与免责声明">
      <p>最后更新：2026 年 12 月 22 日</p>
      <p>
        欢迎访问 RemoteCN（remotecn.com，下称「本站」）。访问或使用本站提供的职位检索、中文解读、数据洞察与原创远程求职指南等内容，即表示你同意遵守以下条款。
      </p>

      <h2>一、服务性质与定价说明</h2>
      <p>
        本站是一个面向中国开发者的远程工作信息聚合与内容参考平台。本站并非招聘机构、猎头或用人单位，不直接参与任何招聘、面试、签约或薪酬结算环节。购买会员仅解锁信息浏览权限，不保证录用或职位持续有效。
      </p>
      <h3>免费额度与 Pro 会员</h3>
      <p>
        游客可浏览首页前 20 条职位摘要以及公开的远程求职指南和数据洞察。注册登录后，免费账号每天可免费查看 3 个不同职位的完整详情，同一天重复查看不扣次数，额度按北京时间零点重置。
      </p>
      <p>
        Pro 会员首发含税价为人民币 9.90 元（CNY 9.90），支付确认后开通 30 天，有效期内可不限次数查看全部职位详情、AI 中文解读与原帖投递链接。提前续费从原到期时间顺延 30 天，不设自动扣款。完整方案见
        <Link href="/pro">定价页面</Link>。微信支付订单由 Dodo Payments 作为收款与合规处理方（Merchant of Record）提供支持。
      </p>
      <h3>退款政策（Refund Policy）</h3>
      <ul>
        <li>
          如发生重复扣款、支付成功但会员权益未正常到账，或因本站技术故障导致无法正常使用 Pro 权益，请将注册邮箱与订单号发送至{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>，我们将在 3 个工作日内核实并通过 Dodo Payments 原路全额退款。
        </li>
        <li>
          若购买后 7 日内对服务不满意且未大量消耗权益，也可发邮件联系我们说明情况申请退款。退款处理完成后，该笔订单对应的 30 天 Pro 会员权益将自动撤销，账号恢复免费额度。
        </li>
      </ul>

      <h2>二、职位信息与免责声明</h2>
      <ul>
        <li>
          本站展示的职位信息来自公开开发者社区与海外远程招聘平台，并结合自动化工具提炼中文摘要、技术栈与适配度参考。受抓取时间差与原帖变动影响，信息可能存在延迟、招满下线或细节出入，投递前请务必以原始招聘页面为准。
        </li>
        <li>
          本站无法对第三方招聘方的公司资质、薪资承诺、合同条款或发薪合规性作出担保。求职过程中请自行核实雇主身份，警惕任何要求预先付费、索要敏感证件照片或运行不明来源面试代码的异常行为。
        </li>
        <li>
          本站原创远程求职指南中的税务、社保、合同与求职建议仅供一般性信息参考，不构成正式法律、税务或财务意见。
        </li>
      </ul>

      <h2>三、知识产权与内容下架</h2>
      <ul>
        <li>
          各聚合职位的原始招聘文本、商标及公司名称的知识产权均归原发布方或对应权利人所有。本站仅展示整理后的中文解读、结构化标签与简短来源预览，并附原始页面链接。
        </li>
        <li>
          如果你是职位发布方、雇主或权利人，认为本站收录的某条内容存在信息错误、侵犯合法权益或不希望继续在本站展示，请发送邮件至{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> 并附上对应页面链接与简要说明，我们会在核实后尽快更正或删除下架。
        </li>
        <li>
          本站原创撰写的远程求职指南、页面设计及整理分析文案版权归 RemoteCN 所有，未经许可不得批量抓取或冒名转载。
        </li>
      </ul>

      <h2>四、第三方链接与隐私</h2>
      <p>
        本站包含指向外部招聘网站及参考资源的链接，这些外部站点由第三方独立运营，本站不对其内容、安全性或隐私实践承担责任。本站通过会员服务支持运营，具体 Cookie 与数据处理方式请参阅
        <Link href="/privacy">隐私政策</Link>。
      </p>

      <h2>五、条款更新与联系方式</h2>
      <p>
        我们可能会随网站功能调整而更新本条款，更新后会在页面顶部标明最新日期。如有任何疑问、纠错或下架申请，请通过
        <Link href="/contact">联系我们</Link>页面或直接发邮件至{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> 与我们取得联系。
      </p>

      <h2>English Summary (Terms of Service &amp; Refund Policy)</h2>
      <ul>
        <li>
          <strong>Service:</strong> RemoteCN (remotecn.com) is a remote developer job aggregator and career guide platform.
          We are not an employer or recruiting agency and do not guarantee hiring outcomes.
        </li>
        <li>
          <strong>Pricing &amp; Billing:</strong> Registered free accounts can view up to 3 full job listings per day
          (UTC+8). RemoteCN Pro costs CNY 9.90 (tax-inclusive) as a one-time payment for 30 days of unlimited access,
          with no automatic renewal. Payments are processed by Dodo Payments. See <Link href="/pro">/pro</Link> for full
          pricing details.
        </li>
        <li>
          <strong>Refund Policy:</strong> If you experience duplicate charges, billing errors, or service delivery issues,
          or wish to request a refund within 7 days of purchase, contact{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with your account email and order ID. Approved refunds
          are returned to the original payment method via Dodo Payments, and the corresponding Pro period is revoked.
        </li>
        <li>
          <strong>Intellectual Property &amp; Takedowns:</strong> Original job postings belong to their respective
          publishers. Rights holders may request removal at{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </li>
      </ul>
    </PageShell>
  )
}
