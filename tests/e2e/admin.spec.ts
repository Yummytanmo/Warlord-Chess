import { expect, test } from '@playwright/test';
import type { Report } from '../../src/types/admin';

const report: Report = {
  updated: '12-18 14:00:00',
  live: { online_visitors: 6, playing_rooms: 2, waiting_rooms: 1, disconnected_rooms: 1 },
  daily: [17,18].map(day => ({ day: '2026-12-' + day, visitors: day, dau: day-5, wau: day+2, mau: day+5,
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
  await page.getByText('发送验证码').click();
  await page.getByLabel('邮箱验证码').fill('12345678');
  await page.getByText('登录后台').click();
  await expect(page.getByText('实时在线 6')).toBeVisible();
  await page.getByLabel('统计周期').selectOption('30');
  await expect.poll(() => calls.at(-1)).toBe(30);
  await page.getByLabel('查看日期').press('Home');
  await expect(page.locator('h2').first()).toContainText('2026-12-17');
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
