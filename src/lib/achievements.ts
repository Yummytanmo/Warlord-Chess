import { type BattleRecord } from './ai/record';
import { heroStages, type Progress } from './ai/campaign';
import { bosses } from './ai/settings';
import { drills } from './story';
import { puzzles, puzzleThemes } from './storyPuzzles';
import { getAllHeroes } from './heroes';

export function achievements(battles: BattleRecord, progress: Progress, best: Record<string, number>, studied: boolean) {
  const heroes = getAllHeroes();
  const clears = heroes.map(h => heroStages(h.id).filter(s => progress[s.key]).length);
  const victories = bosses.filter(b => battles.rivals[b.id].wins > 0 ||
    heroes.some(h => progress[[h.id, b.id, 'normal'].join('/')])).length;
  const clearsByTheme = puzzleThemes.map(t => t.levels.filter(c => best[c.id]).length);
  const original = clearsByTheme[0] + clearsByTheme[1];
  const solved = clearsByTheme.reduce((n, count) => n + count, 0);
  const practiced = drills.filter(c => best[c.id]).length;
  const trophy = (name: string, text: string, score: number, target = 1) =>
    ({ name, text, score: Math.min(target, score), target, earned: score >= target });
  return [
    trophy('初露锋芒', '首次战胜 AI 擂主', Math.max(battles.wins, ...clears)),
    trophy('势如破竹', '连续赢下三局 AI 对战', battles.best, 3),
    trophy('力拔山兮', '击败霸王难度的擂主', battles.masterWins || Number(Object.keys(progress).some(k => k.endsWith('/master')))),
    trophy('遍战群雄', '战胜全部六位擂主', victories, bosses.length),
    trophy('独当一面', '用同一武将闯完全部关卡', Math.max(...clears), heroStages(heroes[0].id).length),
    trophy('七将齐心', '七位武将各闯过至少一关', clears.filter(Boolean).length, heroes.length),
    trophy('隔山打将', '在 AI 对战或联机中用炮吃将', (battles.captures.ai.cannon ?? 0) + (battles.captures.online.cannon ?? 0)),
    trophy('过河之兵', '在 AI 对战或联机中用兵卒吃将', (battles.captures.ai.pawn ?? 0) + (battles.captures.online.pawn ?? 0)),
    trophy('棋逢对手', '在联机对弈中吃将', Object.values(battles.captures.online).reduce((n, x) => n + x, 0)),
    trophy('温故知新', '复盘一局棋，看到最后一步', Number(studied)),
    trophy('鸿门解围', '通过任一路线的鸿门赴宴', Number(!!(best[drills[0].id] || best[puzzles[0].id]))),
    trophy('天下归一', '完成六场演练或前两章残局', Math.max(practiced, original), drills.length),
    trophy('破阵无双', '攻克前两章的六道残局', original, 6),
    trophy('炮火连营', '攻克第三章「借炮破阵」', clearsByTheme[2], puzzleThemes[2].levels.length),
    trophy('绝处逢生', '攻克第四章「解围反击」', clearsByTheme[3], puzzleThemes[3].levels.length),
    trophy('知行合一', '完成全部残局与技能演练', solved + practiced, puzzles.length + drills.length),
  ];
}
