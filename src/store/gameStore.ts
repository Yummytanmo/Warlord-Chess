import { campaignUndoLimit, currentStage, unlocked } from '@/lib/ai/campaign';
import { chapters, settleChapter, storyPosition, type Chapter } from '@/lib/story';
import { recordChapter, unlockedChapter } from './library';
import { undoable } from '@/lib/kingCapture';
import { forgetGame, saveGame, useArchive } from './archive';
import { describeAction, makeRecord, replayRecord, type RecordEntry } from '@/lib/gameRecord';
import { usePlayer, localId, recordVictory, recordBattle, recordLocalEnd, undoLocalEnd } from './playerStore';
import { create } from 'zustand';
import toast from 'react-hot-toast';
import { GamePhase, PlayerColor, type GameError, type GameState, type Piece, type Position, type Skill } from '@/types/game';
import { decisionSkills } from '@/lib/skillTargets';
import { skillPicker, type Picker } from './skillPicker';
import type { GameSnapshot, RequestKind } from '@/types/multiplayer';
import { bosses, type AiSettings, type BoardAction } from '@/lib/ai/settings';
import { GameManager } from '@/lib/gameManager';
import { createHeroCopy, getHeroById, type HeroClass } from '@/lib/heroes';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { sendAction } from '@/lib/multiplayer/roomClient';

interface GameStore {
  gameState: GameState | null;
  selectedPiece: Piece | null;
  validMoves: Position[];
  isOnline: boolean;
  ai: AiSettings | null;
  chapter: Chapter | null;
  storyMenu: number | null;
  startChapter(index: number): void;
  openChapters(index: number | null): void;
  localGameId: string | null;
  actions: BoardAction[];
  entries: RecordEntry[];
  resumeGame(id: string): boolean;
  campaignUndosLeft: number;
  roomId: string | null;
  playerColor: PlayerColor | null;
  availableSkillIds: string[];
  isHeroSelectionOpen: boolean;
  lastError: GameError | null;

  initializeGame(): void;
  startClassicGame(): void;
  startNewGame(): void;
  startAiGame(settings: AiSettings): void;
  playAi(expected: GameState, action: BoardAction): boolean;
  selectPiece(piece: Piece | null): void;
  movePiece(from: Position, to: Position): boolean;
  undoLastMove(): void;
  selectHero(playerId: string, hero: HeroClass): void;
  cancelReady(): void;
  picker: Picker | null;
  useSkill(skillId: string, chosen?: string[]): void;
  pickSquare(position: Position): void;
  cancelSkill(): void;
  play(action: BoardAction): boolean;
  getAvailableSkills(): Skill[];
  connectToRoom(roomId: string, playerColor: PlayerColor | null): void;
  disconnectFromRoom(): void;
  updateGameState(snapshot: GameSnapshot, availableSkillIds?: string[], actions?: BoardAction[], roundKey?: string): void;
  request(kind: RequestKind): void;
  surrender(): void;
  setHeroSelectionOpen(open: boolean): void;
  clearError(): void;
  getCurrentPlayer(): PlayerColor | null;
  getOpponentPlayer(): PlayerColor | null;
  isCurrentPlayerTurn(piece: Piece): boolean;
  canUndoMove(): boolean;
}

export const isSpectating = (state: Pick<GameStore, 'isOnline' | 'playerColor'>) =>
  state.isOnline && state.playerColor === null;

const game = new GameManager();
const emptyLog = { localGameId: null, actions: [], entries: [], campaignUndosLeft: campaignUndoLimit };
const offline = { chapter: null, storyMenu: null, isOnline: false, ai: null, roomId: null, playerColor: null, availableSkillIds: [], ...emptyLog };
const cleared: Pick<GameStore, 'picker' | 'selectedPiece' | 'validMoves' | 'lastError'> =
  { picker: null, selectedPiece: null, validMoves: [], lastError: null };

