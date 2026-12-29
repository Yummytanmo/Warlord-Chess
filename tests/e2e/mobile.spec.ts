import { expect, test, type Page } from '@playwright/test';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';
import { openHome } from './home';

test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: 'reduce' } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function expectOneScreen(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.documentElement;
    return [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight];
  })).toEqual([0, 0]);
}

async function startGame(page: Page) {
  await openHome(page);
  for (const name of ['同屏对弈', '韩信', '刘邦', '开始游戏']) await button(page, name).tap();
  await expect(page.getByTestId('chess-board').locator('canvas').first()).toBeVisible();
}

test('手机首页四种模式平级且和底栏同屏可见，输入房间码和继续对局不挤出屏幕', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHome(page);
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await expectOneScreen(page);
    for (const name of ['同屏对弈', 'AI 对战', '楚汉战役', '联机对弈', '历史对局', '玩法说明']) {
      await expect(button(page, name)).toBeInViewport({ ratio: 1 });
    }
    const styles = await page.locator('.modes .banner').evaluateAll(items => items.map(item => {
      const { fontSize, color } = getComputedStyle(item);
      return { fontSize, color, icon: getComputedStyle(item.querySelector('.mode-mark')!).width,
        glow: getComputedStyle(item, '::before').opacity };
    }));
    expect(styles).toEqual(Array(4).fill({ ...styles[0], glow: '0' }));
  }

  await button(page, '输入房间码加入').tap();
  const code = page.getByRole('textbox', { name: '房间码' });
  await expect(code).toBeFocused();
  await code.fill('123456');
  await expect(button(page, '加入')).toBeEnabled();
  await button(page, '取消输入').tap();

  await startGame(page);
  await button(page, '返回首页').tap();
  await button(page, '确认返回首页').tap();
  await page.setViewportSize({ width: 320, height: 568 });
  const resume = button(page, '继续本机对局');
  await expect(resume).toBeInViewport({ ratio: 1 });
  await expectOneScreen(page);
  await resume.tap();
  await expect(page.getByText('红方 - 韩信')).toBeVisible();
});

test('手机点选、横竖屏旋转和落子后棋盘及操作保持可见', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startGame(page);
  const board = page.getByTestId('chess-board');
  const canvas = board.locator('canvas').first();
  const tapSquare = async (x: number, y: number) => {
    const pos = gridToPixel(x, y);
    const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
    await board.tap({ position: { x: pos.x * scale, y: pos.y * scale } });
  };

  for (const [width, height] of [[390, 844], [844, 390], [375, 740], [375, 667], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await expectOneScreen(page);
    await expect(board).toBeInViewport({ ratio: 1 });
    const bounds = (await board.boundingBox())!;
    await expect.poll(async () => Math.abs((await canvas.boundingBox())!.width - bounds.width)).toBeLessThan(1);
    await tapSquare(1, 9);
    await expect(board.locator('.stone.selected')).toHaveText('马');
    await tapSquare(2, 7);
    await expect(button(page, '结束回合')).toBeInViewport({ ratio: 1 });
    expect((await board.boundingBox())!.y).toBeCloseTo(bounds.y, 0);
    for (const name of ['悔棋', '认输', '重开', '重选武将', '查看棋谱']) {
      await expect(button(page, name)).toBeInViewport({ ratio: 1 });
    }
    await button(page, '结束回合').tap();
    await expect(page.locator('.seat.black.moving')).toBeVisible();
    // 韩信的回合结束选择单独记谱，先撤回选择，再撤回走马。
    await button(page, '悔棋').tap();
    await expect(button(page, '结束回合')).toBeInViewport({ ratio: 1 });
    await button(page, '悔棋').tap();
    await expect(page.getByText('(0 步)')).toBeVisible();
  }

  await button(page, '认输').tap();
  await button(page, '确认认输').tap();
  await expect(button(page, '复盘本局')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.skills').first()).toBeHidden();
});
