import { expect, test, type Page } from '@playwright/test';
import { openHome } from './home';
import { clips } from '../../src/audio/clips';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function recordSounds(page: Page) {
  // Observe the real browser decoder and playback, without replacing its audio output.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && this.context.state === 'running') {
        const name = this.loop ? 'music' : String(args[1]);
        const log = document.body.dataset;
        log.played = (log.played || '') + name + ' ';
      }
      start.apply(this, args);
    };
  });
  return (name: keyof typeof clips | 'music') => page.evaluate(value =>
    document.body.dataset.played?.trim().split(' ').filter(entry => entry === value).length ?? 0,
  name === 'music' ? name : String(clips[name][0]));
}

test('声音设置独立调节，刷新保留静音，解除静音才加载声音', async ({ page }) => {
  const count = await recordSounds(page);
  const loaded: string[] = [];
  page.on('request', request => { if (request.url().endsWith('.mp3')) loaded.push(request.url()); });
  await openHome(page);
  await button(page, '声音设置').click();
  await expect.poll(() => count('music')).toBe(1);
  await button(page, '试听落子').click();
  await expect.poll(() => count('move')).toBe(1);
  const music = page.getByRole('slider', { name: '背景音乐' });
  await music.fill('0');
  await page.getByRole('slider', { name: '游戏音效' }).fill('43');
  await button(page, '全部静音').click();
  loaded.length = 0;
  await page.reload();
  await button(page, '声音设置').click();
  await expect(music).toHaveValue('0');
  await expect(page.getByRole('slider', { name: '游戏音效' })).toHaveValue('43');
  await expect(button(page, '试听落子')).toBeDisabled();
  expect(loaded).toHaveLength(0);
  await button(page, '开启声音').click();
  await button(page, '试听落子').click();
  await expect.poll(() => count('move')).toBe(1);
  expect(await count('music')).toBe(0);
});

test('手机点按只触发一次落子，两端同步音效，刷新不重播', async ({ browser }) => {
  const red = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
  const black = await browser.newPage();
  const redCount = await recordSounds(red);
  const blackCount = await recordSounds(black);
  await openHome(red);
  await button(red, '联机对弈').tap();
  await button(red, '创建房间').tap();
  await expect(red.getByText('等待对手加入')).toBeVisible();
  await black.goto(red.url());
  await button(red, '刘邦').tap();
  await button(black, '项羽').click();
  await expect.poll(() => redCount('music')).toBe(1);
  await expect.poll(() => blackCount('music')).toBe(1);
  await button(red, '确认选择').tap();
  await button(black, '确认选择').click();
  await expect.poll(() => redCount('music')).toBe(2);
  const board = red.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
  for (const row of [6, 5]) {
    const { x, y } = gridToPixel(0, row);
    await board.tap({ position: { x: x * scale, y: y * scale } });
  }
  await expect.poll(() => blackCount('move')).toBe(1);
  expect(await redCount('pick')).toBe(1);
  expect(await redCount('move')).toBe(1);
  await expect(red.getByText('不是您的回合！')).toHaveCount(0);
  await black.reload();
  await expect(black.getByText('(1 步)')).toBeVisible();
  await button(black, '声音设置').click();
  await expect.poll(() => blackCount('music')).toBe(1);
  expect(await blackCount('move')).toBe(0);
  await button(black, '关闭声音设置').click();
  await button(red, '提和').tap();
  await expect.poll(() => blackCount('request')).toBe(1);
  await button(black, '同意和棋').click();
  await expect.poll(() => redCount('draw')).toBe(1);
  await expect.poll(() => blackCount('draw')).toBe(1);
  await button(red, '重开').tap();
  await button(black, '同意重新开始').click();
  await expect.poll(() => redCount('start')).toBe(2);
  await expect.poll(() => blackCount('start')).toBe(1);
  expect(await redCount('undo')).toBe(0);
  await Promise.all([red.close(), black.close()]);
});
