import { expect, test } from '@playwright/test';
import type { Report } from '../../src/types/admin';

const report: Report = {
  updated: '12-18 14:00:00',
  registered_total: 42,
  audience: {
    registered: { online: 2, visitors: 6, dau: 5, wau: 7, mau: 8, period_visitors: 10, period_active: 7 },
    guest: { online: 4, visitors: 12, dau: 8, wau: 13, mau: 15, period_visitors: 20, period_active: 13 },
  },
  live: { online_visitors: 6, playing_rooms: 2, waiting_rooms: 1, disconnected_rooms: 1 },
  daily: [17,18].map(day => ({ day: '2026-12-' + day, visitors: day, dau: day-5, wau: day+2, mau: day+5,
    registered_visitors: day === 17 ? 4 : 6, registered_dau: day === 17 ? 3 : 5,
    started: 4, finished: 3, online_games: 2, created_rooms: 5, paired_rooms: 3, local_games: 0,
    free_ai: 0, campaign_attempts: 2, campaign_clears: 1 })),
  matches: [
    { mode: 'online', human: null, difficulty: null, red: 'liubang', black: 'yuji', started: 4,
      finished: 3, red_wins: 2, black_wins: 1, seconds: 250 },
    { mode: 'campaign', human: 'black', difficulty: 'hard', red: 'xiangyu', black: 'yuji', started: 4,
      finished: 3, red_wins: 1, black_wins: 2, seconds: 500 },
  ],
  retention: [{ first_day: '2026-12-17', new_players: 10, day1_pct: 30, day7_pct: null }],
};

test('独立验证码登录、统计筛选、窄屏及退出，不上报游戏活跃', async ({ page }) => {
  const calls: number[] = [];
  const otherApis: string[] = [];
  let signedIn = false;
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (path.startsWith('/api/') && path !== '/api/admin') otherApis.push(path);
  });
  await page.route('**/api/admin', route => {
    const { op, days } = route.request().postDataJSON();
    if (op === 'login') signedIn = true;
    if (op === 'logout') signedIn = false;
    if (op === 'stats') {
      calls.push(days);
      return signedIn ? route.fulfill({ json: report }) : route.fulfill({ status: 401, json: {} });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto('/admin');
  await page.getByLabel('管理员邮箱').fill('admin@example.test');
  await page.getByRole('button', { name: '验证码登录' }).click();
  await page.getByText('发送验证码').click();
  await page.getByLabel('邮箱验证码').fill('12345678');
  await page.getByText('登录后台').click();
  await expect(page.getByText('实时在线 6')).toBeVisible();
  await expect(page.locator('.admin-kpis')).toContainText('注册用户总数42');
  await expect(page.locator('.admin-kpis')).toContainText('注册 5 · 游客 8');
  await expect(page.getByRole('row', { name: /注册用户/ }).getByRole('cell')).toHaveText(
    ['注册用户', '2', '6', '5', '7', '8', '10', '7', '70%']);
  await expect(page.getByRole('row', { name: /游客/ }).getByRole('cell')).toHaveText(
    ['游客', '4', '12', '8', '13', '15', '20', '13', '65%']);
  await page.getByLabel('统计周期').selectOption('30');
  await expect.poll(() => calls.at(-1)).toBe(30);
  const legend = page.locator('.admin-legend span');
  await page.getByLabel('趋势指标').selectOption('dau');
  await expect(legend).toHaveText(['注册用户 5', '游客 8']);
  await page.getByLabel('查看日期').press('Home');
  await expect(page.locator('h2').first()).toContainText('2026-12-17');
  await expect(legend).toHaveText(['注册用户 3', '游客 9']);
  await page.getByLabel('趋势指标').selectOption('visitors');
  await expect(legend).toHaveText(['注册用户 4', '游客 13']);
  await page.setViewportSize({ width: 320, height: 680 });
  for (const [tab, check] of [['活跃概览','每日对局'],['武将对阵','刘邦 对 虞姬'],['AI 与闯关','项羽'],['玩家留存','30%']]) {
    await page.getByText(tab, { exact: true }).first().click();
    await expect(page.getByText(check, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await expect(page.getByText('—', { exact: true })).toBeVisible();
  await page.getByText('退出').click();
  await expect(page.getByLabel('管理员邮箱')).toBeVisible();
  await expect(page.getByText('今日开局')).toHaveCount(0);
  expect(signedIn).toBe(false);
  expect(otherApis).toEqual([]);
});

test('密码登录可在新页面恢复，退出后重新打开需登录', async ({ context, page }) => {
  const cookie = '__Host-wc-admin=' + '1'.repeat(64);
  const password = 'example-only-password';
  let attempts = 0;
  await context.route('**/api/admin', async route => {
    const req = route.request();
    const body = req.postDataJSON();
    if (body.op === 'stats') {
      const ok = (await req.headerValue('cookie'))?.includes(cookie);
      return route.fulfill({ status: ok ? 200 : 401, json: ok ? report : {} });
    }
    if (body.op === 'login') {
      attempts++;
      if (body.password !== password) return route.fulfill({ status: 401, json: {} });
      expect(body).toEqual({ op: 'login', email: 'admin@example.test', password, remember: true });
    } else expect(body.op).toBe('logout');
    const age = body.op === 'login' ? 2592000 : 0;
    return route.fulfill({ json: {}, headers: { 'Set-Cookie': cookie + '; Max-Age=' + age + '; Path=/; Secure; HttpOnly; SameSite=Strict' } });
  });
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/admin');
  const remember = page.getByRole('checkbox', { name: /保持登录/ });
  await expect(remember).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByLabel('管理员邮箱').fill('admin@example.test');
  await page.getByLabel('登录密码').fill('wrong');
  await page.getByText('登录后台').click();
  await expect(page.getByRole('alert')).toContainText('邮箱或密码不正确');
  await page.getByLabel('登录密码').fill(password);
  await remember.check();
  await page.getByText('登录后台').click();
  await expect(page.getByText('实时在线 6')).toBeVisible();
  expect(await page.evaluate(() => document.cookie)).not.toContain('__Host-wc-admin');
  const next = await context.newPage();
  await page.close();
  await next.goto('/admin');
  await expect(next.getByText('实时在线 6')).toBeVisible();
  expect(attempts).toBe(2);
  await next.getByText('退出').click();
  await expect(next.getByLabel('管理员邮箱')).toBeVisible();
  await next.reload();
  await expect(next.getByLabel('登录密码')).toBeVisible();
});
