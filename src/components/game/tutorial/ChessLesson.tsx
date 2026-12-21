import { useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { files, moves, opening, point } from './opening';
import { pieceText } from '../board/constants';
import { PlayerColor, type GameState } from '@/types/game';

type Diagram = Record<string, string>;

// Red's view throughout, including when reading from a black seat.
function Board({ pieces, highlights, label, target, advance }: {
  pieces: Diagram; highlights: string[]; label: string; target?: string; advance?: () => void;
}) {
  const landing = target && point(target);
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
      {highlights.map(key => {
        const { x, y } = point(key);
        return <circle key={key} cx={x} cy={y} r=".47" stroke={target ? '#bf7610' : '#197466'}
          strokeWidth=".075" fill={target ? '#ffce63' : '#94cdbd'} />;
      })}
      {Object.entries(pieces).map(([key, name]) => {
        const { x, y } = point(key);
        const color = name === '花' ? '#9e3563' : name.startsWith('红') ? '#ad2617' : '#1e3431';
        return <g key={key} transform={`translate(${x} ${y})`} fill={color}>
          <circle r=".401" cy=".04" fill="#916139" />
          <circle r=".401" fill={highlights.includes(key) ? '#ffe49e' : '#fff4da'} stroke={color} strokeWidth=".043" />
          <text y=".2" fontSize=".55" textAnchor="middle" fontWeight="bold">{name.at(-1)}</text>
        </g>;
      })}
    </svg>
    {landing && <button className="lesson-target" data-capture={!!pieces[target]}
      style={{ left: (landing.x + 1) / 9.65 * 100 + '%', top: (landing.y + 1) / 10.65 * 100 + '%' }}
      aria-label={'落子到 ' + target} onClick={advance} />}
  </div>;
}

function position(state: GameState): Diagram {
  return Object.fromEntries(state.board.getAllPieces().map(p => [
    files[p.position.x] + p.position.y, (p.color === PlayerColor.RED ? '红' : '黑') + pieceText(p.type, p.color),
  ]));
}

export function Opening({ body }: { body: string }) {
  const [frames] = useState(() => opening().map(position));
  const [index, step] = useState(0);
  const lines = [...body.matchAll(/^\d+\. \*\*(.+?)。\*\* (.+)$/gm)];
  if (!frames.length || lines.length !== moves.length) return <p>{body.replaceAll('**', '')}</p>;
  const done = index === moves.length;
  const [from, to] = moves[index] ?? [];
  const title = done ? '练习完成' : lines[index][1];
  const advance = () => step(done ? 0 : index + 1);
  return <div className="lesson-practice">
    <Board pieces={frames[index]} highlights={done ? ['D8', 'G7', 'E6'] : [from]} target={to} advance={advance}
      label={'项羽对刘邦 · ' + (done ? 'D8 和 G7 的红马共同保护 E6 中兵' : from + ' 到 ' + to)} />
    <div>
      <small>红方项羽 对 黑方刘邦</small>
      <div aria-live="polite">
        <h4>{done ? title : (index + 1) + ' / ' + moves.length + '　' + title}<span>{!done && from + ' → ' + to}</span></h4>
        <p>{done ? '看绿圈，两匹马都护住了中兵。吃子前，先看对方能不能吃回来。项羽的马吃子时也要看马腿。' : lines[index][2]}</p>
      </div>
      <div className="lesson-controls">
        <button disabled={!index} onClick={() => step(index - 1)}><ChevronLeft size={16} />上一步</button>
        <button onClick={advance}>{done ? <>再练一次<RotateCcw size={15} /></> : <>走这一步<ChevronRight size={16} /></>}</button>
      </div>
      <p className="lesson-caption">{done ? '练习不会改变你的对局或战绩。' : '棋子已选好，点棋盘上的绿点落子。'}</p>
    </div>
  </div>;
}

// Each frame only changes squares relevant to that line of the illustrated PDF.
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
    { E9: '红帅', D0: '黑将', B7: '红炮', B9: '红马', B0: '黑马', B2: '黑炮' },
    { B7: '', B0: '红炮' }, { B0: '', B1: '红炮' },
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
    { B0: '黑马' }, { A2: '黑马' },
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
