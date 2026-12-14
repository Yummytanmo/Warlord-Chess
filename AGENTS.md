# 楚汉棋战

- 用 npm 管理依赖。开发运行 `npm run dev`，提交前运行 `npm run check`。
- 棋规和技能放在 `src/lib`，本地与联机共用。联机操作由 `server` 校验，事件类型见 `src/types/multiplayer.ts`。
- 改棋规时补对应测试。改房间流程时再运行 `npm run test:e2e`。
