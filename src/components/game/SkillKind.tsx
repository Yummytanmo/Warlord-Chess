import { useRef, useState, type PointerEvent } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { SkillType } from '@/types/game';

const kinds = {
  [SkillType.LOCKED]: ['锁定', '满足条件时必须结算。'],
  [SkillType.ACTIVE]: ['主动', '满足条件时可选择发动。'],
  [SkillType.PASSIVE]: ['被动', '满足条件时自动生效。'],
  [SkillType.LIMITED]: ['限定', '每局最多生效一次。'],
  [SkillType.AWAKENING]: ['觉醒', '达成指定条件后解锁。'],
};

export function SkillKind({ type }: { type: SkillType }) {
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [label, description] = kinds[type];

  // Radix waits for another pointer move to decide if the cursor is crossing the gap.
  // A fast exit can land outside both elements without a second move.
  function onLeave({ pointerType, clientX: x, clientY: y }: PointerEvent) {
    if (pointerType !== 'mouse' || !trigger.current || !tip.current) return;
    const a = trigger.current.getBoundingClientRect();
    const b = tip.current.getBoundingClientRect();
    if (x < Math.min(a.left, b.left) || x > Math.max(a.right, b.right) ||
        y < Math.min(a.top, b.top) || y > Math.max(a.bottom, b.bottom)) setOpen(false);
  }

  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger type="button" className={'kind ' + type} aria-label={label + '技能说明'}
          ref={trigger} onPointerLeave={onLeave}
          onPointerDown={() => { wasOpen.current = open; }}
          onKeyDown={event => {
            if (open && event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
            }
          }}
          onClick={event => {
            // Radix dismisses on pointer down. Let a tap toggle the explanation.
            event.preventDefault();
            setOpen(event.detail === 0 ? !open : !wasOpen.current);
          }}>
          {label}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content ref={tip} onPointerLeave={onLeave} className="kind-tip" sideOffset={5} collisionPadding={12}>
            {description}
            <Tooltip.Arrow className="kind-arrow" width={12} height={6} />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
