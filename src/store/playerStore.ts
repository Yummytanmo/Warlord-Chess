import { create } from 'zustand';
import { boardPath, cleanName, allStages, type Ranking, type Progress, type Victory } from '@/lib/ai/campaign';

const storageKey = 'warlord-chess.player.v1';

interface PlayerData {
  key: string;
  name: string;
  progress: Progress;
  pending: Victory[];
  rename: boolean;
}
interface PlayerStore extends PlayerData {
  persistent: boolean;
  syncing: boolean;
  error: string;
}

function read(): PlayerData | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!data || !/^[0-9a-f]{64}$/.test(data.key) || typeof data.name !== 'string' ||
        !cleanName(data.name) || !Array.isArray(data.pending)) return;
    const progress: Progress = {};
    for (const { key } of allStages()) {
      const steps = data.progress?.[key];
      if (Number.isInteger(steps) && steps > 0 && steps <= 200) progress[key] = steps;
    }
    const pending = data.pending.filter((entry: Victory) => Object.hasOwn(progress, entry?.stage) && Array.isArray(entry?.actions));
    return { key: data.key, name: cleanName(data.name), rename: !!data.rename, progress, pending };
  } catch { return undefined; }
}

function write({ key, name, progress, pending, rename }: PlayerData) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ key, name, progress, pending, rename }));
    return true;
  } catch { return false; }
}

function guest(): PlayerData {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
  const suffix = crypto.getRandomValues(new Uint16Array(1))[0].toString(16).padStart(4, '0');
  return { key, name: '棋友' + suffix.toUpperCase(), progress: {}, pending: [], rename: false };
}

const initial = read() ?? guest();
export const usePlayer = create<PlayerStore>(() => ({
  ...initial, persistent: write(initial), syncing: false, error: '',
}));
const player = usePlayer.getState;

function update(changes: Partial<PlayerData>) {
  const persistent = write({ ...player(), ...changes });
  usePlayer.setState({ ...changes, persistent });
}

class InvalidRecord extends Error {}

async function post(request: object) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(boardPath, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, key: player().key }), signal: controller.signal,
    });
    const result = await response.json();
    if (response.status === 400) throw new InvalidRecord(result.error);
    if (!response.ok) throw Error('排行榜暂时无法连接');
    return result;
  } finally { clearTimeout(timer); }
}

export function renamePlayer(raw: string) {
  const name = cleanName(raw);
  if (!name || name === player().name) return;
  update({ name, rename: true });
  void syncPlayer();
}

// One pending replay per stage. A new personal best can replace an in-flight
// upload without the older response removing it from the queue.
export function recordVictory(victory: Victory, steps: number) {
  const { progress, pending } = player();
  if (progress[victory.stage] <= steps) return;
  const queue = pending.filter(entry => entry.stage !== victory.stage);
  update({ progress: { ...progress, [victory.stage]: steps }, pending: [...queue, victory] });
  void syncPlayer();
}

let uploading: Promise<void> | undefined;

export function syncPlayer() {
  if (uploading) return uploading;
  if (!player().pending.length && !player().rename) return Promise.resolve();
  usePlayer.setState({ syncing: true, error: '' });
  uploading = upload().catch(error => {
    usePlayer.setState({ error: error.message });
  }).finally(() => {
    uploading = undefined;
    usePlayer.setState({ syncing: false });
  });
  return uploading;
}

async function upload() {
  const rejected = new Set<string>();
  while (player().rename || player().pending.length) {
    const { name, pending, rename } = player();
    if (rename) {
      await post({ op: 'rename', name });
      if (player().name === name) update({ rename: false });
      continue;
    }
    // The lower difficulty must have reached the server before the next.
    const queue = new Map(pending.map(v => [v.stage, v]));
    const stage = allStages().find(s => queue.has(s.key) && !rejected.has(s.key));
    if (!stage) throw new InvalidRecord('部分棋谱未通过校验');
    const entry = queue.get(stage.key)!;
    try {
      await post({ op: 'win', name, stage: entry.stage, actions: entry.actions });
    } catch (error) {
      if (!(error instanceof InvalidRecord)) throw error;
      // A rejected replay must not block other heroes or other bosses.
      rejected.add(entry.stage);
      continue;
    }
    update({ pending: player().pending.filter(v => v !== entry) });
  }
}

export async function loadRanking(hero?: string): Promise<Ranking> {
  await syncPlayer();
  const ranking: Ranking = await post({ op: 'board', hero });
  if (!Array.isArray(ranking.rows) || !ranking.progress) throw Error('排行榜暂时无法连接');
  const progress = { ...player().progress };
  let changed = false;
  for (const { key } of allStages()) {
    const best = ranking.progress[key];
    if (!best || progress[key] <= best) continue;
    progress[key] = best;
    changed = true;
  }
  if (changed) update({ progress });
  return ranking;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void syncPlayer());
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    const data = read();
    if (data?.key === player().key) usePlayer.setState(data);
  });
  void syncPlayer();
}
