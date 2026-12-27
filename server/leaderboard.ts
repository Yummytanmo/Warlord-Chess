import { randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { cleanName, allStages, type Progress, type Ranking, type Stage } from '../src/lib/ai/campaign.js';
import { GameManager } from '../src/lib/gameManager.js';
import { getHeroById, createHeroCopy } from '../src/lib/heroes.js';
import { actionSchema, type GameAction } from '../src/lib/multiplayer/protocol.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import { normalizeCode, playerKey, recoveryAlphabet, recoveryLength, validCode, minPasswordLength, maxPasswordLength, pieceSkins, type PieceSkin, type PlayerProfile } from '../src/lib/player.js';
import { digest, sendEmailCode, withVerifiedEmail } from './emailAuth.js';

const key = z.string().regex(playerKey);
const name = z.string().max(64).transform(cleanName).pipe(z.string().min(1));
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const code = z.string().trim().regex(/^\d{6,10}$/);
const newPassword = z.string().min(minPasswordLength).max(maxPasswordLength).refine(p => !!p.trim());
const proof = z.union([z.strictObject({ code }), z.strictObject({ password: z.string().min(1).max(maxPasswordLength) })]);
const input = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('profile'), key }),
  z.strictObject({ op: z.literal('equip'), key, skin: z.enum(pieceSkins) }),
  z.strictObject({ op: z.literal('backup'), key, name }),
  z.strictObject({ op: z.literal('recover'), key, code: z.string().max(80).transform(normalizeCode).refine(validCode) }),
  z.strictObject({ op: z.literal('emailCode'), key, email, purpose: z.enum(['bind', 'login', 'password']) }),
  z.strictObject({ op: z.literal('bindEmail'), key, name, email, code, newPassword: newPassword.optional() }),
  z.strictObject({ op: z.literal('emailLogin'), key, email, proof }),
  z.strictObject({ op: z.literal('setPassword'), key, email, code, newPassword }),
  z.strictObject({ op: z.literal('logout'), key }),
  z.strictObject({ op: z.literal('board'), key, hero: z.string().max(32).optional() }),
  z.strictObject({ op: z.literal('rename'), key, name }),
  z.strictObject({ op: z.literal('win'), key, name, stage: z.string().max(64), actions: z.array(actionSchema).min(1).max(1024) }),
]);

export type Grant = { kind: 'recovery' | 'login'; hash: string } |
  { kind: 'bind'; hash: string; guest: string; name: string };

