import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BookOpen, ChevronRight, Pencil, Play, ScrollText, Users, Volume2, X } from 'lucide-react';
import { useSpeaking } from '@/audio/dialogue';
import { playVoice, useSound } from '@/audio/player';
import { lines } from '@/audio/voiceLines';
import { useGameStore } from '@/store/gameStore';
import { campaignUndoLimit } from '@/lib/ai/campaign';
import type { GameMode } from '@/types/game';
import { ClassicPreview, ModePicker } from './ModePicker';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import { SkillType } from '@/types/game';
import { HeroCard } from './HeroCard';
import { HeroDetails } from './Portrait';
import { SkillKind } from './SkillKind';

function Sheet({ title, description, children, footer }: {
  title: string; description: string; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="sheet paper">
        <header>
          <Dialog.Title className="brush">{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function HeroSelection() {
  const { isHeroSelectionOpen, setHeroSelectionOpen, selectHero, startClassicGame } = useGameStore();
  const [mode, setMode] = useState<GameMode>('warlord');
  const classic = mode === 'classic';
  const [lineup, setLineup] = useState<(HeroClass | undefined)[]>([]);
  const [editing, setEditing] = useState<number | null>(0);
  const [red, black] = lineup;
  const [preview, setPreview] = useState<HeroClass>();
  const heroes = getAllHeroes();

  function reset() {
    setLineup([]);
    setEditing(0);
    setPreview(undefined);
  }
  function start() {
    if (classic) return startClassicGame();
    if (!red || !black) return;
    selectHero('player1', red);
    selectHero('player2', black);
    setHeroSelectionOpen(false);
  }
  function pick(hero: HeroClass) {
    setPreview(hero);
    if (editing === null || lineup[1 - editing]?.id === hero.id) return;
    const next = [...lineup];
    next[editing] = hero;
    setLineup(next);
    setEditing(next[1 - editing] ? null : 1 - editing);
  }

  return (
    <Dialog.Root open={isHeroSelectionOpen} onOpenChange={open => { reset(); setHeroSelectionOpen(open); }}>
      <Dialog.Trigger asChild>
        <button className="banner" aria-label="同屏对弈" aria-describedby="local-mode">
          <Users /><span>同屏对弈<small id="local-mode">双人同屏 · 武将或经典</small></span><ChevronRight />
        </button>
      </Dialog.Trigger>
      <Sheet title={classic ? '同屏对弈' : '选择武将'} description={classic ? '两人共用一台设备' : editing === null ? '双方就绪，红方先行' : editing === 0 ? '请 红方 选择武将' : '请 黑方 选择武将'}
        footer={<>
          {!classic && <button className="plain" disabled={!red && !black} onClick={reset}>重新选择</button>}
          <button className="primary" disabled={!classic && (!red || !black)} onClick={start}>开始游戏</button>
        </>}>
        <ModePicker mode={mode} onChange={setMode} />
        {classic ? <ClassicPreview /> : <>
          <div className="lineup" role="group" aria-label="点选一方更换武将">
            {['红方', '黑方'].map((label, i) => (
              <button key={label} aria-pressed={editing === i} onClick={() => {
                setEditing(i);
                setPreview(lineup[i]);
              }}>
                <b>{label} · {lineup[i]?.name ?? '未选择'}</b>
                {lineup[i] && <Pencil size={14} />}
              </button>
            ))}
          </div>
          <div className="hero-grid">
            {heroes.map(hero => (
              <HeroCard key={hero.id} hero={hero} onSelect={pick} onPreview={setPreview}
                disabled={editing !== null && lineup[1 - editing]?.id === hero.id}
                isSelected={hero === red || hero === black} side={red === hero ? '红' : '黑'} />
            ))}
          </div>
          <HeroDetails hero={preview || heroes[0]} />
        </>}
      </Sheet>
    </Dialog.Root>
  );
}

function VoiceSamples({ hero }: { hero: HeroClass }) {
  const line = useSpeaking(state => state.line);
  const disabled = useSound(state => state.muted || !state.voice);
  const samples = [{ id: hero.id, name: '出场' }, { id: hero.id + '_check', name: '将军' }, ...hero.skills];
  const playing = line && samples.some(s => s.id === line.key);
  return (
    <section className="voice-samples" aria-label="武将语音" data-audio-controls>
      <div>
        {samples.map(({ id, name }) => {
          const active = line?.key === id;
          return (
            <button key={id} disabled={disabled} aria-label={'试听' + name} data-playing={active} onClick={() => playVoice(id)}>
              {active ? <Volume2 size={14} /> : <Play size={13} />}{name}
            </button>
          );
        })}
      </div>
      <p aria-live="polite">{disabled ? '武将语音已关闭，可在声音设置中开启' :
        playing ? '「' + lines[line.key][line.take] + '」' : '点击试听，出场和技能语音可再点切换'}</p>
    </section>
  );
}

export function Guide({ children, classic }: { children?: ReactNode; classic?: boolean }) {
  const heroes = getAllHeroes();
  const [hero, setHero] = useState(heroes[0]);
  return (
    <nav className="guide" aria-label="游戏指南">
      {children}
      {!classic && <Dialog.Root>
        <Dialog.Trigger><ScrollText />武将图鉴</Dialog.Trigger>
        <Sheet title="武将图鉴" description="选择武将，查看技能与发动条件">
          <div className="hero-grid">
            {heroes.map(h => <HeroCard key={h.id} hero={h} onSelect={setHero} isSelected={h === hero} />)}
          </div>
          <HeroDetails hero={hero} />
          <VoiceSamples hero={hero} />
        </Sheet>
      </Dialog.Root>}
      <Dialog.Root>
        <Dialog.Trigger><BookOpen />玩法说明</Dialog.Trigger>
        <Sheet title="玩法说明" description="一人执红，一人执黑，红方先行">
          <div className="rules">
            <h3>如何开局</h3>
            <p>同屏和联机均可选择经典象棋或武将对战。联机时，房主选模式、席位和用时，再发链接邀请好友。开局前可申请换边，黑方棋盘自动翻转。</p>
            <h3>经典象棋</h3>
            <p>无需选将。同屏直接开始，联机双方准备后开局。禁止将帅照面或送将，被将军必须应将。无合法走法时，被将军是将死，未被将军是困毙，均判负。</p>
            <p>双方只剩将帅、士、象，或连续 60 回合未吃子，判和。相同走法连续循环三次，单方长将判负，其余判和。</p>
            <h3>武将闯关</h3>
            <p>从「AI 对战」进入闯关模式。每位武将单独挑战六位擂主，击败普通后解锁困难，再挑战霸王。闯关执红，每局可悔棋 {campaignUndoLimit} 次。闯关榜先比通关数，再比双方合计的最少步数。自由对战不计榜。</p>
            <h3>楚汉战役</h3>
            <p>「残局挑战」分四章，每章三关。关号 2-1 表示第二章第一关。按顺序过关，点章节可以预览。执红先行，在 3 至 5 个己方回合内取胜，追加行动不另计回合。沿用武将规则，允许飞将。韩信开局兵符已耗尽，仍可用「益善」获得兵符。卡住时可分两次查看提示。「技能演练」另有六关，两条路线分别解锁，均可悔棋，不计入闯关榜。</p>
            <h3>成就与复盘</h3>
            <p>从首页下方或「玩家档案」查看成就和棋谱。终局可点「复盘本局」，按操作回放走子、技能和跳过。联机观众也能回看本局，不自动存谱。</p>
            <p>战役进度、个人战绩和最近 20 局有操作的棋谱保存在当前浏览器，清除网站数据后会丢失。换设备可用同一档案找回已同步的闯关成绩。</p>
            <h3>联机计时</h3>
            <p>开局红方先走。10+5 表示每方 10 分钟，每次换手给走棋方加 5 秒。技能待选时由选择方计时，回合结束只给行棋方加一次秒。悔棋扣回加秒，不退思考时间。断线和等待回应时照常计时，超时判负。</p>
            <h3>武将对战 · 走棋与胜负</h3>
            <p>点选己方棋子，再点绿点落子或点绿圈吃子。重选同一枚棋子或按 Esc 取消。将帅被吃且未获救，或无合法行动时落败。满 200 手和棋。</p>
            <h3>武将对战 · 将帅照面</h3>
            <p>不强制应将，允许将帅照面。将帅同列且中间无子时，可直接吃掉对方将帅，称为「飞将」。被「亲征」锁住也可飞将。韩信开局只留中兵。双方都选韩信时，红方首手不能吃将。</p>
            <h3>行动与移动</h3>
            <p>行动可走空位或吃敌子，移动只能走空位。走到空位两者都算。技能直接移除不算吃子，不会给韩信增加兵符。复原指回到初始位置，恢复为普通棋子。</p>
            <h3>虞姬的花</h3>
            <p>己子被吃后，先结算「忠贞」，再点选己方任一同名棋子的原位种花。该处须无子、无花。花不挡路，也不当炮架。敌子经过或落在花上，花就消失，炮隔子吃子也算。换花需要空位。忠贞只能在新子一步可移到的空位复制。</p>
            <h3>发动技能</h3>
            <p>回合分为开始、行动、结束三个阶段。点「发动」后按提示选目标。可选的追加步可以跳过，结束阶段可发动技能或点「结束回合」。</p>
            <div className="kind-guide">
              {Object.values(SkillType).map(type => <SkillKind key={type} type={type} />)}
              <span>悬停或点按标签查看说明</span>
            </div>
            <h3>悔棋与重开</h3>
            <p>AI 对战中，悔棋会回到自己上个回合开始时，连同擂主的应手和技能结算一起撤回。同屏和联机对弈撤回最近一次操作。联机时悔棋、提和、重开和重选武将需对方同意。</p>
            <h3>断线续局</h3>
            <p>联机断线后，可从原浏览器首页继续未结束的对局。换设备时，请对手点「邀请对手回来」，把续局链接私发给你。双方离线后房间最多保留 24 小时，计时局仍会超时。</p>
          </div>
        </Sheet>
      </Dialog.Root>
    </nav>
  );
}
