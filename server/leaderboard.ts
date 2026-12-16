import { randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { cleanName, allStages, type Progress, type Ranking, type Stage } from '../src/lib/ai/campaign.js';
import { GameManager } from '../src/lib/gameManager.js';
import { getHeroById, createHeroCopy } from '../src/lib/heroes.js';
import { actionSchema, type GameAction } from '../src/lib/multiplayer/protocol.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import { normalizeCode, playerKey, recoveryAlphabet, recoveryLength, validCode, type PlayerProfile } from '../src/lib/player.js';
import { digest, type WeChatLogin } from './wechat.js';

const key = z.string().regex(playerKey);
const name = z.string().max(64).transform(cleanName).pipe(z.string().min(1));
const input = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('profile'), key }),
  z.strictObject({ op: z.literal('backup'), key, name }),
  z.strictObject({ op: z.literal('recover'), key, code: z.string().max(80).transform(normalizeCode).refine(validCode) }),
  z.strictObject({ op: z.literal('wechatStart'), key }),
  z.strictObject({ op: z.literal('wechatFinish'), key, name, state: z.string().max(128), code: z.string().min(1).max(256) }),
  z.strictObject({ op: z.literal('logout'), key }),
  z.strictObject({ op: z.literal('board'), key, hero: z.string().max(32).optional() }),
  z.strictObject({ op: z.literal('rename'), key, name }),
  z.strictObject({ op: z.literal('win'), key, name, stage: z.string().max(64), actions: z.array(actionSchema).min(1).max(1024) }),
]);

export type Grant = { kind: 'recovery'; claims: string[] } |
  { kind: 'wechat'; claims: string[]; guest: string; name: string };

export interface BoardStore {
  profile(id: string): Promise<PlayerProfile>;
  backup(id: string, name: string, hash: string): Promise<void>;
  signIn(grant: Grant, device: string): Promise<string | undefined>;
  device(hash: string): Promise<string | undefined>;
  logout(hash: string): Promise<void>;
  record(id: string, name: string, stage: Stage, steps: number): Promise<boolean>;
  rename(id: string, name: string): Promise<void>;
  read(id: string, hero?: string): Promise<Ranking>;
}

// Replay from the standard opening. The client can neither supply a position
// nor declare a winner or a step count. The AI itself runs on the player's device.
function replay(stage: Stage, actions: GameAction[]) {
  const game = new GameManager();
  let state = game.createNewGame();
  for (const { id, color } of state.players) {
    const hero = getHeroById(color === PlayerColor.RED ? stage.heroId : stage.boss)!;
    state = game.selectHero(state, id, createHeroCopy(hero));
  }
  for (const action of actions) {
    if (action.type !== 'move' && action.type !== 'skill' && action.type !== 'skip') return;
    const result = game.playAction(state, action);
    if (!result.success) return;
    state = result.state;
  }
  if (state.gamePhase !== GamePhase.GAME_OVER || state.winner !== PlayerColor.RED) return;
  return state.moveHistory.length;
}

async function signIn(store: BoardStore, grant: Grant) {
  const key = 'd1_' + randomBytes(32).toString('hex');
  const player = await store.signIn(grant, digest(key));
  if (!player) return { error: grant.kind === 'recovery' ? '恢复码无效或已被替换' : '档案绑定冲突，请先切换为游客' };
  return { key, ...await store.profile(player) };
}

