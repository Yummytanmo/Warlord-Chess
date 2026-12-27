import { expect, test, type Page } from '@playwright/test';
import { openHome, takeSeat } from './home';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const archive = (page: Page) => page.evaluate(() => localStorage.getItem('warlord-chess.records.v1'));

test('联机棋手可复盘点兵和跳过，历史对局不收录房间邀请、聊天和观战记录', async ({ page: red, browser }) => {
  const black = await browser.newPage();
  const viewer = await browser.newPage();
  await openHome(red);
  await button(red, '联机对弈').click();
  await button(red, '创建房间').click();
  const link = await red.getByLabel('房间链接').inputValue();
  const roomId = new URL(link).pathname.split('/').at(-1)!;
  const code = await red.getByLabel('房间码', { exact: true }).innerText();
  await black.goto(link);
  await takeSeat(black);
  await button(red, '韩信').click();
  await button(black, '项羽').click();
  await Promise.all([button(red, '确认选择').click(), button(black, '确认选择').click()]);
  await expect(red.getByText('您的回合 · 红方')).toBeVisible();

  // The keyboard cursor starts at E6. Recruit a pawn on E5, then advance it to E4.
  const board = red.getByTestId('chess-board');
  await red.getByRole('button', { name: /点兵/ }).click();
  await board.press('ArrowUp');
  await board.press('Enter');
  await expect(red.getByRole('status', { name: '双方兵符' })).toContainText('兵符 × 1');
  for (const key of ['Enter', 'ArrowUp', 'Enter']) await board.press(key);
  await button(red, '结束回合').click();
  await expect(black.getByText('您的回合 · 黑方')).toBeVisible();
  await red.reload();
  await expect(red.getByText('对手回合 · 黑方')).toBeVisible();

  await viewer.goto(link + '?watch=1');
  await expect(viewer.getByText('黑方行棋')).toBeVisible();
  await button(viewer, '房间聊天').click();
  const message = '这条观战消息仅在房间内可见';
  await viewer.getByLabel('聊天内容').fill(message);
  await viewer.getByLabel('聊天内容').press('Enter');
  await expect(viewer.getByRole('log')).toContainText(message);
  await button(viewer, '关闭聊天').click();
  for (const page of [red, black]) await expect(page.getByLabel('未读消息')).toHaveText('1');
  await button(black, '认输').click();
  await button(black, '确认认输').click();
  await expect(viewer.getByText('红方获胜')).toBeVisible();
  expect(await archive(viewer)).toBeNull();
  await viewer.getByRole('link', { name: '返回首页' }).click();
  await button(viewer, '历史对局').click();
  await expect(viewer.getByRole('dialog', { name: '历史对局' })).toContainText('还没有棋谱');
  await viewer.close();

  for (const page of [red, black]) {
    await expect(button(page, '复盘本局')).toBeVisible();
    const raw = await archive(page);
    expect(raw).toBeTruthy();
    const sessionId = await page.evaluate(id => sessionStorage.getItem('warlord-chess.seat.' + id), roomId);
    expect(sessionId).toBeTruthy();
    for (const secret of [sessionId, roomId, JSON.stringify(code), message]) expect(raw).not.toContain(secret);
    expect(raw).not.toMatch(/sessionId|roomId|viewerId|playerKey|watch=|resume=|chat|token|topic/);
    const { games } = JSON.parse(raw!);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      onlineSide: page === red ? 'red' : 'black',
      record: { red: 'hanxin', black: 'xiangyu', end: { winner: 'red' }, actions: [
        { type: 'skill', skillId: 'hanxin_dianbing' }, { type: 'move' }, { type: 'skip' },
      ] },
    });
  }

  await button(red, '复盘本局').click();
  const replay = red.getByRole('dialog', { name: '棋局复盘' });
  const caption = replay.getByRole('status');
  await expect(caption).toContainText('开局');
  await button(red, '下一步').click();
  await expect(caption).toContainText('点兵');
  await expect(caption).toContainText('兵符 2→1');
  await button(red, '跳至最后').click();
  await expect(caption).toContainText('黑方认输');
  await button(red, '回到开局').click();
  await expect(replay.getByRole('slider', { name: '复盘进度' })).toHaveValue('0');
  await button(red, '关闭复盘').click();
  await red.getByRole('link', { name: '返回首页' }).click();
  await button(red, '历史对局').click();
  const history = red.getByRole('dialog', { name: '历史对局' });
  const row = history.getByRole('listitem');
  await expect(row).toContainText('韩信 对 项羽');
  await expect(row).toContainText('联机 · 执红 · 1 步');
  await expect(row).toContainText('红方胜');
  await row.getByRole('button', { name: '复盘', exact: true }).click();
  await expect(replay).toContainText('1 步 · 3 次操作');
  await black.close();
});
