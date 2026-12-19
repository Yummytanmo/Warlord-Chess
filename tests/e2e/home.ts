import type { Page } from '@playwright/test';

export async function openHome(page: Page) {
  await page.goto('/');
  const notice = page.getByRole('dialog', { name: '游戏公告' });
  await notice.getByRole('checkbox', { name: '不再提醒' }).check();
  await notice.getByRole('button', { name: '知道了' }).click();
}
