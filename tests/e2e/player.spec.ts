import { expect, test, type Page } from '@playwright/test';
import { openHome, squares } from './home';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function backup(page: Page, replace = false) {
  await button(page, replace ? '更换恢复码' : '生成恢复码').click();
  await button(page, '确认生成').click();
  const field = page.getByLabel('新恢复码');
  await expect(field).toBeVisible();
  const code = await field.inputValue();
  await button(page, '已保存，关闭').click();
  await expect(field).toHaveCount(0);
  return code;
}

async function restore(page: Page, code: string) {
  await button(page, '恢复档案').click();
  await page.getByLabel('输入恢复码').fill(code);
  await button(page, '确认恢复').click();
}

test('跨设备恢复游客、找回成绩、替换恢复码，退出只影响当前设备', async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHome(page);
  await button(page, '玩家档案').click();
  await expect(button(page, '绑定邮箱')).toBeVisible();
  await page.getByLabel('公开昵称').fill('赤壁客');
  await button(page, '保存').click();
  const code = await backup(page);
  // Use the same server replay path as the campaign without waiting for a full match.
  const won = await page.evaluate(async () => {
    const { key } = JSON.parse(localStorage.getItem('warlord-chess.player.v1')!);
    const actions = [[1,7,4,7],[0,3,0,4],[4,7,4,3],[3,0,4,1],[4,3,4,0]]
      .map(([x, y, tx, ty]) => ({ type: 'move', from: { x, y }, to: { x: tx, y: ty } }));
    const response = await fetch('/api/leaderboard', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'win', key, name: '赤壁客', stage: 'liubang/xiangyu/normal', actions }) });
    return response.ok;
  });
  expect(won).toBe(true);
  const other = await browser.newPage();
  await openHome(other);
  await button(other, '玩家档案').click();
  await restore(other, code.toLowerCase().replaceAll('-', ' '));
  await expect(other.getByLabel('公开昵称')).toHaveValue('赤壁客');
  await expect(other.getByText('1 / 126 关')).toBeVisible();
  await button(other, '排行榜').click();
  await expect(other.locator('.rank-table tr[data-mine=true]')).toContainText('赤壁客');
  await button(other, '我的档案').click();
  const replacement = await backup(other, true);
  await button(other, '切换游客').click();
  await button(other, '确认退出').click();
  await expect(other.getByLabel('公开昵称')).not.toHaveValue('赤壁客');
  await restore(other, code);
  await expect(other.getByRole('alert')).toContainText('恢复码无效');
  await expect(other.getByText('0 / 126 关')).toBeVisible();
  await button(other, '取消').click();
  await restore(other, replacement);
  await expect(other.getByText('1 / 126 关')).toBeVisible();
  await other.reload();
  await button(other, '玩家档案').click();
  await expect(other.getByLabel('公开昵称')).toHaveValue('赤壁客');
  await other.close();
  await page.reload();
  await button(page, '玩家档案').click();
  await expect(page.getByText('1 / 126 关')).toBeVisible();
});

