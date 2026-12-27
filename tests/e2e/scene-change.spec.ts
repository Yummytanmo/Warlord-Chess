import { expect, test, type Page } from '@playwright/test';
import { openHome } from './home';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

test('同屏选将有进退过渡，开局整盘入场，返回首页可以继续', async ({ page }) => {
  await openHome(page);
  // Record starts even if the animation has finished by the next Playwright action.
  const animations = await page.evaluateHandle(() => {
    const seen: string[] = [];
    document.addEventListener('animationstart', event => {
      const el = event.target;
      if (!(el instanceof HTMLElement)) return;
      if (el.matches('.draft')) seen.push('draft-' + el.dataset.state);
      if (el.matches('.battle > .match')) seen.push('board');
      if (el.matches('.piece-layer .stone')) seen.push('piece');
      if (event.pseudoElement === '::view-transition-new(root)') seen.push('reveal');
    });
    return seen;
  });
  const started = () => animations.evaluate(seen => seen.slice());
  await button(page, '同屏对弈').click();
  await expect.poll(started).toContain('draft-open');
  await page.keyboard.press('Escape');
  await expect.poll(started).toContain('draft-closed');
  await expect(button(page, '同屏对弈')).toBeFocused();
  for (const name of ['同屏对弈', '项羽', '刘邦', '开始游戏']) await button(page, name).click();
  await expect(page.getByTestId('chess-board').locator('.stone')).toHaveCount(32);
  await expect.poll(started).toContain('board');
  if (await page.evaluate(() => 'startViewTransition' in document)) {
    await expect.poll(started).toContain('reveal');
  }
  expect(await started()).not.toContain('piece');
  await button(page, '返回首页').click();
  await button(page, '确认返回首页').click();
  await expect(button(page, '继续本机对局')).toBeVisible();
});

test('关闭动效后，选将和对局无需等待动画或屏幕快照', async ({ page }) => {
  await openHome(page);
  await button(page, '声音设置').click();
  await page.getByRole('switch', { name: '首页与技能特效' }).click();
  await button(page, '关闭声音设置').click();
  await page.evaluate(() => {
    document.startViewTransition = () => { throw new Error('关闭动效时不应请求快照'); };
  });
  await button(page, '同屏对弈').click();
  await expect(page.locator('.draft')).toHaveCSS('animation-duration', '0s');
  await button(page, '经典象棋').click();
  await button(page, '开始游戏').click();
  await expect(page.getByTestId('chess-board')).toBeVisible();
  await expect(page.locator('.battle > .match')).toHaveCSS('animation-duration', '0s');
});

test('浏览器无页面过渡 API 时，仍可开局并用键盘行棋', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'startViewTransition', { value: undefined });
  });
  await openHome(page);
  for (const name of ['同屏对弈', '经典象棋', '开始游戏']) await button(page, name).click();
  const board = page.getByTestId('chess-board');
  await expect(board.locator('.stone')).toHaveCount(32);
  await page.keyboard.press('Tab');
  await board.focus();
  for (const key of ['Enter', 'ArrowUp', 'Enter']) await board.press(key);
  await expect(page.getByText('(1 步)')).toBeVisible();
});
