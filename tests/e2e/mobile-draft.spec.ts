import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHome } from './home';

test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: 'reduce' } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// tap 会自动滚动到目标，先检查按钮在当前视口内能否直接触及。
async function tap(page: Page, name: string) {
  const target = button(page, name);
  await expect(target).toBeInViewport({ ratio: 1 });
  await target.tap();
}

// Playwright 的 touchscreen 仅支持点按，用 Chromium 原生手势验证技能区允许手指滚动。
async function swipeUp(area: Locator) {
  const page = area.page();
  const session = await page.context().newCDPSession(page);
  const { x, y, width, height } = (await area.boundingBox())!;
  const point = (fraction: number) => ({ x: x + width / 2, y: y + height * fraction });
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(.9)] });
    for (const fraction of [.7, .5, .3, .1]) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(fraction)] });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}

test('小屏同屏选将能滑动长技能，换边和开局始终触手可及', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHome(page);
  await tap(page, '同屏对弈');
  const start = button(page, '开始游戏');
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(start).toBeDisabled();
  const top = (await start.boundingBox())!.y;
  await tap(page, '虞姬');
  const skills = page.locator('.skill-list');
  await expect(skills.getByText('忠贞', { exact: true })).toBeInViewport({ ratio: 1 });
  await swipeUp(skills);
  await expect(skills.getByText(/^将帅被吃时/)).toBeInViewport({ ratio: 1 });
  await expect(button(page, '红方 · 虞姬')).toBeInViewport({ ratio: 1 });
  await expect(start).toBeDisabled();
  expect((await start.boundingBox())!.y).toBeCloseTo(top, 0);

  await tap(page, '项羽');
  await tap(page, '交换先后手');
  await expect(button(page, '红方 · 项羽')).toBeInViewport({ ratio: 1 });
  await expect(button(page, '黑方 · 虞姬')).toBeInViewport({ ratio: 1 });
  await tap(page, '开始游戏');
  await expect(page.getByText('红方 - 项羽')).toBeVisible();
  await expect(page.getByText('黑方 - 虞姬')).toBeVisible();
});

test('手机 AI 选将切换模式后保留阵容，视口缩短仍可直接开局', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await tap(page, 'AI 对战');
  const start = button(page, '开始挑战');
  await expect(start).toBeInViewport({ ratio: 1 });
  const top = (await start.boundingBox())!.y;
  await tap(page, '虞姬');
  await tap(page, '擂主韩信');
  await tap(page, '困难');
  await tap(page, '技能对照');
  const comparison = page.getByRole('dialog', { name: '技能对照' });
  await expect(comparison.getByRole('heading', { level: 3 })).toHaveText([/^虞姬/, /^韩信/]);
  await tap(page, '关闭技能对照');
  await tap(page, '闯关模式');
  await expect(button(page, '开始闯关')).toBeInViewport({ ratio: 1 });
  await tap(page, '自由对战');
  expect((await start.boundingBox())!.y).toBeCloseTo(top, 0);

  await page.setViewportSize({ width: 390, height: 700 });
  for (const name of ['虞姬', '擂主韩信', '困难', '红方先手']) {
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(button(page, name)).toBeInViewport({ ratio: 1 });
  }
  await tap(page, '开始挑战');
  await expect(page.getByRole('heading', { level: 1, name: 'AI · 困难' })).toBeVisible();
  await expect(page.getByText('红方 - 虞姬')).toBeVisible();
  await expect(page.getByText('黑方 - 韩信')).toBeVisible();
});
