import { expect, test, type Page } from '@playwright/test';
import { openHome } from './home';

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
  await expect(page.getByText('微信登录暂未开放')).toBeVisible();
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
  await expect(other.getByText('1 / 63 关')).toBeVisible();
  await button(other, '排行榜').click();
  await expect(other.locator('.rank-table tr[data-mine=true]')).toContainText('赤壁客');
  await button(other, '我的档案').click();
  const replacement = await backup(other, true);
  await button(other, '切换游客').click();
  await button(other, '确认退出').click();
  await expect(other.getByLabel('公开昵称')).not.toHaveValue('赤壁客');
  await restore(other, code);
  await expect(other.getByRole('alert')).toContainText('恢复码无效');
  await expect(other.getByText('0 / 63 关')).toBeVisible();
  await button(other, '取消').click();
  await restore(other, replacement);
  await expect(other.getByText('1 / 63 关')).toBeVisible();
  await other.reload();
  await button(other, '玩家档案').click();
  await expect(other.getByLabel('公开昵称')).toHaveValue('赤壁客');
  await other.close();
  await page.reload();
  await button(page, '玩家档案').click();
  await expect(page.getByText('1 / 63 关')).toBeVisible();
});

test('微信授权模拟回跳后清理地址，切回游客并保持首页可用', async ({ page }) => {
  const state = 'wc' + 'f'.repeat(98);
  let signedIn = false;
  await page.route('**/api/leaderboard', async route => {
    const request = route.request().postDataJSON();
    const user = { name: '云端棋友', wechat: true, backedUp: false, progress: {} };
    if (request.op === 'wechatStart') return route.fulfill({ json: { url: 'https://open.weixin.qq.com/connect/qrconnect?state=' + state } });
    if (request.op === 'wechatFinish') {
      expect(request.state).toBe(state);
      expect(request.code).toBe('mocked');
      signedIn = true;
      return route.fulfill({ json: { ...user, key: 'd1_' + 'c'.repeat(64) } });
    }
    if (request.op === 'logout') signedIn = false;
    if (request.op === 'profile') return route.fulfill({ json: { mode: 'qr', progress: {}, ...(signedIn ? user : {}) } });
    return route.fulfill({ json: { ok: true } });
  });
  await openHome(page);
  const origin = new URL(page.url()).origin;
  await page.route('https://open.weixin.qq.com/**', route => route.fulfill({
    status: 302, headers: { Location: origin + '/?code=mocked&state=' + state },
  }));
  await button(page, '玩家档案').click();
  await button(page, '微信登录').click();
  await button(page, '前往微信授权').click();
  await expect(button(page, '玩家档案')).toContainText('云端棋友');
  expect(new URL(page.url()).search).toBe('');
  await button(page, '玩家档案').click();
  await expect(page.getByText('微信已绑定')).toBeVisible();
  await button(page, '切换游客').click();
  await button(page, '确认退出').click();
  await expect(page.getByText('游客档案')).toBeVisible();
  await button(page, '关闭').click();
  await expect(button(page, 'AI 对战')).toBeEnabled();
});
