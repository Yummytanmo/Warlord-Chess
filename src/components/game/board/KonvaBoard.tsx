import { useEffect, useRef, useState } from 'react';
import { Stage } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, type Position } from '@/types/game';
import { BackgroundLayer } from './BackgroundLayer';
import { HighlightLayer } from './HighlightLayer';
import { PieceLayer } from './PieceLayer';
import { BOARD_WIDTH, BOARD_HEIGHT, getDisplayPos, pixelToGrid } from './constants';

export default function KonvaBoard({ flipBoard }: { flipBoard: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(BOARD_WIDTH);
  const { gameState, selectedPiece, validMoves, selectPiece, movePiece, picker, pickSquare } = useGameStore();
  const [loaded, setLoaded] = useState(false);
  const scale = width / BOARD_WIDTH;
  const pieces = gameState?.board.getAllPieces() ?? [];
  const active = selectedPiece ?? pieces.find(p => p.id === gameState?.turnState?.requiredPieceId);

  useEffect(() => {
    void document.fonts.load('36px Brush').then(() => setLoaded(true), () => setLoaded(true));
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);

  function choose(position: Position) {
    if (gameState?.gamePhase !== GamePhase.PLAYING) return;
    if (picker) return pickSquare(position);
    if (selectedPiece && validMoves.some(p => p.x === position.x && p.y === position.y)) {
      movePiece(selectedPiece.position, position);
    } else {
      selectPiece(gameState.board.getPiece(position));
    }
  }

  function handleStageClick(event: KonvaEventObject<Event>) {
    const stage = event.target.getStage();
    if (!stage || event.target !== stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const { x, y } = pixelToGrid(pointer.x / scale, pointer.y / scale);
    choose(getDisplayPos(x, y, flipBoard));
  }

  return (
    <div ref={container} className="w-full" data-testid="chess-board">
      {loaded && gameState && <Stage width={width} height={BOARD_HEIGHT * scale} scaleX={scale} scaleY={scale}
        onClick={handleStageClick} onTap={handleStageClick}>
        <BackgroundLayer />
        <PieceLayer pieces={pieces} selectedPieceId={active?.id} flipBoard={flipBoard} />
        <HighlightLayer board={gameState.board} last={gameState.moveHistory.at(-1)}
          selectedPosition={active?.position} validMoves={validMoves} flipBoard={flipBoard} />
      </Stage>}
    </div>
  );
}