export interface BoardStore {
  profile(id: string): Promise<PlayerProfile>;
  equip(id: string, skin: PieceSkin): Promise<boolean>;
  equippedSkin(hash: string, device: boolean): Promise<PieceSkin | undefined>;
  emailOwner(hash: string): Promise<string | undefined>;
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

// Stable across device token rotation. This label has no authorization privileges.
const libraryId = (id: string) => digest('local-library:' + id).slice(0, 32);
async function personalProfile(store: BoardStore, id: string) {
  return { ...await store.profile(id), libraryId: libraryId(id) };
}

async function signIn(store: BoardStore, grant: Grant) {
  const key = 'd1_' + randomBytes(32).toString('hex');
  const player = await store.signIn(grant, digest(key));
  if (!player) return { error: {
    recovery: '恢复码无效或已被替换',
    bind: '邮箱或档案已经绑定。使用已有账号请点「邮箱登录」。',
    login: '这个邮箱尚未绑定本服档案，请先绑定邮箱。',
  }[grant.kind] };
  return { key, ...await personalProfile(store, player) };
}

type BoardResult = PlayerProfile | (PlayerProfile & { key: string; issue?: string }) | Ranking |
  { code: string; libraryId: string } | { ok: boolean } | { error: string };

export async function leaderboard(store: BoardStore, body: unknown): Promise<BoardResult> {
  const parsed = input.safeParse(body);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === 'email') return { error: '请检查邮箱地址。' };
    if (field === 'newPassword') return { error: '请设置 ' + minPasswordLength + ' 至 ' + maxPasswordLength + ' 位密码。' };
    return { error: '无效的玩家或闯关记录' };
  }
  const command = parsed.data;
  const hash = digest(command.key);
  if (command.op === 'logout') {
    if (command.key.startsWith('d1_')) await store.logout(hash);
    return { ok: true };
  }
  if (command.op === 'recover') {
    return signIn(store, { kind: 'recovery', hash: digest('recovery:' + command.code) });
  }
  const id = command.key.startsWith('d1_') ? await store.device(hash) : hash;
  if (!id) return { error: '此设备已退出，请重新登录或恢复档案' };
  if (command.op === 'profile') return personalProfile(store, id);
  if (command.op === 'equip') {
    return await store.equip(id, command.skin) ? { ok: true } : { error: '请先绑定邮箱或登录已注册的档案。' };
  }
  if (command.op === 'backup') {
    const code = Array.from({ length: recoveryLength }, () => recoveryAlphabet[randomInt(recoveryAlphabet.length)]).join('');
    await store.backup(id, command.name, digest('recovery:' + code));
    return { libraryId: libraryId(id), code: code.match(/.{4}/g)!.join('-') };
  }
  if (command.op === 'emailCode') return sendEmailCode(command.email, command.purpose === 'bind');
  if (command.op === 'emailLogin') {
    return withVerifiedEmail(command.email, command.proof, account => signIn(store, { kind: 'login', hash: account.digest }));
  }
  if (command.op === 'bindEmail' || command.op === 'setPassword') {
    return withVerifiedEmail(command.email, { code: command.code }, async account => {
      if (command.op === 'setPassword') {
        if (await store.emailOwner(account.digest) !== id) return { error: '请使用当前档案已绑定的邮箱。' };
        const error = await account.setPassword(command.newPassword);
        return error ? { error } : { ok: true };
      }
      const result = await signIn(store, { kind: 'bind', hash: account.digest, guest: id, name: command.name });
      if ('error' in result || !command.newPassword) return result;
      const issue = await account.setPassword(command.newPassword).catch(() => '密码设置失败，请在档案中重试。');
      return { ...result, issue };
    });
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
  private players = new Map<string, { name: string; clears: Map<string, Best>; recovery?: string; email?: string; pieceSkin?: PieceSkin }>();
  private devices = new Map<string, string>();
  private codes = new Map<string, string>();
  private emails = new Map<string, string>();
  private sequence = 0;

  async profile(id: string) {
    const player = this.players.get(id);
    const progress: Progress = {};
    player?.clears.forEach((v, k) => { progress[k] = v.steps; });
    return { name: player?.name, progress, emailBound: !!player?.email, backedUp: !!player?.recovery, pieceSkin: player?.pieceSkin };
  }

  async equip(id: string, skin: PieceSkin) {
    const player = this.players.get(id);
    if (!player?.email) return false;
    player.pieceSkin = skin;
    return true;
  }

  async equippedSkin(hash: string, device: boolean) {
    const id = device ? this.devices.get(hash) : hash;
    const player = id ? this.players.get(id) : undefined;
    return player?.email ? player.pieceSkin : undefined;
  }

  async backup(id: string, name: string, hash: string) {
    const player = this.players.get(id);
    if (player?.recovery) this.codes.delete(player.recovery);
    this.players.set(id, { name, clears: new Map(), ...player, recovery: hash });
    this.codes.set(hash, id);
  }

  async signIn(grant: Grant, device: string) {
    let id = (grant.kind === 'recovery' ? this.codes : this.emails).get(grant.hash);
    if (grant.kind === 'bind') {
      const existing = this.players.get(grant.guest);
      if ((id && id !== grant.guest) || (existing?.email && existing.email !== grant.hash)) return;
      id = grant.guest;
      this.players.set(id, { name: grant.name, clears: new Map(), ...existing, email: grant.hash });
      this.emails.set(grant.hash, id);
    }
    if (!id) return;
    this.devices.set(device, id);
    return id;
  }

  async emailOwner(hash: string) { return this.emails.get(hash); }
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
