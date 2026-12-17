import { expect, test } from '@playwright/test';
import { feedbackGroup, release } from '../../src/app/releaseNotes';

test('房间已过期时，同一次打开首页就能看到未读公告', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('warlord-chess.resume', JSON.stringify({
    roomId: '12345678-1234-1234-1234-123456789abc', sessionId: 'expired',
  })));
  await page.route('**/api/room', route => route.fulfill({ json: { success: false, error: 'room_not_found' } }));
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: '游戏公告' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('warlord-chess.resume'))).toBeNull();
});

test('新公告自动展示，支持复制群号、关闭、重看和下一期提醒', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: '游戏公告' });
  await expect(dialog.getByText('v' + release.version)).toBeVisible();
  await expect(dialog.getByText(release.feature.title, { exact: true })).toBeVisible();
  for (const update of release.updates) await expect(dialog.getByText(update.title)).toBeVisible();
  await expect(dialog.getByRole('link', { name: '加入 QQ 群' })).toHaveAttribute('href', feedbackGroup.url);
  await expect(dialog.getByLabel('QQ 群号')).toHaveValue(feedbackGroup.number);
  await dialog.getByRole('button', { name: '复制群号' }).click();
  await expect(dialog.getByText('已复制')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(feedbackGroup.number);
  await dialog.getByRole('button', { name: '知道了' }).click();
  await page.reload();
  const trigger = page.getByRole('button', { name: '公告与反馈' });
  await expect(trigger).toBeVisible();
  await expect(dialog).toBeHidden();
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.evaluate(() => localStorage.setItem('warlord-chess.announcement', 'older'));
  await page.reload();
  await dialog.getByRole('button', { name: '关闭公告' }).click();
  await expect(dialog).toBeHidden();
});

test('读过 v0.2 仍能看到 v0.3，回看历史不改变最新公告的已读状态', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('warlord-chess.announcement', '0.2-ai'));
  await page.reload();
  const latest = page.getByRole('dialog', { name: '游戏公告' });
  const history = page.getByRole('dialog', { name: '历史公告' });
  await expect(latest.getByText('v0.3')).toBeVisible();
  await expect(latest.getByRole('heading', { name: '新玩法 武将闯关' })).toBeVisible();
  await expect(latest).not.toContainText(/测试版|修复|修正|徽记|画像|立绘/);
  await expect(latest).toContainText('63 关');
  await expect(latest).toContainText('悔棋两次');
  await expect(latest).toContainText('绑定邮箱');
  await latest.getByRole('button', { name: '历史公告' }).click();
  await history.getByText('v0.2').click();
  await expect(history.getByText('镜像对战')).toBeVisible();
  await history.getByText('AI 对战（测试版）').click();
  await expect(history.getByText(/挑战项羽、刘邦、虞姬/)).toBeVisible();
  await history.locator('summary').filter({ hasText: '虞姬登场' }).click();
  await expect(history.getByText(/己子被吃后/)).toBeVisible();
  expect(await history.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await history.getByRole('button', { name: '返回最新公告' }).click();
  await expect(latest.getByText('v0.3')).toBeInViewport();
  await latest.getByRole('button', { name: '历史公告' }).click();
  await history.getByRole('button', { name: '知道了' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '公告与反馈' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '公告与反馈' }).click();
  await expect(latest.getByText('v0.3')).toBeVisible();
});

test('v0.3 已读玩家可在公告内展开武将更新日志，版本和已读标记保持不变', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('warlord-chess.announcement', '0.3-campaign'));
  await page.goto('/');
  await page.getByRole('button', { name: '公告与反馈' }).click();
  const dialog = page.getByRole('dialog', { name: '游戏公告' });
  await expect(dialog.getByText('v0.3')).toBeVisible();
  const toggle = dialog.locator('summary').filter({ hasText: '更新日志' });
  await expect(dialog.getByText('韩信 · 益善')).toBeHidden();
  await toggle.click();
  for (const skill of ['韩信 · 益善', '虞姬 · 花魂', '萧何 · 成也']) {
    await expect(dialog.getByText(skill)).toBeVisible();
  }
  await expect(dialog.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).resolves.toBe(true);
  await toggle.click();
  await expect(dialog.getByText('虞姬 · 花魂')).toBeHidden();
  await dialog.getByRole('button', { name: '知道了' }).click();
  expect(await page.evaluate(() => localStorage.getItem('warlord-chess.announcement'))).toBe('0.3-campaign');
});

test('小屏能查看加群码，剪贴板不可用时选中群号', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: '游戏公告' });
  await expect(dialog.getByRole('button', { name: '知道了' })).toBeInViewport({ ratio: 1 });
  const qr = dialog.locator('.feedback-group > svg');
  await dialog.locator('.feedback-group').scrollIntoViewIfNeeded();
  await expect(qr).toBeInViewport({ ratio: 1 });
  await dialog.getByRole('button', { name: '复制群号' }).click();
  await expect(dialog.getByText('请手动复制')).toBeVisible();
  const number = dialog.getByLabel('QQ 群号');
  await expect(number).toBeFocused();
  expect(await number.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd]))
    .toEqual([0, feedbackGroup.number.length]);
  expect(await dialog.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
