import { describe, it, expect, beforeEach } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { 
  PieceType, 
  PlayerColor, 
  GameState, 
  GamePhase 
} from '@/types/game';

describe('Zhangliang Skills Properties', () => {
  let gameManager: GameManager;
  let gameState: GameState;

  beforeEach(() => {
    gameManager = new GameManager();
    gameState = gameManager.createNewGame();
    gameState.gamePhase = GamePhase.PLAYING;
  });

  it('Property: Yun Chou - Extra move after King move', () => {
    // Simulate active turnState for YunChou
    // YunChou sets turnState: phase='extra_move', bannedPieceTypes=[CHARIOT]
    
    gameState.turnState = {
      phase: 'extra_move',
      bannedPieceTypes: [PieceType.CHARIOT],
      remainingMoves: 1
    };
    gameState.currentPlayer = PlayerColor.RED;

    const result = gameManager.playMove(gameState, { x: 0, y: 9 }, { x: 0, y: 8 });
    expect(result).toEqual({ success: false, error: '不能移动此类棋子' });
  });
});
