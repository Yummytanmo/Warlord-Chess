/**
 * Chess Board Component - React Native Skia
 *
 * Renders the 9x10 Chinese chess board using React Native Skia
 * Displays pieces, highlights, and last move indicator
 */

import React, { useMemo } from 'react';
import { Canvas, Group } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';
import { useGame } from '../hooks/useGame';
import { BoardGrid } from './BoardGrid';
import { PieceLayer } from './PieceLayer';
import { HighlightLayer } from './HighlightLayer';
import { colors } from '../styles/colors';
import { Rect } from '@shopify/react-native-skia';

interface ChessBoardProps {
  width: number;
  height: number;
}

export default function ChessBoard({ width, height }: ChessBoardProps): React.JSX.Element {
  const { gameState, selectedPiece, validMoves } = useGame();

  // Calculate cell size based on board dimensions
  const boardWidth = 9;  // 9 columns
  const boardHeight = 10; // 10 rows
  const cellSize = useMemo(() => {
    return Math.min(width / boardWidth, height / boardHeight);
  }, [width, height]);

  const boardSize = {
    width: cellSize * boardWidth,
    height: cellSize * boardHeight,
  };

  // Center the board in the canvas
  const offsetX = (width - boardSize.width) / 2;
  const offsetY = (height - boardSize.height) / 2;

  // Get last move for highlighting
  const lastMove = useMemo(() => {
    if (!gameState || gameState.moveHistory.length === 0) {
      return null;
    }
    return gameState.moveHistory[gameState.moveHistory.length - 1];
  }, [gameState]);

  return (
    <View style={[styles.container, { width, height }]}>
      <Canvas style={styles.canvas}>
        <Group transform={[{ translateX: offsetX }, { translateY: offsetY }]}>
          {/* Background */}
          <Rect
            x={0}
            y={0}
            width={boardSize.width}
            height={boardSize.height}
            color={colors.boardLight}
          />

          {/* Grid lines and board markings */}
          <BoardGrid
            cellSize={cellSize}
            boardWidth={boardWidth}
            boardHeight={boardHeight}
          />

          {/* Last move highlight */}
          {lastMove && (
            <HighlightLayer
              cellSize={cellSize}
              highlights={[
                { position: lastMove.from, type: 'last-move' },
                { position: lastMove.to, type: 'last-move' },
              ]}
            />
          )}

          {/* Selected piece highlight */}
          {selectedPiece && (
            <HighlightLayer
              cellSize={cellSize}
              highlights={[
                { position: selectedPiece.position, type: 'selected' },
              ]}
            />
          )}

          {/* Valid move indicators */}
          {validMoves.length > 0 && (
            <HighlightLayer
              cellSize={cellSize}
              highlights={validMoves.map((pos) => ({ position: pos, type: 'valid-move' }))}
            />
          )}

          {/* Pieces layer */}
          {gameState && (
            <PieceLayer
              gameState={gameState}
              cellSize={cellSize}
            />
          )}
        </Group>
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
  },
  canvas: {
    flex: 1,
  },
});
