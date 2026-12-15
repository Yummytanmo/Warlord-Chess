import type { Page } from '@playwright/test';

export async function openHome(page: Page) {
  await page.goto('/');
  await page.getByRole('dialog', { name: '游戏公告' }).getByRole('button', { name: '知道了' }).click();
}
