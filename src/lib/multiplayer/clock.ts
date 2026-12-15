import { GamePhase, PlayerColor } from '../../types/game.js';
import type { GameAction, GameSnapshot } from '../../types/multiplayer.js';

export const controlIds = ['blitz', 'rapid', 'classic', 'long', 'unlimited'] as const;
export type TimeControl = typeof controlIds[number];
export const controls = {
  blitz: { label: '超快棋', minutes: 5, increment: 3 },
  rapid: { label: '快棋', minutes: 10, increment: 5 },
  classic: { label: '常规棋', minutes: 20, increment: 5 },
  long: { label: '慢棋', minutes: 40, increment: 20 },
  unlimited: { label: '不限时', minutes: 0, increment: 0 },
};

export function controlLabel(id: TimeControl) {
  const { minutes, increment } = controls[id];
  return minutes ? minutes + ' 分钟 + ' + increment + ' 秒' : '不限时';
}

export interface Clock {
  control: Exclude<TimeControl, 'unlimited'>;
  red: number;
  black: number;
}

// Only the server stores a deadline. A client receives the two remaining times in ms.
export type RunningClock = Clock & { deadline?: number };

export function initialClock(control: TimeControl = 'unlimited'): RunningClock | undefined {
  if (control === 'unlimited') return undefined;
  const ms = controls[control].minutes * 60_000;
  return { control, red: ms, black: ms };
}

export function clockAt(clock: RunningClock, active: PlayerColor, now: number): Clock {
  const { deadline, ...times } = clock;
  if (deadline !== undefined) times[active] = Math.max(0, deadline - now);
  return times;
}

type Position = Pick<GameSnapshot, 'currentPlayer' | 'turnOwner' | 'gamePhase'>;

export function advanceClock(clock: RunningClock, before: Position, after: Position, action: GameAction, now: number): RunningClock {
  const restarting = action.type === 'respond' && action.accept && (action.kind === 'restart' || action.kind === 'reselect');
  const active = before.currentPlayer;
  const next = after.currentPlayer;
  const times = restarting ? initialClock(clock.control)! : clockAt(clock, active, now);
  if (after.gamePhase !== GamePhase.PLAYING) return times;
  const from = before.turnOwner ?? active;
  const to = after.turnOwner ?? next;
  if (!restarting && before.gamePhase === GamePhase.PLAYING && from !== to) {
    const bonus = controls[clock.control].increment * 1000;
    // Undo removes the increment, never refunds thinking time. Multi-action turns earn just one bonus.
    if (action.type === 'respond' && action.kind === 'undo') times[to] = Math.max(0, times[to] - bonus);
    else times[from] += bonus;
  }
  return { ...times, deadline: now + times[next] };
}

export function timeout(state: GameSnapshot) {
  const red = state.currentPlayer === PlayerColor.RED;
  state.gamePhase = GamePhase.GAME_OVER;
  state.winner = red ? PlayerColor.BLACK : PlayerColor.RED;
  state.timedOut = state.currentPlayer;
  state.canUndo = false;
  state.notice = undefined;
}
