import { Check } from 'lucide-react';
import { playVoice } from '@/audio/player';
import type { HeroClass } from '@/lib/heroes';
import { Portrait } from './Portrait';

interface HeroCardProps {
  hero: HeroClass;
  isSelected?: boolean;
  onSelect?: (hero: HeroClass) => void;
  onPreview?: (hero: HeroClass) => void;
  disabled?: boolean;
  side?: string;
}

export function HeroCard({ hero, isSelected = false, onSelect, onPreview, disabled, side }: HeroCardProps) {
  return (
    <button type="button" className="hero-card" data-side={isSelected ? side : undefined} aria-pressed={isSelected} aria-label={hero.name}
      onPointerEnter={e => { if (e.pointerType === 'mouse') onPreview?.(hero); }}
      onFocus={() => onPreview?.(hero)} disabled={disabled} onClick={() => {
        playVoice(hero.id);
        onSelect?.(hero);
      }}>
      <Portrait hero={hero} />
      <span className="hero-name">{hero.name}</span>
      {isSelected && <span className="chosen">{side || <Check size={16} />}</span>}
    </button>
  );
}
