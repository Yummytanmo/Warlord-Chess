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

test('默认每次进入都展示，支持复制群号、手动重看和取消今日静默', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: '游戏公告' });
  await expect(dialog.getByText('v' + release.version)).toBeVisible();
  await expect(dialog.getByText(release.feature.title, { exact: true })).toBeVisible();
  const highlights = dialog.locator('.sheet-body > .release-changes');
  for (const update of release.updates) await expect(highlights.getByText(update.title, { exact: true })).toBeVisible();
  await expect(highlights).toContainText('AI 升级');
  await expect(highlights).toContainText('好友观战');
  await expect(dialog.getByRole('link', { name: '加入 QQ 群' })).toHaveAttribute('href', feedbackGroup.url);
  await expect(dialog.getByLabel('QQ 群号')).toHaveValue(feedbackGroup.number);
  await dialog.getByRole('button', { name: '复制群号' }).click();
  await expect(dialog.getByText('已复制')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(feedbackGroup.number);
  await dialog.getByRole('button', { name: '知道了' }).click();
  await page.reload();
  await expect(dialog).toBeVisible();
  const mute = dialog.getByRole('checkbox', { name: '不再提醒' });
  await expect(mute).not.toBeChecked();
  await mute.check();
  await page.keyboard.press('Escape');
  await page.reload();
  const trigger = page.getByRole('button', { name: '公告与反馈' });
  await expect(trigger).toBeVisible();
  await expect(dialog).toBeHidden();
  await trigger.click();
  await expect(mute).toBeChecked();
  await mute.uncheck();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.reload();
  await dialog.getByRole('button', { name: '关闭公告' }).click();
  await expect(dialog).toBeHidden();
});

test('读过旧公告仍能看到最新正式版，历史页也能勾选今日静默', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.evaluate(id => localStorage.setItem('warlord-chess.announcement', id), release.id);
  await page.reload();
  const latest = page.getByRole('dialog', { name: '游戏公告' });
  const history = page.getByRole('dialog', { name: '历史公告' });
  await expect(latest.getByText('v' + release.version)).toBeVisible();
  await expect(latest.getByRole('heading', { name: 'AI 对战 三位新擂主' })).toBeVisible();
  const title = latest.getByText('三位新擂主', { exact: true });
  await expect(title.evaluate(async el => {
    await document.fonts.ready;
    return el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight));
  })).resolves.toBe(true);
  await expect(latest).not.toContainText(/测试版|β/);
  await expect(latest).toContainText('韩信、张良、樊哙');
  await expect(latest).toContainText('126 关');
  await expect(latest.getByText('本机战绩')).toBeVisible();
  await latest.getByRole('button', { name: '历史公告' }).click();
  await history.getByText('AI 对战（测试版）').click();
  await expect(history.getByText(/挑战项羽、刘邦、虞姬/)).toBeVisible();
  await history.locator('summary').filter({ hasText: '虞姬登场' }).click();
  await expect(history.getByText(/己子被吃后，可在其初始空位种花/)).toBeVisible();
  expect(await history.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await history.getByRole('button', { name: '返回最新公告' }).click();
  await expect(latest.getByText('v' + release.version)).toBeInViewport();
  await latest.getByRole('button', { name: '历史公告' }).click();
  expect(await history.locator('footer').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await history.getByRole('checkbox', { name: '不再提醒' }).check();
  await history.getByRole('button', { name: '知道了' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '公告与反馈' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '公告与反馈' }).click();
  await expect(latest.getByText('v' + release.version)).toBeVisible();
});

test('当天手动查看平衡性调整，观战仅在亮点中，历史日志保持原样', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('warlord-chess.announcement', new Date().toDateString()));
  await page.goto('/');
  await page.getByRole('button', { name: '公告与反馈' }).click();
  await page.getByText('平衡性调整', { exact: true }).click();
  const log = page.locator('.release-log');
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
  await expect(previous).toContainText('全局首步前不能同时移除双方中兵');
  for (const title of ['韩信 · 点兵', '樊哙 · 舞剑', '虞姬 · 花魂', '虞姬 · 刎别', '韩信 · 益善', '萧何 · 成也', '将帅照面']) {
    await expect(previous.getByText(title, { exact: true })).toBeVisible();
  }
  await expect(log).toContainText('敌炮越过也算');
  await expect(log).toContainText('被将军不扣兵');
  await expect(log).toContainText('被「亲征」锁住也能飞将');
  expect(await log.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('button', { name: '历史公告' }).click();
  const dialog = page.getByRole('dialog', { name: '历史公告' });
  await dialog.locator('summary').filter({ hasText: '武将闯关' }).click();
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
  expect(await page.evaluate(() => localStorage.getItem('warlord-chess.announcement') === new Date().toDateString())).toBe(true);
});

test('按设备本地午夜恢复自动弹出，不等待满 24 小时', async ({ browser }) => {
  const page = await browser.newPage({ timezoneId: 'Asia/Shanghai' });
  await page.clock.setFixedTime(new Date('2026-12-19T23:59:00+08:00'));
  await page.goto('/');
  const mute = page.getByRole('checkbox', { name: '不再提醒' });
  await mute.check();
  await page.getByRole('button', { name: '关闭公告' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '公告与反馈' })).toBeVisible();
  await expect(mute).toBeHidden();
  await page.clock.setFixedTime(new Date('2026-12-20T00:01:00+08:00'));
  await page.reload();
  await expect(mute).toBeVisible();
  await expect(mute).not.toBeChecked();
  await page.close();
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
