import { Flame, PartyPopper, Swords, ThumbsUp } from 'lucide-react';
import type { reactions } from '@/lib/multiplayer/chat';

const happyEyes = <path d="M10 16q3-6 6 0m8 0q3-6 6 0" />;
const grin = <path fill="#9a3727" d="M12 21h16c-2 10-14 10-16 0Z" />;
const icons = { '👍': ThumbsUp, '⚔️': Swords, '🔥': Flame, '🎉': PartyPopper };
const faces = {
  '😄': <>{happyEyes}{grin}</>,
  '😂': <>{happyEyes}{grin}<path fill="#56b8cc" stroke="#22748b" strokeWidth="1.2" d="M11 18q-8 1-7 6t7-6m18 0q8 1 7 6t-7-6" /></>,
  '😮': <><path d="M13 13v4m14-4v4" /><ellipse cx="20" cy="25" rx="3.5" ry="4" fill="#91402d" /></>,
  '😅': <>{happyEyes}{grin}<path fill="#65c7df" stroke="#22748b" strokeWidth="1.2" d="M32 3q-8 12 0 12t0-12" /></>,
  '😎': <><path fill="#253b38" d="M8 13h24l-2 6q-8 2-8-5h-4q0 7-8 5Z" /><path d="M15 25q6 4 12-2" /></>,
  '😭': <><path d="m10 16 6-3m8 0 6 3M14 27q6-10 12 0" /><path d="M12 18v10m16-10v10" strokeWidth="3.6" stroke="#50b9d7" /></>,
  '😠': <path d="m10 13 6 3m14-3-6 3M14 17v1m12-1v1M15 26q5-5 10 0" />,
  '😍': <>{grin}<path fill="#c63328" stroke="none" d="M13 20Q3 10 10 10q2 0 3 2 1-2 3-2 7 0-3 10m14 0Q17 10 24 10q2 0 3 2 1-2 3-2 7 0-3 10" /></>,
};

// Chess-piece stickers render identically even on devices without a color emoji font.
export function ChatEmoji({ emoji }: { emoji: keyof typeof reactions }) {
  const Icon = emoji in icons ? icons[emoji as keyof typeof icons] : undefined;
  return <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" fill="none"
    stroke="#572816" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="20" cy="21" r="18" fill="#bb7436" stroke="#88451f" strokeWidth="1.4" />
    <circle cx="20" cy="19" r="17.4" fill={Icon ? '#ffe9b6' : '#ffd478'} stroke="#fff2bb" strokeWidth="1.5" />
    <circle cx="20" cy="19" r="15" stroke="#da8e42" strokeWidth=".9" />
    {Icon ? <Icon x="9" y="8" size="22" color="#a1331b" strokeWidth={2.2} /> : faces[emoji as keyof typeof faces]}
  </svg>;
}
