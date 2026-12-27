import { activityPath, type Activity, type LocalMatch } from '@/lib/activity';
import { GamePhase } from '@/types/game';
import { isSpectating, useGameStore } from './gameStore';
import { usePlayer } from './playerStore';

type Store = ReturnType<typeof useGameStore.getState>;
type Round = { id: string; start: number };
const day = () => Math.floor((Date.now() + 8 * 3600000) / 86400000);

export async function activityIdentity(key: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
  return (key.startsWith('d1_') ? 'device:' : 'guest:') + hex;
}

// Only the player's own accepted action counts. Ignore AI openings, optimistic
// clicks, repeated snapshots, initial rejoin snapshots and rewinding a turn.
export function observePlay(emit: (played: boolean, match?: LocalMatch) => void) {
  let round: Round | undefined;
  let lastPlayDay = -1;
  let lastKey: string | undefined;
  return (next: Store, prev: Store) => {
    const game = next.gameState, before = prev.gameState;
    if (isSpectating(next) || !game || !before || before.roundId !== game.roundId ||
        next.roomId !== prev.roomId || next.isOnline !== prev.isOnline) {
      round = undefined;
      return;
    }
    const rewound = before.gamePhase === GamePhase.GAME_OVER && game.gamePhase === GamePhase.PLAYING;
    if (before === game || (!rewound && before.gamePhase !== GamePhase.PLAYING)) return;
    const acted = (game.actionCount ?? 0) > (before.actionCount ?? 0) &&
      (!next.playerColor || before.currentPlayer === next.playerColor);
    const key = usePlayer.getState().key;
    const firstToday = acted && (lastPlayDay !== day() || lastKey !== key);
    if (firstToday) { lastPlayDay = day(); lastKey = key; }
    const finished = game.gamePhase === GamePhase.GAME_OVER;
    // The server reports online results. Story puzzles and drills count as
    // activity but must not enter the regular AI or campaign match totals.
    if (next.isOnline || next.chapter || (round ? !finished : !acted)) {
      if (firstToday) emit(true);
      return;
    }
    const now = Date.now();
    round ??= { id: crypto.randomUUID(), start: now };
    const { ai } = next;
    emit(acted, {
      id: round.id, mode: ai?.campaign ? 'campaign' : ai ? 'ai' : 'local',
      human: ai?.color, difficulty: ai?.difficulty,
      red: game.players[0].hero.id, black: game.players[1].hero.id,
      moves: game.moveHistory.length, seconds: Math.min(604800, Math.max(0, Math.round((now-round.start)/1000))),
      result: finished ? game.winner ?? 'draw' : undefined,
    });
    // A terminal capture may still be undone in the same round.
  };
}

async function send(event: Activity) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(activityPath, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(event),
        signal: AbortSignal.timeout(8000),
      });
      if (response.status < 500) return;
    } catch { /* Never interrupt a turn if analytics is unavailable. */ }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)));
  }
}

export function installActivity() {
  if (!import.meta.env.GAME_STATS || !crypto.subtle || !crypto.randomUUID) return;
  const publish = (played: boolean, match?: LocalMatch) => {
    void activityIdentity(usePlayer.getState().key)
      .then(identity => send({ identity, played, match })).catch(() => {});
  };
  const visit = () => { if (!document.hidden) publish(false); };
  const unsubscribe = useGameStore.subscribe(observePlay(publish));
  const switchPlayer = usePlayer.subscribe((next, prev) => { if (next.key !== prev.key) visit(); });
  visit();
  const timer = window.setInterval(visit, 60_000);
  document.addEventListener('visibilitychange', visit);
  window.addEventListener('online', visit);
  return () => {
    clearInterval(timer);
    unsubscribe();
    switchPlayer();
    document.removeEventListener('visibilitychange', visit);
    window.removeEventListener('online', visit);
  };
}
