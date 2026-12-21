import { undoable } from '../src/lib/kingCapture.js';
import { createHeroCopy, getHeroById } from '../src/lib/heroes.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import type { GameAction, Result } from '../src/types/multiplayer.js';
import type { Room } from './roomManager.js';

const ok = { success: true } as const;
const fail = (error: string) => ({ success: false, error } as const);

export function applyAction(room: Room, color: PlayerColor, action: GameAction): Result {
  const { game, gameState: state } = room;
  const player = state.players.find(p => p.color === color)!;
  const classic = state.mode === 'classic';
  if (action.type === 'chooseSide') {
    if (room.status !== 'waiting') return fail('对手已加入，请在开局前申请换边');
    room.players[0].color = action.color;
    return ok;
  }
  if (room.status === 'waiting') return fail('请等待对手加入');
  if (action.type === 'withdrawSwap') {
    if (room.pending?.kind !== 'swap' || room.pending.from !== color) return fail('没有可撤回的换边请求');
    room.pending = undefined;
    return ok;
  }
  if (room.pending?.kind === 'swap' && (action.type === 'select' || action.type === 'ready' || action.type === 'unready')) {
    return fail('请先处理换边请求');
  }
  if (action.type === 'ready' || (classic && action.type === 'unready')) {
    if (!classic || state.gamePhase !== GamePhase.HERO_SELECTION) return fail('当前无法更改准备状态');
    const seat = room.players.find(p => p.color === color)!;
    const ready = action.type === 'ready';
    if (!!seat.ready === ready) return fail('准备状态已变化');
    if (ready && room.players.some(p => p.ready && !p.isConnected)) return fail('请等待对手重连');
    seat.ready = ready;
    if (room.players.every(p => p.ready)) {
      room.gameState = { ...state, gamePhase: GamePhase.PLAYING };
      for (const p of room.players) delete p.ready;
    }
    return ok;
  }
  if (classic && (action.type === 'select' || action.type === 'skill' || action.type === 'skip' ||
    ((action.type === 'request' || action.type === 'respond') && action.kind === 'reselect'))) {
    return fail('经典象棋没有武将和技能');
  }
  if (action.type === 'unready') {
    if (state.gamePhase !== GamePhase.HERO_SELECTION) return fail('选将已结束，无法取消准备');
    if (!player.hero.id) return fail('尚未确认选择');
    room.gameState = game.selectHero(state, player.id, null);
    return ok;
  }
  if (action.type === 'select') {
    const hero = getHeroById(action.heroId);
    if (state.gamePhase !== GamePhase.HERO_SELECTION || !hero || player.hero.id) return fail('该武将不可选');
    room.gameState = game.selectHero(state, player.id, createHeroCopy(hero));
    return ok;
  }

  if (action.type === 'request' || action.type === 'respond') {
    if (action.kind === 'swap') {
      if (state.gamePhase !== GamePhase.HERO_SELECTION) return fail('只能在开局前换边');
    } else if (state.gamePhase === GamePhase.HERO_SELECTION) return fail(classic ? '请先准备' : '请先选择武将');
    if (action.type === 'request') {
      if (room.pending) return fail('已有待处理请求');
      if (!room.players.every(p => p.isConnected)) return fail('对手已离线');
      if (action.kind === 'undo' && (!undoable(state) || !room.data.turns.length)) return fail('暂无走棋记录');
      if (room.status === 'ended' && action.kind === 'draw') return fail('游戏已结束');
      room.pending = { kind: action.kind, from: color };
      return ok;
    }
    if (!room.pending || room.pending.from === color || action.kind !== room.pending.kind) return fail('请求已失效');
    if (action.kind === 'undo' && action.accept && (!undoable(state) || !room.data.turns.length)) return fail('无法悔棋');
    room.pending = undefined;
    if (!action.accept) return ok;
    if (action.kind === 'restart' || action.kind === 'reselect') room.data.turns = [];
    switch (action.kind) {
      case 'swap': room.swapSides(); break;
      case 'draw': room.gameState = { ...state, gamePhase: GamePhase.GAME_OVER }; break;
      case 'undo': room.undo(); break;
      case 'restart': room.gameState = game.restartGame(state.players, state.mode); break;
      case 'reselect': room.gameState = game.resetToHeroSelection(state.players); break;
    }
    return ok;
  }

  if (state.gamePhase === GamePhase.HERO_SELECTION) return fail(classic ? '请先准备' : '请先选择武将');
  if (state.gamePhase !== GamePhase.PLAYING) return fail('游戏已结束');
  if (action.type === 'surrender') {
    const winner = color === PlayerColor.RED ? PlayerColor.BLACK : PlayerColor.RED;
    room.gameState = { ...state, gamePhase: GamePhase.GAME_OVER, winner };
    room.pending = undefined;
    return ok;
  }
  if (state.currentPlayer !== color) return fail('不是您的回合');
  const result = game.playAction(state, action);
  if (!result.success) return fail(result.error);
  room.data.turns.push(action);
  room.gameState = result.state;
  // A reply must never undo a different move than the one shown in the dialog.
  room.pending = undefined;
  return ok;
}
