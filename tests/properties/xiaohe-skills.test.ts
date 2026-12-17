import { describe, it, expect, beforeEach } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { relocate } from '@/lib/pieceEffects';
import { startGame } from '../helpers/game';
import { 
  Move, 
  PieceType, 
  PlayerColor, 
  GameState, 
  GamePhase 
} from '@/types/game';

function returnPieces(live: number, fallen: number) {
  const match = startGame('xiaohe', 'liubang');
  const { pieces } = match.state.players[0];
  relocate(match.state, pieces[fallen]);
  match.skill('xiaohe_yuexia', { pieceIds: [pieces[live].id, pieces[fallen].id] });
  match.move({ x: 0, y: 3 }, { x: 0, y: 4 });
  return match;
}

describe('成也', () => {
  it.each(['red-cannon-9', 'red-cannon-10'])('两炮归位，只允许选中的 %s 吃子后追加移动', chosen => {
    const match = returnPieces(9, 10);
    const { game, state } = match;
    const id = 'xiaohe_chengye';
    const cannons = ['red-cannon-9', 'red-cannon-10'];
    expect(game.getSkillTargets(state, id)).toEqual(cannons.map(p => ({ pieceIds: [p] })));
    expect(game.skipExtraMove(state).success).toBe(false);
    expect(game.playMove(state, { x: 1, y: 7 }, { x: 1, y: 0 }).success).toBe(false);
    for (const pieceIds of [[], cannons, ['red-horse-1'], ['black-cannon-9']]) {
      expect(game.useSkill(state, 'player1', id, { pieceIds }).success).toBe(false);
    }
    match.state = restoreGame(JSON.parse(JSON.stringify(state)));
    const selected = match.skill(id, { pieceIds: [chosen] });
    expect(game.undoLastMove(selected)?.decisions?.[0].kind).toBe('chengye');
    const restored = restoreGame(JSON.parse(JSON.stringify(selected)));
    expect(restored.players[0].chengyePieceId).toBe(chosen);
    expect(game.getSkillTargets(restored, id)).toEqual([]);
    for (const x of [1, 7]) {
      match.state = restored;
      const captured = match.move({ x, y: 7 }, { x, y: 0 });
      if (restored.board.getPiece({ x, y: 7 })?.id === chosen) {
        expect(captured.turnState).toMatchObject({ sourceSkillId: id, requiredPieceId: chosen, noCapture: true });
        expect(match.move({ x, y: 0 }, { x, y: 1 }).currentPlayer).toBe(PlayerColor.BLACK);
      } else {
        expect(captured.currentPlayer).toBe(PlayerColor.BLACK);
        expect(captured.turnState).toBeUndefined();
      }
    }
  });

  it.each([[0, 9], [9, 0]])('月下选 %i 与 %i，唯一非车自动获得成也', (live, fallen) => {
    const { game, state, move } = returnPieces(live, fallen);
    expect(state.decisions).toBeUndefined();
    expect(state.players[0].chengyePieceId).toBe('red-cannon-9');
    expect(game.useSkill(state, 'player1', 'xiaohe_chengye', { pieceIds: ['red-chariot-0'] }).success).toBe(false);
    relocate(state, state.players[0].pieces[11]);
    expect(move({ x: 0, y: 9 }, { x: 0, y: 4 }).currentPlayer).toBe(PlayerColor.BLACK);
  });

  it('双车归位不触发成也，萧何照常行棋', () => {
    const { state, move } = returnPieces(0, 8);
    expect(state.board.getPiece({ x: 8, y: 9 })?.type).toBe(PieceType.CHARIOT);
    expect(state.players[0].chengyePieceId).toBeUndefined();
    expect(state.players[0].hero.awakened).toBe(false);
    expect(state.decisions).toBeUndefined();
    expect(move({ x: 0, y: 6 }, { x: 0, y: 5 }).currentPlayer).toBe(PlayerColor.BLACK);
  });
});

describe('Xiaohe Skills Properties', () => {
  let gameManager: GameManager;
  let gameState: GameState;

  beforeEach(() => {
    gameManager = new GameManager();
    gameState = gameManager.createNewGame();
    gameState.gamePhase = GamePhase.PLAYING;
  });

  it('Property: Bai Ye - King must move twice', () => {
    // Setup: Xiaohe's turnState logic needs to be active.
    // Assuming BaiYe sets turnState on King move.
    
    // For property test, we can verify that IF turnState is set, executeMove behaves correctly.
    
    const king = gameState.players[0].pieces.find(p => p.type === PieceType.KING);
    if (!king) return;
    
    // 1. Set turnState to force_move (Bai Ye)
    gameState.turnState = {
      phase: 'force_move',
      requiredPieceId: king.id, // Use actual ID
      remainingMoves: 1
    };
    
    // Valid move for King (Forward to (4,8) as (3,9) is blocked by Advisor)
    const move: Move = {
      from: king.position, // (4,9)
      to: { x: 4, y: 8 },
      piece: king,
      timestamp: Date.now()
    };
    
    // Execute move
    const result = gameManager.executeMove(gameState, move);
    
    expect(result.success).toBe(true);
    // Turn SHOULD switch because remainingMoves was 1, now 0
    expect(result.newGameState?.currentPlayer).toBe(PlayerColor.BLACK);
    // TurnState should be updated/cleared (since remaining was 1, now 0 -> cleared)
    expect(result.newGameState?.turnState).toBeUndefined();

    const foe = gameState.players[1].pieces[0];
    gameState.board.setPiece(foe.position, null);
    gameState.board.setPiece(move.to, foe);
    const capture = gameManager.executeMove(gameState, move);
    expect(capture.newGameState?.moveHistory[0].capturedPiece?.id).toBe(foe.id);
    expect(capture.newGameState?.currentPlayer).toBe(PlayerColor.BLACK);
  });
});
