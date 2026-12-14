import { lazy, Suspense, useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/store/gameStore';
import { PieceSetup } from '@/lib/pieceSetup';
import { GamePhase, PlayerColor, type Piece } from '@/types/game';
import { DualHeroInfoPanel } from './DualHeroInfoPanel';
import { GameStatus } from './GameStatus';
import { ConfirmAction } from './RequestDialog';
import { SkillPanel } from './SkillPanel';
import { SoundSettings } from './SoundSettings';
import { Guide } from './HeroSelection';
import { pieceText } from './board/constants';

const Board = lazy(() => import('./board/KonvaBoard'));

const turnHints: Record<string, string> = {
  zhangliang_yunchou: '运筹 · 可再走一子，车与将帅除外',
  zhangliang_juesheng: '决胜 · 请移动将帅',
  xiaohe_chengye: '成也 · 可再走一步，不能吃子',
  xiaohe_baiye: '败也 · 请再走一步将帅',
};

function fallenLabel(piece: Piece) {
  const name = pieceText(piece.type, piece.color);
  const home = PieceSetup.getInitialPosition(piece.id);
  if (!home) return name;
  const file = piece.color === PlayerColor.RED ? 9 - home.x : home.x + 1;
  return name + ' · ' + file + '路';
}

function ActionHint() {
  const { gameState, playerColor, picker, selectedPiece, validMoves, useSkill, cancelSkill, play } = useGameStore(useShallow(
    ({ gameState, playerColor, picker, selectedPiece, validMoves, useSkill, cancelSkill, play }) =>
      ({ gameState, playerColor, picker, selectedPiece, validMoves, useSkill, cancelSkill, play })
  ));
  useEffect(() => {
    if (!picker && !selectedPiece) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role="dialog"]')) cancelSkill();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picker, selectedPiece, cancelSkill]);
  if (!gameState) return null;
  const { currentPlayer, turnState, notice, inCheck, gamePhase, winner } = gameState;
  const canAct = !playerColor || currentPlayer === playerColor;
  const red = currentPlayer === PlayerColor.RED;
  const side = red ? '红方' : '黑方';
  const turn = playerColor ? (canAct ? '您的回合 · ' : '对手回合 · ') + side : side + '行棋';
  const result = winner ? (winner === PlayerColor.RED ? '红方胜' : '黑方胜') : '和棋';
  const finished = gamePhase === GamePhase.GAME_OVER;
  let hint = turnHints[turnState?.sourceSkillId ?? ''] || notice ||
    (!canAct ? '等待对手落子' : inCheck ? '请先解将' : '点选己方棋子');
  if (selectedPiece && !picker && !turnState?.requiredPieceId) {
    const captures = validMoves.filter(pos => gameState.board.getPiece(pos)).length;
    const destinations = !validMoves.length ? '暂无可走位置' : !captures ? '点绿点落子'
      : captures === validMoves.length ? '点绿圈吃子' : '绿点走，绿圈吃';
    hint = pieceText(selectedPiece.type, selectedPiece.color) + ' · ' + destinations;
  }
  return (
    <div className="action-hint" role="status">
      {finished ? <b className="result-stamp">
        {gameState.timedOut && (gameState.timedOut === PlayerColor.RED ? '红方超时 · ' : '黑方超时 · ')}{result}
      </b> : picker ? <>
        <b className="target-hint">{picker.hint}</b>
        {picker.options.filter(p => !p.isAlive).map(p => (
          <button key={p.id} onClick={() => useSkill(picker.id, [...picker.chosen, p.id])}>
            {fallenLabel(p)}
          </button>
        ))}
        {picker.chosen.length > 0 &&
          <button onClick={() => useSkill(picker.id, picker.chosen.slice(0, -1))}>上一步</button>}
        <button onClick={cancelSkill}>取消选择</button>
      </> : <>
        <b key={currentPlayer} className={'turn ' + currentPlayer}>{turn}</b>
        {inCheck && <strong className="check-stamp">将军</strong>}
        <span className={'skill-notice' + (selectedPiece ? ' selecting' : '')} key={hint}>{hint}</span>
        {canAct && turnState?.phase === 'extra_move' && <button onClick={() => play({ type: 'skip' })}>跳过</button>}
      </>}
    </div>
  );
}

export function Match() {
  const playerColor = useGameStore(state => state.playerColor);
  const isMyTurn = useGameStore(state => state.gameState?.currentPlayer === state.playerColor);
  const phase = useGameStore(state => state.gameState?.gamePhase);
  if (!phase) return null;
  const finished = phase === GamePhase.GAME_OVER;
  return (
    <div className="battle">
      {!playerColor && <header className="game-head">
        <ConfirmAction title="返回首页" detail="离开后，本局进度将丢失。" required={!finished}
          onConfirm={() => useGameStore.getState().initializeGame()}>
          <ChevronLeft size={18} />返回首页
        </ConfirmAction>
        <h1 className="brush">楚汉棋战</h1>
        <div className="sound-nav"><Guide /><SoundSettings /></div>
      </header>}
      <section className={'match' + (finished ? ' finished' : '')}>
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
