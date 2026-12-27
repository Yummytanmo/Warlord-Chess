import { create } from 'zustand';
import { z } from 'zod';
import { type Difficulty, bosses, levels } from '@/lib/ai/settings';
import { campaignUndoLimit, currentStage } from '@/lib/ai/campaign';
import { recordSchema } from '@/lib/gameRecord';
import { getHeroById } from '@/lib/heroes';
import { PlayerColor } from '@/types/game';
import { chapters } from '@/lib/story';
import { legacyGame, libraryKey } from '@/lib/replay';
import { usePlayer, localId } from './playerStore';

export const archiveLimits = { unfinished: 5, finished: 30 };
const key = 'warlord-chess.records.v1';
const owner = () => usePlayer.getState().archiveId;
// Check the saved data's shape when reading the shelf. Only run the rules
// engine when the player opens a particular game.
const savedSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/),
  updated: z.int().min(0).max(8.64e15),
  record: recordSchema,
  onlineSide: z.enum(PlayerColor).optional(),
  ai: z.strictObject({
    campaign: z.boolean().optional(),
    boss: z.literal(bosses.map(b => b.id)),
    difficulty: z.enum(Object.keys(levels) as Difficulty[]),
    heroId: z.string(),
    color: z.enum(PlayerColor),
  }).optional(),
  undos: z.int().min(0).max(campaignUndoLimit).optional(),
  picker: z.strictObject({ id: z.string(), chosen: z.array(z.string()).max(2) }).optional(),
}).refine(({ record, ai, onlineSide, undos }) => {
  if (record.mode === 'classic' ? record.red || record.black :
    !getHeroById(record.red) || !getHeroById(record.black)) return false;
  if (onlineSide && (ai || !record.end)) return false;
  if (record.chapter) {
    const chapter = chapters.find(c => c.id === record.chapter);
    return !!chapter && ai?.color === PlayerColor.RED && !ai.campaign &&
      record.red === chapter.heroId && record.black === chapter.boss &&
      ai.heroId === chapter.heroId && ai.boss === chapter.boss;
  }
  if (!ai) return true;
  if (record[ai.color] !== ai.heroId || record[ai.color === PlayerColor.RED ? 'black' : 'red'] !== ai.boss) return false;
  return !ai.campaign || (ai.color === PlayerColor.RED && !!currentStage(ai) && (record.end !== undefined || undos !== undefined));
});
export type SavedGame = z.infer<typeof savedSchema>;

function decode(values: unknown): SavedGame[] {
  if (!Array.isArray(values)) return [];
  return values.flatMap(item => {
    const parsed = savedSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

function limited(games: SavedGame[]) {
  let finished = 0, unfinished = 0;
  return games.filter(g => g.record.end ? ++finished <= archiveLimits.finished : ++unfinished <= archiveLimits.unfinished);
}

function read(): SavedGame[] {
  try {
    const shelf = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (shelf?.owner === owner()) return decode(shelf.games);
  } catch { /* A damaged or inaccessible archive must never block play. */ }
  return [];
}

export const useArchive = create(() => ({ games: read(), persistent: usePlayer.getState().persistent }));

function commit(games: SavedGame[]) {
  let persistent = usePlayer.getState().persistent;
  try {
    localStorage.setItem(key, JSON.stringify({ owner: owner(), games }));
  } catch { persistent = false; }
  useArchive.setState({ games, persistent });
}

export function forgetGame(id: string) {
  const { games } = useArchive.getState();
  if (games.some(g => g.id === id)) commit(games.filter(g => g.id !== id));
}

export function saveGame(game: Omit<SavedGame, 'updated'>) {
  const { games } = useArchive.getState();
  const previous = games.find(g => g.id === game.id);
  // Repeated room notifications must not reorder history. An accepted
  // terminal undo removes the old result, and a new finish replaces it.
  if (game.onlineSide && previous && JSON.stringify(previous.record) === JSON.stringify(game.record)) return;
  const next = [{ ...game, updated: Date.now() }, ...games.filter(g => g.id !== game.id)];
  commit(limited(next));
}

// Keep a returning player's history on this browser only. A new guest must
// never inherit the previous profile's local matches.
const priorKey = (id: string) => key + '.' + id;
function migrateLegacy() {
  const oldKey = libraryKey(usePlayer.getState().libraryId);
  try {
    const old = JSON.parse(localStorage.getItem(oldKey) ?? 'null');
    if (!Array.isArray(old?.records) || !old.records.length) return;
    const migrated = decode(old.records.map((item: Parameters<typeof legacyGame>[0]) => legacyGame(item, localId)));
    if (!migrated.length) return;
    const all = [...useArchive.getState().games, ...migrated];
    const games = Array.from(new Map(all.map(g => [g.id, g])).values()).sort((a, b) => b.updated - a.updated);
    commit(limited(games));
    if (useArchive.getState().persistent) {
      delete old.records;
      localStorage.setItem(oldKey, JSON.stringify(old));
    }
  } catch { /* A damaged legacy collection should leave the current archive playable. */ }
}

usePlayer.subscribe((next, previous) => {
  if (next.archiveId !== previous.archiveId) {
    const returning = next.libraryId !== previous.libraryId && (next.emailBound || next.backedUp);
    const games = read();
    try {
      if (previous.emailBound || previous.backedUp) {
        localStorage.setItem(priorKey(previous.libraryId), JSON.stringify(useArchive.getState().games));
      }
      if (returning && !games.length) games.push(...decode(JSON.parse(localStorage.getItem(priorKey(next.libraryId)) ?? 'null')));
    } catch { /* Never carry over the previous profile's games on a storage error. */ }
    commit(games);
  }
  if (next.libraryId !== previous.libraryId) migrateLegacy();
});

if (typeof window !== 'undefined') {
  migrateLegacy();
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) useArchive.setState({ games: read() });
  });
}
