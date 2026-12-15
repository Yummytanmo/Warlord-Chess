# 楚汉棋战 · Warlord Chess

结合楚汉武将技能的中国象棋游戏。首页点「同屏对弈」共用一块棋盘，点「联机对弈」创建房间，好友可通过链接、二维码或六位房间码加入。红方先手，黑方视角自动翻转。

点选棋子后，绿点表示可走，绿圈表示可吃。也可用方向键移动光标，回车选子或落子，Esc 取消。首次交互后开始播放音乐，右上角可分别调节配乐、音效和武将语音，或全部静音。

在选将页或「武将图鉴」点选武将头像即可听到台词，联机预选时只有自己能听到。双方确认后，红黑方依次自动说出场台词。技能生效时自动播放对应语音。[武将台词](src/audio/voiceLines.ts) 由百炼 CosyVoice 合成，录音存放在 `public/audio/voices`，游戏按需加载，无需语音服务密钥。

[武将技能规则（图解 PDF）](docs/楚汉棋战-武将技能规则.pdf) · [在线阅读 Markdown](docs/hero-skills.md) · [反将与吃子判例](docs/hero-skills.md#反将与吃子)

## 开发

使用 Node.js 22.12+ 和 npm。

```sh
npm ci
npm run dev
```

打开 [本地游戏](http://localhost:3000)。开发和生产都使用同源的 `/api/room`，可通过环境变量 `PORT` 修改默认端口 3000。

首页公告、更新日志和反馈群信息在 [releaseNotes.ts](src/app/releaseNotes.ts) 中维护。每次发布新公告时更新 `release.id`，已读过旧公告的玩家就能再次看到弹窗。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行 Vitest 单元、属性和集成测试，联机用例自动分配本机端口 |
| `npm run check` | 运行 ESLint、Vitest、TypeScript 检查并构建前后端 |
| `npm run test:e2e` | 用 Playwright 验证同屏、窄屏和双人操作。首次运行前执行 `npx playwright install --with-deps chromium` |
| `npm run build && npm start` | 构建并运行生产服务 |

## 代码结构

- `src/main.tsx` 负责首页和 `/room/:roomId`。界面在 `src/app` 和 `src/components`，Konva 棋盘按需加载。
- `src/lib/gameManager.ts` 处理棋局和回合，`moveValidator.ts` 校验走法。`heroes.ts` 定义武将与技能说明，`skillTargets.ts` 枚举目标，`skillEngine.ts` 处理发动时机，`pieceEffects.ts` 结算吃子、移除、复原和添子。
- `src/store/gameStore.ts` 管理本地操作和界面状态。联机时由 `server/actions.ts` 校验操作，双方接收同一份棋局。消息类型见 `src/types/multiplayer.ts`，操作由 `src/lib/multiplayer/protocol.ts` 校验。
- `tests/` 存放全部测试。历史设计稿保留在 `specs/`。

## 部署

可直接运行生产服务，或用 `docker compose up -d --build` 启动应用和 Nginx。默认提供 HTTP，启用 HTTPS 见 [证书与代理配置](SSL_SETUP.md)。

推送到 GitHub 的 `main` 分支后，Vercel 会自动构建并发布到 [warlord-chess.vercel.app](https://warlord-chess.vercel.app)。推送前运行 `npm run check`，联机流程有改动时再运行 `npm run test:e2e`。

联机使用同源 HTTPS 接口 `api/room.ts`。在 Vercel Storage 连接 Supabase，确保生产环境包含以下变量。

- `POSTGRES_URL` 供服务端读写，首次访问自动建立独立的 `warlord_chess.rooms` 表。只在服务端设置数据库连接串。
- `SUPABASE_URL` 和 `SUPABASE_PUBLISHABLE_KEY` 启用实时通知。通知只提示重新同步，浏览器从服务端获取已校验的棋局。推送不可用时自动轮询。

建房时可选红方先手或黑方后手，用时可选 5+3、10+5（默认）、20+5、40+20 或不限时。10+5 表示每方 10 分钟，每次换手加 5 秒。双方选将完成后红方开钟。技能待选时由选择方计时，整个回合完成后只给行棋方加一次秒，悔棋扣回加秒，不退思考时间。重开按原档位重新计时。

已开局的联机对局在双方停止活动后最多保留 24 小时，包括棋盘、行棋方、棋钟、武将技能状态和棋谱。断线和等待回应期间继续计时，服务端按截止时间判负。原浏览器可从首页「继续未完成的对局」返回最近一局。未开局或已结束的房间闲置 30 分钟后过期。

返回首页或约 45 秒没有心跳后，对手可点「邀请对手回来」，把续局链接或二维码私发给离线玩家。链接 10 分钟内仅可用一次，重新生成或原玩家重连后失效。换设备确认恢复后，原设备失去该座位。

开发时若未设置数据库，使用单进程内存存储。可将 `TEST_POSTGRES_URL` 指向独立的测试库，再运行 `npm run check` 验证两个服务实例之间的同步。不要使用生产库运行测试。

标题和棋子使用[马善政楷书](https://github.com/googlefonts/mashanzheng)的字形子集，遵循 [SIL OFL 1.1](public/art/OFL.txt)。

[MIT 许可证](LICENSE)
