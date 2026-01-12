/**
 * Piece Layer Component
 *
 * Renders all chess pieces on the board with Chinese characters
 */

import React, { useMemo } from 'react';
import { Group, Rect, Text, Font } from '@shopify/react-native-skia';
import type { GameState } from '@warlord-chess/game-core';
import { PieceType, PlayerColor } from '@warlord-chess/game-core';
import { colors } from '../styles/colors';

interface PieceLayerProps {
  gameState: GameState;
  cellSize: number;
}

interface PieceDisplay {
  x: number;
  y: number;
  text: string;
  color: string;
  textColor: string;
}

const PIECE_NAMES: Record<PieceType, string> = {
  [PieceType.KING]: '将',
  [PieceType.ADVISOR]: '士',
  [PieceType.ELEPHANT]: '象',
  [PieceType.HORSE]: '马',
  [PieceType.CHARIOT]: '车',
  [PieceType.CANNON]: '炮',
  [PieceType.PAWN]: '兵',
};

export function PieceLayer({ gameState, cellSize }: PieceLayerProps): React.JSX.Element {
  const pieces = useMemo(() => {
    const result: PieceDisplay[] = [];

    gameState.board.getAllPieces().forEach((piece) => {
      if (!piece.isAlive) return;

      const x = piece.position.x * cellSize;
      const y = piece.position.y * cellSize;

      // Get piece display name
      let text = PIECE_NAMES[piece.type];

      // Pawns become "卒" when crossing river
      if (piece.type === PieceType.PAWN && piece.color === PlayerColor.BLACK) {
        // Black pawns display as 卒
        text = '卒';
      } else if (piece.type === PieceType.PAWN && piece.color === PlayerColor.RED) {
        // Red pawns that cross river display as 兵
        const hasCrossedRiver = gameState.board.hasRiverCrossed(piece.position, piece.color);
        if (hasCrossedRiver) {
          text = '兵';
        } else {
          text = '兵';
        }
      }

      const color = piece.color === PlayerColor.RED ? colors.redPiece : colors.blackPiece;
      const textColor = '#ffffff';

      result.push({ x, y, text, color, textColor });
    });

    return result;
  }, [gameState, cellSize]);

  return (
    <>
      {pieces.map((piece, index) => (
        <Group key={`piece-${index}`} transform={[{ translateX: piece.x }, { translateY: piece.y }]}>
          {/* Piece background circle */}
          <Rect
            x={cellSize * 0.1}
            y={cellSize * 0.1}
            width={cellSize * 0.8}
            height={cellSize * 0.8}
            color={piece.color}
            style="fill"
          />
          <Rect
            x={cellSize * 0.1}
            y={cellSize * 0.1}
            width={cellSize * 0.8}
            height={cellSize * 0.8}
            color="#000000"
            style="stroke"
            strokeWidth={2}
          />

          {/* Piece text */}
          <Text
            x={cellSize / 2}
            y={cellSize / 2}
            text={piece.text}
            font={Font_mgr.SystemFont}
            size={cellSize * 0.4}
            color={piece.textColor}
            anchor="middle"
          />
        </Group>
      ))}
    </>
  );
}