test('游客可选绑邮箱，登录可用验证码或密码，失败时保留原档案', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const email = 'visitor@example.test';
  const password = 'example-only-passphrase';
  const code = '12345678';
  const profile = { key: 'd1_' + 'a'.repeat(64), name: '云中客', progress: { 'liubang/xiangyu/normal': 5 },
    backedUp: false, emailBound: true };
  const calls: string[] = [];
  await page.route('**/api/leaderboard', async route => {
    const req = route.request().postDataJSON();
    calls.push(req.op);
    if (req.op === 'profile') return route.fulfill({ json: req.key === profile.key ? profile :
      { progress: {}, emailBound: false, backedUp: false } });
    if (req.op === 'logout') return route.fulfill({ json: { ok: true } });
    expect(req.email).toBe(email);
    if (req.op === 'emailCode') {
      expect(req.purpose).toBe('bind');
      return route.fulfill({ json: { ok: true } });
    }
    if (req.op === 'bindEmail') {
      expect(req.newPassword).toBeUndefined();
      if (req.code !== code) return route.fulfill({ status: 400, json: { error: '验证码错误或已过期。' } });
      profile.name = req.name;
    } else if (req.op === 'setPassword') {
      expect(req).toMatchObject({ newPassword: password, code, key: profile.key });
      return route.fulfill({ json: { ok: true } });
    } else {
      expect(req.op).toBe('emailLogin');
      expect(req.proof).toEqual(calls.filter(op => op === 'emailLogin').length === 1 ? { password } : { code });
    }
    return route.fulfill({ json: profile });
  });
  await openHome(page);
  await expect(page.getByLabel('邮箱地址')).toHaveCount(0);
  await button(page, '玩家档案').click();
  const name = await page.getByLabel('公开昵称').inputValue();
  await button(page, '绑定邮箱').click();
  const address = page.getByLabel('邮箱地址');
  const otp = page.getByLabel('邮箱验证码');
  await address.fill(email);
  await button(page, '发送验证码').click();
  await expect(page.getByRole('button', { name: /秒后重发/ })).toBeDisabled();
  await otp.fill('000000');
  await button(page, '确认绑定').click();
  await expect(page.getByRole('alert')).toContainText('验证码错误');
  await expect(page.getByLabel('公开昵称')).toHaveValue(name);
  await otp.fill(code);
  await button(page, '确认绑定').click();
  await expect(page.getByText('邮箱已绑定', { exact: true })).toBeVisible();
  await button(page, '设置密码').click();
  await address.fill(email);
  await otp.fill(code);
  await page.getByLabel('设置登录密码').fill(password);
  await button(page, '确认设置').click();
  for (const byPassword of [true, false]) {
    await button(page, '切换游客').click();
    await button(page, '确认退出').click();
    await button(page, '邮箱登录').click();
    await address.fill(email);
    if (byPassword) {
      await button(page, '改用密码登录').click();
      await expect(otp).toHaveCount(0);
      await page.getByLabel('登录密码').fill(password);
    } else await otp.fill(code);
    await button(page, '登录').click();
    await expect(page.getByLabel('公开昵称')).toHaveValue(name);
    await expect(page.getByText('1 / 126 关')).toBeVisible();
  }
  const saved = await page.evaluate(() => localStorage.getItem('warlord-chess.player.v1'));
  for (const secret of [password, code, email]) expect(saved).not.toContain(secret);
});

test('本机保存的战役、棋谱与成就跟随档案，不带入其他游客', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    const key = 'warlord-chess.player.v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.battles.best = 3;
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await button(page, '楚汉战役').click();
  await button(page, '技能演练').click();
  await button(page, '开始战役').click();
  await page.locator('.skills:not(.compact) .skill-action').filter({ hasText: '舞剑' }).click();
  await squares(page, [7,9], [1,5], [1,7], [1,2]);
  await expect(page.getByText('战役告捷')).toBeVisible();
  await button(page, '返回首页').click();
  await button(page, '玩家档案').click();
  const code = await backup(page);
  const name = await page.getByLabel('公开昵称').inputValue();
  async function checkLibrary(count: number) {
    await button(page, '我的成就').click();
    await expect(page.locator('.medals li[data-earned=true]')).toHaveCount(2 * count);
    await button(page, '关闭').click();
    await button(page, '关闭').click();
    await button(page, '历史对局').click();
    await expect(page.locator('.saved-game')).toHaveCount(count);
    if (count) await expect(page.locator('.saved-game')).toContainText('鸿门赴宴');
    await button(page, '关闭历史对局').click();
    await button(page, '玩家档案').click();
  }
  await checkLibrary(1);
  await button(page, '切换游客').click();
  await button(page, '确认退出').click();
  await expect(page.getByLabel('公开昵称')).not.toHaveValue(name);
  await checkLibrary(0);
  await restore(page, code);
  await expect(page.getByLabel('公开昵称')).toHaveValue(name);
  await checkLibrary(1);
});
