import { expect, test, type Page } from '@playwright/test';
import { BOARD_HEIGHT, BOARD_WIDTH, gridToPixel } from '../../src/components/game/board/constants';
import { openHome } from './home';

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

const brush = '**/art/brush.woff*';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const progress = (page: Page) => page.getByRole('progressbar', { name: '棋字加载中' });

// Hold the actual font request, including the preload, without blocking the rest of the page.
async function holdFont(page: Page, url = '/') {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(brush, async route => {
    await gate;
    await route.continue();
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return release;
}

async function startClassic(page: Page) {
  for (const name of ['同屏对弈', '经典象棋', '开始游戏']) await button(page, name).click();
}

async function movePawn(page: Page) {
  const board = page.getByTestId('chess-board');
  await expect(board.locator('.stone')).toHaveCount(32);
  await expect(board).toBeInViewport({ ratio: 1 });
  const bounds = (await board.boundingBox())!;
  const scale = bounds.width / BOARD_WIDTH;
  expect(bounds.width).toBeGreaterThan(320);
  expect(bounds.height).toBeCloseTo(BOARD_HEIGHT * scale, 0);
  for (const row of [6, 5]) {
    const { x, y } = gridToPixel(4, row);
    await board.click({ position: { x: x * scale, y: y * scale } });
  }
  await expect(page.getByText('(1 步)')).toBeVisible();
}

test('新手教程也等待书法棋字，文字说明始终可读', async ({ page }) => {
  const release = await holdFont(page);
  await button(page, '教程').click();
  await expect(progress(page)).toBeVisible();
  await expect(page.getByText('正在准备棋例')).toBeVisible();
  await expect(page.locator('.lesson-board')).toHaveCount(0);
  await expect(button(page, '走这一步')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '看懂提示' })).toBeVisible();
  release();
  await expect(page.locator('.lesson-board .stone')).toHaveCount(32);
  await expect(button(page, '落子到 D8')).toBeInViewport();
});

test('选将时棋字已就绪，断网后仍可首次打开同屏棋盘', async ({ page, context }) => {
  await openHome(page);
  for (const name of ['同屏对弈', '项羽', '刘邦']) await button(page, name).click();
  await page.evaluate(() => document.fonts.ready);
  await context.setOffline(true);
  await button(page, '开始游戏').click();
  const board = page.getByTestId('chess-board');
  await expect(board.locator('.stone')).toHaveCount(32);
  await expect(progress(page)).toHaveCount(0);
  await board.press('ArrowLeft');
  await board.press('ArrowLeft');
  await board.press('Enter');
  await expect(board.locator('.stone.selected')).toHaveCount(1);
});

test('棋字下载期间只显示进局画面，字体就绪后可以走棋和查看棋谱', async ({ page }) => {
  const release = await holdFont(page);
  await startClassic(page);
  await expect(progress(page)).toBeInViewport();
  await expect(page.getByText('正在进入对局')).toBeVisible();
  await expect(page.getByTestId('chess-board')).toHaveCount(0);
  await expect(button(page, '认输')).toHaveCount(0);
  release();
  await expect(progress(page)).toHaveCount(0);
  await movePawn(page);
  await button(page, '查看棋谱').click();
  await expect(page.getByTestId('replay-board').locator('.stone')).toHaveCount(32);
  await button(page, '下一步').click();
  await expect(page.locator('.replay-caption')).toContainText('兵五进一');
  await button(page, '关闭复盘').click();
  await expect(page.getByText('(1 步)')).toBeVisible();
});

test('棋字未就绪时 AI 不先走，进入对局后才开始应手', async ({ page }) => {
  const release = await holdFont(page);
  const workers: string[] = [];
  page.on('worker', worker => workers.push(worker.url()));
  for (const name of ['AI 对战', '韩信', '擂主项羽', '新手', '黑方后手', '开始挑战']) await button(page, name).click();
  await expect(progress(page)).toBeInViewport();
  await expect(page.getByTestId('chess-board')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /点兵/ })).toHaveCount(0);
  expect(workers).toHaveLength(0);
  release();
  await expect(page.getByTestId('chess-board')).toBeVisible();
  await expect(page.getByText('您的回合 · 黑方')).toBeVisible();
  expect(workers.length).toBeGreaterThan(0);
});

test('续局时棋字下载失败不能落子，重新加载成功后保留原进度', async ({ page }) => {
  await openHome(page);
  await startClassic(page);
  await movePawn(page);
  let offline = true;
  await page.route(brush, route => offline ? route.abort() : route.continue());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await button(page, '继续本机对局').click();
  await expect(page.getByRole('alert')).toContainText('棋字');
  await expect(page.getByTestId('chess-board')).toHaveCount(0);
  await expect(button(page, '返回首页')).toBeVisible();
  offline = false;
  await button(page, '重新加载').click();
  await expect(page.getByTestId('chess-board').locator('.stone')).toHaveCount(32);
  await expect(page.getByText('(1 步)')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  const fonts = await page.evaluate(async () => {
    const faces = await document.fonts.load('36px Brush', '帅将仕士相象马车炮兵卒楚河汉界');
    return faces.map(face => face.status);
  });
  expect(fonts).toEqual(['loaded']);
});

test('长时间未加载会提示重试，原请求完成后仍能自动进入对局', async ({ page }) => {
  await page.clock.install();
  const release = await holdFont(page);
  await startClassic(page);
  await expect(progress(page)).toBeVisible();
  await page.clock.fastForward(13000);
  await expect(button(page, '重新加载')).toBeVisible();
  await expect(page.getByTestId('chess-board')).toHaveCount(0);
  release();
  await expect(page.getByTestId('chess-board')).toBeVisible();
  await expect(button(page, '重新加载')).toHaveCount(0);
});

test('联机玩家棋字未就绪时不能准备开局，双方都准备后才开启棋钟', async ({ page: red, browser }) => {
  await openHome(red);
  for (const name of ['联机对弈', '经典象棋', '创建房间']) await button(red, name).click();
  await expect(red.getByText('等待对手加入')).toBeVisible();

  const black = await browser.newPage();
  const release = await holdFont(black, red.url());
  await button(black, '黑方后手').click();
  await expect(progress(black)).toBeVisible();
  await button(red, '准备').click();
  await expect(button(black, '准备')).toHaveCount(0);
  await expect(red.getByRole('timer')).toHaveCount(0);
  release();
  await button(black, '准备').click();
  for (const player of [red, black]) {
    await expect(player.getByTestId('chess-board')).toBeVisible();
    await expect(player.getByRole('timer')).toHaveCount(2);
  }
  await black.close();
});

test('从历史直接打开棋谱也要等棋字下载完成才能播放', async ({ page }) => {
  await openHome(page);
  await startClassic(page);
  await movePawn(page);
  const release = await holdFont(page);
  await button(page, '历史对局').click();
  await button(page, '棋谱').click();
  await expect(progress(page)).toBeInViewport();
  await expect(page.getByText('正在打开复盘')).toBeVisible();
  await expect(page.getByTestId('replay-board')).toHaveCount(0);
  await expect(button(page, '自动播放')).toHaveCount(0);
  release();
  await expect(page.getByTestId('replay-board').locator('.stone')).toHaveCount(32);
  await expect(progress(page)).toHaveCount(0);
  await button(page, '下一步').click();
  await expect(page.locator('.replay-caption')).toContainText('兵五进一');
});
