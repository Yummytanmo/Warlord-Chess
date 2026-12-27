import { createElement } from 'react';
import { Medal } from 'lucide-react';
import { create } from 'zustand';
import toast from 'react-hot-toast';
import { achievements } from '@/lib/achievements';
import { chapters, routeFor } from '@/lib/story';
import { libraryKey } from '@/lib/replay';
import { usePlayer } from './playerStore';

interface Library {
  best: Record<string, number>;
  studied: boolean;
  persistent: boolean;
}
const key = () => libraryKey(usePlayer.getState().libraryId);
function load(): Library {
  const empty: Library = { best: {}, studied: false, persistent: true };
  try {
    const raw = JSON.parse(localStorage.getItem(key()) || 'null');
    if (!raw) return empty;
    for (const chapter of chapters) {
      const steps = raw.best?.[chapter.id];
      if (Number.isSafeInteger(steps) && steps > 0) empty.best[chapter.id] = steps;
    }
    empty.studied = raw.studied === true;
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

export function recordChapter(id: string, steps: number) {
  const { best } = useLibrary.getState();
  if (steps && (!best[id] || best[id] > steps)) save({ best: { ...best, [id]: steps } });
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
      style: { background: '#172847', color: '#fff3d5', border: '1px solid #d8ac65' },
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
        save({ best, studied: saved.studied || previous.studied });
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
