// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HeroCard } from '@/components/game/HeroCard';
import { HeroDetails } from '@/components/game/Portrait';
import { AVAILABLE_HEROES, HeroClass } from '@/lib/heroes';

describe('武将卡片', () => {
  it.each(AVAILABLE_HEROES)('展示 $name 的画像与全部技能条件', hero => {
    render(<><HeroCard hero={hero} /><HeroDetails hero={hero} /></>);
    expect(screen.getByRole('button', { name: hero.name })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByAltText(hero.name)).toHaveAttribute('src', hero.avatar);
    expect(screen.getByText(hero.description!)).toBeInTheDocument();
    for (const s of hero.skills) {
      expect(screen.getByText(s.name)).toBeInTheDocument();
      expect(screen.getByText(s.description)).toBeInTheDocument();
    }
  });

  it('键盘聚焦可预览，确认操作才选将', () => {
    const hero = AVAILABLE_HEROES[0];
    const onSelect = vi.fn();
    const onPreview = vi.fn();
    render(<HeroCard hero={hero} onPreview={onPreview} onSelect={onSelect} />);
    const card = screen.getByRole('button');
    fireEvent.focus(card);
    expect(onPreview).toHaveBeenCalledWith(hero);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(card);
    expect(onSelect).toHaveBeenCalledWith(hero);
  });

  it('确认后锁定卡片', () => {
    const onSelect = vi.fn();
    render(<HeroCard hero={AVAILABLE_HEROES[0]} disabled isSelected onSelect={onSelect} />);
    const card = screen.getByRole('button');
    expect(card).toBeDisabled();
    expect(card).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(card);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('缺图时仍显示姓名', () => {
    render(<HeroCard hero={new HeroClass('test', '无名', [])} />);
    expect(screen.getByText('无')).toBeVisible();
    expect(screen.getByRole('button', { name: '无名' })).toBeVisible();
  });

  it('图片加载失败时保留文字', () => {
    render(<HeroCard hero={AVAILABLE_HEROES[0]} />);
    fireEvent.error(screen.getByAltText('项羽'));
    expect(screen.getByText('项')).toBeVisible();
    expect(screen.getByAltText('项羽')).not.toBeVisible();
  });
});
