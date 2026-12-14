import { expect, test, type Page } from '@playwright/test';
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
  await page.goto('/');
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await expect(page.getByText('红方 - 刘邦')).toBeVisible();
}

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

test('双方可单独换将，重新开局前可取消并保留棋谱', async ({ page }) => {
  await page.goto('/');
  await button(page, '同屏对弈').click();
  await button(page, '张良').click();
  await button(page, '项羽').click();
  await button(page, '红方 · 张良').click();
  await expect(button(page, '项羽')).toBeDisabled();
  await button(page, '刘邦').click();
  await expect(button(page, '黑方 · 项羽')).toBeVisible();
  await button(page, '开始游戏').click();
  await expect(page.getByText('红方 - 刘邦')).toBeVisible();
  await square(page, 1, 7);
  await expect(page.getByText('炮 · 绿点走，绿圈吃')).toBeVisible();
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
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await square(page, 1, 7);
  await square(page, 4, 7);
  await expect(page.getByText('(1 步)')).toBeVisible();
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

test('减少动态效果时直接落子，棋盘不启动过渡动画', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startLocal(page);
  const board = page.getByTestId('chess-board');
  await square(page, 1, 7);
  await square(page, 1, 0);
  await expect(page.getByText('(1 步)')).toBeVisible();
  expect(await board.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(board.locator('.stone:visible')).toHaveCount(31);
});

test('无效房间可返回首页', async ({ page }) => {
  await page.goto('/room/missing');
  await expect(page.getByRole('alert')).toHaveText('房间不存在或已过期');
  await page.getByRole('link', { name: '返回首页' }).click();
  await expect(button(page, '联机对弈')).toBeVisible();
});

async function startOnline(red: Page, black: Page) {
  await red.goto('/');
  await button(red, '联机对弈').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await expect(red.getByLabel('房间链接')).toHaveValue(red.url());
  await black.goto(red.url());
  await button(red, '张良').click();
  await button(black, '项羽').click();
  await Promise.all([button(red, '确认选择').click(), button(black, '确认选择').click()]);
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();
  await expect(black.getByText('对手回合 · 红方')).toBeVisible();
}

test('联机对弈支持黑方视角、刷新恢复、悔棋、重开和重选', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black);
  const skill = red.getByRole('button', { name: /决胜/ });
  await expect(skill).toBeDisabled();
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
  await expect(skill).toBeDisabled();
  await button(black, '重选武将').click();
  await button(red, '同意重选').click();
  for (const page of [red, black]) await expect(button(page, '张良')).toBeVisible();
  await black.close();
});

test('房间满员后拒绝第三人，提和须经对方同意', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await startOnline(red, black);
  const third = await browser.newPage();
  await third.goto(red.url());
  await expect(third.getByRole('alert')).toHaveText('房间已满');
  await third.close();
  await button(red, '提和').click();
  await button(black, '拒绝').click();
  await expect(red.getByText('对方拒绝了提和请求')).toBeVisible();
  await button(black, '提和').click();
  await button(red, '同意和棋').click();
  for (const page of [red, black]) await expect(page.getByText('平局', { exact: true })).toBeVisible();
  await black.close();
});

test('手机查看武将，取消选点，再点兵、换位和悔棋', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/');
  await button(page, '武将图鉴').click();
  await button(page, '韩信').click();
  await expect(page.getByText('益善')).toBeVisible();
  await expect(page.getByRole('dialog').locator('img')).toHaveCount(6);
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
  await expect(page.getByText('兵符 × 2')).toBeVisible();
  await button(page, '技能说明').click();
  await expect(page.getByText(/开局撤去五兵/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('联机连走与选择目标在双方同步，黑方刷新后保留技能消耗', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  await red.goto('/');
  await button(red, '联机对弈').click();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await button(red, '张良').click();
  await button(black, '樊哙').click();
  await Promise.all([button(red, '确认选择').click(), button(black, '确认选择').click()]);
  await square(red, 4, 9);
  await square(red, 4, 8);
  await expect(black.getByText(/运筹 · 可再走/)).toBeVisible();
  await expect(button(black, '跳过')).toHaveCount(0);
  await button(red, '跳过').click();
  const exchange = black.getByRole('button', { name: /舞剑/ });
  await exchange.click();
  await square(black, 0, 6);
  await square(black, 0, 3);
  await expect(red.getByText('樊哙 · 舞剑')).toBeVisible();
  await black.reload();
  await expect(exchange).toBeDisabled();
  await expect(exchange).toContainText('已使用');
  await button(black, '悔棋').click();
  await button(red, '同意悔棋').click();
  await expect(exchange).toBeEnabled();
  await black.close();
});

test('实战首次被将后可发动决胜，强制两步将帅且不会重复运筹', async ({ page }) => {
  await page.goto('/');
  await button(page, '同屏对弈').click();
  await button(page, '张良').click();
  await button(page, '韩信').click();
  await button(page, '开始游戏').click();
  const skill = page.getByRole('button', { name: /决胜/ });
  await expect(skill).toBeDisabled();
  await square(page, 4, 9);
  await square(page, 4, 8);
  await button(page, '跳过').click();
  await square(page, 1, 2);
  await square(page, 4, 2);
  await expect(page.getByText('将军', { exact: true })).toBeVisible();
  await expect(page.locator('.stone.checked')).toHaveText('帅');
  await skill.click();
  await expect(skill).toContainText('已使用');
  await expect(page.locator('.stone.selected')).toHaveText('帅');
  await square(page, 3, 8);
  await expect(page.locator('.stone.checked')).toHaveCount(0);
  await expect(page.getByText('决胜 · 请移动将帅')).toBeVisible();
  await expect(button(page, '跳过')).toHaveCount(0);
  await expect(page.locator('.stone.selected')).toHaveText('帅');
  await square(page, 3, 7);
  await expect(page.getByText('黑方行棋')).toBeVisible();
});

test('横屏手机可以同时看到全盘与技能按钮', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await startLocal(page);
  await expect(page.getByTestId('chess-board')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: /亲征/ })).toBeInViewport({ ratio: 1 });
});
