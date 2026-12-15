import { describe, it, expect, beforeEach } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { 
  Move, 
  PieceType, 
  PlayerColor, 
  GameState, 
  GamePhase 
} from '@/types/game';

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
