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
