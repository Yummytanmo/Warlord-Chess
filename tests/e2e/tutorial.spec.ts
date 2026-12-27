import { expect, test, type Page } from '@playwright/test';
import { openHome } from './home';
import { getAllHeroes } from '../../src/lib/heroes';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('教程中萧何、张良、樊哙的头像只显示图集下排', async ({ page }) => {
  await openHome(page);
  await button(page, '教程').click();
  await button(page, '武将技能').click();
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ['萧何', '张良', '樊哙']) {
      const portrait = button(page, name).locator('.portrait');
      const crop = await portrait.evaluate(async frame => {
        const img = frame.querySelector('img')!;
        await img.decode();
        const box = frame.getBoundingClientRect();
        const sheet = img.getBoundingClientRect();
        return [box.top - (sheet.top + sheet.height / 2), box.bottom - sheet.bottom];
      });
      for (const offset of crop) expect(Math.abs(offset), name + ' @ ' + width).toBeLessThan(1);
    }
  }
});

test('教程按两份指南提供七将全部技能、棋例、关键词定位和可读的 PDF', async ({ page }) => {
  await openHome(page);
  await button(page, '教程').click();
  const dialog = page.getByRole('dialog', { name: '游戏教程' });
  await expect(dialog).toBeVisible();
  await expect(button(page, '关闭教程')).toBeFocused();
  const pdf = dialog.getByRole('link', { name: /PDF/ });
  await expect(pdf).toHaveCount(2);
  for (const link of await pdf.all()) {
    const url = await link.evaluate((a: HTMLAnchorElement) => a.href);
    const file = await page.request.get(url);
    expect(file.ok()).toBe(true);
    expect((await file.body()).subarray(0, 5).toString()).toBe('%PDF-');
  }

  await button(page, '武将技能').click();
  for (const hero of getAllHeroes()) {
    await button(page, hero.name).click();
    for (const skill of hero.skills) {
      await expect(dialog.getByRole('heading', { name: new RegExp('^' + skill.name) })).toBeVisible();
    }
    await expect(dialog.locator('.lesson-case button')).toHaveCount(3);
    await dialog.locator('.lesson-case button').last().click();
    await expect(dialog.getByRole('img', { name: '棋例第 3 步' })).toBeVisible();
    if (hero.id === 'xiaohe') await expect(dialog.locator('.chengye-mark')).toHaveText('成');
    if (hero.id === 'yuji') await expect(dialog.locator('.resting-mark')).toHaveText(['休', '休']);
  }
  const search = dialog.getByRole('searchbox');
  await search.fill('不存在的规则');
  await expect(dialog.getByRole('status')).toContainText('没有找到');
  await search.fill('亲征');
  await dialog.getByRole('button', { name: /^刘邦 · 亲征/ }).click();
  await expect(dialog.getByRole('heading', { name: /^亲征/ })).toBeInViewport();
  await expect(dialog.getByRole('region')).toContainText('本局只能飞将');
  await search.fill('反将');
  await dialog.getByRole('button', { name: /^行棋规则 · 棋例/ }).click();
  await expect(dialog.getByRole('heading', { name: /一步吃车/ })).toBeInViewport();
  await button(page, 'AI 闯关').click();
  await expect(dialog).toContainText('126 关');
  await button(page, '好友联机').click();
  await expect(dialog).toContainText('续局链接');
  await dialog.getByRole('button', { name: '玩家档案' }).click();
  await expect(dialog).toContainText('恢复码');
  await page.keyboard.press('Escape');
  await expect(button(page, '教程')).toBeFocused();
});

test('首页练习结束后能执红项羽开启一局新手 AI 对战', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHome(page);
  await button(page, '新手入门 · 跟着走四步').click();
  const challenge = button(page, '用项羽挑战新手刘邦');
  await expect(challenge).toHaveCount(0);
  for (const target of ['D8', 'E2', 'G7', 'C2']) {
    await button(page, '落子到 ' + target).click();
  }
  const dialog = page.getByRole('dialog', { name: '游戏教程' });
  await expect(dialog).toContainText('马走子、吃子均不受蹩马腿限制');
  await expect(challenge).toBeInViewport({ ratio: 1 });
  expect(await dialog.getByRole('region').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await challenge.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'AI · 新手' })).toBeVisible();
  await expect(page.locator('.seat.red')).toContainText('红方 - 项羽');
  await expect(page.locator('.seat.black')).toContainText('黑方 - 刘邦');
  await expect(page.getByText('您的回合 · 红方')).toBeVisible();
  await expect(page.getByText('(0 步)')).toBeVisible();
});

