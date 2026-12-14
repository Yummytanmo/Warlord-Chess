import { GameManager } from '@/lib/gameManager';
import { createHeroCopy, getHeroById } from '@/lib/heroes';
import type { GameState, Position, SkillTarget } from '@/types/game';

export function startGame(red: string, black = 'xiangyu') {
  const game = new GameManager();
  let state = game.createNewGame();
  for (const [i, id] of [red, black].entries()) {
    state = game.selectHero(state, state.players[i].id, createHeroCopy(getHeroById(id)!));
  }
  function move(from: Position, to: Position) {
    const result = game.playMove(state, from, to);
    if (!result.success) throw Error(result.error);
    return state = result.state;
  }
  function skill(id: string, target?: SkillTarget) {
    const result = game.useSkill(state, game.getCurrentPlayer(state).id, id, target);
    if (!result.newGameState) throw Error(result.error?.message);
    return state = result.newGameState;
  }
  return {
    game, move, skill, get state() { return state; },
    set state(s: GameState) { state = s; },
  };
}
