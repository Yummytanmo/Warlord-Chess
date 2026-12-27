import { CheckEffect } from './CheckEffect';
import { useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';
import toast from 'react-hot-toast';
import { ChessMoveValidator } from '@/lib/moveValidator';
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

// No live-store subscriptions, pointer handlers, audio or skill decisions in a replay.
export function ReplayBoard({ game, previous, flip }: { game: GameState; previous?: GameState; flip: boolean }) {
  const pieces = useMemo(() => game.board.getAllPieces(), [game]);
  const move = previous && previous.moveHistory.length !== game.moveHistory.length ? game.moveHistory.at(-1) : undefined;
  const changed: Position[] = [];
  if (previous && !move) {
    for (const piece of [...pieces, ...previous.board.getAllPieces()]) {
      const pos = piece.position;
      if (game.board.getPiece(pos)?.id !== previous.board.getPiece(pos)?.id &&
          !changed.some(p => p.x === pos.x && p.y === pos.y)) changed.push(pos);
    }
  }
  return <div className="board-frame">
    <div className="chess-board" role="group" aria-label="复盘棋盘" data-testid="replay-board">
      <BackgroundLayer />
      <HighlightLayer last={move} flowers={game.flowers} changed={changed} emptySquares={[]} flipBoard={flip} />
      <PieceLayer key={Number(flip)} game={game} pieces={pieces} targets={new Set()} flipBoard={flip} replay />
    </div>
  </div>;
}

export function Board({ flipBoard }: { flipBoard: boolean }) {
  const { gameState, playerColor, selectedPiece, validMoves, selectPiece, movePiece, picker, pickSquare } = useGameStore();
  const [cursor, setCursor] = useState<Position>();
  const spectating = useGameStore(isSpectating);
  const playable = !spectating && gameState?.gamePhase === GamePhase.PLAYING && (!playerColor || gameState.currentPlayer === playerColor);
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

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const { x, y } = pixelToGrid(
      (event.clientX - bounds.left) * BOARD_WIDTH / bounds.width,
      (event.clientY - bounds.top) * BOARD_HEIGHT / bounds.height,
    );
    choose(getDisplayPos(x, y, flipBoard));
  }

  const decision = gameState?.decisions?.[0];
  const focused = cursor && board?.getPiece(getDisplayPos(cursor.x, cursor.y, flipBoard));
  return (
    <div className="chess-board" data-testid="chess-board" onClick={playable ? handleClick : undefined}
      tabIndex={playable ? 0 : -1} role="group" aria-label={spectating ? '观战棋盘' : '棋盘，方向键移动，回车选子或落子，Esc 取消'}
      aria-disabled={!playable} onKeyDown={spectating ? undefined : navigate} onPointerDown={() => setCursor(undefined)}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) setCursor({ x: 4, y: 6 });
      }} onBlur={() => setCursor(undefined)}>
      <span className="sr-only" role="status">{cursor && <>
        第{cursor.y + 1}行第{cursor.x + 1}列，
        {focused ? (focused.color === PlayerColor.RED ? '红' : '黑') + pieceText(focused.type, focused.color) : '空位'}
        {focused && gameState?.players.some(p => p.chengyePieceId === focused.id) && '，成也'}
        {focused && gameState?.restingPieceIds?.includes(focused.id) && '，花魂新子，本回合不能行动'}
      </>}</span>
      {gameState && <>
        <BackgroundLayer />
        <HighlightLayer last={picker ? undefined : gameState.moveHistory.at(-1)} cursor={cursor}
          flowers={gameState.flowers} flowerTarget={decision?.kind === 'bloom' ? decision.flower.position : undefined}
          selectedPosition={active?.position} emptySquares={emptySquares} flipBoard={flipBoard} />
        <PieceLayer key={gameState.roundId} game={gameState} pieces={pieces} targets={targets}
          selectedPieceId={active?.id} flipBoard={flipBoard} />
        <SkillEffects game={gameState} flip={flipBoard} />
        <CheckEffect game={gameState} flip={flipBoard} />
      </>}
    </div>
  );
}
