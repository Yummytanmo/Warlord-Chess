import type { GameState } from '../../types/game';

// Local to a single search. The last move affects exchange evaluation. Turn
// numbers, origins and identities also matter for flowers, recalls and 成也.
export function positionKey(state: GameState) {
  return JSON.stringify([state.currentPlayer, state.turnNumber, state.turnOwner, state.turnState,
    state.decisions, state.flowers, state.restingPieceIds, state.markers, state.moveHistory.length, state.moveHistory.at(-1)?.piece.id, state.moveHistory.at(-1)?.to,
    ...state.players.map(p => [p.hero.id, p.hero.awakened, p.hero.skills.map(s => s.isUsed),
      p.kingLocked, p.deployed, p.moonPair, p.awaitingReturn, p.chengyePieceId, p.trophy,
      ...p.pieces.map(q => [q.id, q.type, q.isAlive ? q.position.y * 9 + q.position.x : -1,
        q.origin, q.converted, q.awaitingHome])])]);
}
