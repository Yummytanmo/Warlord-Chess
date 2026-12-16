# 微信登录与游客恢复

首页右上角打开「玩家档案」。未配置微信时，游客可以直接玩、改名、上榜，也可以生成恢复码。登录只用于玩家身份、昵称和已同步的闯关成绩，联机座位仍用原来的续局链接。

## 选择登录入口

| 玩家从哪里打开 | 需要申请 | 入口 |
| --- | --- | --- |
| 电脑浏览器 | 微信开放平台的网站应用 | 扫码登录 |
| 微信内置浏览器 | 有网页授权权限的公众号 | 微信内授权 |
| 两种都要 | 两种应用归属同一个微信开放平台账号 | 用 UnionID 关联同一玩家 |

只开一种入口也能用。若群友主要通过电脑玩，建议先开网站扫码。

## 在微信端申请

1. **电脑扫码**　在[微信开放平台](https://open.weixin.qq.com/)注册并完成所需资质认证。进入「管理中心 → 网站应用 → 创建网站应用」，按页面要求提交网站资料、授权回调域和审核材料。审核后确认已开通微信登录，取得网站应用的 AppID 和 AppSecret。[申请步骤](https://docs.authing.cn/v2/guides/wechat-ecosystem/wechat-web-app.html) · [微信网站应用登录指南](https://developers.weixin.qq.com/doc/oplatform/Website_App/WeChat_Login/Wechat_Login.html)
2. **微信内授权**　在[微信公众平台](https://mp.weixin.qq.com/)确认公众号拥有网页授权权限。进入「设置与开发 → 公众号设置 → 功能设置」，配置网页授权域名。如需要验证文件，按原文件名放到仓库的 `public/` 目录，部署后确认该域名根路径可直接访问该文件，再在微信后台完成验证。取得公众号的 AppID 和 AppSecret。[微信网页授权指南](https://developers.weixin.qq.com/doc/offiaccount/OA_Web_Apps/Wechat_webpage_authorization.html)
3. **双入口**　先将公众号与网站应用绑定至同一开放平台账号，并确认能够取得一致的 UnionID。两端都配置时，如果微信没有返回 UnionID，服务端会停止本次登录，避免新建重复账号。若从单入口升级，先在原入口登录一次，确认原成绩可见后再验证另一入口。

| 环境 | 在微信后台填写的域名 | 游戏发出的完整回调地址 |
| --- | --- | --- |
| 测试 | `beta.chess.yummy.wang` | `https://beta.chess.yummy.wang/` |
| 正式 | `chess.yummy.wang` | `https://chess.yummy.wang/` |

## 在 Vercel 配置

打开[项目环境变量](https://vercel.com/yummytanmos-projects/warlord-chess/settings/environment-variables)。先选 Preview 并指定分支 `codex/beta`。只填需要的入口，每个入口都需要一对完整的凭据。

| 环境变量 | 类型 | 填写内容 |
| --- | --- | --- |
| `WECHAT_ORIGIN` | Config | 测试填 `https://beta.chess.yummy.wang`，不带末尾斜杠 |
| `WECHAT_WEB_APP_ID` | Config | 网站应用 AppID |
| `WECHAT_WEB_APP_SECRET` | Secret | 网站应用 AppSecret |
| `WECHAT_OA_APP_ID` | Config | 公众号 AppID |
| `WECHAT_OA_APP_SECRET` | Secret | 公众号 AppSecret |

密钥仅填在服务端。请勿加 `VITE_` 前缀、提交到仓库或通过聊天发送。保存后重新部署该分支。[Vercel 环境变量说明](https://vercel.com/docs/environment-variables)

登录只在 `WECHAT_ORIGIN` 指定的站点启用。测试与正式使用不同的数据库架构，玩家身份、恢复码和成绩不互通。正式发布时单独配置 Production，修改为正式站点的域名。

## 上线验证

1. 用游客完成一关，先保存恢复码。点击「微信登录」，完成微信授权并回到首页，确认昵称、进度和排名保持一致。
2. 在另一个浏览器用同一个微信登录，核对档案。已绑定的微信会直接取回原档案，不合并当前游客成绩。选择「切换游客」可退出本设备并生成新游客。
3. 在一台设备上改名或通关，在另一台设备回到游戏或打开档案刷新。双入口都启用时，再用微信内浏览器验证一次。
4. 取消授权或输入错误恢复码，应保留当前档案。授权回跳需在发起登录的同一浏览器标签内完成，超时后重新发起。

## 恢复码和数据

- 原设备点「生成恢复码 → 确认生成」，私下保存 24 位恢复码。新设备点「恢复档案」，输入后确认。切换前先备份新设备上的游客档案。仍有待上传的成绩时先联网同步。
- 恢复码可重复使用。重新生成后旧码失效，已经登录的设备不会退出。持有恢复码的人可访问档案，请勿发到群里。未备份且未绑定微信的游客，清除浏览器数据后无法仅凭昵称找回。
- 微信登录保留游戏昵称。数据库保存微信身份标识、恢复码和设备凭证的摘要，不保存微信头像、微信昵称或微信访问令牌。游戏使用已有的同源 `/api/leaderboard` 接口，数据库首次使用时自动创建 `player_access` 表。自建服需配置持久化 PostgreSQL，内存模式重启后无法恢复档案。
