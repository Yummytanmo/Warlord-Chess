import { ArrowLeftRight, Flag, Scale, History, RotateCcw, Trophy, Undo2, Users } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Portrait } from './Portrait';
import { ConfirmAction } from './RequestDialog';
import { pieceText } from './board/constants';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PieceType, PlayerColor } from '@/types/game';
import { StoneFace } from './board/StoneFace';
import { levels, type Difficulty } from '@/lib/ai/settings';
import { currentStage, heroStages, nextStage } from '@/lib/ai/campaign';
import { getHeroById } from '@/lib/heroes';
import { usePlayer, syncPlayer } from '@/store/playerStore';
import { StoryResult } from '@/app/Story';
import { ReviewButton } from '@/app/Library';
import { formatMove } from './board/notation';
import { PlayerPanel } from '@/app/PlayerPanel';

const phases = {
  [GamePhase.HERO_SELECTION]: '武将选择中',
  [GamePhase.PLAYING]: '游戏进行中',
  [GamePhase.GAME_OVER]: '游戏结束',
};

export function GameStatus({ className = '', spectating = false }: { className?: string; spectating?: boolean }) {
  const { gameState, playerColor, ai, chapter, replay, campaignUndosLeft, canUndoMove, request, surrender } = useGameStore(useShallow(
    ({ gameState, playerColor, ai, chapter, replay, campaignUndosLeft, canUndoMove, request, surrender }) =>
      ({ gameState, playerColor, ai, chapter, replay, campaignUndosLeft, canUndoMove, request, surrender })
  ));
  if (!gameState) return null;
  const { currentPlayer, players, gamePhase, moveHistory, winner } = gameState;
  const classic = gameState.mode === 'classic';
  const stage = ai && currentStage(ai);
  const tiers = Object.keys(levels) as Difficulty[];
  const harder = ai && tiers[tiers.indexOf(ai.difficulty) + 1];
  const playing = gamePhase === GamePhase.PLAYING;
  const guardReset = playing && (!playerColor || !!ai) && !!(gameState.canUndo || moveHistory.length);
  const loser = (playerColor || currentPlayer) === PlayerColor.RED ? '红方' : '黑方';

  return (
    <aside className={'paper status ' + className}>
      <header>
        <h3>{chapter ? (chapter.puzzle ? '残局 ' + chapter.puzzle.number : '技能演练') : ai ? (stage ? '闯关 · ' : 'AI 对战 · ') + levels[ai.difficulty].name : '游戏状态'}</h3>
        <span>{phases[gamePhase]}</span>
      </header>
      {gamePhase === GamePhase.GAME_OVER && (chapter ? <StoryResult chapter={chapter} /> : stage ?
        <CampaignResult won={winner === playerColor} draw={!winner} steps={moveHistory.length} /> :
        <div className="outcome" role="status">
          <Trophy size={20} /><strong>游戏结束！</strong>
          <span>{winner ? (winner === PlayerColor.RED ? '红方获胜' : '黑方获胜') : '平局'}</span>
        </div>
      )}
      {!!replay?.actions.length && <ReviewButton key={replay.id} record={replay} />}
      <div className="seats">
        {players.map(({ color, hero }) => (
          <div key={color} className={'seat ' + color + (playing && currentPlayer === color ? ' moving' : '')}>
            {classic ? <div className="side-stone" aria-hidden><StoneFace type={PieceType.KING} side={color} /></div> : <Portrait hero={hero} />}
            <div>
              <strong>{color === PlayerColor.RED ? '红方' : '黑方'}{!classic && ' - ' + (hero.name || '未选择')}</strong>
              <p>{playerColor && (playerColor === color ? '我方 · ' : ai ? '擂主 · ' : '对手 · ')}
                {playing ? currentPlayer === color ? (gameState.decisions?.length ? '选择技能目标' : '当前回合') : '等待中'
                  : winner ? winner === color ? '胜' : '负' : '和'}</p>
            </div>
          </div>
        ))}
      </div>
      {(playing || canUndoMove()) && !spectating && (
        <div className="match-tools" role="group" aria-label="对局操作">
          <button disabled={!canUndoMove()} onClick={() => request('undo')}>
            <Undo2 />悔棋{stage && '（剩' + campaignUndosLeft + '次）'}
          </button>
          {playing && !ai && <ConfirmAction title="提和" detail="双方同意后，本局将以平局结束。" required={!playerColor} onConfirm={() => request('draw')}>
            <Scale />提和
          </ConfirmAction>}
          {playing && <ConfirmAction title="认输" detail={loser + '认输后，对方立即获胜，本局不能再悔棋。'} onConfirm={surrender}>
            <Flag />认输
          </ConfirmAction>}
        </div>
      )}
      <section className="move-log">
        <h4><History size={16} />移动历史 <span>({moveHistory.length} 步)</span></h4>
        <div className="history">
          {!moveHistory.length && <p>暂无移动记录</p>}
          {moveHistory.slice().reverse().map((move, index) => (
            <p key={moveHistory.length - index}>
              <span>{moveHistory.length - index}</span>
              <b className={move.piece.color}>{move.piece.color === PlayerColor.RED ? '红' : '黑'}</b>
              {formatMove(move)}
              {move.capturedPiece && <em>吃{pieceText(move.capturedPiece.type, move.capturedPiece.color)}</em>}
            </p>
          ))}
        </div>
      </section>
      {!spectating && <div className={'match-tools reset-tools' + (ai && !playing && !stage && !chapter ? ' ai-rematch' : '')}>
        <ConfirmAction title="重开" detail={chapter ? '恢复本关初始布阵，保留通关记录。' : classic ? '清空本局棋谱，由红方先行。' : '清空本局棋谱，保留双方武将，由红方先行。'} required={guardReset} onConfirm={() => request('restart')}>
          <RotateCcw />{(stage || chapter) && !playing ? '再战本关' : ai && !playing ? '再来一局' : '重开'}
        </ConfirmAction>
        {ai && !stage && !chapter && !playing && harder && <button onClick={() => useGameStore.getState().startAiGame({ ...ai, difficulty: harder })}>
          <Trophy />挑战{levels[harder].name}
        </button>}
        {ai && !stage && !chapter && !playing && <button onClick={() => request('swap')}><ArrowLeftRight />交换先后手</button>}
        {!classic && <ConfirmAction title={chapter ? '返回战役' : stage ? '返回关卡' : ai ? '重选擂主' : '重选武将'}
          detail={chapter ? '返回战役路线，本局进度将丢失。' : stage ? '结束当前对局，已通关的记录会保留。' : ai ? '结束当前对局，重新选择擂主、难度和己方武将。' : '结束当前对局，双方重新选择武将。'}
          required={guardReset} onConfirm={() => request('reselect')}>
          <Users />{chapter ? '返回战役' : stage ? '返回关卡' : ai ? '重选擂主' : '重选武将'}
        </ConfirmAction>}
      </div>}
    </aside>
  );
}

