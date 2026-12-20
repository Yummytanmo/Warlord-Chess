import { expect, test, type Page } from '@playwright/test';
import { openHome, takeSeat } from './home';

async function launch(page: Page) {
  await page.getByRole('button', { name: '联机对弈', exact: true }).click();
  await page.getByRole('button', { name: '创建房间', exact: true }).click();
}
const waiting = (page: Page) => page.getByText('等待对手加入', { exact: true });
const path = '**/api/room';

test('禁用 WebSocket 仍能创建房间、扫码展示、输入房间码加入和选将', async ({ page, browser }) => {
  const guest = await browser.newPage();
  for (const client of [page, guest]) {
    await client.routeWebSocket(/.*/, route => route.close());
    await openHome(client);
  }
  await launch(page);
  await expect(waiting(page)).toBeVisible();
  await expect(page.locator('.invite-details svg')).toBeVisible();
  const black = page.getByRole('button', { name: '黑方后手' });
  await black.click();
  await expect(black).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(black).toHaveAttribute('aria-pressed', 'true');
  const code = await page.getByLabel('房间码').innerText();
  expect(code).toMatch(/^\d{6}$/);
  await guest.getByText('输入房间码加入').click();
  await guest.getByLabel('房间码').fill(code);
  await guest.getByRole('button', { name: '加入', exact: true }).click();
  await expect(guest).toHaveURL(page.url());
  await takeSeat(guest);
  for (const client of [page, guest]) await expect(client.getByText('选择武将', { exact: true })).toBeVisible();
  await expect(black).toHaveAttribute('aria-pressed', 'true');
  await expect(guest.getByRole('button', { name: '红方先手' })).toHaveAttribute('aria-pressed', 'true');
  await guest.close();
});

