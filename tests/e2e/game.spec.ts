import { expect, test, type Page, type Request } from '@playwright/test';
import { activitySchema } from '../../server/activityApi';
import { activityPath } from '../../src/lib/activity';
import { openHome, takeSeat } from './home';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function square(page: Page, x: number, y: number) {
  const board = page.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
  const position = gridToPixel(x, y);
  await board.click({ position: { x: position.x * scale, y: position.y * scale } });
}

async function startLocal(page: Page) {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await expect(page.getByText('红方 - 刘邦')).toBeVisible();
}

test('方向键切换模式、预览并选将，收起移动历史保留棋盘选子', async ({ page }) => {
  await openHome(page);
  await button(page, '联机对弈').focus();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, '同屏对弈')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, '红方 · 未选择')).toBeVisible();
  await button(page, '项羽').focus();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, '刘邦')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, '红方 · 刘邦')).toBeVisible();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await square(page, 1, 7);
  await square(page, 4, 7);
  await square(page, 0, 3);
  const history = page.getByRole('button', { name: /移动历史/ });
  await history.click();
  await expect(history).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.stone.selected')).toHaveText('卒');
});

test('选择擂主和难度，浏览器本地计算应手，悔棋后可以换边', async ({ page }) => {
  await page.addInitScript(() => {
    // Require an actual worker reply, even though the UI can recover from a worker error.
    window.Worker = class extends Worker {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args);
        this.addEventListener('message', e => { document.documentElement.dataset.aiReply = e.data?.type; });
      }
    };
  });
  // The worker must play even when every API is unavailable. Production may
  // send aggregate activity, but must never submit the position for analysis.
  const calls: Request[] = [];
  await page.route('**/api/**', route => {
    calls.push(route.request());
    return route.fulfill({ status: 404 });
  });
  await openHome(page);
  await button(page, 'AI 对战').click();
  await expect(page.getByRole('region', { name: '我的武将' }).getByRole('button')).toHaveCount(7);
  for (const name of ['韩信', '张良', '樊哙', '项羽', '刘邦', '虞姬']) {
    await button(page, name).click();
    await button(page, '擂主' + name).click();
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(name + '镜像对战', { exact: false })).toBeVisible();
    for (const level of ['新手', '普通', '困难', '霸王']) {
      await button(page, level).click();
      await expect(button(page, level)).toHaveAttribute('aria-pressed', 'true');
    }
  }
  await button(page, '擂主刘邦').click();
  await expect(button(page, '虞姬')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '项羽').click();
  await button(page, '新手').click();
  await button(page, '开始挑战').click();
  await expect(page.getByText('AI 对战 · 新手')).toBeVisible();
  await square(page, 0, 6);
  await square(page, 0, 4);
  await expect(page.locator('html')).toHaveAttribute('data-ai-reply', 'move');
  await expect(page.getByText('(2 步)')).toBeVisible();
  await expect(page.getByText('您的回合 · 红方')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
  await button(page, '认输').click();
  await button(page, '确认认输').click();
  await expect(page.getByText('黑方获胜')).toBeVisible();
  await button(page, '交换先后手').click();
  await expect(page.getByText('红方 - 刘邦')).toBeVisible();
  await expect(page.getByText('您的回合 · 黑方')).toBeVisible();
  await expect(button(page, '悔棋')).toBeDisabled();
  await button(page, '重选擂主').click();
  await button(page, '确认重选擂主').click();
  await expect(button(page, '黑方后手')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '关闭').click();
  await expect(button(page, '同屏对弈')).toBeVisible();
  for (const req of calls) {
    expect(req.url()).toBe(new URL(activityPath, page.url()).href);
    expect(req.method()).toBe('POST');
    expect(activitySchema.safeParse(req.postDataJSON()).success).toBe(true);
  }
});

test('手机执黑挑战虞姬镜像局，棋盘翻转，悔棋保留擂主首手', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await button(page, 'AI 对战').click();
  await button(page, '擂主虞姬').click();
  await button(page, '虞姬').click();
  await expect(page.getByText(/虞姬镜像对战/)).toBeVisible();
  await button(page, '黑方后手').click();
  await button(page, '新手').click();
  await expect(button(page, '开始挑战')).toBeInViewport();
  await button(page, '开始挑战').click();
  const turn = page.getByText('您的回合 · 黑方');
  const discard = page.getByText('黑方 · 忠贞 · 再移除一枚同名子');
  await expect(turn.or(discard)).toBeVisible();
  // 新手擂主有时首手炮吃马，黑方须先弃掉另一匹马。棋子下方的画布负责接收点击。
  if (await discard.isVisible()) {
    const horse = page.locator('.stone.target');
    await expect(horse).toHaveText('马');
    await horse.click({ force: true });
  }
  await expect(turn).toBeVisible();
  await expect(page.getByText('红方 - 虞姬')).toBeVisible();
  await expect(page.getByText('黑方 - 虞姬')).toBeVisible();
  await expect(button(page, '悔棋')).toBeDisabled();
  await square(page, 0, 6);
  await square(page, 0, 5);
  await expect(button(page, '悔棋')).toBeEnabled();
  await button(page, '悔棋').click();
  await expect(page.getByText('(1 步)')).toBeVisible();
  await expect(page.getByText('您的回合 · 黑方')).toBeVisible();
});

test('虞姬擂主先结算忠贞再行动，悔棋同时恢复两匹马', async ({ page }) => {
  await openHome(page);
  await button(page, 'AI 对战').click();
  await button(page, '擂主虞姬').click();
  await button(page, '新手').click();
  await button(page, '开始挑战').click();
  await square(page, 1, 7);
  await square(page, 1, 0);
  await expect(page.getByText('您的回合 · 红方')).toBeVisible();
  const horses = page.locator('.stone-cell:not(.impact) .stone').filter({ hasText: '马' });
  await expect.poll(() => horses.count()).toBeLessThanOrEqual(2);
  await button(page, '悔棋').click();
  await expect(horses).toHaveCount(4);
});

