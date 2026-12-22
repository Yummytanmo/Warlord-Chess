import { type AiSettings, type BoardAction } from './ai/settings';
import { GameManager } from './gameManager';
import { createHeroCopy, getHeroById } from './heroes';
import { chapters, settleChapter, storyPosition } from './story';
import { GamePhase, type GameMode, type GameState, type PlayerColor } from '../types/game';

export interface Replay {
  id: string;
  at: number;
  mode: GameMode;
  source: 'local' | 'ai' | 'campaign' | 'online' | 'story';
  chapter?: string;
  difficulty?: AiSettings['difficulty'];
  side?: PlayerColor;
  heroes: string[];
  rules?: GameState['heroRulesVersion'];
  cost?: GameState['wenbieCost'];
  winner?: PlayerColor;
  reason: string;
  actions: BoardAction[];
}

export function roundRecord(id: string, game: GameState, actions: BoardAction[], ai: AiSettings | null,
  online: boolean, side: PlayerColor | null, chapter?: string): Replay {
  return {
    id, at: Date.now(), mode: game.mode ?? 'warlord',
    source: online ? 'online' : chapter ? 'story' : ai?.campaign ? 'campaign' : ai ? 'ai' : 'local',
    chapter, side: side ?? undefined, difficulty: ai?.difficulty,
    heroes: game.players.map(p => p.hero.id), rules: game.heroRulesVersion, cost: game.wenbieCost,
    winner: game.winner, reason: game.timedOut ? '超时' : game.endReason ?? (game.winner ? '认输' : '双方议和'),
    actions,
  };
}

// Re-run the actual actions, never infer skills or captures from the move list.
// A private GameManager keeps both the active match and its undo stack untouched.
export function replayFrames(record: Replay) {
  const game = new GameManager();
  const chapter = chapters.find(c => c.id === record.chapter);
  if (record.source === 'story' && !chapter) throw Error('暂无该战役布阵');
  let state = chapter ? storyPosition(game, chapter) : game.createNewGame(record.mode);
  if (!chapter && record.mode !== 'classic') {
    for (const [i, player] of state.players.entries()) {
      const hero = getHeroById(record.heroes[i]);
      if (!hero) throw Error('未知武将');
      state = game.selectHero(state, player.id, createHeroCopy(hero));
    }
    state.heroRulesVersion = record.rules ?? state.heroRulesVersion;
    state.wenbieCost = record.cost ?? state.wenbieCost;
  }
  const frames = [state];
  for (const action of record.actions) {
    const result = game.playAction(state, action);
    if (!result.success) throw Error(result.error);
    state = result.state;
    if (chapter) settleChapter(chapter, state);
    frames.push(state);
  }
  if (state.gamePhase === GamePhase.GAME_OVER) {
    if (state.winner !== record.winner) throw Error('棋谱版本不符');
  } else {
    // Surrender, agreement and timeouts don't have board actions of their own.
    if (!['认输', '双方议和', '超时'].includes(record.reason)) throw Error('终局与棋谱不符');
    frames[frames.length - 1] = { ...state, gamePhase: GamePhase.GAME_OVER, winner: record.winner, endReason: record.reason };
  }
  return frames;
}
