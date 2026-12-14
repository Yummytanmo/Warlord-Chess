import { lazy, Suspense, useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor } from '@/types/game';
import { DualHeroInfoPanel } from './DualHeroInfoPanel';
import { GameStatus } from './GameStatus';
import { SkillPanel } from './SkillPanel';
import { Guide } from './HeroSelection';
import { pieceText } from './board/constants';

const Board = lazy(() => import('./board/KonvaBoard'));

const turnHints: Record<string, string> = {
  zhangliang_yunchou: '运筹 · 可再走一子，车与将帅除外',
  zhangliang_juesheng: '决胜 · 请移动将帅',
  xiaohe_chengye: '成也 · 可再走一步，不能吃子',
  xiaohe_baiye: '败也 · 请再走一步将帅',
};

function ActionHint() {
  const { gameState, playerColor, picker, useSkill, cancelSkill, play } = useGameStore();
  useEffect(() => {
    if (!picker) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') cancelSkill();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picker, cancelSkill]);
  if (!gameState) return null;
  const { currentPlayer, turnState, notice, inCheck, gamePhase, winner } = gameState;
  const canAct = !playerColor || currentPlayer === playerColor;
  const red = currentPlayer === PlayerColor.RED;
  const side = red ? '红方' : '黑方';
  const turn = playerColor ? (canAct ? '您的回合 · ' : '对手回合 · ') + side : side + '行棋';
  const result = winner ? (winner === PlayerColor.RED ? '红方胜' : '黑方胜') : '和棋';
  const finished = gamePhase === GamePhase.GAME_OVER;
  const hint = turnHints[turnState?.sourceSkillId ?? ''] || notice;
  return (
    <div className="action-hint" role="status">
      {finished ? <b>{result}</b> : picker ? <>
        <b>{picker.hint}</b>
        {picker.options.filter(p => !p.isAlive).map(p => (
          <button key={p.id} onClick={() => useSkill(picker.id, [...picker.chosen, p.id])}>
            {pieceText(p.type, p.color)} · {p.id.split('-').pop()}
          </button>
        ))}
        <button onClick={cancelSkill}>取消选择</button>
      </> : <>
        <b className={red ? 'red' : ''}>{turn}</b>
        {inCheck && <strong className="red">将军</strong>}
        {hint && <span>{hint}</span>}
        {canAct && turnState?.phase === 'extra_move' && <button onClick={() => play({ type: 'skip' })}>跳过</button>}
      </>}
    </div>
  );
}

export function Match() {
  const { gameState, playerColor } = useGameStore();
  if (!gameState) return null;
  const isMyTurn = gameState.currentPlayer === playerColor;
  const finished = gameState.gamePhase === GamePhase.GAME_OVER;
  return (
    <div className="battle">
      {!playerColor && <header className="game-head">
        <a href="/" onClick={e => { if (!finished && !confirm('离开后本局进度将丢失，确定返回首页吗？')) e.preventDefault(); }}>
          <ChevronLeft size={18} />返回首页
        </a>
        <h1 className="brush">楚汉棋战</h1>
        <Guide />
      </header>}
      <section className="match">
        <GameStatus />
        <div className="play-area">
          <ActionHint />
          <div className="board-frame">
            <Suspense fallback={<p>正在加载棋盘…</p>}>
              <Board flipBoard={playerColor === PlayerColor.BLACK} />
            </Suspense>
          </div>
        </div>
        <aside className="paper tactics">
          {playerColor
            ? <DualHeroInfoPanel myColor={playerColor} isMyTurn={isMyTurn && !finished} />
            : <SkillPanel viewOnly={finished} />}
        </aside>
      </section>
    </div>
  );
}