test('同屏对战可以落子、悔棋、认输、再开和重选', async ({ page }) => {
  await startLocal(page);
  await expect(button(page, '悔棋')).toBeDisabled();
  await square(page, 0, 6);
  await square(page, 0, 5);
  await expect(page.getByText('(1 步)')).toBeVisible();
  await expect(page.getByText('黑方 - 项羽')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
  await button(page, '认输').click();
  await button(page, '确认认输').click();
  await expect(page.getByText('黑方获胜')).toBeVisible();
  await button(page, '重开').click();
  await expect(page.getByText('游戏进行中')).toBeVisible();
  await button(page, '重选武将').click();
  await expect(page.getByRole('dialog', { name: '选择武将' })).toBeVisible();
  await button(page, '关闭').click();
  await expect(button(page, '同屏对弈')).toBeVisible();
});

test('经典同屏不选将，必须应将，保留将军语音、动画和终局操作', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const voices: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/audio/voices/')) voices.push(request.url());
  });
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '经典象棋').click();
  await expect(button(page, '开始游戏')).toBeInViewport();
  await button(page, '开始游戏').click();
  await expect(page.locator('.skills, .portrait')).toHaveCount(0);
  await expect(button(page, '重选武将')).toHaveCount(0);
  await expect(page.locator('.chess-board .stone')).toHaveCount(32);
  const summary = page.locator('.classic-summary');
  await expect(summary.locator('b')).toHaveText(['红方 · 0 子', '黑方 · 0 子']);
  await expect(summary.getByRole('progressbar')).toHaveCount(0);
  await expect(summary).not.toContainText('未吃子');
  await button(page, '教程').click();
  await expect(button(page, '行棋规则')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: '行棋规则' })).toContainText('一方提和，另一方同意后才算和棋');
  await button(page, '关闭教程').click();
  // 中炮隔过河兵将军，黑方必须应将。
  for (const [x, y, tx, ty] of [[1,7,4,7],[0,3,0,4],[4,6,4,5],[4,3,4,4],[4,5,4,4]]) {
    await square(page, x, y);
    await square(page, tx, ty);
  }
  await expect(page.locator('.check-call')).toHaveText('红方将军');
  await expect(page.locator('.stone.checked')).toHaveText('将');
  await expect(page.getByText('必须应将')).toBeVisible();
  await expect(summary.locator('b')).toHaveText(['红方 · 1 子', '黑方 · 0 子']);
  await expect(summary.locator('p')).toHaveText(['卒', '暂无吃子']);
  await expect.poll(() => voices.some(v => v.includes('xiangyu_check-1.mp3'))).toBe(true);
  await square(page, 0, 4);
  await square(page, 0, 5);
  await expect(page.getByText('被将军时必须先解将')).toBeVisible();
  await expect(page.getByText('(5 步)')).toBeVisible();
  await square(page, 3, 0);
  await square(page, 4, 1);
  await expect(page.getByText('(6 步)')).toBeVisible();
  await expect(page.locator('.stone.checked')).toHaveCount(0);
  await button(page, '悔棋').click();
  await expect(page.locator('.stone.checked')).toHaveText('将');
  await button(page, '重开').click();
  await button(page, '确认重开').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
  await expect(page.getByText('红方行棋')).toBeVisible();
  await expect(summary.locator('p')).toHaveText(['暂无吃子', '暂无吃子']);
  // 重炮杀，黑方不能垫士、移将或反吃解围。
  for (const [x, y, tx, ty] of [[1,7,4,7],[7,2,8,2],[4,7,4,3],[0,3,0,4],[7,7,7,2],[0,4,0,5],[7,2,4,2]]) {
    await square(page, x, y);
    await square(page, tx, ty);
  }
  await expect(page.locator('.check-call')).toHaveText('红方将军');
  await expect(page.locator('.result-stamp')).toHaveText('黑方被将死 · 红方胜');
  await button(page, '悔棋').click();
  await expect(page.getByText('(6 步)')).toBeVisible();
  await expect(page.locator('.check-call')).toHaveCount(0);
});

test('经典联机支持准备、观战、黑方视角、刷新与请求悔棋', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  const viewer = await browser.newPage();
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '经典象棋').click();
  await button(red, '创建房间').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await expect(black.locator('.seat-lobby')).toContainText('经典象棋');
  await button(black, '黑方后手').click();
  await viewer.goto(red.url() + '?watch=1');
  await expect(viewer.getByText('等待双方准备')).toBeVisible();
  await expect(button(viewer, '准备')).toHaveCount(0);
  await button(red, '准备').click();
  await expect(black.getByText('对手已就绪')).toBeVisible();
  await expect(viewer.getByText('已就绪')).toBeVisible();
  await button(red, '取消准备').click();
  await expect(black.getByText('双方准备后开局')).toBeVisible();
  await Promise.all([button(red, '准备').click(), button(black, '准备').click()]);
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await expect(viewer.getByLabel('观战棋盘')).toBeVisible();
  await square(red, 0, 6);
  await square(red, 0, 5);
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await square(black, 0, 6);
  await square(black, 0, 5);
  await expect(viewer.getByText('(2 步)')).toBeVisible();
  await red.reload();
  await expect(red.getByText('(2 步)')).toBeVisible();
  await button(black, '悔棋').click();
  await button(red, '同意悔棋').click();
  for (const page of [red, black, viewer]) {
    await expect(page.getByText('(1 步)')).toBeVisible();
    await expect(page.locator('.skills, .hero-grid')).toHaveCount(0);
    await expect(page.getByText('吃子记录')).toBeVisible();
  }
  await viewer.close();
  await black.close();
});

test('移开中兵后允许照面，黑将可点选红帅飞将取胜', async ({ page }) => {
  await startLocal(page);
  for (const [x, y, tx, ty] of [[4, 6, 4, 5], [4, 3, 4, 4], [4, 5, 4, 4], [0, 3, 0, 4], [4, 4, 3, 4]]) {
    await square(page, x, y);
    await square(page, tx, ty);
  }
  await expect(page.locator('.stone.checked')).toHaveText('将');
  await expect(page.locator('.check-effect[data-hero="liubang"]')).toBeVisible();
  await square(page, 4, 0);
  await expect(page.locator('.stone.target')).toHaveText('帅');
  await square(page, 4, 9);
  await expect(page.getByText('黑方获胜')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(page.getByText('游戏进行中')).toBeVisible();
  await expect(page.locator('.stone.checked')).toHaveText('将');
  await expect(page.locator('.check-effect')).toHaveCount(0);
  await square(page, 4, 0);
  await square(page, 4, 9);
  await expect(page.getByText('黑方获胜')).toBeVisible();
  await button(page, '返回首页').click();
  await button(page, '玩家档案').click();
  const stats = page.locator('.capture-summary');
  await expect(stats.locator('summary')).toContainText('我的合计 · 0 次');
  await stats.locator('summary').click();
  await button(page, '同屏双方').click();
  await expect(stats.locator('li').first()).toHaveText('将帅1 次100%');
  await expect(stats.locator('li')).toHaveCount(7);
});

test('双方可单独换将，重新开局前可取消并保留棋谱', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '张良').click();
  await button(page, '项羽').click();
  await button(page, '交换先后手').click();
  await expect(button(page, '红方 · 项羽')).toBeVisible();
  await expect(button(page, '黑方 · 张良')).toBeVisible();
  await button(page, '交换先后手').click();
  await button(page, '红方 · 张良').click();
  await expect(button(page, '项羽')).toBeDisabled();
  await button(page, '刘邦').click();
  await expect(button(page, '黑方 · 项羽')).toBeVisible();
  await button(page, '开始游戏').click();
  await expect(page.getByText('红方 - 刘邦')).toBeVisible();
  await square(page, 1, 7);
  await expect(page.getByText('炮 · 圆点可走，圆圈可吃')).toBeVisible();
  await expect(page.locator('.stone.target')).toHaveText('马');
  await square(page, 1, 7);
  await expect(page.locator('.stone.selected')).toHaveCount(0);
  await expect(page.locator('.stone.target')).toHaveCount(0);
  await square(page, 1, 7);
  await square(page, 4, 7);
  await expect(page.getByText('炮八平五', { exact: false })).toBeVisible();
  for (const action of ['重开', '重选武将', '提和', '认输', '返回首页']) {
    await button(page, action).click();
    await button(page, '取消').click();
    await expect(page.getByText('(1 步)')).toBeVisible();
  }
  await button(page, '重开').click();
  await button(page, '确认重开').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
});

test('键盘能选子、取消和走棋，弹窗关闭不丢失选中状态', async ({ page }) => {
  await startLocal(page);
  const board = page.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  await page.keyboard.press('Tab');
  await board.focus();
  await page.keyboard.press('Enter');
  await expect(board.locator('.stone.selected')).toHaveText('兵');
  await button(page, '声音设置').click();
  await expect(button(page, '关闭声音设置')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, '声音设置')).toBeFocused();
  await expect(board.locator('.stone.selected')).toHaveText('兵');
  await page.keyboard.press('Escape');
  await expect(board.locator('.stone.selected')).toHaveCount(0);
  await board.focus();
  for (const key of ['Enter', 'ArrowUp', 'Enter']) await page.keyboard.press(key);
  await expect(page.getByText('兵五进一', { exact: false })).toBeVisible();
});

