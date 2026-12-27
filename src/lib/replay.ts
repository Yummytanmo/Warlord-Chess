import { PlayerColor } from '../types/game';
import type { AiSettings, BoardAction } from './ai/settings';

export const libraryKey = (id: string) => 'warlord-chess.library.v1.' + id;

// Older beta clients stored only final positions as action logs alongside
// achievements. Convert their field names, then validate via the regular shelf.
interface LegacyReplay {
  id: string;
  at: number;
  mode: 'warlord' | 'classic';
  source: 'local' | 'ai' | 'campaign' | 'online' | 'story';
  chapter?: string;
  difficulty?: AiSettings['difficulty'];
  side?: PlayerColor;
  heroes: string[];
  rules?: number;
  cost?: number;
  winner?: PlayerColor;
  reason: string;
  actions: BoardAction[];
}

export function legacyGame(old: LegacyReplay, localId: () => string) {
  if (!old || typeof old.id !== 'string' || !Array.isArray(old.heroes) || old.heroes.length !== 2 ||
    !['online', 'local', 'campaign', 'story', 'ai'].includes(old.source) || !Array.isArray(old.actions) ||
    !old.actions.length || old.actions.length > 1024 || typeof old.reason !== 'string') return null;
  const { winner, reason, side, source } = old;
  const [red, black] = old.heroes;
  const loser = winner === PlayerColor.RED ? PlayerColor.BLACK : PlayerColor.RED;
  const timedOut = reason === '超时' ? loser : undefined;
  const endReason = reason === '双方议和' ? '协议和棋'
    : reason === '超时' || reason === '认输' ? (loser === PlayerColor.RED ? '红方' : '黑方') + reason : reason;
  const playedAi = source === 'story' || source === 'ai' || source === 'campaign';
  if ((playedAi || source === 'online') && !side) return null;
  if ((source === 'story') !== !!old.chapter) return null;
  return {
    id: /^[0-9a-f]{24}$/.test(old.id) ? old.id : localId(),
    updated: old.at,
    record: {
      mode: old.mode, chapter: old.chapter, red, black, actions: old.actions,
      heroRulesVersion: old.rules, wenbieCost: old.cost, end: { winner, timedOut, endReason },
    },
    onlineSide: source === 'online' ? side : undefined,
    ai: playedAi ? {
      heroId: side === PlayerColor.RED ? red : black, boss: side === PlayerColor.RED ? black : red,
      difficulty: old.difficulty, color: side, campaign: source === 'campaign',
    } : undefined,
  };
}
