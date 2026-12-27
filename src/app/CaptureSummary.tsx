import { useState } from 'react';
import { BarChart2, ChevronDown } from 'lucide-react';
import { PieceType } from '@/types/game';
import { usePlayer } from '@/store/playerStore';
import type { CaptureMode } from '@/lib/ai/record';
import './captureSummary.css';

const labels = {
  [PieceType.CHARIOT]: '车', [PieceType.HORSE]: '马', [PieceType.CANNON]: '炮',
  [PieceType.PAWN]: '兵卒', [PieceType.KING]: '将帅', [PieceType.ADVISOR]: '仕士', [PieceType.ELEPHANT]: '相象',
};
const filters = { personal: '我的合计', ai: 'AI 对战', online: '联机', local: '同屏双方' };

export function CaptureSummary() {
  const [scope, setScope] = useState<'personal' | CaptureMode>('personal');
  const captures = usePlayer(s => s.battles.captures);
  const rows = (Object.keys(labels) as PieceType[]).map(type => ({
    type, count: scope === 'personal' ? (captures.ai[type] ?? 0) + (captures.online[type] ?? 0) : captures[scope][type] ?? 0,
  })).sort((a, b) => b.count - a.count);
  const total = rows.reduce((sum, item) => sum + item.count, 0);
  return <details className="battle-summary capture-summary">
    <summary><BarChart2 size={18} />棋子吃将统计<span>{filters[scope]} · {total} 次</span><ChevronDown size={16} /></summary>
    <div className="capture-filters" role="group" aria-label="统计范围">
      {(Object.keys(filters) as (keyof typeof filters)[]).map(key =>
        <button key={key} aria-pressed={key === scope} onClick={() => setScope(key)}>{filters[key]}</button>)}
    </div>
    <ol>
      {rows.map(({ type, count }) => {
        const share = total ? 100 * count / total : 0;
        return <li key={type}>
          <b>{labels[type]}</b>
          <div aria-hidden><i style={{ width: share + '%' }} /></div>
          <span>{count} 次</span><strong>{Number(share.toFixed(1))}%</strong>
        </li>;
      })}
    </ol>
    <p className="profile-note">每种棋子的吃将次数 ÷ 所选范围的吃将总数。我的合计含 AI、闯关和联机，仅统计自己实际吃掉的将帅。悔棋会撤销记录。仅存于本机当前档案。</p>
  </details>;
}
