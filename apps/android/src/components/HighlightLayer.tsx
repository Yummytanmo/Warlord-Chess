/**
 * Highlight Layer Component
 *
 * Renders highlights for selected pieces, valid moves, and last move
 */

import React from 'react';
import { Circle, Rect } from '@shopify/react-native-skia';
import type { Position } from '@warlord-chess/game-core';
import { colors } from '../styles/colors';

interface Highlight {
  position: Position;
  type: 'selected' | 'valid-move' | 'last-move';
}

interface HighlightLayerProps {
  cellSize: number;
  highlights: Highlight[];
}

export function HighlightLayer({ cellSize, highlights }: HighlightLayerProps): React.JSX.Element {
  return (
    <>
      {highlights.map((highlight, index) => {
        const x = highlight.position.x * cellSize + cellSize / 2;
        const y = highlight.position.y * cellSize + cellSize / 2;

        if (highlight.type === 'valid-move') {
          return (
            <Circle
              key={`highlight-${index}`}
              cx={x}
              cy={y}
              r={cellSize * 0.15}
              color={colors.success}
              style="fill"
              opacity={0.6}
            />
          );
        }

        if (highlight.type === 'selected') {
          return (
            <Rect
              key={`highlight-${index}`}
              x={highlight.position.x * cellSize}
              y={highlight.position.y * cellSize}
              width={cellSize}
              height={cellSize}
              color={colors.boardHighlight}
              style="fill"
            />
          );
        }

        if (highlight.type === 'last-move') {
          return (
            <Rect
              key={`highlight-${index}`}
              x={highlight.position.x * cellSize + 2}
              y={highlight.position.y * cellSize + 2}
              width={cellSize - 4}
              height={cellSize - 4}
              color={colors.lastMove}
              style="stroke"
              strokeWidth={4}
            />
          );
        }

        return null;
      })}
    </>
  );
}
