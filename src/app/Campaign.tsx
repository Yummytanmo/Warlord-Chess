import { Check, LockKeyhole } from 'lucide-react';
import { playVoice } from '@/audio/player';
import { Portrait } from '@/components/game/Portrait';
import { heroStages, unlocked, type Stage } from '@/lib/ai/campaign';
import { bosses, levels } from '@/lib/ai/settings';
import { getHeroById } from '@/lib/heroes';
import { usePlayer } from '@/store/playerStore';
import { PlayerPanel } from './PlayerPanel';

export function Campaign({ stage, select }: { stage: Stage; select(stage: Stage): void }) {
  const { progress, name, persistent } = usePlayer();
  const route = heroStages(stage.heroId);
  const count = route.filter(s => progress[s.key]).length;
  return (
    <section className="campaign-map" aria-label="闯关路线">
      <h3>{getHeroById(stage.heroId)!.name} · {count} / {route.length} 关
        <small>每位擂主从普通起步</small>
        <PlayerPanel bindOnly />
      </h3>
      <div className="campaign-paths">
        {bosses.map(boss => {
          const hero = getHeroById(boss.id)!;
          return <div key={boss.id} className="campaign-path">
            <div className="campaign-rival"><Portrait hero={hero} /><span className="brush">{hero.name}</span></div>
            {route.filter(s => s.boss === boss.id).map(s => {
              const locked = !unlocked(s, progress);
              const steps = progress[s.key];
              const difficulty = levels[s.difficulty].name;
              return <button key={s.key} disabled={locked} aria-pressed={stage.key === s.key}
                aria-label={hero.name + ' · ' + difficulty + (locked ? ' 未解锁' : steps ? ' 已通关' : '')}
                data-cleared={!!steps}
                onClick={() => { select(s); playVoice(s.boss); }}>
                <strong>{difficulty}</strong>
                <small>{locked ? <LockKeyhole size={14} aria-label="未解锁" /> : steps ?
                  <><Check size={13} />{steps} 步</> : '可挑战'}</small>
              </button>;
            })}
          </div>;
        })}
      </div>
      <p className="campaign-note">{persistent ? '胜绩以「' + name + '」登榜，重复通关取最少步数。' : '当前浏览器无法保存进度，建议开启网站存储。'}</p>
    </section>
  );
}