test('连接失败会重试，连续失败时提示服务问题，恢复后能再次建房', async ({ page }) => {
  let attempts = 0;
  await page.route(path, route => ++attempts <= 2 ? route.abort() : route.continue());
  await openHome(page);
  await launch(page);
  await expect(page.getByText('重连中…')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('联机服务暂不可用');
  expect(attempts).toBe(2);
  await launch(page);
  await expect(waiting(page)).toBeVisible();
});

test('取消连接不会留下排队的建房请求', async ({ page }) => {
  let attempts = 0;
  await page.route(path, route => {
    if (route.request().postDataJSON().op === 'create' && ++attempts === 1) return;
    return route.continue();
  });
  await openHome(page);
  await launch(page);
  await expect.poll(() => attempts).toBe(1);
  await page.getByRole('button', { name: '取消连接' }).click();
  await launch(page);
  await expect(waiting(page)).toBeVisible();
  expect(attempts).toBe(2);
});

test('服务端已建房但首个响应丢失，重试仍返回同一房间', async ({ page }) => {
  const rooms: string[] = [];
  await page.route(path, async route => {
    if (route.request().postDataJSON().op !== 'create') return route.continue();
    const response = await route.fetch();
    rooms.push((await response.json()).room.id);
    if (rooms.length === 1) return route.abort();
    return route.fulfill({ response });
  });
  await openHome(page);
  await launch(page);
  await expect(waiting(page)).toBeVisible();
  expect(rooms).toEqual([rooms[0], rooms[0]]);
  expect(page.url()).toContain(rooms[0]);
});

test('离线给出提示，恢复网络后自动同步对手加入', async ({ page, context, browser }) => {
  await openHome(page);
  await page.evaluate(() => {
    sessionStorage.setItem('chess_session_id', 'x'.repeat(160));
    sessionStorage.setItem('display_name', 'y'.repeat(70));
  });
  await context.setOffline(true);
  await launch(page);
  await expect(page.getByRole('alert')).toContainText('浏览器已离线');
  await context.setOffline(false);
  await launch(page);
  await expect(waiting(page)).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole('alert')).toContainText('重连');
  const guest = await browser.newPage();
  await guest.goto(page.url());
  await takeSeat(guest);
  await expect(guest.getByText('选择武将', { exact: true })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('选择武将', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await guest.close();
});

test('实时通知只触发 HTTPS 同步，断开推送后仍能靠轮询选将', async ({ page, browser }) => {
  let notify: (() => void) | undefined;
  let drop: (() => void) | undefined;
  let syncs = 0;
  await page.route(path, async route => {
    const command = route.request().postDataJSON();
    if (command.op === 'sync') syncs++;
    if (command.op !== 'join') return route.continue();
    const response = await route.fetch();
    const realtime = { url: 'https://test.supabase.co', key: 'public', topic: 'test-room' };
    await route.fulfill({ response, json: { ...await response.json(), realtime } });
  });
  await page.routeWebSocket('wss://test.supabase.co/**', ws => {
    if (drop) return void ws.close();
    ws.onMessage(message => {
      const [join, ref, topic, event] = JSON.parse(String(message));
      if (event !== 'phx_join') return;
      ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      notify = () => ws.send(JSON.stringify([null, null, topic, 'broadcast', {
        event: 'changed', type: 'broadcast', payload: { revision: 9999, status: 'ended' },
      }]));
      drop = () => void ws.close();
    });
  });
  await openHome(page);
  await launch(page);
  await expect(waiting(page)).toBeVisible();
  await expect.poll(() => !!notify && syncs > 0).toBe(true);
  const before = syncs;
  notify!();
  await expect.poll(() => syncs, { timeout: 1100 }).toBeGreaterThan(before);
  await expect(waiting(page)).toBeVisible();
  // Simulate a missed broadcast while the socket still looks healthy.
  const guest = await browser.newPage();
  await guest.goto(page.url());
  await takeSeat(guest);
  await expect(guest.getByText('选择武将', { exact: true })).toBeVisible();
  await expect(page.getByText('选择武将', { exact: true })).toBeVisible({ timeout: 3000 });
  drop!();
  const opponent = page.locator('.lobby header').getByRole('status');
  await expect(opponent).toHaveText('对手选将中');
  await page.getByRole('button', { name: '韩信', exact: true }).click();
  await guest.getByRole('button', { name: '项羽', exact: true }).click();
  await expect(opponent).toHaveText('对手选将中');
  await guest.getByRole('button', { name: '确认选择' }).click();
  await expect(guest.getByText('已就绪 · 项羽')).toBeVisible();
  await expect(opponent).toHaveText('对手已就绪', { timeout: 4000 });
  await expect(opponent).toBeInViewport();
  await expect(page.getByText('已选择 · 韩信')).toBeVisible();
  await guest.close();
});

test('房主从观战席建房，棋手让座后观众上场，原棋手留在观战席', async ({ page, browser }) => {
  const red = await browser.newPage();
  const black = await browser.newPage();
  const click = (client: Page, name: string) => client.getByRole('button', { name, exact: true }).click();
  await page.setViewportSize({ width: 360, height: 780 });
  await openHome(page);
  await click(page, '联机对弈');
  await click(page, '观战席');
  await click(page, '创建房间');
  await expect(page.getByText('已在观战席')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const url = await page.getByLabel('房间链接').inputValue();
  await red.goto(url);
  await click(red, '红方先手');
  await expect(waiting(red)).toBeVisible();
  await black.goto(url);
  await takeSeat(black);
  await click(red, '刘邦');
  await expect(page.getByText('刘邦')).toBeVisible();
  await click(red, '确认选择');
  await click(black, '项羽');
  await click(black, '确认选择');
  await expect(page.getByTestId('chess-board')).toHaveAttribute('aria-disabled', 'true');
  await click(red, '认输');
  await click(red, '确认认输');
  await expect(page.getByText('黑方获胜')).toBeVisible();
  await click(red, '返回选座');
  await click(red, '确认让出席位，返回选座');
  await expect(red.getByText('已在观战席')).toBeVisible();
  await click(page, '红方先手');
  await expect(page.getByText('选择武将', { exact: true })).toBeVisible();
  await expect(red.getByText('等待双方选将')).toBeVisible();
  await click(page, '韩信');
  await expect(red.getByText('韩信')).toBeVisible();
  await expect(black.getByText('对手选将中')).toBeVisible();
  await Promise.all([black.close(), red.close()]);
});
