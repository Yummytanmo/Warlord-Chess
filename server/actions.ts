import { createHeroCopy, getHeroById } from '../src/lib/heroes.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';
import { actionSchema } from '../src/lib/multiplayer/protocol.js';
import type { GameAction, Result } from '../src/types/multiplayer.js';
import type { Room } from './roomManager.js';

const ok = { success: true } as const;
const fail = (error: string) => ({ success: false, error } as const);

export function applyAction(room: Room, color: PlayerColor, input: GameAction): Result {
  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) return fail('无效操作');
  const action = parsed.data;
  const { game, gameState: state } = room;
  const player = state.players.find(p => p.color === color)!;
  if (room.status === 'waiting') return fail('请等待对手加入');
  if (action.type === 'select') {
    const hero = getHeroById(action.heroId);
    if (state.gamePhase !== GamePhase.HERO_SELECTION || !hero || player.hero.id) return fail('该武将不可选');
    room.gameState = game.selectHero(state, player.id, createHeroCopy(hero));
    return ok;
  }

  if (state.gamePhase === GamePhase.HERO_SELECTION) return fail('请先选择武将');
  if (action.type === 'request' || action.type === 'respond') {
    if (action.type === 'request') {
      if (room.pending) return fail('已有待处理请求');
      if (!room.players.every(p => p.isConnected)) return fail('对手已离线');
      if (action.kind === 'undo' && !state.canUndo) return fail('暂无走棋记录');
      if (room.status === 'ended' && (action.kind === 'draw' || action.kind === 'undo')) return fail('游戏已结束');
      room.pending = { kind: action.kind, from: color };
      return ok;
    }
    if (!room.pending || room.pending.from === color || action.kind !== room.pending.kind) return fail('请求已失效');
    room.pending = undefined;
    if (!action.accept) return ok;
    switch (action.kind) {
      case 'draw': room.gameState = { ...state, gamePhase: GamePhase.GAME_OVER }; break;
      case 'undo': room.gameState = game.undoLastMove(state) ?? state; break;
      case 'restart': room.gameState = game.restartGame(state.players); break;
      case 'reselect': room.gameState = game.resetToHeroSelection(state.players); break;
    }
    return ok;
  }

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
  room.gameState = result.state;
  // A reply must never undo a different move than the one shown in the dialog.
  room.pending = undefined;
  return ok;
}
