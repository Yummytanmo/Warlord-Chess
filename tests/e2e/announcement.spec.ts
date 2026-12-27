import { expect, test } from '@playwright/test';
import { feedbackGroup, pastReleases, release } from '../../src/app/releaseNotes';

test('过期房间清理完成后，未读公告不会打断选将', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('warlord-chess.resume', JSON.stringify({
    roomId: '12345678-1234-1234-1234-123456789abc', sessionId: 'expired',
  })));
  await page.route('**/api/room', route => route.fulfill({ json: { success: false, error: 'room_not_found' } }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: '公告与反馈' })).toHaveAccessibleDescription('有未读公告');
  await page.getByRole('button', { name: '同屏对弈' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('warlord-chess.resume'))).toBeNull();
  await expect(page.getByRole('dialog', { name: '选择武将' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: '游戏公告' })).toHaveCount(0);
});

test('首次到访仅标记未读，点开按版本记已读，支持复制群号和重看', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const trigger = page.getByRole('button', { name: '公告与反馈' });
  const dialog = page.getByRole('dialog', { name: '游戏公告' });
  await expect(trigger).toHaveAttribute('data-unread', 'true');
  await expect(trigger).toHaveAccessibleDescription('有未读公告');
  await expect(dialog).toHaveCount(0);
  await trigger.click();
  await expect(dialog.getByText('v' + release.version)).toBeVisible();
  await expect(dialog.getByText(release.feature.title, { exact: true })).toBeVisible();
  const highlights = dialog.locator('.sheet-body > .release-changes');
  for (const update of release.updates) await expect(highlights.getByText(update.title, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: '加入 QQ 群' })).toHaveAttribute('href', feedbackGroup.url);
  await expect(dialog.getByLabel('QQ 群号')).toHaveValue(feedbackGroup.number);
  await dialog.getByRole('button', { name: '复制群号' }).click();
  await expect(dialog.getByText('已复制')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(feedbackGroup.number);
  await dialog.getByRole('button', { name: '知道了' }).click();
  await expect(trigger).not.toHaveAttribute('data-unread');
  expect(await page.evaluate(() => localStorage.getItem('warlord-chess.announcement'))).toBe(release.id);
  await page.reload();
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAccessibleDescription('');
  await expect(dialog).toBeHidden();
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(dialog).toBeHidden();
});

