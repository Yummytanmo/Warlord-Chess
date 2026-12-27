import { expect, test, type Page } from '@playwright/test';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';
import { openHome } from './home';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function square(page: Page, x: number, y: number) {
  const board = page.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
  const pixel = gridToPixel(x, y);
  await board.click({ position: { x: pixel.x * scale, y: pixel.y * scale } });
}

test('同屏选到一半的舞剑可续局，回看技能和走子后仍可悔棋，历史支持筛选删除', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await expect(page.getByRole('button', { name: /新手入门/ })).toBeVisible();
  await button(page, '同屏对弈').click();
  await button(page, '樊哙').click();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await page.getByRole('button', { name: /舞剑/ }).click();
  await square(page, 1, 9);
  await expect(page.getByText('选择对方同类棋子')).toBeVisible();
  await page.reload();
  await button(page, '继续本机对局').click();
  await expect(page.getByText('选择对方同类棋子')).toBeVisible();
  await square(page, 1, 0);
  await expect(page.locator('.history')).toContainText('舞剑');
  await square(page, 4, 6);
  await square(page, 4, 5);
  await expect(page.getByText('(1 步)')).toBeVisible();
  await button(page, '查看棋谱').click();
  const board = page.getByTestId('replay-board');
  await expect(board.locator('.stone')).toHaveCount(32);
  await button(page, '下一步').click();
  await expect(board.locator('.stone')).toHaveCount(30);
  await expect(page.locator('.replay-caption')).toContainText('舞剑');
  await button(page, '下一步').click();
  await expect(page.locator('.replay-caption')).toContainText('兵五进一');
  await button(page, '上一步').click();
  await button(page, '翻转棋盘').click();
  await expect(button(page, '翻转棋盘')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '关闭复盘').click();
  await expect(page.getByText('(1 步)')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
  await button(page, '返回首页').click();
  await button(page, '确认返回首页').click();
  await button(page, '历史对局').click();
  await button(page, '未完成').click();
  await button(page, '继续').click();
  await button(page, '认输').click();
  await button(page, '确认认输').click();
  await page.reload();
  await expect(button(page, '继续本机对局')).toHaveCount(0);
  await button(page, '历史对局').click();
  await button(page, '已结束').click();
  await expect(page.locator('.saved-game')).toHaveCount(1);
  await expect(page.locator('.saved-game')).toContainText('红方认输');
  await button(page, '复盘').click();
  await expect(page.locator('.replay-timeline')).toContainText('0 步 · 1 次操作');
  await button(page, '自动播放').click();
  await expect(page.locator('.replay-caption')).toContainText('红方认输');
  await button(page, '返回历史对局').click();
  await button(page, '删除棋谱').click();
  await button(page, '确认删除棋谱').click();
  await expect(page.getByText('还没有棋谱')).toBeVisible();
});

test('小屏经典象棋终局悔棋退回未完成，重开释放旧存档，零步和棋能复盘', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '经典象棋').click();
  await button(page, '开始游戏').click();
  for (const [x, y, tx, ty] of [[1,7,4,7],[7,2,8,2],[4,7,4,3],[0,3,0,4],[7,7,7,2],[0,4,0,5],[7,2,4,2]]) {
    await square(page, x, y);
    await square(page, tx, ty);
  }
  await button(page, '复盘本局').click();
  await button(page, '跳至最后').click();
  await expect(page.locator('.replay-caption')).toContainText('黑方被将死');
  await expect(button(page, '下一步')).toBeDisabled();
  await expect(page.getByTestId('replay-board')).toBeInViewport({ ratio: 1 });
  await button(page, '回到开局').click();
  await expect(page.getByRole('slider', { name: '复盘进度' })).toHaveValue('0');
  await page.locator('.replay-list button').nth(2).click();
  await expect(page.locator('.replay-caption')).toContainText('2 / 7');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.replay-caption')).toContainText('3 / 7');
  await page.keyboard.press('Home');
  await expect(page.locator('.replay-caption')).toContainText('0 / 7');
  await button(page, '播放速度 1 倍').click();
  await button(page, '播放速度 2 倍').click();
  await expect(button(page, '播放速度 0.5 倍')).toBeInViewport();
  await button(page, '关闭复盘').click();
  await button(page, '悔棋').click();
  await page.reload();
  await button(page, '继续本机对局').click();
  await expect(page.getByText('(6 步)')).toBeVisible();
  await button(page, '悔棋').click();
  await expect(page.getByText('(5 步)')).toBeVisible();
  await button(page, '重开').click();
  await button(page, '确认重开').click();
  await button(page, '提和').click();
  await button(page, '确认提和').click();
  await button(page, '返回首页').click();
  await button(page, '历史对局').click();
  await expect(page.locator('.saved-game')).toHaveCount(1);
  await button(page, '复盘').click();
  await expect(page.locator('.replay-caption')).toContainText('协议和棋');
  await expect(button(page, '自动播放')).toBeDisabled();
});

test('闯关在电脑思考时刷新，续局后继续应手、保留悔棋额度并能复盘', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage?: (event: MessageEvent) => void;
      postMessage() {
        if (sessionStorage.getItem('pause')) return;
        this.onmessage?.(new MessageEvent('message', { data: { type: 'move', from: { x: 0, y: 3 }, to: { x: 0, y: 4 } } }));
      }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await openHome(page);
  await button(page, 'AI 对战').click();
  await button(page, '闯关模式').click();
  await button(page, '开始闯关').click();
  await expect(page.getByText('将帅已同列')).toBeVisible();
  await square(page, 4, 6);
  await square(page, 4, 5);
  await expect(page.getByText('(2 步)')).toBeVisible();
  await button(page, '悔棋（剩2次）').click();
  await page.evaluate(() => sessionStorage.setItem('pause', '1'));
  await square(page, 1, 7);
  await square(page, 4, 7);
  await expect(page.getByText('(1 步)')).toBeVisible();
  await page.reload();
  await page.evaluate(() => sessionStorage.removeItem('pause'));
  await button(page, '继续本机对局').click();
  await expect(page.getByText('(2 步)')).toBeVisible();
  await button(page, '查看棋谱').click();
  await expect(page.locator('.replay-list')).toContainText('炮八平五');
  await expect(page.locator('.replay-list')).not.toContainText('兵五进一');
  await button(page, '关闭复盘').click();
  await button(page, '悔棋（剩1次）').click();
  await page.reload();
  await button(page, '继续本机对局').click();
  await expect(button(page, '悔棋（剩0次）')).toBeDisabled();
  await expect(page.getByText('(0 步)')).toBeVisible();
});