test('窄屏棋盘按容器缩放，点击坐标仍然正确', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await startLocal(page);
  await expect(page.getByTestId('chess-board')).toBeVisible();
  expect((await page.getByTestId('chess-board').boundingBox())!.width).toBeGreaterThan(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await square(page, 1, 7);
  await square(page, 4, 7);
  await expect(page.getByText('(1 步)')).toBeVisible();
});

test('小屏横放时换将开局，落子后还能看到整个棋盘并悔棋', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 320 });
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '项羽').click();
  await button(page, '韩信').click();
  await button(page, '红方 · 项羽').click();
  await button(page, '刘邦').click();
  await expect(button(page, '红方 · 刘邦')).toBeVisible();
  await button(page, '开始游戏').click();
  const board = page.getByTestId('chess-board');
  await expect(board).toBeInViewport({ ratio: 1 });
  await square(page, 1, 7);
  await square(page, 4, 7);
  await expect(page.getByText('(1 步)')).toBeVisible();
  await expect(board).toBeInViewport({ ratio: 1 });
  await button(page, '悔棋').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
});

test('跳炮吃马时棋子在两格之间滑行，悔棋可直接打断动画', async ({ page }) => {
  await startLocal(page);
  const board = page.getByTestId('chess-board');
  await square(page, 1, 7);
  await expect(board.locator('.stone.selected')).toHaveText('炮');
  // Pause the real transition halfway rather than relying on the speed of the test machine.
  await board.evaluate(element => {
    function pause(event: Event) {
      if (!(event instanceof TransitionEvent) || event.propertyName !== 'translate') return;
      element.removeEventListener('transitionstart', pause);
      const cell = event.target as HTMLElement;
      for (const animation of cell.getAnimations()) {
        animation.pause();
        animation.currentTime = Number(animation.effect!.getTiming().duration) / 2;
      }
      cell.dataset.moving = 'true';
    }
    element.addEventListener('transitionstart', pause);
    element.addEventListener('animationstart', event => {
      if (event instanceof AnimationEvent && event.animationName === 'capture') element.dataset.captured = 'true';
    });
  });
  await square(page, 1, 0);
  await expect(board).toHaveAttribute('data-captured', 'true');
  const cannon = board.locator('[data-moving=true]');
  await expect(cannon).toHaveText('炮');
  const bounds = (await board.boundingBox())!;
  const center = () => cannon.evaluate(el => {
    const { y, height } = el.getBoundingClientRect();
    return y + height / 2;
  });
  const row = (y: number) => bounds.y + gridToPixel(1, y).y * bounds.width / BOARD_WIDTH;
  const midway = await center();
  expect(midway).toBeGreaterThan(row(0));
  expect(midway).toBeLessThan(row(7));
  await button(page, '悔棋').click();
  await expect.poll(async () => Math.abs(await center() - row(7))).toBeLessThan(1);
  await expect(board.locator('.stone')).toHaveCount(32);
  await expect(board.locator('.impact')).toHaveCount(0);
});

test('手机上关闭特效后刷新仍生效，系统减少动效时优先遵循系统设置', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  const scene = page.locator('.river-scene');
  const toggle = page.getByRole('switch', { name: '首页与技能特效' });
  await expect(scene).toBeVisible();
  await button(page, '声音设置').click();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await button(page, '声音设置').click();
  await expect(scene).toHaveCount(0);
  await toggle.click();
  await expect(scene).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(toggle).toBeDisabled();
  await expect(scene).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(toggle).toBeChecked();
  await expect(scene).toBeVisible();
});

test('减少动态效果时直接落子，棋盘不启动过渡动画', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startLocal(page);
  const board = page.getByTestId('chess-board');
  await square(page, 1, 7);
  await square(page, 1, 0);
  await expect(page.getByText('(1 步)')).toBeVisible();
  expect(await board.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(board.locator('.stone:visible')).toHaveCount(31);
  await square(page, 2, 3);
  await square(page, 2, 5);
  await expect(page.getByText('(2 步)')).toBeVisible();
  await expect(board.locator('.skill-fx')).toHaveCount(0);
});

test('无效房间可返回首页', async ({ page }) => {
  await page.goto('/room/missing');
  await expect(page.getByRole('alert')).toHaveText('房间不存在或已过期');
  await page.getByRole('link', { name: '返回首页' }).click();
  await expect(button(page, '联机对弈')).toBeVisible();
});

async function startOnline(red: Page, black: Page, redHero = '张良', blackHero = '项羽') {
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '创建房间').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await expect(red.getByLabel('房间链接')).toHaveValue(red.url());
  await black.goto(red.url());
  await takeSeat(black);
  await button(red, redHero).click();
  await button(black, blackHero).click();
  await Promise.all([button(red, '确认选择').click(), button(black, '确认选择').click()]);
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await expect(black.getByText('对手回合 · 红方')).toBeVisible();
}

test('计时局从教程查己方武将，对方仍可落子，关掉教程后继续对局', async ({ page: red, browser }) => {
  const black = await browser.newPage({ viewport: { width: 320, height: 660 } });
  await startOnline(red, black);
  await button(black, '教程').click();
  const tutorial = black.getByRole('dialog', { name: '游戏教程' });
  await expect(tutorial).toContainText('联机棋钟继续计时');
  await expect(button(black, '项羽')).toHaveAttribute('aria-pressed', 'true');
  await square(red, 0, 6);
  await square(red, 0, 5);
  await expect(black.getByText('(1 步)')).toBeVisible();
  await button(black, '关闭教程').click();
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await black.close();
});

test('双韩信各留中兵，点兵后刷新仍禁首手吃将，中路走空后可飞将', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black, '韩信', '韩信');
  for (const page of [red, black]) {
    await expect(page.getByText('双韩信 · 各留一枚中兵')).toBeVisible();
    for (const text of ['兵', '卒']) await expect(page.locator('.stone-cell').getByText(text, { exact: true })).toHaveCount(1);
    await expect(page.locator('.stone.checked')).toHaveCount(0);
  }
  await red.getByRole('button', { name: /点兵/ }).click();
  await square(red, 0, 5);
  await expect(red.getByRole('status', { name: '双方兵符' })).toContainText('兵符 × 1');
  await red.reload();
  await square(red, 4, 9);
  await expect(red.getByText('红方首手不能吃将')).toBeVisible();
  await expect(red.locator('.stone.target')).toHaveCount(0);
  for (const [player, side] of [[red, '红'], [black, '黑']] as const) {
    await expect(player.getByText('您的回合 · ' + side + '方')).toBeVisible();
    await square(player, 4, 6);
    await square(player, 4, 5);
    await button(player, '结束回合').click();
  }
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await square(red, 4, 5);
  await square(red, 4, 4);
  await button(red, '结束回合').click();
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await square(black, 8, 9);
  await square(black, 8, 8);
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await square(red, 4, 4);
  await square(red, 3, 4);
  await button(red, '结束回合').click();
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await square(black, 4, 9);
  await expect(black.locator('.stone.target')).toHaveText('帅');
  await square(black, 4, 0);
  for (const page of [red, black]) await expect(page.getByText('黑方获胜')).toBeVisible();
  await black.reload();
  await button(red, '悔棋').click();
  await button(black, '同意悔棋').click();
  for (const page of [red, black]) await expect(page.getByText('游戏进行中')).toBeVisible();
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await black.close();
});

