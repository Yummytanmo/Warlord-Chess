import { kingCapture } from '@/lib/kingCapture';
import { GamePhase, type GameState, type PlayerColor } from '@/types/game';
import { addBattle, readRecord, type BattleRecord } from '@/lib/ai/record';
import type { AiSettings } from '@/lib/ai/settings';
import { create } from 'zustand';
import { boardPath, cleanName, allStages, type Ranking, type Progress, type Victory } from '@/lib/ai/campaign';
import { playerKey, normalizeCode, validCode, pieceSkins, type PieceSkin, type PlayerProfile, type EmailAction } from '@/lib/player';

const storageKey = 'warlord-chess.player.v1';

// Local records have private identifiers independent of player keys.
export function localId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
}

function newLibrary() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}

interface PlayerData {
  archiveId: string;
  libraryId: string;
  battles: BattleRecord;
  key: string;
  name: string;
  progress: Progress;
  pending: Victory[];
  rename: boolean;
  emailBound: boolean;
  pieceSkin: PieceSkin | undefined;
  backedUp: boolean;
}
interface PlayerStore extends PlayerData {
  persistent: boolean;
  firstWin: boolean;
  syncing: boolean;
  error: string;
}

function read(): PlayerData | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!data || !playerKey.test(data.key) || typeof data.name !== 'string' ||
        !cleanName(data.name) || !Array.isArray(data.pending)) return;
    const progress: Progress = {};
    for (const { key } of allStages()) {
      const steps = data.progress?.[key];
      if (Number.isInteger(steps) && steps > 0 && steps <= 200) progress[key] = steps;
    }
    const pending = data.pending.filter((entry: Victory) => Object.hasOwn(progress, entry?.stage) && Array.isArray(entry?.actions));
    return { archiveId: /^[0-9a-f]{24}$/.test(data.archiveId) ? data.archiveId : localId(),
      libraryId: /^[0-9a-f]{32}$/.test(data.libraryId) ? data.libraryId : newLibrary(),
      battles: readRecord(data.battles), key: data.key, name: cleanName(data.name), rename: !!data.rename, progress, pending,
      emailBound: !!data.emailBound, backedUp: !!data.backedUp,
      pieceSkin: data.emailBound && pieceSkins.includes(data.pieceSkin) ? data.pieceSkin : undefined };
  } catch { return undefined; }
}

function write({ archiveId, libraryId, battles, key, name, progress, pending, rename, emailBound, backedUp, pieceSkin }: PlayerData) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ archiveId, libraryId, battles, key, name, progress, pending, rename, emailBound, backedUp, pieceSkin }));
    return true;
  } catch { return false; }
}

function guest(): PlayerData {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
  const suffix = crypto.getRandomValues(new Uint16Array(1))[0].toString(16).padStart(4, '0');
  return { archiveId: localId(), libraryId: newLibrary(), battles: readRecord(), key, name: '棋友' + suffix.toUpperCase(), progress: {}, pending: [], rename: false, emailBound: false, backedUp: false, pieceSkin: undefined };
}

const initial = read() ?? guest();
export const usePlayer = create<PlayerStore>(() => ({
  ...initial, persistent: write(initial), firstWin: false, syncing: false, error: '',
}));
const player = usePlayer.getState;

function update(changes: Partial<PlayerData>) {
  const persistent = write({ ...player(), ...changes });
  usePlayer.setState({ ...changes, persistent });
}

export function recordBattle(ai: AiSettings, result: 'win' | 'draw' | 'loss') {
  update({ battles: addBattle(player().battles, ai, result) });
}

// A round can end again with another piece. Reconcile it even after a page refresh.
export function syncOnlineCapture(round: string, game: GameState, color: PlayerColor) {
  const before = player().battles.recentCaptures[round];
  const piece = kingCapture(game);
  const type = piece?.color === color ? piece.type : undefined;
  if (type === before || game.gamePhase === GamePhase.HERO_SELECTION) return;
  const battles = readRecord(player().battles);
  const counts = battles.captures.online;
  if (before) counts[before] = Math.max(0, (counts[before] ?? 0) - 1);
  delete battles.recentCaptures[round];
  if (type) {
    counts[type] = (counts[type] ?? 0) + 1;
    battles.recentCaptures[round] = type;
    const keys = Object.keys(battles.recentCaptures);
    if (keys.length > 100) delete battles.recentCaptures[keys[0]];
  }
  update({ battles });
}

const terminalRecords = new WeakMap<GameState, { key: string; previous: BattleRecord }>();
export function recordLocalEnd(game: GameState, ai: AiSettings | null) {
  const { key, battles: previous } = player();
  const piece = kingCapture(game);
  if (!piece && !ai) return;
  const battles = ai ? addBattle(previous, ai, !game.winner ? 'draw' : game.winner === ai.color ? 'win' : 'loss')
    : readRecord(previous);
  if (piece) {
    terminalRecords.set(game, { key, previous });
    if (!ai || piece.color === ai.color) {
      const counts = battles.captures[ai ? 'ai' : 'local'];
      counts[piece.type] = (counts[piece.type] ?? 0) + 1;
    }
  }
  update({ battles });
}

export function undoLocalEnd(game: GameState) {
  const saved = terminalRecords.get(game);
  if (!saved || saved.key !== player().key) return;
  terminalRecords.delete(game);
  const { captures, recentCaptures } = player().battles;
  update({ battles: { ...saved.previous, recentCaptures, captures: { ...saved.previous.captures, online: captures.online } } });
}

