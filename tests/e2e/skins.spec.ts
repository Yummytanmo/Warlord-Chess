import { expect, test, type Page } from '@playwright/test';
import { openHome } from './home';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('公告预览棋种，游客验证后换装，本机对战生效，切回原木后保留选择', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const key = 'd1_' + 'd'.repeat(64);
  let pieceSkin: string | undefined;
  let reject = true;
  await page.route('**/api/leaderboard', route => {
    const req = route.request().postDataJSON();
    if (req.op === 'equip') {
      expect(req.key).toBe(key);
      if (reject) return route.fulfill({ status: 400, json: { error: '保存失败' } });
      pieceSkin = req.skin;
      return route.fulfill({ json: { ok: true } });
    }
    const bound = req.op === 'bindEmail' || req.key === key;
    return route.fulfill({ json: { key, name: '赤壁客', progress: {}, emailBound: bound, backedUp: false, pieceSkin } });
  });
  await page.goto('/');
  await button(page, '公告与反馈').click();
  await page.locator('.bulletin .gift-row').click();
  await expect(button(page, '绑定邮箱领棋子')).toBeInViewport({ ratio: 1 });
  await button(page, '预览兵 / 卒').click();
  await expect(page.locator('.piece-display .stone-glyph')).toHaveText(['兵', '卒']);
  await expect(button(page, '使用「赤金玄玉」')).toHaveCount(0);
  await button(page, '绑定邮箱领棋子').click();
  await page.getByLabel('邮箱地址').fill('guest@example.test');
  await page.getByLabel('邮箱验证码').fill('123456');
  await button(page, '确认绑定').click();
  await button(page, '使用「赤金玄玉」').click();
  await expect(page.getByRole('alert')).toContainText('保存失败');
  reject = false;
  await button(page, '使用「赤金玄玉」').click();
  await expect(button(page, '正在使用')).toBeDisabled();
  await button(page, '关闭').click();
  await button(page, '知道了').click();
  await page.reload();
  await expect(button(page, '玩家档案')).toBeVisible();
  await expect(page.locator('.gift-badge')).toHaveCount(0);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await expect(page.locator('[data-red-skin=jade] .stone[data-side=red]')).toHaveCount(16);
  await expect(page.locator('[data-black-skin=jade] .stone[data-side=black]')).toHaveCount(16);
  await page.reload();
  for (const name of ['同屏对弈', '经典象棋', '开始游戏']) await button(page, name).click();
  for (const side of ['red', 'black']) {
    const match = page.locator(`.match[data-${side}-skin=jade]`);
    const stones = match.locator(`.chess-board .stone[data-side=${side}]`);
    await expect(stones).toHaveCount(16);
    const material = await stones.first().evaluate(el => getComputedStyle(el).backgroundImage);
    await expect(match.locator(`.side-stone .stone[data-side=${side}]`)).toHaveCSS('background-image', material);
  }
  await page.reload();
  await button(page, '玩家档案').click();
  await button(page, '棋子外观').click();
  await page.getByRole('button', { name: /经典原木/ }).click();
  await button(page, '使用「经典原木」').click();
  await expect(button(page, '正在使用')).toBeDisabled();
  expect(pieceSkin).toBe('classic');
});

test('已有账号从注册礼直接登录可使用赠礼，切换游客后重新锁定', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const key = 'd1_' + 'e'.repeat(64);
  await page.route('**/api/leaderboard', route => {
    const req = route.request().postDataJSON();
    const bound = req.op === 'emailLogin' || req.key === key;
    return route.fulfill({ json: { key, name: '归来客', progress: {}, emailBound: bound, backedUp: false } });
  });
  await openHome(page);
  const stamp = page.locator('.preview-stamp');
  if (await stamp.count()) {
    await expect(stamp).toBeInViewport({ ratio: 1 });
    await expect(button(page, '注册礼')).toBeInViewport({ ratio: 1 });
    const box = (await stamp.boundingBox())!;
    const gift = (await button(page, '注册礼').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(gift.x + gift.width);
  }
  await button(page, '注册礼').click();
  await button(page, '已有账号登录').click();
  await page.getByLabel('邮箱地址').fill('guest@example.test');
  await page.getByLabel('邮箱验证码').fill('123456');
  await button(page, '登录').click();
  await expect(button(page, '使用「赤金玄玉」')).toBeVisible();
  await button(page, '我的档案').click();
  await button(page, '切换游客').click();
  await button(page, '确认退出').click();
  await expect(page.getByText('游客档案')).toBeVisible();
  await button(page, '棋子外观').click();
  await expect(button(page, '绑定邮箱领棋子')).toBeVisible();
});