test('联机技能特效随棋盘翻转，两端都能在动画结束前继续下棋', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black, '项羽');
  for (const player of [red, black]) {
    await player.addStyleTag({ content: '.skill-fx { animation-play-state: paused !important; }' });
  }
  await square(red, 2, 6);
  await square(red, 2, 4);
  for (const [player, x, y] of [[red, 2, 4], [black, 6, 5]] as const) {
    const effect = player.locator('.skill-fx[data-skill="xiangyu_beishui"]');
    const point = gridToPixel(x, y);
    await expect(effect.locator('.skill-seal')).toHaveText('红');
    await expect(effect.locator('.shockwave.inner').locator('..'))
      .toHaveAttribute('transform', `translate(${point.x} ${point.y})`);
    await expect(effect).toHaveCSS('pointer-events', 'none');
  }
  await square(black, 0, 6);
  await square(black, 0, 5);
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await expect(red.locator('.skill-fx')).toHaveCount(0);
  await expect(black.locator('.skill-fx')).toHaveCount(0);
  await black.close();
});

test('建房选黑方和超快棋，手机开局可见双钟，换手加秒且刷新不重置', async ({ page: black, browser }) => {
  await black.setViewportSize({ width: 375, height: 780 });
  await openHome(black);
  await button(black, '联机对弈').click();
  await expect(black.getByRole('button', { name: /^快棋/ })).toHaveAttribute('aria-pressed', 'true');
  await button(black, '黑方后手').click();
  await black.getByRole('button', { name: /^超快棋/ }).click();
  await button(black, '创建房间').click();
  await expect(black.getByText('等待对手加入')).toBeVisible();
  await expect(button(black, '黑方后手')).toHaveAttribute('aria-pressed', 'true');
  const red = await browser.newPage();
  await red.goto(black.url());
  await takeSeat(red);
  await expect(red.getByText('5 分钟 + 3 秒')).toBeVisible();
  await expect(red.getByRole('timer')).toHaveCount(0);
  await button(red, '刘邦').click();
  await button(black, '项羽').click();
  await Promise.all([button(red, '确认选择').click(), button(black, '确认选择').click()]);
  const redTime = black.getByRole('timer', { name: '红方剩余时间' });
  const blackTime = black.getByRole('timer', { name: '黑方剩余时间' });
  await expect(redTime).toBeInViewport();
  await expect(redTime).toHaveText(/^04:/);
  await expect(blackTime).toHaveText('05:00');
  const seconds = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const before = seconds(await redTime.innerText());
  await square(red, 0, 6);
  await square(red, 0, 5);
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  const after = await redTime.innerText();
  expect(seconds(after)).toBeGreaterThan(before);
  await expect(blackTime).toHaveText(/^04:/);
  await black.reload();
  await expect(blackTime).toHaveText(/^04:/);
  await expect(redTime).toHaveText(after);
  await red.close();
});

test('首页续局和跨设备召回都保留原来的执方、兵符和棋谱', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black, '韩信');
  const roomURL = red.url();
  await red.getByRole('button', { name: /点兵/ }).click();
  await square(red, 0, 5);
  await expect(red.getByText('兵符 × 1')).toBeVisible();
  await square(red, 0, 5);
  await square(red, 0, 4);
  await button(red, '结束回合').click();
  await expect(black.getByText('(1 步)')).toBeVisible();
  await red.getByRole('link', { name: '返回首页' }).click();
  const invite = button(black, '邀请对手回来');
  await expect(invite).toBeVisible();
  await expect(button(red, '继续未完成的对局')).toContainText('红方 · 韩信 · 1 步');
  const nextTab = await red.context().newPage();
  await red.close();
  await nextTab.goto('/');
  await button(nextTab, '继续未完成的对局').click();
  await expect(nextTab).toHaveURL(roomURL);
  await expect(nextTab.getByText('兵符 × 1')).toBeVisible();
  await expect(invite).toHaveCount(0);
  await nextTab.getByRole('link', { name: '返回首页' }).click();
  await invite.click();
  const link = black.getByLabel('续局链接');
  await expect(link).toHaveValue(/#resume=[\w-]{43}$/);
  const url = await link.inputValue();
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await phone.goto(url);
  await expect(phone).toHaveURL(roomURL);
  await expect(black.getByRole('dialog')).toBeVisible();
  await button(phone, '恢复对局').click();
  await expect(phone.getByText('兵符 × 1')).toBeVisible();
  await expect(phone.getByText('(1 步)')).toBeVisible();
  await expect(black.getByRole('dialog')).toHaveCount(0);
  await square(black, 0, 6);
  await square(black, 0, 5);
  await expect(phone.getByText('您的回合 · 红方')).toBeVisible();
  await expect(phone.getByText('(2 步)')).toBeVisible();
  await nextTab.reload();
  await expect.poll(() => nextTab.evaluate(() => localStorage.getItem('warlord-chess.resume'))).toBeNull();
  await expect(button(nextTab, '继续未完成的对局')).toHaveCount(0);
  await nextTab.goto(url);
  await button(nextTab, '恢复对局').click();
  await expect(nextTab.getByRole('alert')).toContainText('链接已失效');
  await phone.close();
  await black.close();
});

test('网络恢复后自动补齐离线期间的棋谱和回合，结束后清除续局入口', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black);
  await black.context().setOffline(true);
  await expect(black.getByRole('alert')).toContainText('重连');
  await square(red, 0, 6);
  await square(red, 0, 5);
  await expect(red.getByText('(1 步)')).toBeVisible();
  await black.context().setOffline(false);
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await expect(black.getByText('(1 步)')).toBeVisible();
  await expect(black.getByRole('alert')).toHaveCount(0);
  await button(black, '认输').click();
  await button(black, '确认认输').click();
  await expect(red.getByText('红方获胜')).toBeVisible();
  for (const player of [red, black]) {
    expect(await player.evaluate(() => localStorage.getItem('warlord-chess.resume'))).toBeNull();
  }
  await black.close();
});

test('换设备时即使续局响应丢失，也能找回已准备的座位', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '创建房间').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await takeSeat(black);
  await button(black, '项羽').click();
  await button(black, '确认选择').click();
  await expect(red.getByText('对手已就绪')).toBeVisible();
  await black.getByRole('link', { name: '返回首页' }).click();
  await button(red, '邀请对手回来').click();
  const link = red.getByLabel('续局链接');
  await expect(link).toBeVisible();
  const phone = await browser.newPage();
  let claims = 0;
  await phone.route('**/api/room', async route => {
    if (route.request().postDataJSON().op !== 'resume') return route.continue();
    await route.fetch();
    claims++;
    return route.abort();
  });
  await phone.goto(await link.inputValue());
  await button(phone, '恢复对局').click();
  await expect(button(phone, '取消准备')).toBeEnabled();
  await expect(phone.getByText('已就绪 · 项羽')).toBeVisible();
  expect(claims).toBe(1);
  await phone.close();
  await black.close();
});

