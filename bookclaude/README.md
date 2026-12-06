# BookClaude 账号咨询页

静态页面入口 `/bookclaude/`。当前只收集咨询，不接入收费，不生成订单。

## 提交链路

用户选择微信、QQ 或邮箱，填写联系方式和可选需求说明。页面 POST 到 `https://license.echoshorts.win/bookclaude/inquiry`，现有 Cloudflare Worker 使用已有的 `RESEND_API_KEY` 将纯文本邮件发送到固定收件人 `supports@echoshorts.win`。邮箱联系人会设置为回复地址。

后端文件位于 `F:/code_new/AiProject/echoshortsplayer/cloudflare-worker/src/bookclaude-inquiry.mjs`，入口 `src/index.js` 已增加独立路由。保留了服务器原有未提交修改。

接口包含格式及长度检查、来源限制、蜜罐字段、每 IP 每十分钟最多五次的 KV 基础限流（最终一致，非原子硬限制），以及邮件重试去重。KV 不保存联系人明文。邮件服务未确认接受时前端不会显示成功。接受发送不等于已投递至收件箱。

## 验证

从本目录运行 `npm test`，使用模拟邮件服务，不发送真实邮件。测试依赖上述相邻服务器仓库中的处理模块。

从网站仓库根目录运行 `python -m http.server 8765 --bind 127.0.0.1` 可预览页面；正式接口仅允许 echoshorts.win 与 www.echoshorts.win 来源。

## 上线

本次尚未部署，也未发出真实测试邮件。

1. 在服务器目录 `F:/code_new/AiProject/echoshortsplayer/cloudflare-worker` 运行 `npm run deploy`。沿用既有 `ADMIN_KV` 和 `RESEND_API_KEY`，不需新数据库或前端密钥。
2. 按现有网站发布流程部署本仓库的 `bookclaude` 目录。
3. 从正式页面提交一条明确标注测试的咨询，确认 supports@echoshorts.win 收件。

服务器目前有其他未提交改动，部署会一并包含该 Worker 的现有代码，发布前应确认这些改动。无需更改原收费配置。