// Find the start of the last turn the human played, including any replies and skills.
function undoTarget({ gameState, ai, campaignUndosLeft, chapter }: GameStore) {
  if (!gameState || (!undoable(gameState) && !(chapter && gameState.endReason && gameState.canUndo))) return null;
  if (ai?.campaign && campaignUndosLeft <= 0) return null;
  let previous = game.undoLastMove(gameState);
  if (!ai) return previous;
  let target: GameState | null = null;
  while (previous && (!target || target.turnNumber === previous.turnNumber)) {
    if (previous.currentPlayer === ai.color && !previous.turnOwner) target = previous;
    previous = game.undoLastMove(previous);
  }
  return target;
}

// A forced continuation has no choice of piece. Offer its destinations immediately.
function turnSelection(gameState: GameState, playerColor: PlayerColor | null = null) {
  const required = gameState.turnState?.requiredPieceId;
  if (gameState.gamePhase !== GamePhase.PLAYING || (playerColor && gameState.currentPlayer !== playerColor)) return cleared;
  const choice = gameState.decisions?.[0];
  if (choice) {
    if (choice.kind === 'bloom') return cleared;
    const picker = skillPicker(game, gameState, decisionSkills[choice.kind]);
    if (!picker || !('hint' in picker)) return cleared;
    if (choice.kind === 'copy') picker.hint = '忠贞 · 选空位复制新子';
    if (choice.kind === 'deploy') picker.hint = '点兵 · 在卒林线上再放 ' + choice.left + ' 兵';
    if (choice.kind === 'discard') picker.hint = '忠贞 · 再移除一枚同名子';
    if (choice.kind === 'sacrifice' && gameState.wenbieCost === 1) picker.hint = '刎别 · 旧局选择一枚兵抵命';
    return { ...cleared, picker, validMoves: [...picker.squares, ...picker.options.map(p => p.position)] };
  }
  if (!required) return cleared;
  const selectedPiece = game.getCurrentPlayer(gameState).pieces.find(p => p.id === required);
  return selectedPiece ? { ...cleared, selectedPiece, validMoves: game.getValidMoves(selectedPiece, gameState) } : cleared;
}

function pickerSelection(state: GameState, picker: Picker) {
  const validMoves = picker.options.filter(p => p.isAlive).map(p => p.position).concat(picker.squares);
  const selectedPiece = state.board.getAllPieces().find(p => p.id === picker.chosen[0]) ?? null;
  return { ...cleared, picker, selectedPiece, validMoves };
}

function localTurn(store: GameStore, state: GameState, action: BoardAction) {
  if (store.chapter) settleChapter(store.chapter, state);
  const actions = [...store.actions, action];
  const entries = [...store.entries, describeAction(store.gameState!, action, state)];
  const changes = { ...turnSelection(state, store.playerColor), gameState: state, actions, entries };
  if (store.chapter) {
    if (state.winner === PlayerColor.RED) recordChapter(store.chapter.id, state.moveHistory.length);
    return changes;
  }
  if (state.gamePhase === GamePhase.GAME_OVER) recordLocalEnd(state, store.ai);
  const stage = store.ai && currentStage(store.ai);
  if (!stage) return changes;
  if (state.gamePhase === GamePhase.GAME_OVER && state.winner === PlayerColor.RED) {
    recordVictory({ stage: stage.key, actions }, state.moveHistory.length);
  }
  return changes;
}