test('选将时撤回再同意换边，保留已准备的武将并按新视角行棋', async ({ page: host, browser }) => {
  const guest = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true });
  await openHome(host);
  await button(host, '联机对弈').click();
  await button(host, '创建房间').click();
  await expect(host.getByText('等待对手加入')).toBeVisible();
  await guest.goto(host.url());
  await takeSeat(guest);
  await button(guest, '刘邦').tap();
  await button(host, '项羽').click();
  await button(host, '确认选择').click();
  await expect(guest.getByText('对手已就绪')).toBeVisible();
  await button(guest, '红方先手').tap();
  const dialog = host.getByRole('dialog', { name: '换边请求' });
  await expect(dialog).toContainText('您将执黑后手');
  await expect(button(guest, '确认选择')).toBeDisabled();
  await button(guest, '撤回换边请求').tap();
  await expect(dialog).toBeHidden();
  await expect(button(guest, '黑方后手')).toHaveAttribute('aria-pressed', 'true');
  await button(guest, '红方先手').tap();
  await button(host, '同意换边').click();
  await expect(button(guest, '红方先手')).toHaveAttribute('aria-pressed', 'true');
  await expect(guest.getByText('已选择 · 刘邦')).toBeVisible();
  await expect(guest.getByText('对手已就绪')).toBeVisible();
  await expect(button(host, '黑方后手')).toHaveAttribute('aria-pressed', 'true');
  await expect(host.getByText('已就绪 · 项羽')).toBeVisible();
  await button(guest, '确认选择').tap();
  await expect(guest.getByText('您的回合 · 红方')).toBeVisible();
  await expect(host.getByText('对手回合 · 红方')).toBeVisible();
  await square(guest, 0, 6);
  await square(guest, 0, 5);
  await expect(host.getByText('您的回合 · 黑方')).toBeVisible();
  await square(host, 0, 6);
  await square(host, 0, 5);
  await expect(guest.getByText('(2 步)')).toBeVisible();
  await guest.close();
});

test('刷新后可以取消准备再换将，双方看到的就绪状态同步', async ({ page: red, browser }) => {
  const black = await browser.newPage({ viewport: { width: 320, height: 600 }, hasTouch: true });
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '创建房间').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await takeSeat(black);
  await button(red, '韩信').click();
  await button(black, '项羽').tap();
  await button(black, '确认选择').tap();
  await expect(red.getByText('对手已就绪')).toBeVisible();
  await black.reload();
  await expect(button(black, '张良')).toBeDisabled();
  await button(black, '取消准备').tap();
  await expect(red.getByText('对手选将中')).toBeVisible();
  await expect(red.getByText('已选择 · 韩信')).toBeVisible();
  await expect(black.getByText('已选择 · 项羽')).toBeVisible();
  await button(black, '张良').tap();
  await button(black, '确认选择').tap();
  await expect(red.getByText('对手已就绪')).toBeVisible();
  await button(red, '确认选择').click();
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await expect(black.getByText('黑方 · 张良', { exact: true })).toBeVisible();
  await expect(button(black, '取消准备')).toHaveCount(0);
  await black.close();
});

test('联机对弈支持黑方视角、刷新恢复、悔棋、重开和重选', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black);
  const skill = red.getByRole('button', { name: /决胜/ });
  await expect(skill).toBeEnabled();
  await square(red, 0, 6);
  await square(red, 0, 5);
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await square(black, 0, 6);
  await square(black, 0, 5);
  await expect(red.getByText('(2 步)')).toBeVisible();
  await black.reload();
  await expect(black.getByText('(2 步)')).toBeVisible();
  await button(black, '悔棋').click();
  await button(red, '同意悔棋').click();
  for (const page of [red, black]) await expect(page.getByText('(1 步)')).toBeVisible();
  await button(red, '重开').click();
  await button(black, '同意重新开始').click();
  for (const page of [red, black]) await expect(page.getByText('(0 步)')).toBeVisible();
  await expect(skill).toBeEnabled();
  await button(black, '重选武将').click();
  await button(red, '同意重选').click();
  for (const page of [red, black]) await expect(button(page, '张良')).toBeVisible();
  await black.close();
});

test('满员链接允许第三人观战，提和仍须经对方同意', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black);
  const third = await browser.newPage();
  await third.goto(red.url());
  await expect(third.getByRole('alert')).toHaveText('房间已满');
  await third.getByRole('link', { name: '进入观战' }).click();
  await expect(third.getByText('观战中')).toBeVisible();
  await expect(third.getByText('红方行棋')).toBeVisible();
  await button(red, '提和').click();
  await button(black, '拒绝').click();
  await expect(red.getByText('对方拒绝了提和请求')).toBeVisible();
  await button(black, '提和').click();
  await button(red, '同意和棋').click();
  for (const page of [red, black, third]) await expect(page.getByText('平局', { exact: true })).toBeVisible();
  await expect(third.getByRole('dialog')).toHaveCount(0);
  await third.close();
  await black.close();
});

test('观战链接同步选将、落子、翻转、悔棋和离线，不修改座位或续局记录', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  const viewer = await browser.newPage({ viewport: { width: 375, height: 810 } });
  const operations: string[] = [];
  viewer.on('request', req => {
    if (new URL(req.url()).pathname === '/api/room') operations.push(req.postDataJSON().op);
  });
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '创建房间').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await takeSeat(black);
  await button(red, '邀请观战').click();
  const link = await red.getByLabel('观战链接').inputValue();
  expect(link).toBe(red.url() + '?watch=1');
  await expect(red.locator('.recall-sheet svg').last()).toBeVisible();
  await button(red, '关闭').click();
  await viewer.goto(link);
  await expect(viewer.getByText('等待双方选将')).toBeVisible();
  await button(red, '张良').click();
  await expect(viewer.getByText('张良')).toBeVisible();
  await expect(viewer.getByText('红方 · 选将中')).toBeVisible();
  await button(red, '确认选择').click();
  await expect(viewer.getByText('红方 · 已就绪')).toBeVisible();
  await expect(viewer.getByText('张良')).toBeVisible();
  await button(black, '项羽').click();
  await button(black, '确认选择').click();
  const board = viewer.getByTestId('chess-board');
  await expect(board).toHaveAttribute('aria-disabled', 'true');
  await expect(viewer.getByRole('timer')).toHaveCount(2);
  await expect(viewer.locator('.match-tools')).toHaveCount(0);
  await expect(viewer.locator('.skill-action:enabled')).toHaveCount(0);
  await expect(viewer.getByText('红方 - 张良')).toBeVisible();
  // A normal Playwright locator click waits for aria-disabled to clear.
  // Send a real pointer press to the red pawn even while the board is read-only.
  await expect(board.locator('canvas').first()).toBeVisible();
  const rect = (await board.boundingBox())!;
  const pawn = gridToPixel(0, 6);
  await viewer.mouse.click(rect.x + pawn.x * rect.width / BOARD_WIDTH, rect.y + pawn.y * rect.width / BOARD_WIDTH);
  await expect(viewer.locator('.stone.selected')).toHaveCount(0);
  await button(viewer, '翻转棋盘').click();
  await expect(button(viewer, '翻转棋盘')).toHaveAttribute('aria-pressed', 'true');
  await square(red, 0, 6);
  await square(red, 0, 5);
  await expect(viewer.getByText('(1 步)')).toBeVisible();
  await viewer.reload();
  await expect(viewer.getByText('黑方行棋')).toBeVisible();
  await button(red, '悔棋').click();
  await button(black, '同意悔棋').click();
  await expect(viewer.getByText('(0 步)')).toBeVisible();
  await black.getByRole('link', { name: '返回首页' }).click();
  await expect(viewer.getByText('黑方（离线）')).toBeVisible();
  await expect(button(viewer, '邀请对手回来')).toHaveCount(0);
  await expect(button(red, '邀请对手回来')).toBeVisible();
  expect(await viewer.evaluate(() => localStorage.getItem('warlord-chess.resume'))).toBeNull();
  expect(await viewer.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await viewer.getByRole('link', { name: '返回首页' }).click();
  await expect(viewer).toHaveURL('/');
  expect(new Set(operations)).toEqual(new Set(['spectate']));
  await viewer.close();
  await black.close();
});