test('经典练习能吃卒、应将和回退，局内练习不改变实战或存档', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await button(page, '教程').click();
  await button(page, '练经典').click();
  await expect(button(page, '行棋规则')).toHaveAttribute('aria-pressed', 'true');
  const board = page.locator('.lesson-practice .lesson-board');
  await expect(board.locator('.stone.target')).toHaveText('卒');
  await button(page, '落子到 E4').click();
  await expect(board.locator('.stone.checked')).toHaveText('将');
  await expect(page.locator('.lesson-captures')).toContainText('红方 · 1 子 卒');
  await button(page, '上一步').click();
  await expect(board.locator('.stone.checked')).toHaveCount(0);
  await expect(page.locator('.lesson-captures')).toContainText('红方 · 0 子');
  await button(page, '练武将').click();
  await expect(button(page, '落子到 D8')).toBeVisible();
  await button(page, '关闭教程').click();
  await expect(button(page, '继续本机对局')).toHaveCount(0);
  for (const name of ['同屏对弈', '经典象棋', '开始游戏', '教程']) await button(page, name).click();
  await button(page, '走这一步').click();
  await button(page, '落子到 E1').click();
  await expect(board.locator('.stone.checked')).toHaveCount(0);
  await expect(page.locator('.lesson-practice')).toContainText('练习完成');
  await expect(button(page, '用项羽挑战新手刘邦')).toHaveCount(0);
  await button(page, '关闭教程').click();
  await expect(page.getByText('(0 步)')).toBeVisible();
  await expect(page.locator('.classic-summary b')).toHaveText(['红方 · 0 子', '黑方 · 0 子']);
});

test('手机切换教程目录和关键词搜索不打断当前练习', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await button(page, '教程').click();
  await button(page, '落子到 D8').click();
  await button(page, '目录').click();
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeInViewport();
  await button(page, '正文').click();
  await page.getByRole('searchbox').fill('亲征');
  await expect(page.getByRole('region', { name: '搜索结果' })).toContainText('刘邦');
  await button(page, '返回').click();
  await expect(button(page, '落子到 E2')).toBeInViewport();
  await button(page, '武将技能').click();
  await button(page, '看棋例').click();
  await expect(page.getByRole('img', { name: '棋例第 1 步' })).toBeInViewport();
});

test('小屏可跟练四手，重播练习不影响原对局和选子', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHome(page);
  await expect(page.locator('.cover-tools').getByRole('button', { name: '教程' })).toBeInViewport();
  await button(page, '同屏对弈').click();
  await button(page, '韩信').click();
  await button(page, '项羽').click();
  await button(page, '开始游戏').click();
  await page.getByRole('button', { name: /点兵/ }).click();
  await button(page, '教程').click();
  const dialog = page.getByRole('dialog', { name: '游戏教程' });
  await expect(button(page, '韩信')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).toContainText('开局只留中兵');
  await button(page, '新手入门').click();
  for (const target of ['D8', 'E2', 'G7', 'C2']) {
    await button(page, '落子到 ' + target).click();
  }
  await expect(dialog).toContainText('练习完成');
  await expect(button(page, '用项羽挑战新手刘邦')).toHaveCount(0);
  await expect(dialog.getByRole('img', { name: /共同保护 E6 中兵/ })).toBeVisible();
  await button(page, '上一步').click();
  await button(page, '走这一步').click();
  await button(page, '再练一次').click();
  await expect(button(page, '落子到 D8')).toBeVisible();
  for (const name of ['新手入门', '行棋规则', '武将技能', 'AI 闯关', '好友联机', '玩家档案']) {
    await dialog.getByRole('button', { name, exact: true }).click();
    expect(await dialog.getByRole('region').evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
  }
  await page.keyboard.press('Escape');
  await expect(button(page, '取消选择')).toBeVisible();
  await expect(page.getByText('兵符 × 2')).toBeVisible();
  await expect(page.getByText('(0 步)')).toBeVisible();
});
