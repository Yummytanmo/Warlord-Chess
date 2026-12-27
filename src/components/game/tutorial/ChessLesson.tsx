import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Swords } from 'lucide-react';
import { classicMoves, files, moves, opening, point, practiceMatch } from './opening';
import { StoneFace } from '../board/StoneFace';
import { FlowerMark } from '../board/HighlightLayer';
import { COLORS, pieceText } from '../board/constants';
import { changeScene } from '@/app/sceneChange';
import { Portrait } from '../Portrait';
import { getHeroById } from '@/lib/heroes';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PieceType, PlayerColor, type GameState } from '@/types/game';

type Diagram = Record<string, string>;
const pieceByName = new Map(Object.values(PieceType).flatMap(type =>
  Object.values(PlayerColor).map(side => [
    (side === PlayerColor.RED ? '红' : '黑') + pieceText(type, side), { type, side },
  ] as const)));
const place = (square: string) => {
  const { x, y } = point(square);
  return { left: (x + 1) / 9.65 * 100 + '%', top: (y + 1) / 10.65 * 100 + '%' };
};

// Red's view throughout, including when reading from a black seat.
function Board({ pieces, highlights, label, target, advance, checked }: {
  pieces: Diagram; highlights: string[]; label: string; target?: string; advance?: () => void; checked?: PlayerColor;
}) {
  const landing = target && point(target);
  const start = target && point(highlights[0]);
  return <div className="lesson-board">
    <svg viewBox="-1 -1 9.65 10.65" role="img" aria-label={label}>
      <g fill="none" stroke="#936039" strokeWidth=".032">
        <path d="M0 0H8V9H0ZM3 0L5 2M5 0L3 2M3 7L5 9M5 7L3 9" />
        {Array.from({ length: 8 }, (_, k) => <path key={k} d={`M0 ${k+1}h8`} />)}
        {Array.from({ length: 7 }, (_, k) => <path key={k} d={`M${k+1} 0v4m0 1v4`} />)}
      </g>
      <g fill="#775535" fontSize=".38" textAnchor="middle">
        {Array.from(files, (file, i) => <text key={file} x={i} y={-.58}>{file}</text>)}
        {Array.from({ length: 10 }, (_, i) => <text key={i} x={-.72} y={i + .14}>{i}</text>)}
        <text x="2" y="4.66" fontSize=".47">楚 河</text><text x="6" y="4.66" fontSize=".47">汉 界</text>
      </g>
      {start && landing && <line x1={start.x} y1={start.y} x2={landing.x} y2={landing.y}
        stroke={COLORS.validMove} strokeWidth=".067" strokeDasharray=".12 .09" />}
      {highlights.map(key => {
        const { x, y } = point(key);
        return <circle key={key} cx={x} cy={y} r=".47" stroke={target ? COLORS.selection : COLORS.validMove}
          strokeWidth=".075" fill={target ? '#ffce63' : '#bfd5ff'} />;
      })}
    </svg>
    {Object.entries(pieces).map(([key, name]) => {
      const piece = pieceByName.get(name.slice(0, 2));
      return <span className="lesson-stone" key={key} style={place(key)} aria-hidden>
        {name === '花' && <svg viewBox="-30 -30 60 60"><FlowerMark color={PlayerColor.BLACK} /></svg>}
        {piece && <StoneFace {...piece} selected={highlights.includes(key)} target={key === target}
          chengye={name.endsWith('成')} resting={name.endsWith('休')}
          checked={piece.side === checked && piece.type === PieceType.KING} />}
      </span>;
    })}
    {landing && <button className="lesson-target" data-capture={!!pieces[target]}
      style={place(target)}
      aria-label={'落子到 ' + target} onClick={advance} />}
  </div>;
}

function position(state: GameState): Diagram {
  return Object.fromEntries(state.board.getAllPieces().map(p => [
    files[p.position.x] + p.position.y, (p.color === PlayerColor.RED ? '红' : '黑') + pieceText(p.type, p.color),
  ]));
}

