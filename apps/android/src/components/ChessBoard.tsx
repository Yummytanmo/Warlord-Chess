/**
 * Chess Board Component - React Native Skia
 *
 * Renders the 9x10 Chinese chess board using React Native Skia
 * Displays pieces, highlights, and last move indicator
 * Handles touch interactions for piece selection and movement
 */

import React, { useMemo } from 'react';
import { Canvas, Group } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { useGame } from '../hooks/useGame';
import { BoardGrid } from './BoardGrid';
import { PieceLayer } from './PieceLayer';
import { HighlightLayer } from './HighlightLayer';
import { colors } from '../styles/colors';
import { Rect } from '@shopify/react-native-skia';
import { runOnJS } from 'react-native-reanimated';

interface ChessBoardProps {
  width: number;
  height: number;
  onCellTouch?: (x: number, y: number) => void;
}

export default function ChessBoard({ width, height, onCellTouch }: ChessBoardProps): React.JSX.Element {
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

  // Convert touch coordinates to board position
  const handleTouch = (x: number, y: number) => {
    // Adjust for board offset
    const adjustedX = x - offsetX;
    const adjustedY = y - offsetY;

    // Convert to grid coordinates
    const gridX = Math.floor(adjustedX / cellSize);
    const gridY = Math.floor(adjustedY / cellSize);

    // Check if touch is within board bounds
    if (gridX >= 0 && gridX < boardWidth && gridY >= 0 && gridY < boardHeight) {
      onCellTouch?.(gridX, gridY);
    }
  };

  // Create tap gesture handler
  const tapGesture = Gesture.Tap()
    .onStart((event: { x: number; y: number }) => {
      runOnJS(handleTouch)(event.x, event.y);
    })
    .runOnJS(true);

  const composedGesture = tapGesture;

  // Get last move for highlighting
  const lastMove = useMemo(() => {
    if (!gameState || gameState.moveHistory.length === 0) {
      return null;
    }
    return gameState.moveHistory[gameState.moveHistory.length - 1];
  }, [gameState]);

  return (
    <GestureDetector gesture={composedGesture}>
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
    </GestureDetector>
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
