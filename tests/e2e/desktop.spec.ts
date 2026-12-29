import { expect, test, type Locator } from '@playwright/test';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';
import { openHome } from './home';

const laptop = { width: 1440, height: 900 };
const desktop = { width: 2560, height: 1440 };
const ultrawide = { width: 3440, height: 1440 };

test('首页四个模式默认平级，高亮跟随鼠标和键盘', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHome(page);
  const modes = page.getByRole('navigation', { name: '开始对局' }).getByRole('button');
  const highlighted = () => modes.evaluateAll(items => items
    .filter(item => getComputedStyle(item, '::before').opacity === '1')
    .map(item => item.getAttribute('aria-label')));
  await expect(modes).toHaveCount(4);
  expect(await highlighted()).toEqual([]);
  for (const name of ['同屏对弈', 'AI 对战', '楚汉战役', '联机对弈']) {
    await page.getByRole('button', { name, exact: true }).hover();
    expect(await highlighted()).toEqual([name]);
  }
  await page.mouse.move(0, 0);
  expect(await highlighted()).toEqual([]);
  await modes.first().focus();
  await page.keyboard.press('ArrowLeft');
  expect(await highlighted()).toEqual(['联机对弈']);
  await modes.first().hover();
  expect(await highlighted()).toEqual(['同屏对弈']);
});

test('桌面界面大小即时应用、刷新后保留，手机使用自己的布局', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openHome(page);
  const settings = page.getByRole('button', { name: '声音设置', exact: true });
  const sizes = page.getByRole('group', { name: '界面大小' });
  const large = sizes.getByRole('button', { name: '大号' });
  const font = () => page.locator('.home-nav button').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize));

  const standard = await font();
  await settings.click();
  await expect(sizes.getByRole('button', { name: '自动' })).toHaveAttribute('aria-pressed', 'true');
  await sizes.getByRole('button', { name: '紧凑' }).click();
  await expect.poll(font).toBeLessThan(standard);
  await large.click();
  await expect.poll(font).toBeGreaterThan(standard);
  await page.reload();
  await settings.click();
  await expect(large).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sizes).toBeHidden();
  await page.setViewportSize(desktop);
  await expect(large).toHaveAttribute('aria-pressed', 'true');
});

test('桌面窗口放大后，首页、选将和棋盘同步放大，超宽屏仍能直接落子', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  async function checkResize(content: Locator, footer: Locator) {
    await page.setViewportSize(laptop);
    await expect(content).toBeInViewport({ ratio: 1 });
    const initial = (await content.boundingBox())!;
    await page.setViewportSize(desktop);
    await expect(content).toBeInViewport({ ratio: 1 });
    expect((await content.boundingBox())!.width).toBeGreaterThan(initial.width * 1.3);
    await expect(footer).toBeInViewport({ ratio: 1 });
  }

  await openHome(page);
  await checkResize(page.locator('.modes'), page.locator('.home-nav'));
  await button('同屏对弈').click();
  await button('刘邦').click();
  await button('项羽').click();
  await checkResize(page.locator('.draft-seats'), button('开始游戏'));
  await button('开始游戏').click();

  const board = page.getByTestId('chess-board');
  const canvas = board.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await checkResize(board, page.locator('.move-log'));
  await page.setViewportSize(ultrawide);
  await expect(board).toBeInViewport({ ratio: 1 });
  await expect(button('悔棋')).toBeInViewport({ ratio: 1 });
  const bounds = (await board.boundingBox())!;
  expect(Math.abs(bounds.x + bounds.width / 2 - ultrawide.width / 2)).toBeLessThan(ultrawide.width * .01);
  await expect.poll(async () => Math.abs((await canvas.boundingBox())!.width - bounds.width)).toBeLessThan(1);

  // 靠近棋盘右边缘落子，避免中心点掩盖缩放后的坐标偏差。
  const scale = bounds.width / BOARD_WIDTH;
  for (const row of [6, 5]) {
    const { x, y } = gridToPixel(8, row);
    await board.click({ position: { x: x * scale, y: y * scale } });
  }
  await expect(page.locator('.seat.black.moving')).toBeVisible();
  await expect(button('悔棋')).toBeEnabled();
});
