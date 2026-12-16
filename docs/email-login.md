# 玩家档案与邮箱

游客可直接闯关、上榜。身份保存在当前浏览器，清除网站数据可能失去访问权限。首次通关同步成功后会提示一次，可以直接继续下一关。

- **保留当前进度**　在「玩家档案 → 绑定邮箱」输入邮箱和收到的验证码。密码选填，至少 10 位。原昵称、最佳步数、排名和恢复码都保留。
- **换设备**　在首页「玩家档案 → 邮箱登录」使用验证码或密码。登录会切换档案，不合并本机游客成绩。有需要请先生成并保存恢复码。
- **忘记密码**　用验证码登录，再到「玩家档案 → 设置密码」验证邮箱并修改密码。
- **不用邮箱**　生成恢复码并私下保存，在其他设备点「恢复档案」。更换恢复码会使旧码失效，已登录设备保持在线。请勿分享恢复码。

## 部署时启用邮箱

1. 在服务端配置持久化的 `POSTGRES_URL`、`SUPABASE_URL` 和 `SUPABASE_PUBLISHABLE_KEY`。在 Supabase Auth 启用 Email、允许新注册，开启邮箱确认。
2. 配置[自定义 SMTP](https://supabase.com/docs/guides/auth/auth-smtp)，默认发信服务只允许项目成员收信。按需调整发信频率上限。
3. 在 [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates) 中修改 **Confirm signup** 和 **Magic Link** 两份正文，显示数字验证码。建议使用以下内容。

```html
<p>你的楚汉棋战验证码为 <strong>{{ .Token }}</strong>。</p>
<p>请在游戏内输入验证码。请勿转发，若非本人操作请忽略。</p>
```

验证时请用自己的邮箱测试首次绑定、退出后重新收码和密码登录。邮件若只有链接，请检查以上两份模板。[Supabase 邮箱验证码说明](https://supabase.com/docs/guides/auth/auth-email-passwordless)

邮箱和密码由 Supabase Auth 管理。游戏通过同源接口验证身份，玩家表只关联验证后的用户 ID 摘要，排行榜只展示昵称和成绩。测试和正式环境使用独立的档案与榜单。若共用 Supabase 项目，登录密码和邮件配置也会共用。
