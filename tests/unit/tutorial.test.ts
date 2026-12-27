import { expect, it } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { GamePhase, PieceType, PlayerColor } from '@/types/game';
import { findSections } from '@/components/game/tutorial/lessons';
import { moves, opening, point } from '@/components/game/tutorial/opening';

it('入门四步都能走，刚走的棋子不会立刻被对方吃掉', () => {
  const game = new GameManager();
  const frames = opening();
  expect(frames).toHaveLength(moves.length + 1);
  moves.forEach(([, to], index) => {
    const state = frames[index + 1];
    const piece = state.board.getPiece(point(to))!;
    expect(game.findAttacker(state, piece), to).toBeUndefined();
  });
});

it('红方双马护中兵，黑炮若打中兵，两匹马都能吃回', () => {
  const game = new GameManager();
  const afterCannon = game.playMove(opening()[3], point('E2'), point('E6'));
  if (!afterCannon.success) throw new Error('黑炮未能打中兵');
  for (const horse of ['D8', 'G7']) {
    expect(game.playMove(afterCannon.state, point(horse), point('E6')).success).toBe(true);
  }
});

it('经典练习使用实战棋规，红兵吃卒将军，黑士能解将，不能走闲棋', () => {
  const game = new GameManager();
  expect(game.playMove(game.createNewGame('classic'), point('B9'), point('D8')).success).toBe(false);
  const [start, check, reply] = opening(true);
  expect(start.mode).toBe('classic');
  expect(start.moveHistory).toHaveLength(4);
  expect(check.currentPlayer).toBe(PlayerColor.BLACK);
  expect(check.inCheck).toBe(true);
  expect(check.moveHistory.at(-1)?.capturedPiece?.type).toBe(PieceType.PAWN);
  expect(game.playMove(check, point('A4'), point('A5')).success).toBe(false);
  expect(reply.inCheck).toBe(false);
  expect(reply.board.getPiece(point('E1'))?.type).toBe(PieceType.ADVISOR);
  expect(reply.gamePhase).toBe(GamePhase.PLAYING);
  expect(reply.currentPlayer).toBe(PlayerColor.RED);
});

it('战役两条路线能直接查到，搜历史对局时优先展示复盘操作', () => {
  for (const query of ['残局挑战', '技能演练']) {
    expect(findSections(query)[0].section.title).toContain('楚汉战役');
  }
  const matches = findSections('历史对局');
  expect(matches[0].section.title).toContain('逐步复盘');
  expect(matches.some(m => m.section.title.includes('楚汉战役'))).toBe(true);
});

it('可按界面用词查到吃子、提和、存档和复盘操作', () => {
  for (const query of ['吃子记录', '确认提和', '同意和棋']) {
    expect(findSections(query)[0].section.title).toContain('经典象棋');
  }
  for (const query of ['自动存档', '历史对局', '左滑', '复盘本局']) {
    expect(findSections(query)[0].section.title).toContain('逐步复盘');
  }
});
