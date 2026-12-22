import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronRight, Shuffle, Swords, X } from 'lucide-react';
import { playVoice } from '@/audio/player';
import { HeroCard } from '@/components/game/HeroCard';
import { Portrait } from '@/components/game/Portrait';
import { bosses, levels, type AiSettings, type Difficulty } from '@/lib/ai/settings';
import { getAllHeroes, getHeroById } from '@/lib/heroes';
import { useGameStore } from '@/store/gameStore';
import { PlayerColor } from '@/types/game';
import { campaignUndoLimit, currentStage, heroStages, nextStage, unlocked } from '@/lib/ai/campaign';
import { usePlayer } from '@/store/playerStore';
import { Campaign } from './Campaign';
import './ai.css';

const sides = [
  [PlayerColor.RED, '红方先手'], [PlayerColor.BLACK, '黑方后手'], ['random', '随机'],
] as const;

export function AiSetup({ onOpen }: { onOpen(): void }) {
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

  function start() {
    if (campaign) {
      useGameStore.getState().startAiGame({ campaign: true, heroId, boss: stage.boss,
        difficulty: stage.difficulty, color: PlayerColor.RED });
      return;
    }
    const color = side === 'random' ? (Math.random() < .5 ? PlayerColor.RED : PlayerColor.BLACK) : side;
    useGameStore.getState().startAiGame({ boss, difficulty: level, heroId, color });
  }

  return (
    <Dialog.Root open={open} onOpenChange={next => {
      if (next) onOpen();
      else if (last) useGameStore.getState().initializeGame();
      setOpen(next);
    }}>
      <Dialog.Trigger className="banner ai-banner" aria-label="AI 对战">
        <Swords /><span><b className="ai-letters">AI</b> 对战<small>自由对战 · 武将闯关</small></span><ChevronRight />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade" />
        <Dialog.Content className="paper sheet ai-setup">
          <header>
            <Dialog.Title className="brush"><b className="ai-letters">AI</b> 对战</Dialog.Title>
            <Dialog.Description>{campaign ? '红方先手 · 可悔棋' + campaignUndoLimit + '次' : '本地练习 · 不限时 · 可悔棋'}</Dialog.Description>
            <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
          </header>
          <div className="sheet-body">
            <div className="mode-tabs" role="group" aria-label="对战模式">
              <button aria-pressed={!campaign} onClick={() => setCampaign(false)}>自由对战</button>
              <button aria-pressed={campaign} onClick={() => setCampaign(true)}>闯关模式</button>
            </div>
            {!campaign && <>
              <section aria-label="选择擂主">
                <h3>选择擂主<small>{bosses.find(b => b.id === boss)?.tactic}</small>
                  <button className="roll-boss" onClick={() => {
                    const others = bosses.filter(b => b.id !== boss);
                    const chosen = others[Math.floor(Math.random() * others.length)];
                    setBoss(chosen.id);
                    playVoice(chosen.id);
                  }}><Shuffle size={14} />随机擂主</button>
                </h3>
                <div className="ai-bosses">
                  {bosses.map(({ id, style }) => {
                    const hero = getHeroById(id)!;
                    return (
                      <button key={id} className="hero-card" aria-pressed={boss === id} aria-label={'擂主' + hero.name}
                        onClick={() => {
                          setBoss(id);
                          playVoice(id);
                        }}>
                        <Portrait hero={hero} />
                        <span className="boss-title"><b className="brush">{hero.name}</b><small>{style}</small></span>
                        {boss === id && <span className="chosen"><Check size={15} /></span>}
                      </button>
                    );
                  })}
                </div>
              </section>
              <section aria-label="挑战难度">
                <h3>挑战难度<small>{levels[level].hint}</small></h3>
                <div className="ai-options">
                  {(Object.keys(levels) as Difficulty[]).map((id, index) => (
                    <button key={id} aria-pressed={level === id} onClick={() => setLevel(id)}>
                      <span aria-hidden>{'◆'.repeat(index + 1)}</span>{levels[id].name}
                    </button>
                  ))}
                </div>
              </section>
            </>}
            <section aria-label="我的武将">
              <h3>我的武将<small>{mine.skills.map(s => s.name).join(' · ')}</small></h3>
              <div className="ai-lineup">
                {getAllHeroes().map(hero => (
                  <HeroCard key={hero.id} hero={hero} isSelected={hero.id === heroId} onSelect={h => setHeroId(h.id)} />
                ))}
              </div>
            </section>
            {campaign && <Campaign stage={stage} select={select} />}
            {!campaign && <>
              <section aria-label="我的执方" className="ai-sides">
                <h3>我的执方</h3>
                <div className="ai-options">
                  {sides.map(([id, label]) => (
                    <button key={id} aria-pressed={id === side} data-side={id} onClick={() => setSide(id)}>
                      {id === 'random' && <Shuffle size={14} aria-hidden />}{label}
                    </button>
                  ))}
                </div>
              </section>
            </>}
          </div>
          <footer>
            <span aria-live="polite">
              {heroId === rival.id ? mine.name + '镜像对战' : mine.name + ' 对 ' + rival.name} · {levels[campaign ? stage.difficulty : level].name}
            </span>
            <button className="primary" onClick={start}>
              {campaign ? progress[stage.key] ? '再次挑战' : '开始闯关' : '开始挑战'}<ChevronRight size={17} /></button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