export const useGameStore = create<GameStore>((set, get) => ({
  ...offline,
  ...cleared,
  gameState: null,
  isHeroSelectionOpen: false,

  initializeGame() {
    set({ ...offline, ...cleared, gameState: game.createNewGame(), isHeroSelectionOpen: false });
  },

  resumeGame(id) {
    if (get().isOnline || get().gameState?.gamePhase !== GamePhase.HERO_SELECTION) return false;
    const saved = useArchive.getState().games.find(g => g.id === id);
    if (!saved || saved.record.end || saved.onlineSide) return false;
    // Use the live manager to recreate its WeakMap of previous positions.
    const replay = replayRecord(saved.record, game);
    const state = replay?.frames.at(-1);
    if (!replay || state?.gamePhase !== GamePhase.PLAYING) return false;
    const ai = saved.ai ?? null;
    const chapter = chapters.find(c => c.id === saved.record.chapter) ?? null;
    if (saved.record.chapter && (!chapter || !unlockedChapter(chapters.indexOf(chapter)))) return false;
    let selection = turnSelection(state, ai?.color);
    const picker = saved.picker;
    if (picker && (picker.chosen.length || !state.decisions?.length) && (!ai || state.currentPlayer === ai.color)) {
      const choice = skillPicker(game, state, picker.id, picker.chosen);
      if (choice && 'hint' in choice) selection = pickerSelection(state, choice);
    }
    set({ ...offline, ...selection, gameState: state, chapter, localGameId: id, actions: saved.record.actions,
      entries: replay.entries, campaignUndosLeft: saved.undos ?? campaignUndoLimit,
      ai, playerColor: ai?.color ?? null, isHeroSelectionOpen: false });
    return true;
  },

  startClassicGame() {
    if (get().isOnline) return;
    set({ ...offline, ...cleared, localGameId: localId(), gameState: game.createNewGame('classic'), isHeroSelectionOpen: false });
  },

  startNewGame() {
    get().initializeGame();
    toast.success('新游戏开始！');
  },

  openChapters(index) {
    if (!get().isOnline) set({ ...offline, ...cleared, gameState: game.createNewGame(), storyMenu: index, isHeroSelectionOpen: false });
  },

  startChapter(index) {
    if (get().isOnline || !unlockedChapter(index)) return;
    const chapter = chapters[index];
    const ai: AiSettings = { heroId: chapter.heroId, boss: chapter.boss, difficulty: chapter.puzzle ? 'master' : 'normal', color: PlayerColor.RED };
    set({ ...offline, ...cleared, chapter, ai, playerColor: ai.color, localGameId: localId(),
      gameState: storyPosition(game, chapter), isHeroSelectionOpen: false });
  },

  startAiGame(ai) {
    const { isOnline } = get();
    const mine = getHeroById(ai.heroId);
    const boss = getHeroById(ai.boss);
    if (isOnline || !mine || !boss || !bosses.some(b => b.id === ai.boss)) return;
    if (ai.campaign) {
      const stage = currentStage(ai);
      if (!stage || ai.color !== PlayerColor.RED || !unlocked(stage, usePlayer.getState().progress)) return;
    }
    let state = game.createNewGame();
    for (const p of state.players) {
      state = game.selectHero(state, p.id, createHeroCopy(p.color === ai.color ? mine : boss));
    }
    set({ ...offline, ...cleared, localGameId: localId(), ai, playerColor: ai.color, gameState: state, isHeroSelectionOpen: false });
  },

  playAi(expected, action) {
    const { gameState, ai, isOnline } = get();
    // Undo or restart can reuse an action count. Accept only the exact state we dispatched.
    if (!ai || isOnline || gameState !== expected || expected.currentPlayer === ai.color ||
        expected.gamePhase !== GamePhase.PLAYING) return false;
    const result = game.playAction(expected, action);
    if (!result.success) return false;
    set(localTurn(get(), result.state, action));
    if (result.reason) toast(result.reason);
    return true;
  },

  selectPiece(piece) {
    if (isSpectating(get())) return;
    const { gameState, isCurrentPlayerTurn } = get();
    if (gameState?.decisions?.length || gameState?.turnState?.phase === 'end') return;
    if (gameState?.turnState?.requiredPieceId) return set(turnSelection(gameState, get().playerColor));
    if (!piece || !gameState) return set(cleared);
    if (!isCurrentPlayerTurn(piece)) {
      toast.error('不是您的回合！');
      return set(cleared);
    }
    set({ selectedPiece: piece, validMoves: game.getValidMoves(piece, gameState) });
  },

  movePiece(from, to) {
    const { gameState, selectedPiece } = get();
    if (!gameState || !selectedPiece || gameState.board.getPiece(from)?.id !== selectedPiece.id) return false;
    return get().play({ type: 'move', from, to });
  },

  play(action) {
    if (isSpectating(get())) return false;
    const { gameState, isOnline, playerColor } = get();
    if (!gameState || (playerColor && gameState.currentPlayer !== playerColor)) return false;
    if (isOnline) {
      void sendAction(action);
      set(cleared);
      return true;
    }
    const result = game.playAction(gameState, action);
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    set(localTurn(get(), result.state, action));
    if (result.reason) toast(result.reason);
    return true;
  },

  undoLastMove() {
    const store = get();
    if (store.isOnline) return;
    const previous = undoTarget(store);
    if (!previous) return;
    if (store.gameState && !store.chapter) undoLocalEnd(store.gameState);
    // The replay also contains skills and skips. The allowance stays outside the restored position.
    const count = previous.actionCount ?? 0;
    set({ ...turnSelection(previous, store.ai?.color), gameState: previous,
      actions: store.actions.slice(0, count), entries: store.entries.slice(0, count),
      campaignUndosLeft: store.campaignUndosLeft - (store.ai?.campaign ? 1 : 0) });
  },

  selectHero(playerId, hero) {
    if (isSpectating(get())) return;
    const { gameState, isOnline } = get();
    if (!gameState) return;
    if (isOnline) return void sendAction({ type: 'select', heroId: hero.id });
    const next = game.selectHero(gameState, playerId, createHeroCopy(hero));
    set({ gameState: next, localGameId: next.gamePhase === GamePhase.PLAYING ? localId() : null });
  },

  cancelReady() {
    if (isSpectating(get())) return;
    if (get().isOnline) void sendAction({ type: 'unready' });
  },

  useSkill(skillId, chosen = []) {
    if (isSpectating(get())) return;
    const { gameState, play, playerColor } = get();
    if (!gameState || (playerColor && gameState.currentPlayer !== playerColor)) return;
    const choice = skillPicker(game, gameState, skillId, chosen);
    if (!choice) return void toast.error('技能条件未满足');
    if (!('hint' in choice)) {
      play({ type: 'skill', skillId, target: choice });
      return;
    }
    set(pickerSelection(gameState, choice));
  },

  pickSquare(position) {
    const { picker, useSkill, play } = get();
    if (!picker) return;
    const same = (p: Position) => p.x === position.x && p.y === position.y;
    const option = picker.options.find(p => p.isAlive && same(p.position));
    if (option) useSkill(picker.id, [...picker.chosen, option.id]);
    else if (picker.squares.some(same)) {
      play({ type: 'skill', skillId: picker.id, target: { pieceIds: picker.chosen, position } });
    } else toast.error(picker.hint, { id: 'skill-target', duration: 1200 });
  },

  cancelSkill() {
    if (isSpectating(get())) return;
    const { gameState, playerColor } = get();
    set(gameState ? turnSelection(gameState, playerColor) : cleared);
  },

  getAvailableSkills() {
    if (isSpectating(get())) return [];
    const { gameState, isOnline, availableSkillIds, ai } = get();
    if (!gameState || (ai && gameState.currentPlayer !== ai.color)) return [];
    const player = game.getCurrentPlayer(gameState);
    return isOnline
      ? player.hero.skills.filter(skill => availableSkillIds.includes(skill.id))
      : game.getAvailableSkills(gameState, player.id);
  },

  connectToRoom(roomId, playerColor) {
    set({ ...offline, ...cleared, isOnline: true, roomId, playerColor });
  },

  disconnectFromRoom() {
    set({ ...offline, ...cleared, gameState: null });
  },

  updateGameState(snapshot, availableSkillIds = [], actions = [], roundKey) {
    const gameState = restoreGame(snapshot);
    const { gameState: before, entries: old, playerColor, isOnline } = get();
    let entries: RecordEntry[] = [];
    if (isOnline && actions.length && actions.length === gameState.actionCount) {
      // A reconnect or missed revision can include many actions at once.
      if (before?.gamePhase === GamePhase.PLAYING && before.roundId === gameState.roundId &&
          old.length === before.actionCount && actions.length === old.length + 1 &&
          JSON.stringify(get().actions) === JSON.stringify(actions.slice(0, -1))) {
        entries = [...old, describeAction(before, actions.at(-1)!, gameState)];
      } else {
        entries = replayRecord(makeRecord(gameState, actions))?.entries ?? [];
      }
    }
    set({ ...(isSpectating(get()) ? cleared : turnSelection(gameState, playerColor)), gameState, availableSkillIds, actions, entries });
    if (!isOnline || !playerColor || !roundKey) return;
    if (gameState.gamePhase === GamePhase.PLAYING) forgetGame(roundKey);
    if (gameState.gamePhase === GamePhase.GAME_OVER && entries.length === (gameState.actionCount ?? 0)) {
      saveGame({ id: roundKey, record: makeRecord(gameState, actions), onlineSide: playerColor });
    }
  },

  request(kind) {
    if (isSpectating(get())) return;
    const { gameState, isOnline, ai } = get();
    if (isOnline) return void sendAction({ type: 'request', kind });
    if (!gameState) return;
    const id = get().localGameId;
    if (id && gameState.gamePhase === GamePhase.PLAYING && (kind === 'restart' || kind === 'reselect')) forgetGame(id);
    const chapter = get().chapter;
    if (chapter && kind !== 'undo') {
      if (kind === 'restart') get().startChapter(chapters.indexOf(chapter));
      if (kind === 'reselect') get().openChapters(chapters.indexOf(chapter));
      return;
    }
    switch (kind) {
      case 'undo': return get().undoLastMove();
      case 'restart': return set({ ...cleared, ...emptyLog, localGameId: localId(), gameState: game.restartGame(gameState.players, gameState.mode) });
      case 'reselect': return set({ ...cleared, ...emptyLog, gameState: game.createNewGame(), isHeroSelectionOpen: !ai });
      case 'swap':
        if (ai && !ai.campaign && gameState.gamePhase === GamePhase.GAME_OVER) {
          get().startAiGame({ ...ai, color: ai.color === PlayerColor.RED ? PlayerColor.BLACK : PlayerColor.RED });
        }
        return;
      case 'draw':
        if (!ai) set({ ...cleared, gameState: { ...gameState, gamePhase: GamePhase.GAME_OVER } });
        return;
    }
  },

  surrender() {
    if (isSpectating(get())) return;
    const { isOnline, gameState, ai } = get();
    if (gameState?.gamePhase !== GamePhase.PLAYING) return;
    if (isOnline) return void sendAction({ type: 'surrender' });
    if (ai && !get().chapter) recordBattle(ai, 'loss');
    const loser = ai?.color ?? gameState.currentPlayer;
    const winner = gameState.players.find(p => p.color !== loser)!.color;
    set({ ...cleared, gameState: { ...gameState, gamePhase: GamePhase.GAME_OVER, winner } });
  },

  setHeroSelectionOpen: isHeroSelectionOpen => set({ isHeroSelectionOpen }),
  clearError: () => set({ lastError: null }),
  getCurrentPlayer: () => get().gameState?.currentPlayer ?? null,
  getOpponentPlayer() {
    const { gameState } = get();
    return gameState ? game.getOpponentPlayer(gameState).color : null;
  },
  isCurrentPlayerTurn(piece) {
    const { gameState, playerColor } = get();
    return !isSpectating(get()) && piece.color === gameState?.currentPlayer && (!playerColor || piece.color === playerColor);
  },
  canUndoMove() {
    const store = get();
    if (isSpectating(store)) return false;
    if (store.ai) return !!undoTarget(store);
    return !!store.gameState && undoable(store.gameState);
  },
}));

// Save accepted actions synchronously, including AI replies and partial
// multi-target choices. Replaying a record never calls this live-store path.
if (typeof window !== 'undefined') {
  useGameStore.subscribe((next, prev) => {
    const { localGameId, isOnline, gameState, actions, picker, ai } = next;
    if (!localGameId || isOnline || !gameState || gameState.gamePhase === GamePhase.HERO_SELECTION ||
        (gameState === prev.gameState && picker === prev.picker)) return;
    saveGame({ id: localGameId, record: makeRecord(gameState, actions, next.chapter?.id), ai: ai ?? undefined,
      undos: ai?.campaign ? next.campaignUndosLeft : undefined,
      picker: picker && gameState.gamePhase === GamePhase.PLAYING ? { id: picker.id, chosen: picker.chosen } : undefined });
  });
  usePlayer.subscribe((next, prev) => {
    const store = useGameStore.getState();
    if (next.archiveId !== prev.archiveId && store.localGameId) store.initializeGame();
  });
}