function CampaignResult({ won, draw, steps }: { won: boolean; draw: boolean; steps: number }) {
  const ai = useGameStore(s => s.ai)!;
  const { progress, pending, syncing, persistent } = usePlayer();
  const stage = currentStage(ai)!;
  const cleared = heroStages(ai.heroId).filter(s => progress[s.key]).length;
  const next = nextStage(ai.heroId, progress, stage);
  const waiting = pending.some(v => v.stage === stage.key);
  return <section className="campaign-result">
    <h3 className="brush">{won ? next ? '闯关成功' : '全关制霸' : draw ? '和棋' : '挑战未果'}</h3>
    <p>{getHeroById(ai.heroId)!.name} · 已过 {cleared} 关{won && ' · 本局 ' + steps + ' 步'}</p>
    {won && <small role="status">{waiting ? syncing ? '正在同步…' : persistent ? '已存本机，待同步' : '尚未同步，请在离开前重试' : '最佳 ' + progress[stage.key] + ' 步 · 已同步'}</small>}
    {won && waiting && !syncing && <button className="sync-retry" onClick={() => void syncPlayer()}>重试同步</button>}
    {won && next && <button className="primary" onClick={() => useGameStore.getState().startAiGame({
      ...ai, boss: next.boss, difficulty: next.difficulty,
    })}>下一关 · {getHeroById(next.boss)!.name} · {levels[next.difficulty].name}</button>}
    <PlayerPanel bindOnly result={won && !waiting} />
  </section>;
}
