import { expect, test, type Page } from '@playwright/test';
import { openHome, takeSeat } from './home';
import { clips } from '../../src/audio/clips';
import { quickVoices } from '../../src/lib/multiplayer/chat';
import { lines } from '../../src/audio/voiceLines';
import { BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function recordSounds(page: Page) {
  // Observe the real browser decoder and playback, without replacing its audio output.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && this.context.state === 'running') {
        const name = this.loop ? 'music' : args[1] === undefined ? 'voice' : String(args[1]);
        const log = document.body.dataset;
        log.played = (log.played || '') + name + ' ';
      }
      start.apply(this, args);
    };
  });
  return (name: keyof typeof clips | 'music' | 'voice') => page.evaluate(value =>
    document.body.dataset.played?.trim().split(' ').filter(entry => entry === value).length ?? 0,
  name === 'music' || name === 'voice' ? name : String(clips[name][0]));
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
  const voice = page.getByRole('slider', { name: '武将语音' });
  await voice.fill('36');
  await button(page, '试听语音').click();
  await expect.poll(() => count('voice')).toBe(1);
  await button(page, '全部静音').click();
  loaded.length = 0;
  await page.reload();
  await button(page, '声音设置').click();
  await expect(music).toHaveValue('0');
  await expect(page.getByRole('slider', { name: '游戏音效' })).toHaveValue('43');
  await expect(voice).toHaveValue('36');
  await expect(button(page, '试听语音')).toBeDisabled();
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
  await takeSeat(black);
  await button(red, '项羽').tap();
  await expect.poll(() => redCount('voice')).toBe(1);
  await button(black, '刘邦').click();
  await expect.poll(() => blackCount('voice')).toBe(1);
  await expect.poll(() => redCount('music')).toBe(1);
  await expect.poll(() => blackCount('music')).toBe(1);
  await button(red, '确认选择').tap();
  await expect(black.getByText('对手已就绪')).toBeVisible();
  expect(await redCount('voice')).toBe(1);
  expect(await blackCount('voice')).toBe(1);
  await button(black, '确认选择').click();
  await expect.poll(() => redCount('music')).toBe(2);
  await expect.poll(() => redCount('voice'), { timeout: 8000 }).toBe(3);
  await expect.poll(() => blackCount('voice')).toBe(3);
  const board = red.getByTestId('chess-board');
  await expect(board.locator('canvas').first()).toBeVisible();
  const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
  for (const row of [6, 4]) {
    const { x, y } = gridToPixel(0, row);
    await board.tap({ position: { x: x * scale, y: y * scale } });
  }
  await expect.poll(() => blackCount('move')).toBe(1);
  await expect.poll(() => redCount('voice')).toBe(4);
  await expect.poll(() => blackCount('voice')).toBe(4);
  expect(await redCount('pick')).toBe(1);
  expect(await redCount('move')).toBe(1);
  await expect(red.getByText('不是您的回合！')).toHaveCount(0);
  await black.reload();
  await expect(black.getByText('(1 步)')).toBeVisible();
  await button(black, '声音设置').click();
  await expect.poll(() => blackCount('music')).toBe(1);
  expect(await blackCount('move')).toBe(0);
  expect(await blackCount('voice')).toBe(0);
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

test('图鉴支持切换台词，悬停和关闭语音不加载配音', async ({ page }) => {
  const count = await recordSounds(page);
  const loaded: string[] = [];
  page.on('request', r => { if (r.url().includes('/audio/voices/')) loaded.push(r.url().split('/').pop()!); });
  await openHome(page);
  await button(page, '武将图鉴').click();
  await button(page, '虞姬').hover();
  await button(page, '虞姬').focus();
  expect(loaded).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page.getByText('「' + lines.yuji[0] + '」')).toBeVisible();
  await button(page, '虞姬').click();
  await expect(page.getByText('「' + lines.yuji[1] + '」')).toBeVisible();
  for (const text of lines.yuji_huahun) {
    await button(page, '试听花魂').click();
    await expect(page.getByText('「' + text + '」')).toBeVisible();
  }
  expect(loaded).toEqual(['yuji-1.mp3', 'yuji-2.mp3', 'yuji_huahun-1.mp3', 'yuji_huahun-2.mp3']);
  for (const n of [1, 2]) {
    await button(page, '试听将军').click();
    await expect.poll(() => count('voice')).toBe(4 + n);
    await expect(page.getByText('「将军！」', { exact: true })).toBeVisible();
    expect(loaded.at(-1)).toBe('yuji_check-1.mp3');
  }
  await button(page, '关闭').click();
  await button(page, '声音设置').click();
  await page.getByRole('slider', { name: '武将语音' }).fill('0');
  await expect(button(page, '试听语音')).toBeDisabled();
  await expect(button(page, '试听落子')).toBeEnabled();
  await button(page, '关闭声音设置').click();
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await expect(button(page, '红方 · 刘邦')).toBeVisible();
  await button(page, '虞姬').click();
  await button(page, '开始游戏').click();
  await expect(page.getByTestId('chess-board')).toBeVisible();
  expect(await count('voice')).toBe(6);
  expect(loaded).toHaveLength(5);
});

