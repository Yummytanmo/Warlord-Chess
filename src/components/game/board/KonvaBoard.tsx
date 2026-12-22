import { CheckEffect } from './CheckEffect';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Stage } from 'react-konva';
import toast from 'react-hot-toast';
import { ChessMoveValidator } from '@/lib/moveValidator';
import type { KonvaEventObject } from 'konva/lib/Node';
import { isSpectating, useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor, type GameState, type Position } from '@/types/game';
import { BackgroundLayer } from './BackgroundLayer';
import { HighlightLayer } from './HighlightLayer';
import { PieceLayer } from './PieceLayer';
import { SkillEffects } from './SkillEffects';
import { BOARD_WIDTH, BOARD_HEIGHT, getDisplayPos, isValidGridPosition, pieceText, pixelToGrid } from './constants';

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};
const validator = new ChessMoveValidator();

export default function KonvaBoard({ flipBoard, review }: { flipBoard: boolean; review?: GameState }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(BOARD_WIDTH);
  const store = useGameStore();
  const { playerColor, selectPiece, movePiece, pickSquare } = store;
  const gameState = review ?? store.gameState;
  const selectedPiece = review ? null : store.selectedPiece;
  const validMoves = review ? [] : store.validMoves;
  const picker = review ? null : store.picker;
  const [loaded, setLoaded] = useState(false);
  const [cursor, setCursor] = useState<Position>();
  const spectating = useGameStore(isSpectating);
  const playable = !review && !spectating && gameState?.gamePhase === GamePhase.PLAYING && (!playerColor || gameState.currentPlayer === playerColor);
  const scale = width / BOARD_WIDTH;
  const board = gameState?.board;
  // Keep DOM order independent of rank and file so a move never reparents an animating stone.
  const pieces = useMemo(() => board?.getAllPieces().sort((a, b) => a.id.localeCompare(b.id)) ?? [], [board]);
  const active = selectedPiece ?? pieces.find(p => p.id === gameState?.turnState?.requiredPieceId);
  const targets = new Set<string>();
  const emptySquares: Position[] = [];
  for (const pos of validMoves) {
    const target = board?.getPiece(pos);
    if (target) targets.add(target.id);
    else emptySquares.push(pos);
  }

  useEffect(() => {
    void document.fonts.load('36px Brush').then(() => setLoaded(true), () => setLoaded(true));
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);

  function choose(position: Position) {
    if (!playable) return;
    if (picker) return pickSquare(position);
    if (selectedPiece && validMoves.some(p => p.x === position.x && p.y === position.y)) {
      movePiece(selectedPiece.position, position);
    } else {
      const piece = gameState.board.getPiece(position);
      if (gameState.mode === 'classic' && selectedPiece && piece?.color !== gameState.currentPlayer) {
        const invalid = validator.validateMove({
          from: selectedPiece.position, to: position, piece: selectedPiece, timestamp: 0,
        }, gameState);
        if (invalid.kingUnsafe && invalid.reason) {
          toast.error(invalid.reason, { id: 'unsafe-king', duration: 1500 });
          return;
        }
      }
      if (piece && piece.color !== gameState.currentPlayer) return;
      selectPiece(piece?.id === selectedPiece?.id ? null : piece);
    }
  }

  function navigate(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (cursor && !event.repeat) choose(getDisplayPos(cursor.x, cursor.y, flipBoard));
      return;
    }
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();
    const x = (cursor?.x ?? 4) + direction[0];
    const y = (cursor?.y ?? 6) + direction[1];
    if (isValidGridPosition(x, y)) setCursor({ x, y });
  }

  function handleStageClick(event: KonvaEventObject<Event>) {
    const stage = event.target.getStage();
    if (!stage || event.target !== stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const { x, y } = pixelToGrid(pointer.x / scale, pointer.y / scale);
    choose(getDisplayPos(x, y, flipBoard));
  }

  const decision = gameState?.decisions?.[0];
  const focused = cursor && board?.getPiece(getDisplayPos(cursor.x, cursor.y, flipBoard));
  return (
    <div ref={container} className="chess-board w-full" data-testid="chess-board"
      tabIndex={playable ? 0 : -1} role="group" aria-label={review ? '复盘棋盘' : spectating ? '观战棋盘' : '棋盘，方向键移动，回车选子或落子，Esc 取消'}
      aria-disabled={!playable} onKeyDown={review || spectating ? undefined : navigate} onPointerDown={() => setCursor(undefined)}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) setCursor({ x: 4, y: 6 });
      }} onBlur={() => setCursor(undefined)}>
      <span className="sr-only" role="status">{cursor && <>
        第{cursor.y + 1}行第{cursor.x + 1}列，
        {focused ? (focused.color === PlayerColor.RED ? '红' : '黑') + pieceText(focused.type, focused.color) : '空位'}
        {focused && gameState?.players.some(p => p.chengyePieceId === focused.id) && '，成也'}
        {focused && gameState?.restingPieceIds?.includes(focused.id) && '，花魂新子，本回合不能行动'}
      </>}</span>
      {loaded && gameState && <>
        <Stage width={width} height={BOARD_HEIGHT * scale} scaleX={scale} scaleY={scale}
          onPointerClick={handleStageClick}>
          <BackgroundLayer />
          <HighlightLayer last={picker ? undefined : gameState.moveHistory.at(-1)} cursor={cursor}
            flowers={gameState.flowers} flowerTarget={decision?.kind === 'bloom' ? decision.flower.position : undefined}
            selectedPosition={active?.position} emptySquares={emptySquares} flipBoard={flipBoard} />
        </Stage>
        <PieceLayer key={gameState.roundId} game={gameState} pieces={pieces} targets={targets}
          selectedPieceId={active?.id} flipBoard={flipBoard} />
        {!review && <SkillEffects game={gameState} flip={flipBoard} />}
        {!review && <CheckEffect game={gameState} flip={flipBoard} />}
      </>}
    </div>
  );
}
