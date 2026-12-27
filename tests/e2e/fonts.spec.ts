import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { getAllHeroes } from '../../src/lib/heroes';
import { levels } from '../../src/lib/ai/settings';
import { pieceText } from '../../src/lib/pieceText';
import { PieceType, PlayerColor } from '../../src/types/game';
import { openHome } from './home';

const han = (text: string) => new Set(text.match(/\p{Script=Han}/gu));
const glyphs = han(readFileSync('scripts/brush.txt', 'utf8'));

// font-family and document.fonts.check() can both look correct when a
// single missing glyph is actually painted by an unrelated system font.
test('书法字表中的每个汉字均由马善政楷书实际绘制', async ({ page }) => {
  await openHome(page);
  await page.evaluate(async text => {
    const sample = document.createElement('span');
    sample.id = 'font-sample';
    sample.className = 'brush';
    sample.textContent = text;
    document.body.append(sample);
    await document.fonts.load('32px Brush', text);
  }, [...glyphs].join(''));

  const session = await page.context().newCDPSession(page);
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const { root } = await session.send('DOM.getDocument');
  const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#font-sample' });
  const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
  expect(fonts).toEqual([expect.objectContaining({
    familyName: 'Ma Shan Zheng', isCustomFont: true, glyphCount: glyphs.size,
  })]);
});

async function checkLabels(page: Page) {
  const text = await page.evaluate(() => {
    const labels: string[] = [];
    const seal = document.querySelector('.title-art h1');
    if (seal) labels.push(getComputedStyle(seal, '::after').content);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement && getComputedStyle(node.parentElement).fontFamily.startsWith('Brush')) {
        labels.push(node.textContent ?? '');
      }
    }
    return labels.join('');
  });
  expect([...han(text)].filter(ch => !glyphs.has(ch)), text).toEqual([]);
}

test('棋字、武将技能、首页、选将、建房和结算文案均在书法字表内', async ({ page }) => {
  const names = [
    ...getAllHeroes().flatMap(hero => [hero.name, ...hero.skills.map(skill => skill.name)]),
    ...Object.values(levels).map(level => level.name),
    ...Object.values(PieceType).flatMap(type => Object.values(PlayerColor).map(color => pieceText(type, color))),
  ];
  expect(names.filter(name => [...name].some(ch => !glyphs.has(ch)))).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await checkLabels(page);
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  for (const name of ['声音设置', '关闭声音设置', '联机对弈', '关闭', 'AI 对战', '关闭', '同屏对弈']) {
    await click(name);
    await checkLabels(page);
  }
  for (const name of ['樊哙', '张良', '开始游戏', '认输', '确认认输']) await click(name);
  await expect(page.locator('.result-stamp')).not.toHaveCSS('font-family', /Brush/);
  await checkLabels(page);
});
