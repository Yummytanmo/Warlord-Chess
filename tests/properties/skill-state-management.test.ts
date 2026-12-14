import { expect, it } from 'vitest';
import fc from 'fast-check';
import { AVAILABLE_HEROES } from '@/lib/heroes';
import { restoreGame } from '@/lib/multiplayer/snapshot';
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

it('only offers 决胜 on the first check and enforces both king moves', () => {
  const match = startGame('zhangliang', 'hanxin');
  const { game, move, skill, state } = match;
  expect(game.useSkill(state, 'player1', 'zhangliang_juesheng').success).toBe(false);
  const extra = move({ x: 4, y: 9 }, { x: 4, y: 8 });
  expect(extra.turnState?.sourceSkillId).toBe('zhangliang_yunchou');
  expect(game.getValidMoves(extra.players[0].pieces[0], extra)).toHaveLength(0);
  match.state = game.skipExtraMove(extra).newGameState!;
  const check = move({ x: 1, y: 2 }, { x: 4, y: 2 });
  expect(check.inCheck).toBe(true);
  const first = skill('zhangliang_juesheng');
  expect(first.turnState?.remainingMoves).toBe(2);
  expect(game.skipExtraMove(first).success).toBe(false);
  expect(move({ x: 4, y: 8 }, { x: 3, y: 8 }).currentPlayer).toBe(PlayerColor.RED);
  expect(move({ x: 3, y: 8 }, { x: 3, y: 7 }).currentPlayer).toBe(PlayerColor.BLACK);
  expect(match.state.turnState).toBeUndefined();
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
  const capture = move({ x: 1, y: 7 }, { x: 1, y: 0 });
  expect(capture.turnState?.noCapture).toBe(true);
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
  move(lost.position, { x: 0, y: 9 });
  const returned = move({ x: 2, y: 3 }, { x: 2, y: 4 });
  expect(returned.board.getPiece(lost.position)?.id).toBe(lost.id);
  expect(returned.players[0].hero.awakened).toBe(true);
});

it('enforces 霸王 across an intervening enemy turn, even for the other horse', () => {
  const { game, move } = startGame('xiangyu', 'liubang');
  move({ x: 1, y: 9 }, { x: 2, y: 7 });
  const next = move({ x: 0, y: 3 }, { x: 0, y: 4 });
  expect(game.playMove(next, { x: 7, y: 9 }, { x: 6, y: 7 }).success).toBe(false);
  expect(game.getValidMoves(next.players[0].pieces[7], next)).toHaveLength(0);
});

it('does not let a 背水 pawn jump over a blocker', () => {
  const { game, state } = startGame('xiangyu');
  const blocker = state.players[1].pieces[11];
  state.board.setPiece(blocker.position, null);
  state.board.setPiece({ x: 0, y: 5 }, blocker);
  expect(game.playMove(state, { x: 0, y: 6 }, { x: 0, y: 4 }).success).toBe(false);
});
