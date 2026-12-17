import { memo, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { PieceType, type GameState, type Piece, type PlayerColor, type Position } from '@/types/game';
import { BOARD_HEIGHT, BOARD_WIDTH, COLORS, GRID_SIZE, getDisplayPos, gridToPixel, pieceText } from './constants';
import './pieces.css';

const travelMs = 190;
const origin = gridToPixel(0, 0);
const layerStyle = {
  left: `${(origin.x - GRID_SIZE / 2) / BOARD_WIDTH * 100}%`,
  top: `${(origin.y - GRID_SIZE / 2) / BOARD_HEIGHT * 100}%`,
  '--cell': `${GRID_SIZE / BOARD_WIDTH * 100}%`,
  '--travel': `${travelMs}ms`,
} as CSSProperties;

// One cell is exactly one transform step, even when the board resizes mid-move.
function place({ x, y }: Position) {
  return { translate: `${x * 100}% ${y * 100}%` };
}

interface StoneProps extends Position {
  type: PieceType;
  side: PlayerColor;
  selected: boolean;
  target: boolean;
  checked: boolean;
  chengye: boolean;
}

const Stone = memo(function Stone({ x, y, type, side, selected, target, checked, chengye }: StoneProps) {
  const cell = useRef<HTMLDivElement>(null);
  const previous = useRef({ x, y });

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = { x, y };
    if ((from.x === x && from.y === y) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Raise moving stones above the ones they pass. The CSS slide can retarget on a quick undo.
    const lift = cell.current!.animate([
      { transform: 'none', zIndex: 2 },
      { transform: 'translateY(-7%) scale(1.09)', offset: .35, zIndex: 2 },
      { transform: 'scale(.96)', offset: .84, zIndex: 2 },
      { transform: 'none', zIndex: 2 },
    ], { duration: travelMs, easing: 'ease-in-out' });
    return () => lift.cancel();
  }, [x, y]);

  return (
    <div ref={cell} className="stone-cell" style={place({ x, y })}>
      <span className={'stone' + (selected ? ' selected' : '') + (target ? ' target' : '') + (checked ? ' checked' : '')}
        style={{ color: COLORS[side] }}>
        {pieceText(type, side)}
        {chengye && <span className="chengye-mark">成</span>}
      </span>
    </div>
  );
});

interface Impact {
  position: Position;
  removed?: Piece;
}

function skillImpacts(before: Piece[], after: Piece[]): Impact[] {
  const previous = new Map(before.map(piece => [piece.id, piece]));
  // A skill can clear a square and move another piece onto it at the same time.
  const impacts = new Map<string, Impact>();
  const square = (pos: Position) => pos.x + ',' + pos.y;
  for (const { id, position } of after) {
    const from = previous.get(id)?.position;
    if (from?.x !== position.x || from.y !== position.y) impacts.set(square(position), { position });
    previous.delete(id);
  }
  for (const removed of previous.values()) {
    impacts.set(square(removed.position), { position: removed.position, removed });
  }
  return [...impacts.values()];
}

interface BoardProps {
  pieces: Piece[];
  game: GameState;
  flipBoard: boolean;
}

function BoardEffects({ pieces, game, flipBoard }: BoardProps) {
  const count = game.moveHistory.length;
  const previous = useRef({ count, pieces });
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const last = game.moveHistory.at(-1);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { count, pieces };
    if (before.pieces === pieces || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only a new step plays a capture. A skill can change several squares without adding a move.
    if (last && count === before.count + 1) {
      setImpacts([{ position: last.to, removed: last.capturedPiece }]);
    } else if (game.notice && count === before.count) {
      setImpacts(skillImpacts(before.pieces, pieces));
    } else {
      setImpacts([]);
    }
  }, [pieces, count, last, game.notice]);

  return impacts.map(({ position, removed }, i) => (
    <div key={`${count}-${position.x}-${position.y}`}
      className={'stone-cell impact' + (removed ? ' capture' : '') + (game.notice ? ' skill-impact' : '')}
      style={place(getDisplayPos(position.x, position.y, flipBoard))}
      onAnimationEnd={event => {
        if (i === 0 && event.animationName === 'landing-ring') setImpacts([]);
      }}>
      {removed && <span className="stone" style={{ color: COLORS[removed.color] }}>
        {pieceText(removed.type, removed.color)}
      </span>}
    </div>
  ));
}

export function PieceLayer({ pieces, selectedPieceId, targets, flipBoard, game }: BoardProps & {
  selectedPieceId?: string;
  targets: ReadonlySet<string>;
}) {
  const inCheck = game.inCheck ? game.currentPlayer : undefined;
  return (
    <div className="piece-layer" aria-hidden="true" style={layerStyle}>
      <BoardEffects pieces={pieces} game={game} flipBoard={flipBoard} />
      {pieces.map(piece => {
        const point = getDisplayPos(piece.position.x, piece.position.y, flipBoard);
        return <Stone key={piece.id} {...point} type={piece.type} side={piece.color} target={targets.has(piece.id)}
          chengye={game.players.some(p => p.chengyePieceId === piece.id)}
          checked={piece.type === PieceType.KING && piece.color === inCheck} selected={piece.id === selectedPieceId} />;
      })}
    </div>
  );
}