export async function leaderboard(store: BoardStore, body: unknown, wechat: WeChatLogin = { mode: 'unavailable' }) {
  const parsed = input.safeParse(body);
  if (!parsed.success) return { error: '无效的玩家或闯关记录' };
  const command = parsed.data;
  const hash = digest(command.key);
  if (command.op === 'logout') {
    if (command.key.startsWith('d1_')) await store.logout(hash);
    return { ok: true };
  }
  if (command.op === 'recover') {
    return signIn(store, { kind: 'recovery', claims: [digest('recovery:' + command.code)] });
  }
  const id = command.key.startsWith('d1_') ? await store.device(hash) : hash;
  if (!id) return { error: '此设备已退出，请重新登录或恢复档案' };
  if (command.op === 'profile') return { ...await store.profile(id), mode: wechat.mode };
  if (command.op === 'backup') {
    const code = Array.from({ length: recoveryLength }, () => recoveryAlphabet[randomInt(recoveryAlphabet.length)]).join('');
    await store.backup(id, command.name, digest('recovery:' + code));
    return { code: code.match(/.{4}/g)!.join('-') };
  }
  if (command.op === 'wechatStart') {
    return wechat.start ? { url: wechat.start(command.key) } : { error: '当前浏览器暂不支持微信登录' };
  }
  if (command.op === 'wechatFinish') {
    const claims = await wechat.finish?.(command.key, command.state, command.code);
    if (!claims?.length) return { error: '微信授权未通过或已过期，请重新登录' };
    return signIn(store, { kind: 'wechat', claims, guest: id, name: command.name });
  }
  if (command.op === 'board') {
    if (command.hero !== undefined && !getHeroById(command.hero)) return { error: '未知武将' };
    return store.read(id, command.hero);
  }
  if (command.op === 'rename') await store.rename(id, command.name);
  else {
    const stage = allStages().find(s => s.key === command.stage);
    if (!stage) return { error: '未知关卡' };
    const steps = replay(stage, command.actions);
    if (!steps) return { error: '通关棋谱未通过校验' };
    if (!await store.record(id, command.name, stage, steps)) return { error: '请先同步前一关的胜绩' };
  }
  return { ok: true };
}

interface Best { steps: number; at: number }

// Same contract for local development without Postgres.
export class MemoryBoard implements BoardStore {
  private players = new Map<string, { name: string; clears: Map<string, Best>; recovery?: string; wechat?: boolean }>();
  private devices = new Map<string, string>();
  private accounts = new Map<string, string>();
  private sequence = 0;

  async profile(id: string) {
    const player = this.players.get(id);
    const progress: Progress = {};
    player?.clears.forEach((v, k) => { progress[k] = v.steps; });
    return { name: player?.name, progress, wechat: !!player?.wechat, backedUp: !!player?.recovery };
  }

  async backup(id: string, name: string, hash: string) {
    const player = this.players.get(id);
    if (player?.recovery) this.accounts.delete(player.recovery);
    this.players.set(id, { name, clears: new Map(), ...player, recovery: hash });
    this.accounts.set(hash, id);
  }

  async signIn(grant: Grant, device: string) {
    const owners = new Set(grant.claims.map(c => this.accounts.get(c)).filter(Boolean));
    if (owners.size > 1) return;
    let [id] = owners;
    if (!id) {
      if (grant.kind !== 'wechat' || this.players.get(grant.guest)?.wechat) return;
      id = grant.guest;
      this.players.set(id, { name: grant.name, clears: new Map(), ...this.players.get(id), wechat: true });
    }
    for (const claim of grant.claims) this.accounts.set(claim, id);
    this.devices.set(device, id);
    return id;
  }

  async device(hash: string) { return this.devices.get(hash); }
  async logout(hash: string) { this.devices.delete(hash); }

  async record(id: string, name: string, stage: Stage, steps: number) {
    const clears = this.players.get(id)?.clears ?? new Map<string, Best>();
    if (stage.requires && !clears.has(stage.requires)) return false;
    const best = clears.get(stage.key);
    if (!best || steps < best.steps) clears.set(stage.key, { steps, at: ++this.sequence });
    if (!this.players.has(id)) this.players.set(id, { name, clears });
    return true;
  }

  async rename(id: string, name: string) {
    const player = this.players.get(id);
    if (player) player.name = name;
  }

  async read(id: string, hero?: string): Promise<Ranking> {
    const progress: Progress = {};
    const scores = [];
    for (const [player, { name, clears }] of this.players) {
      let count = 0, steps = 0, at = 0;
      for (const [stage, best] of clears) {
        if (player === id) progress[stage] = best.steps;
        if (hero && !stage.startsWith(hero + '/')) continue;
        count++;
        steps += best.steps;
        at = Math.max(best.at, at);
      }
      if (count) scores.push({ name, steps, count, at, mine: player === id });
    }
    scores.sort((a, b) => b.count - a.count || a.steps - b.steps || a.at - b.at);
    const ranked = scores.map(({ name, count, steps, mine }, i) => ({ name, count, steps, mine, rank: i + 1 }));
    return { progress, total: ranked.length, me: ranked.find(r => r.mine), rows: ranked.slice(0, 50) };
  }
}