test('房间聊天同步三方身份、语音和表情，观战刷新去重且不打断棋手选子', async ({ page: red, browser }) => {
  const black = await browser.newPage({ viewport: { width: 320, height: 660 } });
  await startOnline(red, black);
  const viewer = await browser.newPage({ viewport: { width: 375, height: 810 } });
  const count = red.getByLabel('观战人数');
  await expect(count).toContainText('0');
  await square(red, 0, 6);
  await viewer.goto(red.url() + '?watch=1');
  await expect(count).toContainText('1');
  await viewer.reload();
  await expect(viewer.getByLabel('观战人数')).toContainText('1');
  await button(viewer, '房间聊天').click();
  await viewer.getByLabel('聊天内容').fill('大家好 <b>加油</b>');
  await viewer.getByLabel('聊天内容').press('Enter');
  const log = (page: Page) => page.getByRole('log', { name: '聊天记录' });
  await expect(log(viewer)).toContainText('大家好 <b>加油</b>');
  await expect(red.getByLabel('未读消息')).toHaveText('1');
  await expect(red.locator('.stone.selected')).toHaveCount(1);
  await button(black, '房间聊天').click();
  await expect(log(black)).toContainText('观众');
  await button(black, '表情').click();
  await button(black, '厉害').click();
  await expect(log(viewer)).toContainText('黑方');
  await expect(log(viewer)).toContainText('厉害');
  await expect(black.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(320);
  await button(black, '语音自动播放').click();
  const clips: string[] = [];
  black.on('request', req => { if (req.url().includes('/audio/chat/')) clips.push(req.url()); });
  await button(red, '房间聊天').click();
  await expect(log(red)).toContainText('厉害');
  const audio = viewer.waitForResponse(r => r.url().endsWith('/audio/chat/nice.mp3'));
  await button(red, '好棋！').click();
  await expect(log(black)).toContainText('红方');
  await expect(log(black)).toContainText('好棋！');
  expect((await audio).ok()).toBe(true);
  expect(clips).toEqual([]);
  await button(black, '播放语音 好棋！').click();
  await expect.poll(() => clips.length).toBe(1);
  await button(red, '关闭聊天').click();
  await square(red, 0, 5);
  await expect(viewer.getByText('(1 步)')).toBeVisible();
  await viewer.reload();
  await button(viewer, '房间聊天').click();
  await expect(log(viewer)).toContainText('好棋！');
  await button(viewer, '关闭聊天').click();
  await viewer.getByRole('link', { name: '返回首页' }).click();
  await expect(count).toContainText('0');
  await viewer.close();
  await black.close();
});

test('关闭观战的房间不提供邀请，直接打开观战地址也无法读取', async ({ page, browser }) => {
  await openHome(page);
  await button(page, '联机对弈').click();
  await page.getByRole('checkbox', { name: /允许持房间链接/ }).uncheck();
  await button(page, '创建房间').click();
  await expect(page.getByText('等待对手加入')).toBeVisible();
  const guest = await browser.newPage();
  await guest.goto(page.url());
  await takeSeat(guest);
  await expect(button(page, '刘邦')).toBeVisible();
  await expect(button(page, '邀请观战')).toHaveCount(0);
  const third = await browser.newPage();
  await third.goto(page.url() + '?watch=1');
  await expect(third.getByRole('alert')).toContainText('暂时无法观战');
  await expect(third.getByTestId('chess-board')).toHaveCount(0);
  await third.close();
  await guest.close();
});

test('技能标签支持悬停和键盘查看，Esc 只收起解释', async ({ page }) => {
  await openHome(page);
  await button(page, '武将图鉴').click();
  await button(page, '樊哙').click();
  const tip = page.getByRole('tooltip');
  await button(page, '限定技能说明').nth(1).hover();
  await expect(tip).toHaveText('每局最多生效一次。');
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await expect(page.getByRole('dialog', { name: '武将图鉴' })).toBeVisible();
  await button(page, '觉醒技能说明').focus();
  await expect(tip).toHaveText('达成指定条件后解锁。');
  await page.keyboard.press('Tab');
  await expect(tip).toHaveText('每局最多生效一次。');
  await page.keyboard.press('Tab');
  await expect(tip).toBeHidden();
  await button(page, '关闭').click();
  await button(page, '玩法说明').click();
  await expect(page.getByRole('link', { name: '查看图文玩法指南（PDF）' })).toHaveAttribute('href', '/guide-v0.6.pdf');
  await button(page, '被动技能说明').hover();
  await expect(tip).toHaveText('满足条件时自动生效。');
  await page.locator('.kind-tip').hover();
  await expect(tip).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(tip).toBeHidden();
});

test.describe('触屏技能标签', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 660 } });

  test('查看可用和禁用技能不发动技能，也不中断选点', async ({ page }) => {
    await openHome(page);
    await button(page, '同屏对弈').tap();
    await button(page, '韩信').tap();
    const locked = button(page, '锁定技能说明');
    const tip = page.getByRole('tooltip');
    await locked.tap();
    await expect(tip).toHaveText('满足条件时必须结算。');
    await expect(page.locator('.kind-tip')).toBeInViewport({ ratio: 1 });
    await locked.tap();
    await expect(tip).toBeHidden();
    await button(page, '刘邦').tap();
    await button(page, '开始游戏').tap();
    await locked.tap();
    await expect(tip).toContainText('必须结算');
    await expect(button(page, '取消选择')).toBeHidden();
    await expect(page.getByText('兵符 × 2')).toBeVisible();
    await expect(page.getByRole('button', { name: /用兵/ })).toBeDisabled();
    await button(page, '限定技能说明').tap();
    await expect(tip).toContainText('每局最多生效一次');
    await page.getByText('发动', { exact: true }).tap();
    await expect(tip).toBeHidden();
    await button(page, '被动技能说明').tap();
    await expect(tip).toContainText('自动生效');
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await expect(button(page, '取消选择')).toBeVisible();
  });
});

