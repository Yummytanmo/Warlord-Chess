import { useState } from 'react';
import { Check, ChevronRight, LockKeyhole } from 'lucide-react';
import { PieceType, PlayerColor } from '@/types/game';
import { pieceSkins, type PieceSkin } from '@/lib/player';
import { equipPieces, usePlayer } from '@/store/playerStore';
import { StoneFace } from '@/components/game/board/StoneFace';
import { pieceText } from '@/components/game/board/constants';
import './wardrobe.css';

const names = { classic: '经典原木', jade: '赤金玄玉' };
const sides = [PlayerColor.RED, PlayerColor.BLACK];
const types = [PieceType.KING, PieceType.ADVISOR, PieceType.ELEPHANT, PieceType.HORSE,
  PieceType.CHARIOT, PieceType.CANNON, PieceType.PAWN];

function Pair({ skin, type = PieceType.KING }: { skin: PieceSkin; type?: PieceType }) {
  return <span className="piece-pair" data-red-skin={skin} data-black-skin={skin} aria-hidden>
    {sides.map(side => <StoneFace key={side} side={side} type={type} />)}
  </span>;
}

export function GiftLabel({ compact = false }: { compact?: boolean }) {
  const bound = usePlayer(s => s.emailBound);
  return <>
    <Pair skin="jade" />
    {compact ? (bound ? '新棋子' : '注册礼') : <>
      <span><strong>赤金玄玉</strong><small>{bound ? '已赠送至你的档案' : '绑定邮箱即赠全套棋子'}</small></span>
      <b>{bound ? '去换装' : '看预览'}<ChevronRight size={15} /></b>
    </>}
  </>;
}

export function PieceWardrobe({ bind, login }: { bind(): void; login?: () => void }) {
  const { emailBound, pieceSkin } = usePlayer();
  const [preview, setPreview] = useState<PieceSkin>('jade');
  const [type, setType] = useState(PieceType.KING);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const locked = preview === 'jade' && !emailBound;
  const active = preview === (pieceSkin ?? 'classic');
  async function equip() {
    setError('');
    setSaving(true);
    try {
      await equipPieces(preview);
    } catch (e) {
      setError(e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '未能保存，请联网后重试。');
    } finally { setSaving(false); }
  }

  return <section className="wardrobe" aria-label="棋子外观">
    <div className="piece-display">
      <div className="skin-caption">{preview === 'classic' ? '初始套装' : emailBound ? '注册赠礼 · 已拥有' : '注册赠礼'}</div>
      <h3 className="brush">{names[preview]}</h3>
      <Pair skin={preview} type={type} />
      <div className="piece-samples" role="group" aria-label="预览棋种">
        {types.map(t => {
          const labels = [...new Set(sides.map(side => pieceText(t, side)))].join(' / ');
          return <button key={t} aria-label={'预览' + labels} aria-pressed={t === type} onClick={() => setType(t)}>
            {pieceText(t, PlayerColor.RED)}
          </button>;
        })}
      </div>
    </div>
    <div className="skin-options" role="group" aria-label="选择套装">
      {pieceSkins.map(skin => <button key={skin} aria-pressed={skin === preview} disabled={saving}
        onClick={() => { setPreview(skin); setError(''); }}>
        <Pair skin={skin} />
        <span>{names[skin]}<small>{skin === (pieceSkin ?? 'classic') ? <><Check />使用中</> :
          skin === 'jade' && !emailBound ? <><LockKeyhole />注册赠礼</> : '已拥有'}</small></span>
      </button>)}
    </div>
    <p>联机仅更换己方棋子，对手和观众可见。</p>
    {locked && <p>绑定邮箱即赠全套，保留进度和排名。</p>}
    {error && <p role="alert">{error}</p>}
    {locked ? <div className="gift-actions">
      <button className="primary" onClick={bind}>绑定邮箱领棋子</button>
      {login && <button className="plain" onClick={login}>已有账号登录</button>}
    </div> :
      <button className="primary" disabled={saving || active} onClick={equip}>
        {saving ? '正在保存…' : active ? '正在使用' : '使用「' + names[preview] + '」'}
      </button>}
    <span className="sr-only" role="status">当前使用{names[pieceSkin ?? 'classic']}</span>
  </section>;
}
