import { getHeroById, type HeroClass } from '@/lib/heroes';
import { SkillKind } from './SkillKind';

const cells = ['xiangyu', 'liubang', 'hanxin', 'xiaohe', 'zhangliang', 'fankuai'];

/** A decorative cutout of the same sprite cell used by the roster. */
export function HeroArtwork({ hero }: { hero: HeroClass }) {
  const cell = cells.indexOf(hero.id);
  return <div className="hero-artwork" aria-hidden style={{
    backgroundImage: hero.avatar ? `url("${hero.avatar}")` : undefined,
    backgroundSize: cell < 0 ? 'cover' : '300% auto',
    backgroundPosition: cell < 0 ? 'center' : `${cell % 3 * 50}% ${Math.floor(cell / 3) * 100}%`,
  }} />;
}

export function Portrait({ hero }: { hero: { id: string; name: string; avatar?: string } }) {
  const cell = cells.indexOf(hero.id);
  const avatar = hero.avatar ?? getHeroById(hero.id)?.avatar;
  return (
    <span className="portrait">
      <span aria-hidden>{hero.name.charAt(0)}</span>
      {avatar && <img src={avatar} alt={hero.name} draggable={false}
        onError={e => { e.currentTarget.style.display = 'none'; }}
        style={cell < 0 ? undefined : { width: '300%', left: -(cell % 3) * 100 + '%', top: -Math.floor(cell / 3) * 100 + '%' }} />}
    </span>
  );
}

export function HeroDetails({ hero }: { hero: HeroClass }) {
  return (
    <div className="hero-details">
      <h3><strong>{hero.name}</strong>{hero.description}</h3>
      <div className="skill-list">
        {hero.skills.map(s => (
          <div key={s.id}>
            <b>{s.name}</b><SkillKind type={s.type} />
            <p>{s.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