export function Opening({ body, classic = false }: { body: string; classic?: boolean }) {
  const [frames] = useState(() => opening(classic));
  const steps = classic ? classicMoves : moves;
  const [index, step] = useState(0);
  const atHome = useGameStore(s => !s.isOnline && s.gameState?.gamePhase === GamePhase.HERO_SELECTION);
  const canChallenge = atHome && !classic;
  const challenge = useRef<HTMLButtonElement>(null);
  const practice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    challenge.current?.scrollIntoView?.({ block: 'nearest' });
  }, [index]);
  const red = getHeroById(practiceMatch.heroId)!;
  const black = getHeroById(practiceMatch.boss)!;
  const horseSkill = red.skills.find(s => s.id === 'xiangyu_bawang')!;
  const lines = [...body.matchAll(/^\d+\. \*\*(.+?)。\*\* (.+)$/gm)];
  if (!frames.length || lines.length !== steps.length) return <p>{body.replaceAll('**', '')}</p>;
  const done = index === steps.length;
  const [from, to] = steps[index] ?? [];
  const frame = frames[index];
  const pieces = position(frame);
  const captures = frame.moveHistory.flatMap(m => m.piece.color === PlayerColor.RED && m.capturedPiece ?
    [pieceText(m.capturedPiece.type, m.capturedPiece.color)] : []);
  const finalSquares = classic ? ['E1', 'E4', 'E7'] : ['D8', 'G7', 'E6'];
  const result = classic ? '黑士垫在 E1，黑将脱险' : 'D8 和 G7 的红马共同保护 E6 中兵';
  const title = done ? '练习完成' : lines[index][1];
  function goTo(next: number) {
    if (done) practice.current?.scrollIntoView?.({ block: 'start' });
    step(next);
  }
  const advance = () => goTo(done ? 0 : index + 1);
  return <div ref={practice} className="lesson-practice">
    <Board pieces={pieces} highlights={done ? finalSquares : [from]} target={to} advance={advance}
      checked={frame.inCheck ? frame.currentPlayer : undefined}
      label={(classic ? '经典象棋' : '项羽对刘邦') + ' · ' + (done ? result : from + ' 到 ' + to)} />
    <div>
      {classic ? <div className="lesson-captures">
        <span>红方 · {captures.length} 子 {captures.join(' ')}</span>
        <span>{frame.currentPlayer === PlayerColor.RED ? '红方' : '黑方'}{frame.inCheck ? '被将军' : '行棋'}</span>
      </div> : <div className="lesson-rivals">
        <Portrait hero={red} /><span>红方项羽</span><Swords size={16} aria-label="对" /><span>黑方刘邦</span><Portrait hero={black} />
      </div>}
      <div aria-live="polite">
        <h4>
          <small>{Math.min(index + 1, steps.length)} / {steps.length}</small>{title}
          {!done && <span>{from} → {to}</span>}
        </h4>
        <p>{!done ? lines[index][2] : classic
          ? '「红方 · 1 子 卒」表示红方吃了一枚黑卒。黑方已解将，轮到红方。'
          : <>刚才黑炮若吃中兵，两匹红马都能吃回。现在轮到红方。项羽有「{horseSkill.name}」，{horseSkill.description}</>}</p>
      </div>
      <div className="lesson-controls">
        <button disabled={!index} onClick={() => goTo(index - 1)}><ChevronLeft size={16} />上一步</button>
        <button className={done && canChallenge ? undefined : 'primary'} onClick={advance}>
          {done ? <>再练一次<RotateCcw size={15} /></> : <>走这一步<ChevronRight size={16} /></>}
        </button>
      </div>
      {done && canChallenge ? <>
        <p className="lesson-caption">新开一局，你执红先行。</p>
        <button ref={challenge} className="primary lesson-challenge"
          onClick={() => changeScene(() => useGameStore.getState().startAiGame(practiceMatch))}>
          <Swords size={17} />用项羽挑战新手刘邦
        </button>
      </> : <p className="lesson-caption">{done ? '练习不会改变你的对局或战绩。'
        : '红方在下，已选好起点。点' + (pieces[to] ? '蓝圈吃子。' : '蓝点落子。')}</p>}
    </div>
  </div>;
}

// Each frame changes only the relevant squares. A trailing 成 or 休 marks the piece.
const examples: Record<string, Diagram[]> = {
  rules: [
    { E9: '红帅', A9: '红车', D0: '黑将', D9: '黑车' },
    { A9: '', D9: '红车' }, { D0: '黑将', D9: '红车' },
  ],
  xiangyu: [
    { D9: '红帅', E0: '黑将', E4: '红兵', E3: '黑卒', F3: '黑马' },
    { E4: '', E3: '红兵' }, { E3: '', F3: '红兵' },
  ],
  liubang: [
    { C8: '红帅', C6: '红兵', E0: '黑将', D0: '黑士', C0: '黑象' },
    { E0: '', D0: '', C0: '黑将' }, { C6: '红兵' },
  ],
  hanxin: [
    { E9: '红帅', E0: '黑将', E6: '红兵', A5: '红兵', A9: '红车', B9: '红马' },
    { B9: '', C7: '红马' }, { A5: '红车', A9: '红兵' },
  ],
  xiaohe: [
    { E9: '红帅', D0: '黑将', B7: '红炮成', B9: '红马', B0: '黑马', B2: '黑炮' },
    { B7: '', B0: '红炮成' }, { B0: '', B1: '红炮成' },
  ],
  zhangliang: [
    { E0: '黑将', E6: '红兵', E8: '红帅', E9: '红炮' },
    { E8: '', D8: '红帅' }, { E9: '', E0: '红炮' },
  ],
  fankuai: [
    { E0: '黑将', E3: '黑卒', E7: '红炮', D9: '红帅' },
    { E7: '', B7: '红炮' }, { D5: '红马' },
  ],
  yuji: [
    { E0: '黑将', D9: '红帅', E3: '黑卒', C2: '红车', B0: '花' },
    { B0: '黑马休' }, { A2: '黑马休' },
  ],
};

export function Example({ id, body }: { id: string; body: string }) {
  const [index, select] = useState(0);
  const frames = examples[id];
  const pieces: Diagram = Object.assign({}, ...frames.slice(0, index + 1));
  for (const key in pieces) if (!pieces[key]) delete pieces[key];
  const lines = body.trim().split(/\n+/).map(line => line.replace(/^\d+\. /, ''));
  return <div className="lesson-case">
    <Board label={'棋例第 ' + (index + 1) + ' 步'} pieces={pieces}
      highlights={index ? Object.keys(frames[index]).filter(key => pieces[key]) : []} />
    <div>
      <p className="lesson-caption">红方在下，只展示相关棋子。点步骤看变化。</p>
      {lines.map((line, i) => <button key={line} aria-pressed={index === i} onClick={() => select(i)}>
        <b>{i + 1}</b>{line}
      </button>)}
    </div>
  </div>;
}