test('手机查看武将，取消选点，再点兵、换位和悔棋', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await openHome(page);
  await button(page, '武将图鉴').click();
  await button(page, '韩信').click();
  await expect(page.locator('.skill-list').getByText('益善')).toBeVisible();
  await expect(button(page, '试听益善')).toBeVisible();
  await expect(page.getByRole('dialog').locator('img')).toHaveCount(7);
  await expect.poll(() => page.locator('.hero-grid img').evaluateAll(imgs =>
    imgs.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await button(page, '关闭').click();
  await button(page, '同屏对弈').click();
  await button(page, '韩信').click();
  await button(page, '刘邦').click();
  await button(page, '开始游戏').click();
  const recruit = page.getByRole('button', { name: /点兵/ });
  await expect(recruit).toBeInViewport();
  await recruit.click();
  await button(page, '取消选择').click();
  await expect(page.getByText('兵符 × 2')).toBeVisible();
  await recruit.click();
  await square(page, 0, 5);
  await expect(page.getByText('兵符 × 1')).toBeVisible();
  await expect(page.getByRole('button', { name: /用兵/ })).toBeDisabled();
  await square(page, 1, 9);
  await square(page, 2, 7);
  await page.getByRole('button', { name: /用兵/ }).click();
  await square(page, 0, 5);
  await expect(page.getByText('选择与兵卒换位的棋子')).toBeVisible();
  await button(page, '上一步').click();
  await expect(page.getByText('选择己方兵卒')).toBeVisible();
  await square(page, 0, 5);
  await square(page, 0, 9);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(page.getByText('兵符 × 1')).toBeVisible();
  await button(page, '悔棋').click();
  await button(page, '悔棋').click();
  await expect(page.getByText('兵符 × 2')).toBeVisible();
  await button(page, '技能说明').click();
  await expect(page.getByText(/开局只留中兵/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('联机连走与选择目标在双方同步，黑方刷新后保留技能消耗', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '创建房间').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await takeSeat(black);
  await button(red, '张良').click();
  await button(black, '樊哙').click();
  await Promise.all([button(red, '确认选择').click(), button(black, '确认选择').click()]);
  await square(red, 4, 9);
  await square(red, 4, 8);
  await expect(black.getByText(/运筹 · 可再移动/)).toBeVisible();
  await expect(button(black, '跳过')).toHaveCount(0);
  await button(red, '跳过').click();
  const exchange = black.getByRole('button', { name: /舞剑/ });
  await exchange.click();
  await square(black, 1, 9);
  await square(black, 1, 0);
  await expect(red.getByText('樊哙 · 舞剑')).toBeVisible();
  await black.reload();
  await expect(exchange).toBeDisabled();
  await expect(exchange).toContainText('已使用');
  await button(black, '悔棋').click();
  await button(red, '同意悔棋').click();
  await expect(exchange).toBeEnabled();
  await black.close();
});

test('决胜开局即可发动，额外走将与运筹后仍能正常行动', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '张良').click();
  await button(page, '韩信').click();
  await button(page, '开始游戏').click();
  const skill = page.getByRole('button', { name: /决胜/ });
  await skill.click();
  await expect(skill).toContainText('已使用');
  await expect(page.locator('.stone.selected')).toHaveText('帅');
  await square(page, 4, 8);
  await expect(page.getByText(/运筹 · 可再移动/)).toBeVisible();
  await button(page, '跳过').click();
  await expect(page.getByText('红方行棋')).toBeVisible();
  await square(page, 0, 6);
  await square(page, 0, 5);
  await expect(page.getByText('黑方行棋')).toBeVisible();
});

test('萧何归位后选定一子，成也标记跟随吃子和追加移动', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '萧何').click();
  await button(page, '刘邦').click();
  await button(page, '开始游戏').click();
  // 黑炮吃掉红马。红方选另一侧的炮与阵亡的马，黑炮随后让出马的原位。
  for (const [x, y] of [[0, 6], [0, 5], [1, 2], [1, 9]]) await square(page, x, y);
  await page.getByRole('button', { name: /月下/ }).click();
  await square(page, 7, 7);
  await button(page, '红马 · 8路').click();
  await square(page, 1, 9);
  await square(page, 1, 8);
  const choice = page.getByText(/成也 · 从归位两子中选定一子/);
  await expect(choice).toBeVisible();
  await expect(page.locator('.stone.target')).toHaveCount(2);
  await square(page, 7, 7);
  await expect(page.getByText('红方行棋')).toBeVisible();
  const marked = page.locator('.stone:has(.chengye-mark)');
  await expect(marked).toHaveText('炮成');
  await button(page, '悔棋').click();
  await expect(choice).toBeVisible();
  await expect(marked).toHaveCount(0);
  await square(page, 7, 7);
  await square(page, 7, 7);
  await square(page, 7, 0);
  await expect(page.getByText(/成也 · 可再走一步/)).toBeVisible();
  await square(page, 7, 1);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await expect(marked).toHaveText('炮成');
});

test('虞姬失马，原位被占时可在忠贞弃掉的另一匹马的原位种花', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await button(page, '虞姬').click();
  await button(page, '开始游戏').click();
  await square(page, 1, 7);
  await square(page, 1, 0);
  await expect(page.getByText(/忠贞 · 再移除一枚同名子/)).toBeVisible();
  await square(page, 7, 0);
  await expect(page.getByText(/花魂 · 选同名棋子原位种花/)).toBeVisible();
  await square(page, 7, 0);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await expect(page.locator('.stone-cell:not(.impact) .stone').filter({ hasText: '马' })).toHaveCount(2);
  for (const [x, y] of [[4, 3], [4, 4], [4, 6], [4, 5]]) await square(page, x, y);
  await button(page, '换成马').click();
  await square(page, 8, 2);
  const resting = page.locator('.stone .resting-mark');
  await expect(resting).toHaveCount(2);
  for (const [x, y] of [[7, 0], [8, 2]]) {
    await square(page, x, y);
    await expect(page.getByText('花魂 · 此子下回合可行动')).toBeVisible();
    await expect(page.locator('.stone.target')).toHaveCount(0);
  }
  await square(page, 0, 3);
  await square(page, 0, 4);
  await expect(resting).toHaveCount(0);
  await expect(page.getByText('红方行棋')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(resting).toHaveCount(2);
});

test('横屏手机可以同时看到全盘与技能按钮', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await startLocal(page);
  await expect(page.getByTestId('chess-board')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: /亲征/ })).toBeInViewport({ ratio: 1 });
});

test('虞姬吃掉敌卒后，直接轮到对方行棋，不能种花', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '虞姬').click();
  await button(page, '刘邦').click();
  await button(page, '开始游戏').click();
  for (const y of [6, 5, 3, 4, 5, 4]) await square(page, 0, y);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await expect(page.getByText(/花魂 · 选同名棋子原位种花/)).toHaveCount(0);
});

async function plantBlackFlower(page: Page) {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await button(page, '虞姬').click();
  await button(page, '开始游戏').click();
  // 红炮移到 A7。红兵吃掉走出 A3 的黑卒，黑方弃 I3 卒后在 A3 种花。
  for (const [x, y] of [
    [1, 7], [0, 7], [6, 3], [6, 4],
    [0, 6], [0, 5], [0, 3], [0, 4],
    [0, 5], [0, 4], [8, 3],
  ]) await square(page, x, y);
  await expect(page.getByText(/花魂 · 选同名棋子原位种花/)).toBeVisible();
  await square(page, 0, 3);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await square(page, 4, 3);
  await square(page, 4, 4);
}

test('虞姬刎别可重选第一兵，选齐两兵后一起移除并正常行棋', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await openHome(page);
  for (const name of ['同屏对弈', '刘邦', '虞姬', '开始游戏']) await button(page, name).click();
  // 红炮吃中卒，黑方忠贞弃边卒，随后上士成为红炮吃将的炮架。
  for (const [x, y] of [[1, 7], [4, 7], [0, 3], [0, 4], [4, 7], [4, 3], [0, 4]]) await square(page, x, y);
  await button(page, '跳过').click();
  for (const [x, y] of [[3, 0], [4, 1], [4, 3], [4, 0]]) await square(page, x, y);
  const first = page.getByText('黑方 · 刎别 · 选择第一枚兵抵命');
  const pawns = page.locator('.stone-cell:not(.impact) .stone').filter({ hasText: '卒' });
  const cannons = page.locator('.stone-cell:not(.impact) .stone[data-side="red"]').filter({ hasText: '炮' });
  await expect(first).toBeVisible();
  await expect(pawns).toHaveCount(3);
  await square(page, 2, 3);
  await expect(page.getByText('黑方 · 刎别 · 选择第二枚兵抵命')).toBeVisible();
  await expect(pawns).toHaveCount(3);
  await expect(cannons).toHaveCount(2);
  await button(page, '上一步').click();
  await expect(first).toBeVisible();
  await square(page, 8, 3);
  await square(page, 6, 3);
  await expect(pawns).toHaveCount(1);
  await expect(cannons).toHaveCount(1);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await square(page, 2, 3);
  await square(page, 2, 4);
  await expect(page.getByText('红方行棋')).toBeVisible();
});

