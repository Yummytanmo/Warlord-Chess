import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BookOpen, ScrollText, Users, X } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import { HeroCard } from './HeroCard';
import { HeroDetails } from './Portrait';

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
  const { isHeroSelectionOpen, setHeroSelectionOpen, selectHero } = useGameStore();
  const [red, setRed] = useState<HeroClass>();
  const [black, setBlack] = useState<HeroClass>();
  const [preview, setPreview] = useState<HeroClass>();
  const heroes = getAllHeroes();

  function reset() {
    setRed(undefined);
    setBlack(undefined);
    setPreview(undefined);
  }
  function start() {
    if (!red || !black) return;
    selectHero('player1', red);
    selectHero('player2', black);
    setHeroSelectionOpen(false);
  }
  function pick(hero: HeroClass) {
    if (!red) setRed(hero);
    else if (red.id !== hero.id) setBlack(hero);
    setPreview(hero);
  }

  return (
    <Dialog.Root open={isHeroSelectionOpen} onOpenChange={open => { reset(); setHeroSelectionOpen(open); }}>
      <Dialog.Trigger asChild><button className="banner"><Users />同屏对弈</button></Dialog.Trigger>
      <Sheet title="选择武将" description={!red ? '请 红方 选择武将' : !black ? '请 黑方 选择武将' : '双方已就绪，红方先行'}
        footer={<>
          <div className="lineup"><b>红方 · {red?.name || '未选择'}</b><b>黑方 · {black?.name || '未选择'}</b></div>
          <button className="plain" onClick={reset}>重新选择</button>
          <button className="primary" disabled={!red || !black} onClick={start}>开始游戏</button>
        </>}>
        <div className="hero-grid">
          {heroes.map(hero => (
            <HeroCard key={hero.id} hero={hero} onSelect={pick} onPreview={setPreview}
              isSelected={hero === red || hero === black} side={red === hero ? '红' : '黑'} />
          ))}
        </div>
        <HeroDetails hero={preview || heroes[0]} />
      </Sheet>
    </Dialog.Root>
  );
}

export function Guide() {
  const heroes = getAllHeroes();
  const [hero, setHero] = useState(heroes[0]);
  return (
    <nav className="guide" aria-label="游戏指南">
      <Dialog.Root>
        <Dialog.Trigger><ScrollText />武将图鉴</Dialog.Trigger>
        <Sheet title="武将图鉴" description="选择武将，查看技能与发动条件">
          <div className="hero-grid">
            {heroes.map(h => <HeroCard key={h.id} hero={h} onSelect={setHero} isSelected={h === hero} />)}
          </div>
          <HeroDetails hero={hero} />
        </Sheet>
      </Dialog.Root>
      <Dialog.Root>
        <Dialog.Trigger><BookOpen />玩法说明</Dialog.Trigger>
        <Sheet title="玩法说明" description="一人执红，一人执黑，红方先行">
          <div className="rules">
            <h3>如何开局</h3>
            <p>同屏对弈时，双方依次选将，共用一块棋盘。联机对弈时，房主把链接发给好友，双方各自确认武将，黑方棋盘自动翻转。</p>
            <h3>走棋与胜负</h3>
            <p>点选己方棋子，再点绿色标记处落子或吃子。按中国象棋规则对弈，不能送将或让将帅照面。被将死或无合法行动的一方落败，满 200 手和棋。</p>
            <h3>发动技能</h3>
            <p>被动技能自动生效。标有「发动」的技能可点击使用，按棋盘提示选择目标。限定技每局一次，觉醒技达成条件后解锁。可选的连走可以跳过。</p>
            <h3>悔棋与重开</h3>
            <p>悔棋撤回最近一次操作，包含走棋、发动技能或跳过。联机时悔棋、提和、重开和重选武将需对方同意。</p>
          </div>
        </Sheet>
      </Dialog.Root>
    </nav>
  );
}
