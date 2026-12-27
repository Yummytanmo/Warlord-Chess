import { useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { isSpectating, useGameStore } from '@/store/gameStore';
import { useArchive } from '@/store/archive';
import { changeScene } from '@/app/sceneChange';
import { usePlayer } from '@/store/playerStore';
import type { RoomView } from '@/types/multiplayer';
import { isHanxinMirrorOpening } from '@/lib/heroes';
import { marksPerWave } from '@/lib/pieceEffects';
import { optionalChoice } from '@/lib/skillTargets';
import { levels } from '@/lib/ai/settings';
import { PieceSetup } from '@/lib/pieceSetup';
import { GamePhase, PieceType, PlayerColor, type Piece } from '@/types/game';
import { StoryMission } from '@/app/Story';
import { AiTurn } from './AiTurn';
import { DualHeroInfoPanel } from './DualHeroInfoPanel';
import { GameStatus } from './GameStatus';
import { ConfirmAction } from './RequestDialog';
import { SkillPanel } from './SkillPanel';
import { SoundSettings } from './SoundSettings';
import { Guide } from './HeroSelection';
import { Board } from './board/Board';
import { BoardGate } from './board/BoardGate';
import { pieceText } from './board/constants';
import './battle.css';

const turnHints: Record<string, string> = {
  zhangliang_yunchou: '运筹 · 可再移动一枚非车棋子，不能吃子',
  zhangliang_juesheng: '决胜 · 额外行动一次将帅',
  xiangyu_beishui: '背水 · 此兵可再行动一步，可吃子',
  xiaohe_chengye: '成也 · 可再走一步，不能吃子',
  xiaohe_baiye: '败也 · 将帅须再行动一次，可吃子',
};

function fallenLabel(piece: Piece) {
  const name = pieceText(piece.type, piece.color);
  const home = PieceSetup.getInitialPosition(piece.id) ?? piece.origin;
  if (!home) return name;
  const file = piece.color === PlayerColor.RED ? 9 - home.x : home.x + 1;
  return (piece.color === PlayerColor.RED ? '红' : '黑') + name + ' · ' + file + '路';
}

function ArmyMarkers() {
  const markers = useGameStore(state => state.gameState?.markers);
  if (!markers) return null;
  return (
    <div className="army-markers" role="status" aria-label="双方兵符" aria-atomic="true"
      data-wing={markers.red != null ? 'red' : 'black'}>
      {[PlayerColor.RED, PlayerColor.BLACK].map(color => {
        const count = markers[color];
        if (count == null) return null;
        const side = color === PlayerColor.RED ? '红方' : '黑方';
        return <div key={color} className={color} title="满五符清空两条卒林线，再布五兵">
          <strong>{side}韩信</strong>
          <span>兵符 × {count}</span>
          <span aria-hidden="true" className="tally">
            {Array.from({ length: marksPerWave }, (_, i) => <i key={i} className={i < count ? 'filled' : ''} />)}
          </span>
        </div>;
      })}
    </div>
  );
}

function ActionHint() {
  const spectating = useGameStore(isSpectating);
  const { gameState, playerColor, ai, picker, selectedPiece, validMoves, useSkill, cancelSkill, play } = useGameStore(useShallow(
    ({ gameState, playerColor, ai, picker, selectedPiece, validMoves, useSkill, cancelSkill, play }) =>
      ({ gameState, playerColor, ai, picker, selectedPiece, validMoves, useSkill, cancelSkill, play })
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
  const canAct = !spectating && (!playerColor || currentPlayer === playerColor);
  const red = currentPlayer === PlayerColor.RED;
  const side = red ? '红方' : '黑方';
  const turn = gameState.decisions?.length ? side + '结算技能'
    : playerColor ? (canAct ? '您的回合 · ' : '对手回合 · ') + side : side + '行棋';
  const result = winner ? (winner === PlayerColor.RED ? '红方胜' : '黑方胜') : '和棋';
  const choice = gameState.decisions?.[0];
  const end = turnState?.phase === 'end';
  const finished = gamePhase === GamePhase.GAME_OVER;
  const extraHint = turnState?.sourceSkillId === 'xiangyu_beishui' && turnState.noCapture
    ? '背水 · 旧局追加步不能吃子' : turnHints[turnState?.sourceSkillId ?? ''];
  const actionNotice = gameState.restingPieceIds?.length ? '标「休」的新子本回合不能行动' : notice;
  let hint = choice ? '等待对手结算技能' : end ? (canAct ? '可发动技能或结束回合' : '等待对手结束回合') : extraHint || actionNotice ||
    (!canAct ? '等待对手落子' : inCheck ? (gameState.mode === 'classic' ? '必须应将' : '可应将，也可走其他子') : '点选己方棋子');
  if (spectating) hint = choice ? '正在选择技能目标' : end ? '回合结算中'
    : extraHint || actionNotice || '已走 ' + gameState.moveHistory.length + ' 步';
  if (selectedPiece && !picker && !turnState?.requiredPieceId) {
    const captures = validMoves.filter(pos => gameState.board.getPiece(pos)).length;
    const destinations = !validMoves.length ? '暂无可走位置' : !captures ? '在圆点处落子'
      : captures === validMoves.length ? '可吃圈内的棋子' : '圆点可走，圆圈可吃';
    hint = gameState.restingPieceIds?.includes(selectedPiece.id) ? '花魂 · 此子下回合可行动'
      : pieceText(selectedPiece.type, selectedPiece.color) + ' · ' + destinations;
  }
  if (isHanxinMirrorOpening(gameState)) {
    if (!selectedPiece) hint = '双韩信 · 各留一枚中兵';
    else if (selectedPiece.type === PieceType.KING) hint = '红方首手不能吃将';
  }
  return (
    <div className="action-hint" role="status">
      {!finished && inCheck && <strong className="check-stamp check-alert">{currentPlayer === PlayerColor.RED ? "红方" : "黑方"}被将军</strong>}
      {finished ? <b className="result-stamp">
        {gameState.timedOut && (gameState.timedOut === PlayerColor.RED ? '红方超时 · ' : '黑方超时 · ')}
        {(winner || gameState.mode === 'classic') && gameState.endReason && gameState.endReason + ' · '}{result}
      </b> : ai && !canAct ? <AiTurn key={gameState.roundId} state={gameState} ai={ai} />
      : canAct && choice?.kind === 'bloom' ? <>
        <b className="target-hint">{side} · 花魂</b>
        <button onClick={() => play({ type: 'skill', skillId: 'yuji_huahun', target: { option: 'pawn' } })}>换成兵</button>
        {choice.flower.type !== 'pawn' && <button onClick={() => play({ type: 'skill', skillId: 'yuji_huahun', target: { option: 'original' } })}>
          换成{pieceText(choice.flower.type, currentPlayer)}
        </button>}
        <button onClick={() => play({ type: 'skip' })}>跳过</button>
      </> : picker ? <>
        <b className="target-hint">{choice && side + ' · '}{picker.hint}</b>
        {picker.options.filter(p => !p.isAlive).map(p => (
          <button key={p.id} onClick={() => useSkill(picker.id, [...picker.chosen, p.id])}>
            {fallenLabel(p)}
          </button>
        ))}
        {picker.chosen.length > 0 &&
          <button onClick={() => useSkill(picker.id, picker.chosen.slice(0, -1))}>上一步</button>}
        {choice && optionalChoice(choice) && <button onClick={() => play({ type: 'skip' })}>跳过</button>}
        {!choice && <button onClick={cancelSkill}>取消选择</button>}
      </> : <>
        <b key={currentPlayer} className={'turn ' + currentPlayer}>{turn}</b>
        <span className={'skill-notice' + (selectedPiece ? ' selecting' : '')} key={hint}>{hint}</span>
        {canAct && end && !choice && <button onClick={() => play({ type: 'skip' })}>结束回合</button>}
        {canAct && !choice && turnState?.phase === 'extra_move' && <button onClick={() => play({ type: 'skip' })}>跳过</button>}
      </>}
    </div>
  );
}

function ClassicSummary() {
  const game = useGameStore(s => s.gameState)!;
  return <aside className="tactics classic-summary">
    <h3>吃子记录</h3>
    {game.players.map(({ color }) => {
      const captures = game.moveHistory.filter(m => m.piece.color === color && m.capturedPiece);
      return <div key={color} data-wing={color}>
        <b className={color}>{color === PlayerColor.RED ? '红方' : '黑方'} · {captures.length} 子</b>
        <p>{captures.map(m => pieceText(m.capturedPiece!.type, m.capturedPiece!.color)).join(' ') || '暂无吃子'}</p>
      </div>;
    })}
  </aside>;
}

export function Match({ flipView = false, seats }: { flipView?: boolean; seats?: RoomView['players'] }) {
  const persistent = useArchive(s => s.persistent);
  const localSkin = usePlayer(s => s.emailBound ? s.pieceSkin : undefined);
  const skin = (side: PlayerColor) => seats ? seats.find(p => p.color === side)?.pieceSkin : localSkin;
  const spectating = useGameStore(isSpectating);
  const players = useGameStore(state => state.gameState?.players);
  const playerColor = useGameStore(state => state.playerColor);
  const ai = useGameStore(state => state.ai);
  const chapter = useGameStore(state => state.chapter);
  const current = useGameStore(state => state.gameState?.currentPlayer);
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const classic = useGameStore(state => state.gameState?.mode === 'classic');
  if (!phase || !current) return null;
  const finished = phase === GamePhase.GAME_OVER;
  return (
    <div className="battle scene-backdrop">
      {!spectating && (!playerColor || ai) && <header className="game-head">
        <ConfirmAction title="返回首页" detail={persistent ? "本局已自动保存，可从首页或「历史对局」继续。" : "本局仅在当前页面保留，关闭页面后可能丢失。"} required={!finished}
          onConfirm={() => changeScene(() => useGameStore.getState().initializeGame())}>
          <ChevronLeft size={18} />返回首页
        </ConfirmAction>
        <h1 className={chapter ? 'chapter-title' : 'brush'}>{chapter ? chapter.title : ai ? (ai.campaign ? '闯关 · ' : 'AI · ') + levels[ai.difficulty].name : classic ? '经典象棋' : '楚汉棋战'}</h1>
        <div className="sound-nav"><Guide classic={classic} /><SoundSettings /></div>
      </header>}
      <BoardGate>
        <section className={'match' + (finished ? ' finished' : '')}
          data-red-skin={skin(PlayerColor.RED)} data-black-skin={skin(PlayerColor.BLACK)}>
          <GameStatus spectating={spectating} />
          <div className="play-area">
            {chapter && !finished && <StoryMission key={chapter.id} chapter={chapter} />}
            <ActionHint />
            <div className="board-frame">
              <Board flipBoard={spectating ? flipView : playerColor === PlayerColor.BLACK} />
            </div>
          </div>
          {classic ? <ClassicSummary /> : <aside className="tactics">
            {spectating ? players?.map(p => <SkillPanel key={p.color} playerId={p.id} viewOnly />) :
              <DualHeroInfoPanel myColor={playerColor ?? current} isMyTurn={(!playerColor || playerColor === current) && !finished} />}
            <ArmyMarkers />
          </aside>}
        </section>
      </BoardGate>
    </div>
  );
}
