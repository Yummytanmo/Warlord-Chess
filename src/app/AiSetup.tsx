import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BookOpen, ChevronLeft, ChevronRight, Shuffle, X } from 'lucide-react';
import { ModeMark } from '@/components/game/ModeMark';
import { playVoice } from '@/audio/player';
import { HeroDetails, Portrait } from '@/components/game/Portrait';
import { useEffects } from '@/effects/preferences';
import { bosses, levels, type AiSettings, type Difficulty } from '@/lib/ai/settings';
import { getAllHeroes, getHeroById, type HeroClass } from '@/lib/heroes';
import { useGameStore } from '@/store/gameStore';
import { PlayerColor } from '@/types/game';
import { campaignUndoLimit, currentStage, heroStages, nextStage, unlocked } from '@/lib/ai/campaign';
import { usePlayer } from '@/store/playerStore';
import { Campaign } from './Campaign';
import { changeScene } from './sceneChange';
import '@/components/game/duel.css';
import './ai.css';

const sides = [
  [PlayerColor.RED, '红方先手'], [PlayerColor.BLACK, '黑方后手'], ['random', '随机'],
] as const;

function CompareSkills({ mine, rival }: { mine: HeroClass; rival: HeroClass }) {
  return <Dialog.Root>
    <Dialog.Trigger className="duel-more" aria-label="技能对照"><BookOpen size={16} /><span>技能对照</span></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade ai-compare-shade" />
      <Dialog.Content className="sheet scene-backdrop folio ai-compare">
        <header>
          <Dialog.Title className="brush">技能对照</Dialog.Title>
          <Dialog.Description>我方 · {mine.name}&emsp;擂主 · {rival.name}</Dialog.Description>
          <Dialog.Close aria-label="关闭技能对照"><X size={22} /></Dialog.Close>
        </header>
        <div className="sheet-body">
          {[mine, ...(rival.id === mine.id ? [] : [rival])].map(hero =>
            <section key={hero.id}><Portrait hero={hero} /><HeroDetails hero={hero} /></section>)}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function Contender({ hero, rival, side }: { hero: HeroClass; rival?: boolean; side: PlayerColor | 'random' }) {
  return (
    <div className={'ai-contender ' + (rival ? 'ai-rival' : 'ai-mine')} data-side={side}>
      <div className="ai-portrait" key={hero.id} aria-hidden><Portrait hero={hero} /></div>
      <span className="ai-pennant">{rival ? '擂主' : '我方'}</span>
      <div className="ai-caption">
        <span className="brush">{hero.name}</span>
        <p>{hero.description}</p>
      </div>
    </div>
  );
}

function Choice({ hero, active, strategy, select }: {
  hero: HeroClass; active: boolean; strategy?: string; select(): void;
}) {
  function choose() {
    playVoice(hero.id);
    select();
  }
  return <button aria-label={(strategy ? '擂主' : '') + hero.name} aria-pressed={active}
    title={strategy ?? hero.description} onClick={choose}>
    <Portrait hero={hero} /><span className="brush">{hero.name}</span>
  </button>;
}

export function AiSetup({ onOpen }: { onOpen(): void }) {
  const { active } = useEffects();
  const last = useGameStore(state => state.ai);
  const [open, setOpen] = useState(!!last);
  const [boss, setBoss] = useState<AiSettings['boss']>(last?.boss ?? 'xiangyu');
  const [level, setLevel] = useState<Difficulty>(last?.difficulty ?? 'normal');
  const [side, setSide] = useState<PlayerColor | 'random'>(last?.color ?? PlayerColor.RED);
  const [heroId, setHeroId] = useState(last?.heroId ?? 'liubang');
  const [campaign, setCampaign] = useState(!!last?.campaign);
  const progress = usePlayer(state => state.progress);
  const [selected, select] = useState(last ? currentStage(last) : undefined);
  const stage = selected && selected.heroId === heroId && unlocked(selected, progress)
    ? selected : nextStage(heroId, progress) ?? heroStages(heroId)[0];
  const rival = getHeroById(campaign ? stage.boss : boss)!;
  const mine = getHeroById(heroId)!;
  const opponent = side === 'random' ? side : side === PlayerColor.RED ? PlayerColor.BLACK : PlayerColor.RED;

  function start() {
    if (campaign) {
      useGameStore.getState().startAiGame({ campaign: true, heroId, boss: stage.boss,
        difficulty: stage.difficulty, color: PlayerColor.RED });
      return;
    }
    const color = side === 'random' ? (Math.random() < .5 ? PlayerColor.RED : PlayerColor.BLACK) : side;
    useGameStore.getState().startAiGame({ boss, difficulty: level, heroId, color });
  }

  function shuffleBoss() {
    const others = bosses.filter(b => b.id !== boss);
    const chosen = others[Math.floor(Math.random() * others.length)];
    setBoss(chosen.id);
    playVoice(chosen.id);
  }

  return (
    <Dialog.Root open={open} onOpenChange={next => {
      if (next) onOpen();
      else if (last) useGameStore.getState().initializeGame();
      setOpen(next);
    }}>
      <Dialog.Trigger className="banner ai-banner" aria-label="AI 对战">
        <ModeMark mode="ai" /><span>AI 对战<small>自由对战 · 武将闯关</small></span><ChevronRight />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="setup-shade" />
        <Dialog.Content className="scene-backdrop ai-setup" data-campaign={campaign} data-motion={active}>
          <header className="duel-head">
            <div className="duel-title">
              <Dialog.Close className="duel-back" aria-label="关闭"><ChevronLeft /></Dialog.Close>
              <Dialog.Title className="brush">AI 对战</Dialog.Title>
            </div>
            <div className="duel-tabs" role="group" aria-label="对战模式">
              <button aria-pressed={!campaign} onClick={() => setCampaign(false)}>自由对战</button>
              <button aria-pressed={campaign} onClick={() => setCampaign(true)}>闯关模式</button>
            </div>
            <CompareSkills mine={mine} rival={rival} />
          </header>
          <div className="ai-arena">
            <Contender hero={mine} side={campaign ? PlayerColor.RED : side} />
            <Contender rival hero={rival} side={campaign ? PlayerColor.BLACK : opponent} />
            <div className="ai-seal brush" aria-hidden>战</div>
            <section aria-label="我的武将" className="ai-roster ai-lineup">
              <h3>我的武将<small>{mine.skills.map(s => s.name).join(' · ')}</small></h3>
              <div>
                {getAllHeroes().map(hero => (
                  <Choice key={hero.id} hero={hero} active={hero.id === heroId} select={() => setHeroId(hero.id)} />
                ))}
              </div>
            </section>
            {campaign ? <Campaign stage={stage} select={select} /> : <>
              <section aria-label="选择擂主" className="ai-roster ai-bosses">
                <h3>选择擂主<small>{bosses.find(b => b.id === boss)?.tactic}</small></h3>
                <div>
                  {bosses.map(({ id, style, tactic }) => (
                    <Choice key={id} strategy={style + ' · ' + tactic} hero={getHeroById(id)!}
                      active={boss === id} select={() => setBoss(id)} />
                  ))}
                  <button className="roll-boss" aria-label="随机擂主" onClick={shuffleBoss}>
                    <Shuffle size={22} /><span className="brush">随机</span>
                  </button>
                </div>
              </section>
              <div className="ai-rules">
                <section aria-label="挑战难度">
                  <h3>挑战难度</h3>
                  <div className="ai-options">
                    {(Object.keys(levels) as Difficulty[]).map(id => (
                      <button key={id} aria-pressed={level === id} onClick={() => setLevel(id)}>
                        {levels[id].name}
                      </button>
                    ))}
                  </div>
                  <p>{levels[level].hint}</p>
                </section>
                <section aria-label="我的执方">
                  <h3>我的执方</h3>
                  <div className="ai-options">
                    {sides.map(([id, label]) => (
                      <button key={id} aria-pressed={id === side} onClick={() => setSide(id)}>
                        {id === 'random' && <Shuffle size={14} aria-hidden />}{label}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </>}
            <footer className="ai-launch">
              <span aria-live="polite">
                {heroId === rival.id ? mine.name + '镜像对战' : mine.name + ' 对 ' + rival.name} · {levels[campaign ? stage.difficulty : level].name}
              </span>
              <button className="primary duel-start" onClick={() => changeScene(start)}>
                {campaign ? progress[stage.key] ? '再次挑战' : '开始闯关' : '开始挑战'}<ChevronRight size={17} />
              </button>
              <Dialog.Description>{campaign ? '红方先手 · 可悔棋' + campaignUndoLimit + '次' : '本地练习 · 不限时 · 可悔棋'}</Dialog.Description>
            </footer>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
