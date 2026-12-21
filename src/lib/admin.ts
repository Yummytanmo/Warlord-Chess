import type { MatchGroup } from '../types/admin';

export const modes = { online: '联机对弈', local: '同屏对弈', ai: 'AI 自由对战', campaign: '武将闯关' };

export function rate(count: number, total: number) {
  return total ? Number((count * 100 / total).toFixed(1)) + '%' : '—';
}

function total() {
  return { started: 0, finished: 0, wins: 0, draws: 0, seconds: 0 };
}

export function summarize(rows: MatchGroup[]) {
  const groups = new Map<string, ReturnType<typeof total>>();
  function add(key: string, row: MatchGroup, side: 'red' | 'black') {
    const group = groups.get(key) ?? total();
    group.started += row.started;
    group.finished += row.finished;
    group.seconds += row.seconds;
    group.wins += side === 'red' ? row.red_wins : row.black_wins;
    group.draws += row.finished - row.red_wins - row.black_wins;
    groups.set(key, group);
  }
  for (const row of rows) {
    const { mode, red, black, human, difficulty } = row;
    add(mode, row, human ?? 'red');
    if (!red && !black) continue; // Classic games count as matches, never as hero picks.
    for (const side of ['red', 'black'] as const) {
      if (!human || side === human) add('hero/' + mode + '/' + row[side], row, side);
    }
    if (mode === 'online' && red !== black) {
      const [first, second] = [red, black].sort();
      add('pair/' + first + '/' + second, row, red === first ? 'red' : 'black');
    }
    if (human) {
      const boss = human === 'red' ? black : red;
      add('level/' + mode + '/' + difficulty, row, human);
      add('boss/' + mode + '/' + difficulty + '/' + boss, row, human);
    }
  }
  function list(prefix: string) {
    return [...groups].filter(([key]) => key.startsWith(prefix + '/'))
      .map(([key, data]) => ({ id: key.slice(prefix.length + 1), ...data }))
      .sort((a,b) => b.started - a.started || a.id.localeCompare(b.id));
  }
  return { get: (key: string) => groups.get(key) ?? total(), list };
}
