# 楚汉棋战 · Warlord Chess

结合楚汉武将技能的中国象棋游戏。首页点「同屏对弈」共用一块棋盘，点「联机对弈」创建房间并复制链接邀请好友。红方先手，黑方视角自动翻转。

点选棋子后，绿点表示可走，绿圈表示可吃。也可用方向键移动光标，回车选子或落子，Esc 取消。首次交互后开始播放音乐，右上角可分别调节配乐、音效或全部静音。

## 开发

使用 Node.js 22.12+ 和 npm。

```sh
npm ci
npm run dev
```

打开 [本地游戏](http://localhost:3000)。开发和生产都使用同源的 `/api/socket/io`，可通过环境变量 `PORT` 修改默认端口 3000。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行 Vitest 单元、属性和集成测试，联机用例自动分配本机端口 |
| `npm run check` | 运行 ESLint、Vitest、TypeScript 检查并构建前后端 |
| `npm run test:e2e` | 用 Playwright 验证同屏、窄屏和双人操作。首次运行前执行 `npx playwright install --with-deps chromium` |
| `npm run build && npm start` | 构建并运行生产服务 |

## 代码结构

- `src/main.tsx` 负责首页和 `/room/:roomId`。界面在 `src/app` 和 `src/components`，Konva 棋盘按需加载。
- `src/lib/gameManager.ts` 处理棋局和回合，`moveValidator.ts` 校验走法。`heroes.ts` 定义武将与技能说明，`skillTargets.ts` 枚举目标，`skillEngine.ts` 结算技能。
- `src/store/gameStore.ts` 管理本地操作和界面状态。联机时由 `server/actions.ts` 校验操作，双方接收同一份棋局。事件类型见 `src/types/multiplayer.ts`，操作由 `src/lib/multiplayer/protocol.ts` 校验。
- `tests/` 存放全部测试。历史设计稿保留在 `specs/`。

## 部署

可直接运行生产服务，或用 `docker compose up -d --build` 启动应用和 Nginx。默认提供 HTTP，启用 HTTPS 见 [证书与代理配置](SSL_SETUP.md)。

推送到 GitHub 的 `main` 分支后，Vercel 会自动构建并发布到 [warlord-chess.vercel.app](https://warlord-chess.vercel.app)。推送前运行 `npm run check`，联机流程有改动时再运行 `npm run test:e2e`。

`vercel.json` 负责构建前端和转发房间链接，`api/socket/io.ts` 提供 WebSocket 联机。函数达到时长上限后客户端会重连，若分配到其他实例，内存中的房间无法恢复。

房间保存在单个 Node.js 进程内。刷新同一标签页可以恢复座位，所有玩家离线 30 分钟后房间会被清理。服务重启会清空房间。升级时需同时发布前后端，并刷新旧页面。

标题和棋子使用[马善政楷书](https://github.com/googlefonts/mashanzheng)的字形子集，遵循 [SIL OFL 1.1](public/art/OFL.txt)。

[MIT 许可证](LICENSE)
