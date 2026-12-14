import { expect, test, type Page } from '@playwright/test';

const launch = (page: Page) => page.getByRole('button', { name: '联机对弈', exact: true }).click();
const waiting = (page: Page) => page.getByText('等待对手加入', { exact: true });
const path = /\/api\/socket\/io/;

test('握手超过旧的八秒上限时，仍只建一个房间', async ({ page }) => {
  let created = 0;
  await page.routeWebSocket(path, route => {
    const server = route.connectToServer();
    route.onMessage(data => {
      if (String(data).includes('"room:create"')) created++;
      server.send(data);
    });
    server.onMessage(data => {
      if (!created && String(data).startsWith('40')) setTimeout(() => route.send(data), 9000);
      else route.send(data);
    });
  });
  await page.goto('/');
  await launch(page);
  await expect(waiting(page)).toBeVisible({ timeout: 16000 });
  expect(created).toBe(1);
});

test('连接失败会重试，连续失败时提示连接问题，恢复后能再次建房', async ({ page }) => {
  let attempts = 0;
  await page.routeWebSocket(path, route => {
    route.connectToServer();
    if (++attempts <= 3) {
      // Close after the transport opens, but before Socket.IO accepts the connection.
      route.onMessage(() => { void route.close(); });
    }
  });
  await page.goto('/');
  await launch(page);
  await expect(page.getByText('重连中…')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('WebSocket', { timeout: 10000 });
  expect(attempts).toBe(3);
  await launch(page);
  await expect(waiting(page)).toBeVisible();
});

test('取消连接不会留下排队的建房请求', async ({ page }) => {
  let attempts = 0;
  let created = 0;
  await page.routeWebSocket(path, route => {
    if (++attempts === 1) return;
    const server = route.connectToServer();
    route.onMessage(data => {
      if (String(data).includes('"room:create"')) created++;
      server.send(data);
    });
  });
  await page.goto('/');
  await launch(page);
  await expect.poll(() => attempts).toBe(1);
  await page.getByRole('button', { name: '取消连接' }).click();
  await launch(page);
  await expect(waiting(page)).toBeVisible();
  expect(created).toBe(1);
});

test('服务端未确认建房时单独提示，不重发建房请求', async ({ page }) => {
  let created = 0;
  await page.routeWebSocket(path, route => {
    const server = route.connectToServer();
    route.onMessage(data => {
      if (String(data).includes('"room:create"')) created++;
      server.send(data);
    });
    server.onMessage(data => {
      if (!String(data).startsWith('43')) route.send(data);
    });
  });
  await page.goto('/');
  await launch(page);
  await expect(page.getByRole('alert')).toContainText('未及时确认建房', { timeout: 15000 });
  expect(created).toBe(1);
});

test('离线给出明确提示，联网后自动清理无效的旧身份', async ({ page, context }) => {
  await page.goto('/');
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
});
