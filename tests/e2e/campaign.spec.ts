import { expect, test, type Page } from '@playwright/test';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';
import { openHome } from './home';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function square(page: Page, x: number, y: number) {
  const board = page.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
  const point = gridToPixel(x, y);
  await board.click({ position: { x: point.x * scale, y: point.y * scale } });
}

async function openCampaign(page: Page) {
  await button(page, 'AI 对战').click();
  await button(page, '闯关模式').click();
  await expect(button(page, '开始闯关')).toBeInViewport();
}

test('手机闯关能离线取胜，恢复后登榜、接关，刷新和换将各自保留进度', async ({ page, context, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Script the opponent only. Both browsers and the server still run the real rules and the full replay.
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage?: (event: MessageEvent) => void;
      postMessage({ snapshot }: { snapshot: { moveHistory: unknown[] } }) {
        const [x, y, tx, ty] = snapshot.moveHistory.length === 1 ? [0, 3, 0, 4] : [3, 0, 4, 1];
        this.onmessage?.(new MessageEvent('message', { data: { type: 'move', from: { x, y }, to: { x: tx, y: ty } } }));
      }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await openHome(page);
  await button(page, '玩家档案').click();
  await page.getByLabel('公开昵称').fill('楚江客');
  await button(page, '保存').click();
  await button(page, '关闭').click();
  await openCampaign(page);
  await expect(page.getByRole('button', { name: /未解锁/ })).toHaveCount(12);
  await expect(page.getByRole('region', { name: '我的武将' }).getByRole('button')).toHaveCount(7);
  await button(page, '开始闯关').click();
  const undo = (left: number) => button(page, '悔棋（剩' + left + '次）');
  await expect(undo(2)).toBeDisabled();
  for (const left of [2, 1]) {
    await square(page, 8, 6);
    await square(page, 8, 5);
    await expect(page.getByText('(2 步)')).toBeVisible();
    await undo(left).click();
    await expect(page.getByText('(0 步)')).toBeVisible();
  }
  await square(page, 1, 7);
  await square(page, 4, 7);
  await expect(page.getByText('(2 步)')).toBeVisible();
  await expect(undo(0)).toBeDisabled();
  await square(page, 4, 7);
  await square(page, 4, 3);
  await expect(page.getByText('(4 步)')).toBeVisible();
  await context.setOffline(true);
  await square(page, 4, 3);
  await square(page, 4, 0);
  await expect(page.getByText('闯关成功')).toBeVisible();
  await expect(page.getByText('已存本机，待同步')).toBeVisible();
  await expect(button(page, '绑定邮箱')).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.getByText('最佳 5 步 · 已同步')).toBeVisible();
  await button(page, '绑定邮箱').click();
  await expect(page.getByLabel('邮箱地址')).toBeVisible();
  await expect(button(page, '邮箱登录')).toHaveCount(0);
  await button(page, '关闭').click();
  await button(page, '下一关 · 项羽 · 困难').click();
  await expect(page.getByRole('heading', { name: '闯关 · 困难', level: 1 })).toBeVisible();
  await expect(undo(2)).toBeDisabled();
  await button(page, '认输').click();
  await button(page, '确认认输').click();
  await expect(page.getByText('挑战未果')).toBeVisible();
  await button(page, '返回关卡').click();
  await expect(button(page, '项羽 · 困难')).toBeEnabled();
  await expect(button(page, '项羽 · 霸王 未解锁')).toBeDisabled();
  await button(page, '虞姬').click();
  await expect(button(page, '项羽 · 困难 未解锁')).toBeDisabled();
  await page.reload();
  await button(page, '玩家档案').click();
  await expect(page.getByLabel('公开昵称')).toHaveValue('楚江客');
  const cleared = page.getByRole('button', { name: /闯关明细，已过 1 关/ });
  await cleared.click();
  const times = page.getByRole('table', { name: /出战 · 最佳步数/ });
  await expect(times.getByRole('row').filter({ hasText: '项羽' })).toContainText('5 步');
  await expect(times.getByRole('cell', { name: '待挑战' })).toHaveCount(6);
  await cleared.click();
  await expect(times).toHaveCount(0);
  await button(page, '关闭').click();
  await openCampaign(page);
  await expect(button(page, '项羽 · 普通 已通关')).toBeEnabled();
  await button(page, '闯关榜').click();
  await expect(page.locator('.rank-table tr[data-mine=true]')).toContainText('楚江客');
  await page.getByLabel('查看榜单', { exact: true }).selectOption('yuji');
  await expect(page.getByText('还没有人上榜，去赢下第一关吧！')).toBeVisible();
  const other = await browser.newPage();
  await openHome(other);
  await button(other, '闯关榜').click();
  await expect(other.locator('.rank-table tr[data-mine=false]').filter({ hasText: '楚江客' })).toHaveCount(1);
  await expect(other.locator('.rank-table tr[data-mine=true]')).toHaveCount(0);
  await other.close();
});

test('玩家昵称在新房间可见，闯关与自由练习设置互不影响', async ({ page }) => {
  await openHome(page);
  await button(page, '玩家档案').click();
  await page.getByLabel('公开昵称').fill('江东客');
  await button(page, '保存').click();
  await button(page, '关闭').click();
  await openCampaign(page);
  await button(page, '刘邦 · 普通').click();
  await expect(page.getByText('刘邦镜像对战 · 普通')).toBeVisible();
  await button(page, '自由对战').click();
  await expect(button(page, '新手')).toBeEnabled();
  await expect(button(page, '黑方后手')).toBeEnabled();
  await button(page, '关闭').click();
  await button(page, '联机对弈').click();
  await button(page, '创建房间').click();
  await expect(page.getByText(/江东客（您）/)).toBeVisible();
});
