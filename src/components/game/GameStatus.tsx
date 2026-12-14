import { History, Trophy } from 'lucide-react';
import { Portrait } from './Portrait';
import { Button } from '@/components/ui/button';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor, type Move, type Position } from '@/types/game';

const phases = {
  [GamePhase.HERO_SELECTION]: '武将选择中',
  [GamePhase.PLAYING]: '游戏进行中',
  [GamePhase.GAME_OVER]: '游戏结束',
};

function formatMove(move: Move, index: number) {
  const square = (p: Position) => String.fromCharCode(97 + p.x) + (9 - p.y);
  const prefix = move.piece.color === PlayerColor.RED ? '红' : '黑';
  return `${index + 1} · ${prefix} ${square(move.from)}${move.capturedPiece ? 'x' : '-'}${square(move.to)}`;
}

export function GameStatus({ className = '' }: { className?: string }) {
  const { gameState, canUndoMove, request, surrender } = useGameStore();
  if (!gameState) return null;
  const { currentPlayer, players, gamePhase, moveHistory, winner } = gameState;
  const start = Math.max(0, moveHistory.length - 6);

  return (
    <aside className={`paper status space-y-4 ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-lg font-semibold">游戏状态</h3>
        <span className="text-sm text-stone-600">{phases[gamePhase]}</span>
      </header>
      {players.map(({ color, hero }) => (
        <div key={color} className={'seat ' + color + (currentPlayer === color ? ' moving' : '')}>
          <Portrait hero={hero} />
          <div>
            <strong>{color === PlayerColor.RED ? '红方' : '黑方'} - {hero.name || '未选择'}</strong>
            {gamePhase === GamePhase.PLAYING && <p>{currentPlayer === color ? '当前回合' : '等待中'}</p>}
          </div>
        </div>
      ))}
      {gamePhase === GamePhase.GAME_OVER && (
        <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-amber-900" role="status">
          <Trophy size={18} /><strong>游戏结束！</strong>
          <span>{winner ? (winner === PlayerColor.RED ? '红方获胜' : '黑方获胜') : '平局'}</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        <History size={16} /><h4>移动历史</h4><span className="text-sm text-stone-600">({moveHistory.length} 步)</span>
      </div>
      <div className="history text-sm">
        {!moveHistory.length && <p className="text-center text-stone-600">暂无移动记录</p>}
        {moveHistory.slice(start).map((move, index) => (
          <p key={start + index} className="font-mono">{formatMove(move, start + index)}</p>
        ))}
      </div>
      {gamePhase === GamePhase.PLAYING && (
        <div className="grid grid-cols-3 gap-2">
          <Button variant="outline" size="sm" disabled={!canUndoMove()} onClick={() => request('undo')}>悔棋</Button>
          <Button variant="outline" size="sm" onClick={() => request('draw')}>提和</Button>
          <Button variant="outline" size="sm" onClick={surrender} className="text-red-700">认输</Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => request('restart')}>重开</Button>
        <Button variant="outline" size="sm" onClick={() => request('reselect')}>重选武将</Button>
      </div>
    </aside>
  );
}