test('虞姬失卒种花，等对手走完再换兵、复制并悔棋', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await plantBlackFlower(page);
  await square(page, 0, 4);
  await square(page, 1, 4);
  await button(page, '换成兵').click();
  const copy = page.getByText(/忠贞 · 选空位复制新子/);
  await expect(copy).toBeVisible();
  await square(page, 0, 4);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  const soldiers = page.locator('.stone-cell:not(.impact) .stone').filter({ hasText: '卒' });
  await expect(soldiers).toHaveCount(5);
  await button(page, '悔棋').click();
  await expect(copy).toBeVisible();
  await expect(soldiers).toHaveCount(4);
});

test('敌炮隔兵吃车经过虞姬的花，结算忠贞后不能换兵', async ({ page }) => {
  await plantBlackFlower(page);
  await square(page, 0, 7);
  await square(page, 0, 0);
  await expect(page.getByText(/忠贞 · 再移除一枚同名子/)).toBeVisible();
  await square(page, 8, 0);
  await expect(page.getByText(/花魂 · 选同名棋子原位种花/)).toBeVisible();
  await button(page, '跳过').click();
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await expect(button(page, '换成兵')).toHaveCount(0);
});

test('刘邦走出九宫，次回合亲征锁将，悔棋可还原沿途棋子', async ({ page }) => {
  await startLocal(page);
  for (const [x, y] of [
    [4, 9], [4, 8], [0, 3], [0, 4],
    [4, 8], [3, 8], [0, 4], [0, 5],
    [3, 8], [2, 8], [8, 3], [8, 4],
  ]) await square(page, x, y);
  const pull = page.getByRole('button', { name: /亲征/ });
  await pull.click();
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await expect(page.locator('.skills').getByText('亲征 · 将帅只能飞将')).toBeVisible();
  const pieces = page.locator('.stone-cell:not(.impact) .stone');
  await expect(pieces).toHaveCount(30);
  await square(page, 2, 0);
  await expect(page.getByText(/暂无可走位置/)).toBeVisible();
  await button(page, '悔棋').click();
  await expect(pieces).toHaveCount(32);
  await expect(pull).toBeEnabled();
});

test('亲征锁将后红方移炮露帅，黑方仍可点选飞将反吃', async ({ page }) => {
  await startLocal(page);
  for (const [x, y] of [
    [4, 9], [4, 8], [7, 2], [4, 2],
    [4, 8], [5, 8], [0, 3], [0, 4],
    [5, 8], [6, 8], [2, 3], [2, 4],
    [6, 8], [7, 8], [8, 3], [8, 4],
  ]) await square(page, x, y);
  await page.getByRole('button', { name: /亲征/ }).click();
  await expect(page.locator('.skills').getByText('亲征 · 将帅只能飞将')).toBeVisible();
  for (const [x, y] of [[0, 4], [0, 5], [7, 7], [6, 7]]) await square(page, x, y);
  await square(page, 7, 0);
  await expect(page.locator('.stone.target')).toHaveText('帅');
  await square(page, 7, 8);
  await expect(page.getByText('黑方获胜')).toBeVisible();
});

test('对手无需展开武将就能看到韩信兵符，点兵、失马和刷新同步更新', async ({ page: red, browser }) => {
  const black = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await startOnline(red, black, '韩信');
  const markers = (page: Page) => page.getByRole('status', { name: '双方兵符' });
  const check = async (count: number) => {
    for (const page of [red, black]) {
      await expect(markers(page)).toContainText('红方韩信');
      await expect(markers(page)).toContainText('兵符 × ' + count);
      await expect(markers(page).locator('.filled')).toHaveCount(count);
    }
  };
  await check(2);
  await expect(markers(black)).toBeInViewport({ ratio: 1 });
  await expect(black.locator('details.opponent')).not.toHaveAttribute('open');
  for (const x of [0, 2]) {
    await red.getByRole('button', { name: /点兵/ }).click();
    await square(red, x, 5);
    await check(x === 0 ? 1 : 0);
  }
  await square(red, 1, 9);
  await square(red, 2, 7);
  await button(red, '结束回合').click();
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await check(0);
  await square(black, 1, 7);
  await square(black, 1, 0);
  await check(1);
  await black.reload();
  await check(1);
  await black.close();
});

test('新擂主、随机抽取、升难度和个人战绩可在手机上使用', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openHome(page);
  await button(page, 'AI 对战').click();
  await button(page, '随机擂主').click();
  await expect(button(page, '擂主项羽')).toHaveAttribute('aria-pressed', 'false');
  await button(page, '擂主韩信').click();
  await button(page, '黑方后手').click();
  await button(page, '新手').click();
  await button(page, '开始挑战').click();
  await expect(page.getByText('您的回合 · 黑方')).toBeVisible({ timeout: 12000 });
  await button(page, '认输').click();
  await button(page, '确认认输').click();
  await button(page, '挑战普通').click();
  await expect(page.getByRole('heading', { name: 'AI · 普通', level: 1 })).toBeVisible();
  await page.reload();
  await button(page, '玩家档案').click();
  const record = page.locator('.battle-summary').filter({ hasText: '本机 AI 战绩' });
  await record.locator('summary').click();
  await expect(record).toContainText('0 胜 1 负 0 和');
  await expect(record.getByRole('row').filter({ hasText: '韩信' }).locator('td')).toHaveText(['韩信', '1', '0', '0%']);
});

test('舞剑开局只可选车马炮士象，对方必须选同类子', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '樊哙').click();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await page.getByRole('button', { name: /舞剑/ }).click();
  const targets = page.locator('.stone.target');
  await expect(targets).toHaveCount(10);
  await expect(targets.filter({ hasText: /兵|帅/ })).toHaveCount(0);
  await square(page, 1, 9);
  await expect(targets).toHaveText(['马', '马']);
  await square(page, 7, 0);
  await expect(page.getByText('樊哙 · 舞剑')).toBeVisible();
});

test('红方先跳马后，黑方樊哙的舞剑仍不可选将或卒', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await button(page, '樊哙').click();
  await button(page, '开始游戏').click();
  await square(page, 1, 9);
  await square(page, 2, 7);
  await page.getByRole('button', { name: /舞剑/ }).click();
  await expect(page.locator('.stone.target')).toHaveCount(10);
  await expect(page.locator('.stone.target').filter({ hasText: /卒|将/ })).toHaveCount(0);
  await square(page, 1, 2);
  await expect(page.locator('.stone.target')).toHaveText(['炮', '炮']);
});

test('项羽过河后能连吃两子，第二步可吃马', async ({ page }) => {
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '项羽').click();
  await button(page, '刘邦').click();
  await button(page, '开始游戏').click();
  for (const [x, y] of [[2,6], [2,4], [1,0], [2,2], [2,4], [2,3]]) await square(page, x, y);
  await expect(page.getByText('背水 · 此兵可再行动一步，可吃子')).toBeVisible();
  await expect(page.locator('.stone.target')).toHaveText('马');
  await square(page, 2, 2);
  await expect(page.getByText('黑方行棋')).toBeVisible();
  await expect(page.locator('.stone-cell:not(.impact) .stone')).toHaveCount(30);
});
