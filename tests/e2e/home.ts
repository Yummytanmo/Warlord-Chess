import { expect, type Page } from '@playwright/test';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';

export async function squares(page: Page, ...coords: [number, number][]) {
  const board = page.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  for (const [x,y] of coords) {
    const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
    const point = gridToPixel(x, y);
    await board.click({ position: { x: point.x * scale, y: point.y * scale } });
  }
}

export async function openHome(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: '联机对弈', exact: true }).waitFor();
}

export async function takeSeat(page: Page) {
  await page.locator('.seat-choices [data-vacant=true]').first().click();
  await page.getByText('选择武将', { exact: true }).waitFor();
}