test('读过旧公告后新版本重新标记未读，小屏能切换历史和最新公告', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.evaluate(id => localStorage.setItem('warlord-chess.announcement', id), pastReleases[0].id);
  await page.reload();
  const trigger = page.getByRole('button', { name: '公告与反馈' });
  await expect(trigger).toHaveAttribute('data-unread', 'true');
  await trigger.click();
  const latest = page.getByRole('dialog', { name: '游戏公告' });
  const history = page.getByRole('dialog', { name: '历史公告' });
  await expect(latest.getByText('v' + release.version)).toBeVisible();
  await expect(latest.getByRole('heading', { name: release.feature.tag + ' ' + release.feature.title })).toBeVisible();
  const title = latest.getByText(release.feature.title, { exact: true });
  await expect(title.evaluate(async el => {
    await document.fonts.ready;
    return el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight));
  })).resolves.toBe(true);
  await expect(latest.getByText(release.feature.description)).toBeVisible();
  expect(await latest.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(latest).toContainText('v0.6');
  await expect(latest).toContainText('楚汉战役');
  await expect(latest).not.toContainText(/测试版|β/);
  await latest.getByRole('button', { name: '历史公告' }).click();
  await expect(history.getByText('v0.5 β')).toBeVisible();
  await history.getByText('AI 对战（测试版）').click();
  await expect(history.getByText(/挑战项羽、刘邦、虞姬/)).toBeVisible();
  await history.locator('summary').filter({ hasText: '虞姬登场' }).click();
  await expect(history.getByText(/己子被吃后，可在其初始空位种花/)).toBeVisible();
  expect(await history.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await history.getByRole('button', { name: '返回最新公告' }).click();
  await expect(latest.getByText('v' + release.version)).toBeInViewport();
  await latest.getByRole('button', { name: '历史公告' }).click();
  expect(await history.locator('footer').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await history.getByRole('button', { name: '知道了' }).click();
  await expect(trigger).not.toHaveAttribute('data-unread');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await trigger.click();
  await expect(latest.getByText('v' + release.version)).toBeVisible();
});

test('v0.4 平衡性调整和 v0.3 历史日志保持原样，旧版静默日期不会掩盖新公告', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('warlord-chess.announcement', new Date().toDateString()));
  await page.goto('/');
  const trigger = page.getByRole('button', { name: '公告与反馈' });
  await expect(trigger).toHaveAttribute('data-unread', 'true');
  await trigger.click();
  await page.getByRole('button', { name: '历史公告' }).click();
  const dialog = page.getByRole('dialog', { name: '历史公告' });
  const rivals = dialog.locator('.past-release').filter({ hasText: 'v0.4' });
  await rivals.locator('summary').filter({ hasText: '三位新擂主' }).click();
  await expect(rivals).toContainText('韩信能让兵和车换位，张良走将后还能调炮。对上樊哙');
  await expect(rivals).toContainText('126 关');
  for (const title of ['AI 升级', '好友观战', '本机战绩']) {
    await expect(rivals.getByText(title, { exact: true })).toBeVisible();
  }
  await rivals.getByText('平衡性调整', { exact: true }).click();
  const log = rivals.locator('.release-log');
  await expect(log).not.toContainText('观战');
  const latest = log.locator('section').first();
  const previous = log.locator('section').last();
  for (const title of ['项羽 · 背水', '项羽 · 霸王', '樊哙 · 舞剑', '虞姬 · 刎别', '虞姬 · 花魂']) {
    await expect(latest.getByText(title, { exact: true })).toBeVisible();
  }
  await expect(latest).toContainText('两步都能吃子');
  await expect(latest).toContainText('整局不能选将帅或兵卒');
  await expect(latest).toContainText('本回合不能行动');
  await expect(previous).toContainText('此前调整');
  await expect(previous.getByText('虞姬 · 刎别', { exact: true })).toHaveCount(0);
  await expect(previous).toContainText('全局首步前不能同时移除双方中兵');
  for (const title of ['韩信 · 点兵', '樊哙 · 舞剑', '虞姬 · 花魂', '韩信 · 益善', '萧何 · 成也', '将帅照面']) {
    await expect(previous.getByText(title, { exact: true })).toBeVisible();
  }
  await expect(log).toContainText('敌炮越过也算');
  await expect(log).toContainText('被将军不扣兵');
  await expect(log).toContainText('被「亲征」锁住也能飞将');
  expect(await log.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const campaign = dialog.locator('.past-release').filter({ hasText: 'v0.3' });
  await campaign.locator('summary').filter({ hasText: '武将闯关' }).click();
  const toggle = campaign.locator('summary').filter({ hasText: '更新日志' });
  await expect(campaign.getByText('韩信 · 益善')).toBeHidden();
  await toggle.click();
  for (const skill of ['韩信 · 益善', '虞姬 · 花魂', '萧何 · 成也']) {
    await expect(campaign.getByText(skill)).toBeVisible();
  }
  await expect(dialog.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).resolves.toBe(true);
  await toggle.click();
  await expect(campaign.getByText('虞姬 · 花魂')).toBeHidden();
  await dialog.getByRole('button', { name: '知道了' }).click();
  expect(await page.evaluate(() => localStorage.getItem('warlord-chess.announcement'))).toBe(release.id);
});

test('同一版本的已读标记跨天保留', async ({ browser }) => {
  const page = await browser.newPage({ timezoneId: 'Asia/Shanghai' });
  await page.clock.setFixedTime(new Date('2026-12-19T23:59:00+08:00'));
  await page.goto('/');
  const trigger = page.getByRole('button', { name: '公告与反馈' });
  await trigger.click();
  await page.getByRole('button', { name: '关闭公告' }).click();
  await page.clock.setFixedTime(new Date('2026-12-20T00:01:00+08:00'));
  await page.reload();
  await expect(trigger).toBeVisible();
  await expect(trigger).not.toHaveAttribute('data-unread');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.close();
});

test('小屏能查看加群码，剪贴板不可用时选中群号', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: '公告与反馈' }).click();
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
