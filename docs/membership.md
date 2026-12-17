# RemoteCN 账号与 Pro 上线说明

## 访问规则

游客只能查看首页前 20 个职位的摘要，指南和数据洞察保持公开。搜索、筛选、加载更多、分类职位和职位详情需要登录。
邮箱密码账号先验证邮箱。免费账号按北京时间每天可查看 3 个不同的有效职位，重复查看不扣次数。详情页挂载后才会发起解锁请求，服务端渲染和预加载只取摘要。免费用户下次使用额度时清理过往日期的浏览记录。职位下架和删除不会返还当天已用次数。

Pro 首发含税 9.90 元，单次 30 天。提前续费顺延，到期后恢复免费权限。支付期间浏览不扣免费次数。成功退款（包括部分退款）或争议败诉、接受争议会撤销该笔订单对应的整期权益，系统会按未撤销的订单重新计算有效期。处理部分退款前请先核对这项规则。

## 测试

使用 Node 22.13 以上、pnpm 9.2 和 PostgreSQL 服务端工具。以普通用户运行，在项目根目录执行。

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
pnpm test:integration
```

集成脚本在临时目录创建只监听本机的 PostgreSQL 实例，执行全部迁移、Vitest、生产构建、HTTP 和 Chromium 测试，退出时销毁实例。测试通过进程内替身接收 Resend 邮件和 Dodo 请求，不会实际发送邮件或付款。测试构建包含临时 API 地址，发布时使用 Dockerfile 重新构建。仅运行快速测试可使用 `pnpm prisma:generate && pnpm test`，缺少 TEST_DATABASE_URL 时跳过需数据库的订单测试。

## 上线前

1. 将根目录 .env.example 中的账号配置写到服务器的 .env。BETTER_AUTH_SECRET 使用独立的 `openssl rand -hex 32` 输出并持久保存。它也用于加密 OAuth 凭据。不要把 .env 放进前端或提交到仓库。生产环境下反向代理应覆盖 X-Real-IP，并将 /api/ 原样转给 Nest。绕过 CDN 对 /api/、登录、账号、会员和个性化页面的缓存。
2. 设置 GitHub 和 Google 的客户端凭据。回调分别为 `https://remotecn.com/api/auth/callback/github` 与 `https://remotecn.com/api/auth/callback/google`。本地开发请使用独立客户端和 localhost:3000。发布 Google OAuth 前先用测试账号验证登录。确认 Resend 可从 support@remotecn.com 发送验证和重置邮件。
3. 备份数据库。部署会执行 prisma migrate deploy，新迁移只新增账号、会话、身份、验证、浏览和订单表及其索引、关联。DODO_PAYMENTS_MODE 默认 disabled，此时仍可注册和使用免费额度。职位详情因需要登录已从站点地图移除。
4. Dodo 域名通过审核后，在 RemoteCN 品牌下发布 CNY 9.90 含税、单次购买商品。创建只需 Checkout Sessions 写入和 Payments 读取权限的密钥。配置 `https://remotecn.com/api/billing/webhook`，订阅 payment.succeeded、refund.succeeded、dispute.lost、dispute.accepted。填入 DODO_PAYMENTS_LIVE_PRODUCT_ID、DODO_PAYMENTS_LIVE_API_KEY、DODO_PAYMENTS_LIVE_WEBHOOK_SECRET 后才能启用 live。测试用 test 模式和对应 TEST 变量，禁止在生产站点使用测试订单。
5. 结账必须由登录用户在 /pro 发起。不要直接分发商品链接。服务端用结账会话绑定订单，验签后查回支付记录，检查商品、数量和 990 分金额。返回页面只查询权益。若支付成功但权益没有更新，核对 Dodo 的投递记录和 pro_orders 的 sessionId、paymentId，再从 Dodo 重投通知。未来调价时同步修改订单金额校验及测试，保留历史待支付订单的价格兼容性。

正式启用前应验证真实第三方账号授权、邮件送达，使用测试收银台确认微信支付通知和退款。正式订单与测试订单需使用独立数据库和密钥。
