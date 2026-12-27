# 参与《楚汉棋战》

一张能复现问题的棋盘截图、一条更准确的技能描述，或一组能说明武将强弱的棋例，都能帮到项目。欢迎直接[提交 Issue](https://github.com/Yummytanmo/Warlord-Chess/issues/new/choose)，也可以到 [QQ 群 1140393269](https://qm.qq.com/q/vMvZfxA2Sk) 讨论。

## 给玩家和武将设计者

| 我想做什么 | 可以怎样开始 |
| --- | --- |
| [报告问题](https://github.com/Yummytanmo/Warlord-Chess/issues/new?template=bug_report.md) | 写明设备、浏览器、对弈模式、双方武将和轮到谁。附上复现步骤、预期结果与实际结果。 |
| [设计武将或调整技能](https://github.com/Yummytanmo/Warlord-Chess/issues/new?template=hero_design.md) | 说明发动时机、目标、代价、次数、能否吃子、是否换手，以及对手能怎样应对。最好给出一个能发动和一个不能发动的局面。 |
| 校对规则 | 对照[武将图鉴](docs/hero-skills.md)，指出容易误解的原句，附上建议改写和棋例。 |

**棋例怎么写？** 统一按红方视角，左上角是 A0，右下角是 I9。可直接照下面的格式描述。

> 红方项羽，轮到红方。红兵在 E4，黑卒在 E3，黑马在 F3，D3 为空。红兵吃掉 E3 的黑卒后，「背水」允许同一枚兵再行动一步。可以走到 D3，也能转向吃掉 F3 的黑马，或点「跳过」。

公开截图前请遮住房间码、邀请二维码和续局链接。请勿在 Issue、PR 或日志中粘贴会话标识、数据库连接串或密钥。

## 第一次提交代码

1. 先搜索[已有讨论](https://github.com/Yummytanmo/Warlord-Chess/issues)。准备改变核心棋规或新增武将时，建议先贴棋例，方便大家核对设计。
2. [Fork 仓库](https://github.com/Yummytanmo/Warlord-Chess/fork)，安装 Node.js 22.12+ 和 npm。将下面的 `YOUR_NAME` 换成你的 GitHub 用户名，分支名可按任务修改。

```sh
git clone https://github.com/YOUR_NAME/Warlord-Chess.git
cd Warlord-Chess
git switch -c fix/xiangyu-extra-move
npm ci
npm run dev
```

3. 打开 [localhost:3000](http://localhost:3000)。要复现联机问题，可以在普通窗口建房，再用无痕窗口加入。本地默认使用内存存储，重启服务会清空房间。
4. 修改并[验证改动](#验证改动)，然后从自己的分支向上游 `main` [提交 Pull Request](#提交-pull-request)。

## 去哪里修改

同屏和联机共用 [`src/lib`](src/lib) 的规则。界面负责展示可选操作，联机请求由[服务端](server/actions.ts)校验。修正规则时，把判断写在共享逻辑里，避免两种模式产生不同结果。

| 任务 | 相关文件 |
| --- | --- |
| 调整棋子走法、回合顺序或胜负条件 | [走法](src/lib/moveValidator.ts) · [回合](src/lib/gameManager.ts) · [规则类型](src/types/rules.ts) |
| 调整技能目标、触发时机或吃子效果 | [目标与提示](src/lib/skillTargets.ts) · [技能结算](src/lib/skillEngine.ts) · [棋子离场与复原](src/lib/pieceEffects.ts) |
| 改进选将、技能面板或棋盘交互 | [界面组件](src/components/game) · [棋盘](src/components/game/board) · [本地状态](src/store/gameStore.ts) |
| 修改房间操作、计时或重连 | [消息类型](src/types/multiplayer.ts) · [协议校验](src/lib/multiplayer/protocol.ts) · [棋钟](src/lib/multiplayer/clock.ts) · [房间服务](server/roomService.ts) |
| 修改音效、武将语音或公告 | [音频播放](src/audio/player.ts) · [技能音画触发](src/effects/skillCue.ts) · [公告与群信息](src/app/releaseNotes.ts) |

发布公告时，把新一期放在 `releaseNotes.ts` 的公告列表首位，使用新的 `id`。首页用红点标记未读的最新一期，打开后按版本 ID 记为已读。其余条目保留在「历史公告」。修正错别字时沿用原 ID。

### 示例一　调整「背水」

先在[项羽测试](tests/properties/xiangyu-skills.test.ts)或[回合测试](tests/properties/turn-based-rules.test.ts)复现棋例。检查 [`afterMove`](src/lib/skillEngine.ts) 对起点是否过河的判断，再核对 [`gameManager.ts`](src/lib/gameManager.ts) 对追加步的限制。

测试应覆盖刚过河没有追加步、已过河可转向连吃两子、追加步可跳过但不能换子。改动玩家能看到的规则时，同步更新[技能短句](src/lib/heroes.ts)和[详细棋例](docs/hero-skills.md)，并核对[图解 PDF](docs/楚汉棋战-武将技能规则.pdf)。

### 示例二　新增武将

1. 在 [`AVAILABLE_HEROES`](src/lib/heroes.ts) 登记武将、技能 ID、类型和简短描述。用「行动」表示可走可吃，用「移动」表示只能走空位。
2. 按需要补充目标、时机和结算。区分吃子与直接移除，写清无法选取目标时怎么办、能否跳过以及回合何时结束。
3. 若增加标记、待选目标等状态，检查[棋局类型](src/types/game.ts)和[联机快照](src/lib/multiplayer/snapshot.ts)，验证悔棋和重连后状态一致。
4. 头像放在 [`public/art`](public/art)，可参考虞姬的独立图片。台词见 [`voiceLines.ts`](src/audio/voiceLines.ts)，两条录音按 `<ID>-1.mp3`、`<ID>-2.mp3` 放在 [`public/audio/voices`](public/audio/voices)。在 PR 中说明新增素材的来源和使用许可。
5. 补充技能测试和棋例。涉及双方选择时，用两个浏览器会话分别检查轮到谁操作、对手能看到什么。

### 更新书法字表

棋子、武将名、技能名和部分短标题使用马善政楷书。新增书法文案时，把整词加入 [scripts/brush.txt](scripts/brush.txt)。昵称、长说明和动态结算原因统一使用 `--font-ui` 或 `--font-heading`，以免同一行里只有部分汉字显示为书法。

更新字库时，用 FontTools 的 `pyftsubset` 从 [Ma Shan Zheng Regular 2.003](https://github.com/google/fonts/tree/main/ofl/mashanzheng) 生成本地字体。保留 [字体许可](public/art/OFL.txt)，并递增 [index.html](index.html) 中 `brush.woff` 的版本参数。运行游戏和日常构建无需安装 FontTools。

```sh
pyftsubset MaShanZheng-Regular.ttf --text-file=scripts/brush.txt --flavor=woff --no-ignore-missing-unicodes --output-file=public/art/brush.woff
npm run test:e2e -- tests/e2e/fonts.spec.ts tests/e2e/board-loading.spec.ts
```

## 验证改动

提交前运行 `npm run check`。它会依次执行 ESLint、Vitest、TypeScript 检查和生产构建。改棋规时请补对应测试，修改房间流程时还要运行 `npm run test:e2e`。

```sh
# 开发时可单独跑相关测试
npm test -- tests/properties/xiangyu-skills.test.ts

# 提交前
npm run check

# 浏览器测试，首次运行先安装 Chromium 和系统依赖
npx playwright install --with-deps chromium
npm run test:e2e
```

Playwright 会自动启动本地服务。需要验证两个服务实例共用数据库时，将 `TEST_POSTGRES_URL` 指向独立测试库，再运行 `npm run test:integration`。请勿使用生产数据库。

## 提交 Pull Request

提交前请确认你有权按[项目许可](LICENSE)分享贡献。除另有明确说明的第三方内容外，代码贡献按 [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/) 提供，原创文档和素材按 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans) 提供。引入第三方内容时，请注明来源、作者和许可，保留所需声明。

用 `git status` 确认文件范围，用 `git add` 暂存本次修改的文件。检查完差异后提交到自己的 Fork。下面的提交说明以修复「背水」为例。

```sh
git diff --cached
git commit -m "允许项羽过河兵追加步吃子"
git push -u origin HEAD
```

在 GitHub 选择 **Compare & pull request**，目标为 `Yummytanmo/Warlord-Chess` 的 `main`。说明改动前后的行为、复现方式、关联 Issue 和实际执行的测试。界面改动可附桌面与手机截图。每个 PR 尽量解决一个问题，方便复核和回退。
