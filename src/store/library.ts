import { createElement } from 'react';
import { Medal } from 'lucide-react';
import { create } from 'zustand';
import toast from 'react-hot-toast';
import { achievements } from '@/lib/achievements';
import { chapters, routeFor } from '@/lib/story';
import type { Replay } from '@/lib/replay';
import { PlayerColor } from '@/types/game';
import { usePlayer } from './playerStore';

interface Library {
  best: Record<string, number>;
  records: Replay[];
  studied: boolean;
  persistent: boolean;
}
export const recordLimit = 20;
const key = (id = usePlayer.getState().libraryId) => 'warlord-chess.library.v1.' + id;
function load(): Library {
  const empty: Library = { best: {}, records: [], studied: false, persistent: true };
  try {
    const raw = JSON.parse(localStorage.getItem(key()) || 'null');
    if (!raw) return empty;
    for (const chapter of chapters) {
      const steps = raw.best?.[chapter.id];
      if (Number.isSafeInteger(steps) && steps > 0) empty.best[chapter.id] = steps;
    }
    empty.studied = raw.studied === true;
    if (Array.isArray(raw.records)) empty.records = raw.records.filter((r: Replay) =>
      typeof r?.id === 'string' && Number.isFinite(r.at) && Array.isArray(r.heroes) && r.heroes.length === 2 &&
      r.heroes.every(h => typeof h === 'string') && typeof r.reason === 'string' &&
      ['online', 'story', 'local', 'campaign', 'ai'].includes(r.source) &&
      (!r.winner || r.winner === PlayerColor.RED || r.winner === PlayerColor.BLACK) &&
      Array.isArray(r.actions) && r.actions.length > 0 && r.actions.length <= 1024
    ).slice(0, recordLimit);
    return empty;
  } catch { return { ...empty, persistent: false }; }
}

export const useLibrary = create<Library>(() => load());

function save(changes: Partial<Library>) {
  const next = { ...useLibrary.getState(), ...changes, persistent: true };
  try {
    localStorage.setItem(key(), JSON.stringify(next));
  } catch {
    next.persistent = false;
    if (useLibrary.getState().persistent) toast.error('浏览器存储空间不足，本次记录仅在当前页面保留。');
  }
  useLibrary.setState(next);
}

export function unlockedChapter(index: number) {
  const chapter = chapters[index];
  if (!chapter) return false;
  const route = routeFor(chapter);
  const previous = route[route.indexOf(chapter) - 1];
  return !previous || !!useLibrary.getState().best[previous.id];
}

export function archive(record: Replay) {
  const { best, records } = useLibrary.getState();
  const id = record.chapter;
  const changes: Partial<Library> = {};
  if (id && record.winner === PlayerColor.RED) {
    const steps = record.actions.filter(a => a.type === 'move').length;
    if (steps && (!best[id] || best[id] > steps)) changes.best = { ...best, [id]: steps };
  }
  if (record.actions.length) {
    changes.records = [record, ...records.filter(item => item.id !== record.id)].slice(0, recordLimit);
  }
  if (changes.records || changes.best) save(changes);
}

export function removeReplay(id: string) {
  const { records } = useLibrary.getState();
  if (records.some(r => r.id === id)) save({ records: records.filter(r => r.id !== id) });
}

export function studiedReplay() {
  if (!useLibrary.getState().studied) save({ studied: true });
}

function badges() {
  const { progress, battles } = usePlayer.getState();
  const { best, studied } = useLibrary.getState();
  return achievements(battles, progress, best, studied);
}

// Storage is per browser and profile. Binding keeps this guest's games. A login
// to a different profile never imports the previous player's games.
export function installLibrary() {
  let before = badges();
  let switching = false;
  function notify() {
    const next = badges();
    const earned = next.filter((item, i) => item.earned && !before[i].earned);
    before = next;
    if (!switching && earned.length) toast('解锁成就 · ' + earned.map(b => b.name).join('、'), {
      id: 'chess-achievement', icon: createElement(Medal, { size: 20, color: '#f6cc80' }), duration: 2400,
      style: { background: '#173e35', color: '#fff3d5', border: '1px solid #d8ac65' },
    });
  }
  const off = usePlayer.subscribe((next, prev) => {
    if (next.libraryId !== prev.libraryId) {
      switching = true;
      if (next.key === prev.key || next.battles === prev.battles) {
        const previous = useLibrary.getState();
        const saved = load();
        const best = { ...saved.best };
        for (const [id, steps] of Object.entries(previous.best)) best[id] = Math.min(steps, best[id] ?? Infinity);
        const records = Array.from(new Map([...previous.records, ...saved.records].map(r => [r.id, r])).values());
        save({ best, records: records.slice(0, recordLimit), studied: saved.studied || previous.studied });
      } else useLibrary.setState(load());
      switching = false;
    } else if (next.battles !== prev.battles || next.progress !== prev.progress) notify();
  });
  const offLibrary = useLibrary.subscribe(notify);
  function read(event: StorageEvent) {
    if (event.key === key()) useLibrary.setState(load());
  }
  window.addEventListener('storage', read);
  return () => { off(); offLibrary(); window.removeEventListener('storage', read); };
}