class InvalidRecord extends Error {}

async function post(request: object, timeout = 15000) {
  const { key } = player();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(boardPath, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, key }), signal: controller.signal,
    });
    const result = await response.json();
    if (key !== player().key) throw Error('档案已切换，请重试');
    if (response.status === 400) throw new InvalidRecord(result.error);
    if (!response.ok) throw Error('玩家服务暂时无法连接');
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
  usePlayer.setState({ firstWin: !Object.keys(progress).length });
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
  mergeProgress(ranking.progress);
  return ranking;
}

function mergeProgress(remote: Progress) {
  const progress = { ...player().progress };
  let changed = false;
  for (const { key } of allStages()) {
    const best = remote[key];
    if (!best || progress[key] <= best) continue;
    progress[key] = best;
    changed = true;
  }
  if (changed) update({ progress });
}

export async function refreshProfile() {
  const before = player();
  const data: PlayerProfile = await post({ op: 'profile' });
  mergeProgress(data.progress);
  const { name, rename, backedUp, emailBound, pieceSkin } = player();
  const latest = !rename && !before.rename && before.name === name && data.name ? data.name : name;
  // An older profile response must not undo an equip that just completed.
  const skin = before.pieceSkin === pieceSkin ? data.pieceSkin : pieceSkin;
  if ((data.libraryId && player().libraryId !== data.libraryId) || latest !== name || emailBound !== data.emailBound || (!backedUp && data.backedUp) || skin !== pieceSkin) {
    update({ libraryId: data.libraryId ?? player().libraryId, name: latest, emailBound: data.emailBound, backedUp: backedUp || data.backedUp,
      pieceSkin: data.emailBound ? skin : undefined });
  }
}

export async function equipPieces(skin: PieceSkin) {
  if (!player().emailBound) throw Error('请先绑定邮箱。');
  const result = await post({ op: 'equip', skin });
  if (!result.ok) throw Error('棋子外观保存失败，请重试。');
  update({ pieceSkin: skin });
}

async function ensureSynced() {
  await syncPlayer();
  if (player().pending.length || player().rename) throw Error('当前档案还有记录待同步，请联网同步后再试。');
}

export async function createRecoveryCode() {
  await ensureSynced();
  const { code, libraryId } = await post({ op: 'backup', name: player().name });
  update({ backedUp: true, libraryId: libraryId ?? player().libraryId });
  return code as string;
}

// Keep the statistics that power local achievements with their owner on this
// browser. An unrelated guest must never inherit them on sign-in or logout.
const battleKey = (id: string) => 'warlord-chess.battles.v1.' + id;
function priorBattles(id?: string) {
  if (id && id === player().libraryId) return player().battles;
  try {
    if (id) return readRecord(JSON.parse(localStorage.getItem(battleKey(id)) ?? '{}'));
  } catch { /* A damaged local history must not block sign-in. */ }
  return readRecord();
}

function switchProfile(data: PlayerData) {
  if (player().pending.length || player().rename) throw Error('当前档案有新记录，请同步后重试。');
  const previous = player();
  if (previous.emailBound || previous.backedUp) {
    try { localStorage.setItem(battleKey(previous.libraryId), JSON.stringify(previous.battles)); }
    catch { /* Continue switching even if the history cannot be retained. */ }
  }
  if (!write(data)) throw Error('无法保存新档案，请开启网站存储后重试。');
  usePlayer.setState({ ...data, persistent: true, firstWin: false, error: '' });
}

async function signIn(request: object) {
  const { key, name, progress, emailBound, backedUp, issue, pieceSkin, libraryId } = await post(request, 25000);
  if (!playerKey.test(key) || !name || !progress) throw Error('档案读取失败，请重试。');
  const binding = 'op' in request && request.op === 'bindEmail';
  const battles = binding ? player().battles : priorBattles(libraryId);
  const archiveId = binding || libraryId === player().libraryId ? player().archiveId : localId();
  switchProfile({ archiveId, libraryId: libraryId ?? (binding ? player().libraryId : newLibrary()), battles, key, name, progress, emailBound, backedUp, pieceSkin: emailBound ? pieceSkin : undefined, pending: [], rename: false });
  return issue as string | undefined;
}

export async function sendEmailCode(email: string, purpose: EmailAction) {
  await post({ op: 'emailCode', email: email.trim(), purpose });
}

export async function submitEmail(action: EmailAction, email: string, code: string, password: string) {
  await ensureSynced();
  if (action === 'login') {
    return signIn({ op: 'emailLogin', email, proof: code ? { code } : { password } });
  }
  if (action === 'bind') {
    return signIn({ op: 'bindEmail', email, code, name: player().name, newPassword: password || undefined });
  }
  await post({ op: 'setPassword', email, code, newPassword: password }, 25000);
  return undefined;
}

export async function recoverPlayer(input: string) {
  const code = normalizeCode(input);
  if (!validCode(code)) throw Error('请检查恢复码，应为 24 位字母或数字。');
  await ensureSynced();
  await signIn({ op: 'recover', code });
}

export async function switchToGuest() {
  await ensureSynced();
  await post({ op: 'logout' });
  switchProfile(guest());
}

if (typeof window !== 'undefined') {
  const refresh = async () => {
    await syncPlayer();
    if (player().emailBound || player().backedUp) await refreshProfile().catch(() => {});
  };
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    const data = read();
    if (data) usePlayer.setState({ ...data, firstWin: false });
  });
  void refresh();
}
