/**
 * Board Grid Component
 *
 * Renders the grid lines and markings of the Chinese chess board
 * Uses React Native Skia for GPU-accelerated rendering
 */

import React, { useMemo } from 'react';
import { Path, Skia } from '@shopify/react-native-skia';
import { colors } from '../styles/colors';

interface BoardGridProps {
  cellSize: number;
  boardWidth: number;
  boardHeight: number;
}

export function BoardGrid({ cellSize, boardWidth, boardHeight }: BoardGridProps): React.JSX.Element {
  const gridPath = useMemo(() => {
    const path = Skia.Path.Make();

    // Draw horizontal lines
    for (let y = 0; y < boardHeight; y++) {
      const yPos = y * cellSize + cellSize / 2;
      path.moveTo(cellSize / 2, yPos);
      path.lineTo(boardWidth * cellSize - cellSize / 2, yPos);
    }

    // Draw vertical lines with gap for river
    for (let x = 0; x < boardWidth; x++) {
      const xPos = x * cellSize + cellSize / 2;
      path.moveTo(xPos, cellSize / 2);
      path.lineTo(xPos, 4 * cellSize + cellSize / 2);
      path.moveTo(xPos, 5 * cellSize + cellSize / 2);
      path.lineTo(xPos, 9 * cellSize + cellSize / 2);
    }

    // Palace diagonals (top)
    path.moveTo(3 * cellSize + cellSize / 2, cellSize / 2);
    path.lineTo(5 * cellSize + cellSize / 2, 2 * cellSize + cellSize / 2);
    path.moveTo(5 * cellSize + cellSize / 2, cellSize / 2);
    path.lineTo(3 * cellSize + cellSize / 2, 2 * cellSize + cellSize / 2);

    // Palace diagonals (bottom)
    path.moveTo(3 * cellSize + cellSize / 2, 7 * cellSize + cellSize / 2);
    path.lineTo(5 * cellSize + cellSize / 2, 9 * cellSize + cellSize / 2);
    path.moveTo(5 * cellSize + cellSize / 2, 7 * cellSize + cellSize / 2);
    path.lineTo(3 * cellSize + cellSize / 2, 9 * cellSize + cellSize / 2);

    return path;
  }, [cellSize, boardWidth, boardHeight]);

  return <Path path={gridPath} style="stroke" strokeWidth={2} color={colors.boardDark} />;
}
