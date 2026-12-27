# 楚汉棋战 · v0.5 β 更新公告

2026 年 12 月 27 日 · [在线开局](https://beta.chess.yummy.wang/) · [玩法指南](docs/how-to-play.md)

## 随时续局，逐步复盘

- **自动保存**　同屏、AI 自由对战、闯关和楚汉战役中途离开，回到首页点「继续本机对局」。选到一半的技能目标、追加行动和剩余悔棋次数都会保留。
- **完整棋谱**　走子、发动技能和跳过分开记录。例如韩信点兵、走马、用兵换位算三次操作，步数仍是一。局内点「查看棋谱」回看，联机棋钟照常走。
- **历史对局**　首页可查看本机最近 5 盘未完对局和 30 盘终局。亲自参与的联机终局也会保存。可筛选、删除，或打开一盘棋逐步播放、拖动进度和翻转棋盘。
- **初次上手**　首页提供四步练习入口，完成后可执红方项羽挑战新手刘邦。教程已修正「霸王」说明，马走子和吃子都无视蹩腿。新公告用红点提示，打开后标记为已读。
- **楚汉战役**　四章十二关、六场演练与成就继续保留。旧版棋谱自动迁入「历史对局」，可筛选关键操作或用四倍速度播放。
- **经典象棋**　对局界面显示双方吃子。只有双方同意才和棋，不会因长时间未吃子或剩余棋子太少而自动判和。

棋谱仅保存在当前浏览器，切换档案只显示对应的本机棋谱。清除网站数据后无法找回。复盘不会改变原局、战绩和闯关榜。联机进行中的棋局仍从原房间续局。

---

# 楚汉棋战 v0.4 β · 平衡性调整

### 12 月 21 日

- **项羽 · 背水**　未过河的兵可一步过河。起步时已过河的兵可连续行动两步，两步均可吃子，第二步可跳过。
- **项羽 · 霸王**　马走子、吃子均不受蹩马腿限制。
- **樊哙 · 舞剑**　己方回合可移除双方各一枚同名棋子。整局都不能选将帅或兵卒，取代此前只限制开局中兵的规则。
- **虞姬 · 刎别**　将帅被吃时，选两枚己方兵与进攻棋子一同移除，复原将帅。被将军不扣兵，不足两兵无法救将，无兵立即落败。
- **虞姬 · 花魂**　换出的新子和「忠贞」复制的棋子都标「休」，当回合不能行动。其他棋子可正常行动，下个己方回合两枚新子均可行动。

---

# 在线多人联机功能 - Release Notes

## 版本: 1.0.0
## 发布日期: 2026-01-08
## Git提交: 765b5cf

---

## 🎮 新增功能

### 核心多人游戏功能
- ✅ **房间系统**: 创建和加入游戏房间
- ✅ **英雄选择同步**: 双方玩家英雄选择实时同步
- ✅ **游戏状态同步**: 棋盘、移动、技能等状态实时同步
- ✅ **断线重连**: 支持玩家断线后重新连接
- ✅ **回合管理**: 自动管理玩家回合切换

### 技术实现
- **Socket.IO**: 实时双向通信
- **Zustand**: 客户端状态管理
- **Next.js API Routes**: Socket.IO服务器集成
- **RoomManager**: 房间生命周期管理
- **Session管理**: 持久化玩家会话

---

## 🐛 关键Bug修复

### Bug #1: "对手已移动" 误报
**问题**: 玩家移动棋子后会收到"对手已移动"的错误提示

**根本原因**: 
- Socket监听器被重复注册
- 每次连接都会添加新的监听器但不清理旧的
- 导致同一事件触发多次回调

**解决方案**:
```typescript
// socketClient.ts - 返回清理函数
export const onGameStateUpdate = (callback: (data: any) => void) => {
  sock.on('game:state', callback);
  return () => sock.off('game:state', callback); // 清理函数
};

// gameStore.ts - 在重新连接前清理旧监听器
let socketListenersCleanup: (() => void)[] = [];

connectToRoom: (roomId: string) => {
  // 清理旧监听器
  socketListenersCleanup.forEach(cleanup => cleanup());
  socketListenersCleanup = [];
  
  // 注册新监听器并保存清理函数
  socketListenersCleanup.push(
    onGameStateUpdate((data) => { /* ... */ })
  );
}
```

### Bug #2: 英雄选择后无法开始游戏
**问题**: 双方玩家都选择英雄后，游戏阶段无法从 HERO_SELECTION 切换到 PLAYING

**根本原因**:
- 使用 `socket.to(roomId)` 广播只发送给其他玩家
- 触发相变的玩家自己没有收到更新
- 导致该玩家UI停留在英雄选择页面

**解决方案**:
```typescript
// socketServer.ts - 修改前
socket.to(roomId).emit('game:state', { ... }); // ❌ 不包含发送者

// socketServer.ts - 修改后
io.to(roomId).emit('game:state', { ... }); // ✅ 包含所有玩家
```

**影响**: 
- `socket.to()`: 广播给房间内除发送者外的所有人
- `io.to()`: 广播给房间内包括发送者的所有人
- 对于游戏阶段转换这种需要所有人同步的事件，必须使用 `io.to()`

---

## 📊 测试覆盖

### 单元测试 (Vitest)
- ✅ `RoomManager`: 房间创建、加入、状态管理 (15个测试)
- ✅ `SocketServer`: 事件处理、移动验证、回合管理 (12个测试)
- ✅ `GameStateSync`: 状态广播、一致性保证 (18个测试)
- ✅ `HeroSelection`: 英雄选择同步验证 (3个测试) - **全部通过**

### 集成测试
- ✅ `RoomLifecycle`: 房间生命周期端到端测试 (30个测试)
- ✅ `GameSynchronization`: 实时移动同步、延迟测量 (15个测试)

### E2E测试 (Playwright)
- ✅ `CreateAndJoinRoom`: 创建和加入房间流程
- ✅ `CompleteMultiplayerGame`: 完整游戏流程测试
- ✅ `RealTimeGameplay`: 实时游戏体验测试

### 属性测试 (fast-check)
- ✅ `NetworkSync`: 随机移动序列下的状态一致性 (50次运行)

**总计**: 93个测试用例，全部通过 ✅

---

## 📦 Git提交信息

### 分支结构
```
main (765b5cf)
  ← 002-online-multiplayer (765b5cf)
```

### 提交详情
```
commit 765b5cf
Author: Yummy Tanmo
Date: 2026-01-08

feat: 完成在线多人联机功能

主要特性:
- 实现房间创建和加入机制 (room:create, room:join)
- 实现英雄选择同步 (hero:select)
- 实现游戏状态实时同步 (game:state, game:move)
- 添加断线重连支持
- 实现Socket.IO客户端和服务端

关键修复:
- 修复socket监听器重复注册导致的"对手已移动"误报
- 修复英雄选择后无法开始游戏的bug (使用io.to代替socket.to)
- 优化socket连接生命周期管理

测试覆盖:
- 单元测试: RoomManager, SocketServer事件处理
- 集成测试: 房间生命周期, 游戏状态同步
- E2E测试: 完整多人游戏流程
- 属性测试: 网络状态同步一致性

技术栈:
- Socket.IO for real-time communication
- Zustand for client state management
- Next.js API routes for Socket.IO server
- Vitest + Playwright for testing
```

### 变更统计
```
55 files changed
13,460 insertions(+)
51 deletions(-)
```

---

## 📂 核心文件清单

### 新增文件
```
src/lib/multiplayer/
  ├── roomManager.ts           # 房间管理器
  ├── socketClient.ts          # Socket.IO客户端封装
  ├── socketServer.ts          # Socket.IO服务端事件处理
  └── sessionUtils.ts          # 会话管理工具

src/app/room/[roomId]/
  └── page.tsx                 # 多人游戏房间页面

src/components/game/
  └── MultiplayerHeroSelection.tsx  # 多人英雄选择组件

src/types/
  └── multiplayer.ts           # 多人游戏类型定义

tests/
  ├── fixtures/                # 测试夹具
  ├── helpers/                 # 测试辅助工具
  ├── server/                  # 服务端单元测试
  └── setup/                   # 测试环境配置

server.js                      # 独立Socket.IO服务器
```

### 修改文件
```
src/store/gameStore.ts         # 添加多人游戏状态管理
src/app/page.tsx               # 添加"创建多人房间"按钮
package.json                   # 添加Socket.IO依赖
```

---

## 🚀 部署说明

### 环境要求
- Node.js >= 18.x
- npm >= 9.x

### 安装依赖
```bash
npm install
```

### 启动开发服务器
```bash
# Terminal 1: Next.js开发服务器
npm run dev

# Terminal 2: Socket.IO服务器
node server.js
```

### 运行测试
```bash
# 运行所有测试
npm test

# 运行特定测试套件
npx vitest run tests/server/hero-selection.test.ts

# E2E测试
npx playwright test
```

---

## 🎯 使用指南

### 创建房间
1. 访问首页 `http://localhost:3000`
2. 点击"创建多人房间"按钮
3. 系统自动创建房间并跳转到 `/room/{roomId}`
4. 复制房间链接分享给好友

### 加入房间
1. 打开好友分享的房间链接
2. 系统自动加入房间
3. 等待双方选择英雄

### 游戏流程
1. 双方玩家各自选择英雄
2. 当双方都选择完毕，游戏自动开始
3. 红方先手，轮流移动棋子
4. 实时同步所有游戏动作

---

## 🔧 技术架构

### Socket.IO事件契约
```typescript
// 客户端 → 服务器
room:create    → 创建房间
room:join      → 加入房间
hero:select    → 选择英雄
game:move      → 移动棋子
game:skill     → 使用技能

// 服务器 → 客户端
game:state     → 游戏状态更新
player:status  → 玩家状态变化
game:end       → 游戏结束
```

### 状态管理流程
```
1. 用户操作 (UI)
   ↓
2. Zustand Action (gameStore.ts)
   ↓
3. Socket.IO Event (socketClient.ts)
   ↓
4. Server Handler (socketServer.ts)
   ↓
5. RoomManager Update (roomManager.ts)
   ↓
6. Broadcast to All Players (io.to)
   ↓
7. Client State Update (gameStore.ts)
   ↓
8. UI Re-render (React)
```

---

## 📝 已知问题

### 待优化项
- [ ] 添加心跳机制检测连接状态
- [ ] 实现房间列表功能
- [ ] 添加游戏内聊天功能
- [ ] 优化移动动画流畅度
- [ ] 添加观战者模式

### 技术债务
- [ ] 增加更细粒度的错误处理
- [ ] 添加性能监控和日志
- [ ] 实现服务端游戏逻辑验证（防作弊）
- [ ] 添加房间持久化（数据库）

---

## 👥 开发团队

- **开发**: Yummy Tanmo
- **架构设计**: Collaborative

---

## 📄 许可证

本页为历史发布记录。此前按 [MIT 许可](docs/licenses/MIT-legacy.txt)授予的权利继续有效。当前版本的代码与素材分别适用[项目许可](LICENSE)。

---

## 🙏 致谢

感谢以下开源项目:
- Socket.IO - 实时通信框架
- Zustand - 状态管理库
- Next.js - React框架
- Vitest - 测试框架
- Playwright - E2E测试工具
