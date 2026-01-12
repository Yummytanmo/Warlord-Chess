/**
 * Game Context and Hook
 *
 * Provides game state management for the Android app
 * Integrates with @warlord-chess/game-core for game logic
 */

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { GameManager } from '@warlord-chess/game-core';
import type { GameState, Piece, Position, Hero, PlayerColor } from '@warlord-chess/game-core';

interface GameContextValue {
  gameState: GameState | null;
  selectedPiece: Piece | null;
  validMoves: Position[];
  initializeGame: (hero1?: Hero, hero2?: Hero) => void;
  selectPiece: (piece: Piece | null) => void;
  movePiece: (from: Position, to: Position) => boolean;
  undoMove: () => void;
  resetGame: () => void;
}

const GameContext = createContext<GameContextValue | undefined>(undefined);

export function GameProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [gameManager] = useState(() => new GameManager());
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedPiece, setSelectedPiece] = useState<Piece | null>(null);
  const [validMoves, setValidMoves] = useState<Position[]>([]);

  const initializeGame = useCallback((hero1?: Hero, hero2?: Hero) => {
    const newGameState = gameManager.createNewGame();
    // TODO: Apply hero selections to game state
    setGameState(newGameState);
    setSelectedPiece(null);
    setValidMoves([]);
  }, [gameManager]);

  const selectPiece = useCallback((piece: Piece | null) => {
    setSelectedPiece(piece);
    if (piece && gameState) {
      // Get valid moves for the selected piece
      const moves = gameManager.getValidMoves(piece, gameState);
      setValidMoves(moves);
    } else {
      setValidMoves([]);
    }
  }, [gameState, gameManager]);

  const movePiece = useCallback((from: Position, to: Position) => {
    if (!gameState || !selectedPiece) return false;

    const move = {
      from,
      to,
      piece: selectedPiece,
      timestamp: Date.now(),
    };

    const result = gameManager.executeMove(gameState, move);
    if (result.success && result.newGameState) {
      setGameState(result.newGameState);
      setSelectedPiece(null);
      setValidMoves([]);
      return true;
    }
    return false;
  }, [gameState, selectedPiece, gameManager]);

  const undoMove = useCallback(() => {
    if (!gameState || gameState.moveHistory.length === 0) return;

    // Undo the last move
    const result = gameManager.undoMove(gameState);
    if (result.success && result.newGameState) {
      setGameState(result.newGameState);
      setSelectedPiece(null);
      setValidMoves([]);
    }
  }, [gameState, gameManager]);

  const resetGame = useCallback(() => {
    initializeGame();
  }, [initializeGame]);

  const value: GameContextValue = {
    gameState,
    selectedPiece,
    validMoves,
    initializeGame,
    selectPiece,
    movePiece,
    undoMove,
    resetGame,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within GameProvider');
  }
  return context;
}
