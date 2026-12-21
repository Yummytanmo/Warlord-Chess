import { expect, it } from 'vitest';
import fc from 'fast-check';
import { AVAILABLE_HEROES } from '@/lib/heroes';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { relocate } from '@/lib/pieceEffects';
import { skillTargets } from '@/lib/skillTargets';
import { PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

const heroes = fc.constantFrom(...AVAILABLE_HEROES.map(h => h.id));
it('round-trips playable skill state and restores the previous state for every legal action', () => {
  fc.assert(fc.property(heroes, heroes, fc.array(fc.nat(), { minLength: 2, maxLength: 9 }), (red, black, choices) => {
    const match = startGame(red, black);
    const { game } = match;
    for (const n of choices) {
      const state = match.state;
      const before = JSON.stringify(state);
      const player = game.getCurrentPlayer(state);
      const skills = game.getAvailableSkills(state, player.id);
      const snapshot = restoreGame(JSON.parse(before));
      expect(game.getAvailableSkills(snapshot, player.id).map(s => s.id)).toEqual(skills.map(s => s.id));
      let next;
      if (skills.length && n % 2) {
        const skill = skills[n % skills.length];
        const targets = skillTargets(state, player, skill.id);
        next = game.useSkill(state, player.id, skill.id, targets[n % targets.length]).newGameState;
      } else {
        const pieces = player.pieces.filter(p => p.isAlive);
        const piece = pieces[n % pieces.length];
        const moves = game.getValidMoves(piece, state);
        if (!moves.length) continue;
        next = match.move(piece.position, moves[n % moves.length]);
      }
      expect(JSON.stringify(state)).toBe(before);
      if (!next) continue;
      expect(game.undoLastMove(next)).toBe(state);
      expect(next.board.getAllPieces()).toHaveLength(next.players.flatMap(p => p.pieces).filter(p => p.isAlive).length);
      for (const piece of next.board.getAllPieces()) {
        expect(next.players.find(p => p.color === piece.color)!.pieces).toContain(piece);
      }
      match.state = next;
    }
  }), { numRuns: 40 });
});

it('决胜 grants a king action before the normal action and 运筹 cannot capture or move a rook', () => {
  const match = startGame('zhangliang', 'hanxin');
  const { game, move, skill } = match;
  const extra = skill('zhangliang_juesheng');
  expect(extra.turnState?.requiredPieceId).toBe('red-king-4');
  expect(game.skipExtraMove(extra).success).toBe(false);
  const bonus = move({ x: 4, y: 9 }, { x: 4, y: 8 });
  expect(bonus.turnState?.sourceSkillId).toBe('zhangliang_yunchou');
  expect(game.getValidMoves(bonus.players[0].pieces[0], bonus)).toHaveLength(0);
  expect(game.playMove(bonus, { x: 1, y: 7 }, { x: 1, y: 0 }).success).toBe(false);
  const normal = move({ x: 4, y: 8 }, { x: 3, y: 8 });
  expect(normal.currentPlayer).toBe(PlayerColor.RED);
  expect(normal.turnState).toBeUndefined();
  expect(move({ x: 0, y: 6 }, { x: 0, y: 5 }).currentPlayer).toBe(PlayerColor.BLACK);
});

it('awakens 拾履 on a king capture and permits one addition in the palace', () => {
  const { state, move, game, skill } = startGame('zhangliang');
  const pawn = state.players[1].pieces[11];
  state.board.setPiece(pawn.position, null);
  state.board.setPiece({ x: 4, y: 8 }, pawn);
  const next = move({ x: 4, y: 9 }, pawn.position);
  const id = 'zhangliang_shilv';
  expect(next.players[0].hero.awakened).toBe(true);
  expect(game.useSkill(next, 'player1', id, { position: { x: 0, y: 5 } }).success).toBe(false);
  const position = { x: 4, y: 9 };
  const revived = skill(id, { position });
  expect(revived.board.getPiece(position)?.type).toBe(pawn.type);
  expect(game.useSkill(revived, 'player1', id, { position: { x: 3, y: 8 } }).success).toBe(false);
});

it('forces 败也 once, with no recursive extra turns', () => {
  const { move, game } = startGame('xiaohe');
  const next = move({ x: 4, y: 9 }, { x: 4, y: 8 });
  expect(next.turnState?.requiredPieceId).toBe('red-king-4');
  expect(game.playMove(next, { x: 0, y: 6 }, { x: 0, y: 5 }).success).toBe(false);
  expect(move({ x: 4, y: 8 }, { x: 4, y: 7 }).currentPlayer).toBe(PlayerColor.BLACK);
});

it('delays 月下 until next turn and allows a non-capturing follow-up after 成也', () => {
  const match = startGame('xiaohe');
  const { state, skill, move, game } = match;
  const lost = state.players[0].pieces[1];
  state.board.setPiece(lost.position, null);
  lost.isAlive = false;
  const next = skill('xiaohe_yuexia', { pieceIds: ['red-cannon-9', lost.id] });
  expect(next.currentPlayer).toBe(PlayerColor.BLACK);
  expect(next.board.getPiece(lost.position)).toBeNull();
  const returned = move({ x: 0, y: 3 }, { x: 0, y: 4 });
  expect(returned.board.getPiece(lost.position)?.id).toBe(lost.id);
  expect(returned.players[0].hero.awakened).toBe(true);
  const selected = skill('xiaohe_chengye', { pieceIds: ['red-cannon-9'] });
  expect(selected.turnNumber).toBe(returned.turnNumber);
  expect(selected.moveHistory).toHaveLength(returned.moveHistory.length);
  const capture = move({ x: 1, y: 7 }, { x: 1, y: 0 });
  expect(capture.turnState?.noCapture).toBe(true);
  expect(game.playMove(capture, { x: 1, y: 9 }, { x: 2, y: 7 }).success).toBe(false);
  expect(game.playMove(capture, { x: 1, y: 0 }, { x: 3, y: 0 }).success).toBe(false);
  expect(game.skipExtraMove(capture).newGameState?.currentPlayer).toBe(PlayerColor.BLACK);
});

it('亲征 clears the enemy horizontal path and ends the turn, without mutating a failed cast', () => {
  const { game, state, skill } = startGame('liubang');
  expect(game.useSkill(state, 'player1', 'liubang_qinzheng').success).toBe(false);
  const king = state.players[0].pieces[4];
  const block = state.players[0].pieces[11];
  state.board.setPiece(block.position, null);
  state.board.setPiece({ x: 3, y: 6 }, block);
  state.board.setPiece(king.position, null);
  state.board.setPiece({ x: 3, y: 8 }, king);
  const next = skill('liubang_qinzheng');
  expect(next.board.getPiece({ x: 3, y: 0 })?.id).toBe('black-king-4');
  expect(next.players[1].pieces[3].isAlive).toBe(false);
  expect(next.currentPlayer).toBe(PlayerColor.BLACK);
});

it('waits to return both 月下 pieces while either home is occupied', () => {
  const { state, skill, move } = startGame('xiaohe');
  const lost = state.players[0].pieces[1];
  state.board.setPiece(lost.position, null);
  lost.isAlive = false;
  const rook = state.players[0].pieces[0];
  state.board.setPiece(rook.position, null);
  state.board.setPiece(lost.position, rook);
  skill('xiaohe_yuexia', { pieceIds: ['red-cannon-9', lost.id] });
  const deferred = move({ x: 0, y: 3 }, { x: 0, y: 4 });
  expect(deferred.board.getPiece(lost.position)?.id).toBe(rook.id);
  expect(deferred.players[0].awaitingReturn).toBe(true);
  expect(deferred.players[0].hero.awakened).toBe(false);
  expect(deferred.decisions).toBeUndefined();
  move(lost.position, { x: 0, y: 9 });
  const returned = move({ x: 2, y: 3 }, { x: 2, y: 4 });
  expect(returned.board.getPiece(lost.position)?.id).toBe(lost.id);
  expect(returned.players[0].hero.awakened).toBe(true);
  expect(returned.decisions?.[0].kind).toBe('chengye');
});

it('allows successive horse actions with 霸王', () => {
  const { game, move } = startGame('xiangyu', 'liubang');
  move({ x: 1, y: 9 }, { x: 2, y: 7 });
  const next = move({ x: 0, y: 3 }, { x: 0, y: 4 });
  expect(game.playMove(next, { x: 7, y: 9 }, { x: 6, y: 7 }).success).toBe(true);
  expect(game.getValidMoves(next.players[0].pieces[7], next)).toContainEqual({ x: 6, y: 7 });
});

it('does not let a 背水 pawn jump over a blocker', () => {
  const { game, state } = startGame('xiangyu');
  const blocker = state.players[1].pieces[11];
  state.board.setPiece(blocker.position, null);
  state.board.setPiece({ x: 0, y: 5 }, blocker);
  expect(game.playMove(state, { x: 0, y: 6 }, { x: 0, y: 4 }).success).toBe(false);
});

it('亲征 requires a screen, ends the turn and keeps the displaced king locked after a reload', () => {
  const { state, skill, game } = startGame('liubang', 'liubang');
  const king = state.players[0].pieces[4];
  relocate(state, king, { x: 3, y: 8 });
  expect(game.getSkillTargets(state, 'liubang_qinzheng')).toEqual([]);
  relocate(state, king, { x: 2, y: 8 });
  const next = skill('liubang_qinzheng');
  expect(next.currentPlayer).toBe(PlayerColor.BLACK);
  expect(next.players[1].kingLocked).toBe(true);
  expect(next.players[1].pieces.slice(2, 4).every(p => !p.isAlive)).toBe(true);
  const restored = restoreGame(JSON.parse(JSON.stringify(next)));
  expect(restored.board.getPiece({ x: 2, y: 0 })?.id).toBe('black-king-4');
  expect(game.playMove(restored, { x: 2, y: 0 }, { x: 3, y: 0 }).success).toBe(false);
  expect(game.playMove(restored, { x: 0, y: 3 }, { x: 0, y: 4 }).success).toBe(true);
});

it('背水过河当步不连走，已过河的同一兵可连吃、转向或跳过，不能走第三步', () => {
  const { state, move, game } = startGame('xiangyu', 'liubang');
  relocate(state, state.players[1].pieces[12], { x: 1, y: 3 });
  expect(move({ x: 0, y: 6 }, { x: 0, y: 4 }).currentPlayer).toBe(PlayerColor.BLACK);
  move({ x: 8, y: 3 }, { x: 8, y: 4 });
  const from = { x: 0, y: 3 };
  const next = move({ x: 0, y: 4 }, from);
  expect(next.turnState?.sourceSkillId).toBe('xiangyu_beishui');
  const capture = { x: 1, y: 3 };
  expect(game.getValidMoves(next.board.getPiece(from)!, next)).toContainEqual(capture);
  const twice = game.playMove(restoreGame(JSON.parse(JSON.stringify(next))), from, capture);
  if (!twice.success) throw Error(twice.error);
  expect(twice.state.moveHistory.slice(-2).map(m => m.capturedPiece?.id)).toEqual(['black-pawn-11', 'black-pawn-12']);
  expect(twice.state.currentPlayer).toBe(PlayerColor.BLACK);
  expect(twice.state.turnState).toBeUndefined();
  expect(game.playMove(twice.state, capture, { x: 1, y: 2 }).success).toBe(false);
  expect(game.playMove(next, { x: 2, y: 6 }, { x: 2, y: 5 }).success).toBe(false);
  expect(game.skipExtraMove(next).newGameState?.currentPlayer).toBe(PlayerColor.BLACK);
  expect(move(from, { x: 0, y: 2 }).currentPlayer).toBe(PlayerColor.BLACK);
});