test('关动效仍自动播放进攻方将军语音，再次将军复用首条录音，关闭语音保留音效', async ({ page }) => {
  const count = await recordSounds(page);
  const checks: string[] = [];
  page.on('request', req => {
    if (req.url().includes('_check-')) checks.push(req.url().split('/').pop()!);
  });
  await page.addInitScript(() => localStorage.setItem('warlord-chess.visual-effects', 'off'));
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await expect.poll(() => count('voice')).toBe(1);
  await button(page, '项羽').click();
  await expect.poll(() => count('voice')).toBe(2);
  await button(page, '开始游戏').click();
  await expect.poll(() => count('voice'), { timeout: 8000 }).toBe(4);
  const board = page.getByTestId('chess-board');
  const scale = (await board.boundingBox())!.width / BOARD_WIDTH;
  async function square(x: number, y: number) {
    const p = gridToPixel(x, y);
    await board.click({ position: { x: p.x * scale, y: p.y * scale } });
  }
  for (const [x, y] of [[4, 6], [4, 5], [4, 3], [4, 4], [4, 5], [4, 4], [0, 3], [0, 4]]) {
    await square(x, y);
  }
  const initial = await count('voice');
  expect(checks).toEqual([]);
  for (const n of [1, 2, 3]) {
    if (n === 3) {
      await button(page, '声音设置').click();
      await page.getByRole('slider', { name: '武将语音' }).fill('0');
      await button(page, '关闭声音设置').click();
    }
    await square(4, 4);
    await square(3, 4);
    await expect.poll(() => count('check')).toBe(n);
    await expect.poll(() => count('voice')).toBe(initial + Math.min(2, n));
    await expect(page.locator('.check-effect')).toHaveCount(0);
    await button(page, '悔棋').click();
    await expect.poll(() => count('undo')).toBe(n);
  }
  expect(checks).toEqual(['liubang_check-1.mp3']);
});

test('同屏点选和换将时立即说话，开局时双方依次播放下一句', async ({ page }) => {
  const count = await recordSounds(page);
  const requests: string[] = [];
  page.on('request', req => {
    if (req.url().includes('/audio/voices/')) requests.push(req.url().split('/').pop()!);
  });
  await openHome(page);
  await button(page, '同屏对弈').click();
  await button(page, '刘邦').click();
  await expect.poll(() => count('voice')).toBe(1);
  await button(page, '虞姬').click();
  await expect.poll(() => count('voice')).toBe(2);
  await button(page, '红方 · 刘邦').click();
  await button(page, '韩信').click();
  await expect.poll(() => count('voice')).toBe(3);
  expect(requests).toEqual(['liubang-1.mp3', 'yuji-1.mp3', 'hanxin-1.mp3']);
  await button(page, '开始游戏').click();
  await expect.poll(() => count('voice'), { timeout: 8000 }).toBe(5);
  expect(requests.slice(3)).toEqual(['hanxin-2.mp3', 'yuji-2.mp3']);
});

test('快速切换武将时，较晚加载的上一位武将不会打断当前语音', async ({ page }) => {
  const count = await recordSounds(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const first = '**/audio/voices/xiangyu-1.mp3';
  await page.route(first, async route => {
    await gate;
    await route.continue();
  });
  await openHome(page);
  await button(page, '武将图鉴').click();
  const pending = page.waitForRequest(first);
  await button(page, '项羽').click();
  await pending;
  await button(page, '张良').click();
  await expect(page.getByText('「' + lines.zhangliang[0] + '」')).toBeVisible();
  const finished = page.waitForResponse(first);
  release();
  await (await finished).finished();
  await expect(button(page, '试听出场')).toHaveAttribute('data-playing', 'false');
  expect(await count('voice')).toBe(1);
});

test('房间快捷语音均可解码，有声音且不超过三秒', async ({ page }) => {
  await openHome(page);
  const invalid = await page.evaluate(async keys => {
    const context = new AudioContext();
    const bad: string[] = [];
    for (const key of keys) {
      const buffer = await context.decodeAudioData(await (await fetch('/audio/chat/' + key + '.mp3')).arrayBuffer());
      if (buffer.duration > 3 || !buffer.getChannelData(0).some(v => Math.abs(v) > .1)) bad.push(key);
    }
    await context.close();
    return bad;
  }, Object.keys(quickVoices));
  expect(invalid).toEqual([]);
});

test('所有武将的出场、将军和技能语音均可在浏览器里解码', async ({ page }) => {
  await openHome(page);
  const invalid = await page.evaluate(async entries => {
    const context = new AudioContext();
    const bad: string[] = [];
    for (const [key, takes] of entries) {
      for (let n = 1; n <= takes.length; n++) {
        const url = '/audio/voices/' + key + '-' + n + '.mp3';
        const buffer = await context.decodeAudioData(await (await fetch(url)).arrayBuffer());
        if (buffer.duration < .5 || !buffer.getChannelData(0).some(value => Math.abs(value) > .1)) bad.push(url);
      }
    }
    await context.close();
    return bad;
  }, Object.entries(lines));
  expect(invalid).toEqual([]);
});
