import { create } from 'zustand';
import { boardPath, cleanName, allStages, type Ranking, type Progress, type Victory } from '@/lib/ai/campaign';
import { playerKey, normalizeCode, validCode, type PlayerProfile, type LoginMode } from '@/lib/player';

const storageKey = 'warlord-chess.player.v1';

interface PlayerData {
  key: string;
  name: string;
  progress: Progress;
  pending: Victory[];
  rename: boolean;
  wechat: boolean;
  backedUp: boolean;
}
interface PlayerStore extends PlayerData {
  persistent: boolean;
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
    return { key: data.key, name: cleanName(data.name), rename: !!data.rename, progress, pending,
      wechat: !!data.wechat, backedUp: !!data.backedUp };
  } catch { return undefined; }
}

function write({ key, name, progress, pending, rename, wechat, backedUp }: PlayerData) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ key, name, progress, pending, rename, wechat, backedUp }));
    return true;
  } catch { return false; }
}

function guest(): PlayerData {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
  const suffix = crypto.getRandomValues(new Uint16Array(1))[0].toString(16).padStart(4, '0');
  return { key, name: '棋友' + suffix.toUpperCase(), progress: {}, pending: [], rename: false, wechat: false, backedUp: false };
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
  const { key } = player();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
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
  const data: PlayerProfile & { mode: LoginMode } = await post({ op: 'profile' });
  mergeProgress(data.progress);
  const { name, rename, backedUp, wechat } = player();
  const latest = !rename && !before.rename && before.name === name && data.name ? data.name : name;
  if (latest !== name || (!wechat && data.wechat) || (!backedUp && data.backedUp)) {
    update({ name: latest, wechat: wechat || data.wechat, backedUp: backedUp || data.backedUp });
  }
  return data.mode;
}

async function ensureSynced() {
  await syncPlayer();
  if (player().pending.length || player().rename) throw Error('当前档案还有记录待同步，请联网同步后再试。');
}

export async function createRecoveryCode() {
  await ensureSynced();
  const { code } = await post({ op: 'backup', name: player().name });
  update({ backedUp: true });
  return code as string;
}

function switchProfile(data: PlayerData) {
  if (player().pending.length || player().rename) throw Error('当前档案有新记录，请同步后重试。');
  if (!write(data)) throw Error('无法保存新档案，请开启网站存储后重试。');
  usePlayer.setState({ ...data, persistent: true, error: '' });
}

async function signIn(request: object) {
  const { key, name, progress, wechat, backedUp } = await post(request);
  if (!playerKey.test(key) || !name || !progress) throw Error('档案读取失败，请重试。');
  switchProfile({ key, name, progress, wechat, backedUp, pending: [], rename: false });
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

const stateKey = 'warlord-chess.wechat.state';
export async function startWeChat() {
  await ensureSynced();
  const { url } = await post({ op: 'wechatStart' });
  const next = new URL(url);
  const state = next.searchParams.get('state');
  if (next.origin !== 'https://open.weixin.qq.com' || !state) throw Error('授权地址无效');
  sessionStorage.setItem(stateKey, state);
  location.assign(next.href);
}

export async function finishWeChat() {
  const query = new URLSearchParams(location.search);
  const state = query.get('state');
  if (!state?.startsWith('wc') || location.pathname !== '/') return false;
  history.replaceState(null, '', '/');
  if (sessionStorage.getItem(stateKey) !== state) throw Error('请在发起微信登录的浏览器中重新授权。');
  sessionStorage.removeItem(stateKey);
  const code = query.get('code');
  if (!code) throw Error('微信授权已取消');
  await ensureSynced();
  await signIn({ op: 'wechatFinish', name: player().name, code, state });
  return true;
}

if (typeof window !== 'undefined') {
  const refresh = async () => {
    await syncPlayer();
    if (player().wechat || player().backedUp) await refreshProfile().catch(() => {});
  };
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    const data = read();
    if (data) usePlayer.setState(data);
  });
  void refresh();
}
