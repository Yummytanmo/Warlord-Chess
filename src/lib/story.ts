import { GamePhase, PieceType as P, PlayerColor, type GameState } from '../types/game';
import { puzzles, type Puzzle } from './storyPuzzles';
import { type AiSettings } from './ai/settings';
import { type GameManager } from './gameManager';
import { getHeroById, createHeroCopy } from './heroes';

type Army = [P, number, number][];
export interface Chapter {
  id: string;
  title: string;
  story: string;
  objective?: string;
  hint: string;
  aftermath: string;
  turns: number;
  heroId: string;
  boss: AiSettings['boss'];
  red: Army;
  black: Army;
  puzzle?: Puzzle;
  goal?: 'capture' | 'escape' | 'raid';
}

// Coordinates are board intersections, viewed from red. A chapter is a standalone
// position, so absent pieces cannot be brought back by a resurrection skill.
export const drills: Chapter[] = [
  {
    id: 'hongmen', title: '鸿门赴宴', heroId: 'fankuai', boss: 'xiangyu', turns: 1, goal: 'capture',
    story: '帐中剑光一闪，帐外战马封门。樊哙掀帘而入，要为沛公抢出一条生路。',
    objective: '本回合吃掉黑车。',
    hint: '先用「舞剑」移除双方的马，再沿左路出车。',
    aftermath: '车阵已破，沛公趁隙脱身。下一步，汉军要从陈仓出关。',
    red: [[P.KING,4,9], [P.CHARIOT,1,7], [P.HORSE,7,9], [P.PAWN,4,6], [P.ADVISOR,3,9]],
    black: [[P.KING,4,0], [P.CHARIOT,1,2], [P.HORSE,1,5], [P.PAWN,6,3], [P.ADVISOR,5,0]],
  },
  {
    id: 'chencang', title: '暗度陈仓', heroId: 'hanxin', boss: 'xiangyu', turns: 1,
    story: '栈道上的斧凿声仍未停歇，韩信已将一门孤炮运至关前。只缺一座炮架。',
    objective: '本回合吃掉黑将。',
    hint: '用「点兵」在红炮和黑将之间放一兵。炮架只需一个。',
    aftermath: '炮声一响，关门洞开。汉军东进，直抵彭城。',
    red: [[P.KING,3,9], [P.CANNON,4,8], [P.HORSE,7,7], [P.PAWN,2,4]],
    black: [[P.KING,4,0], [P.CHARIOT,8,3], [P.ADVISOR,3,0], [P.PAWN,6,3], [P.HORSE,1,2]],
  },
  {
    id: 'pengcheng', title: '彭城反击', heroId: 'xiangyu', boss: 'liubang', turns: 1,
    story: '视角转到楚营。风沙蔽日，楚军轻骑绕至汉军背后。一枚过河兵已经逼近中军。',
    objective: '本回合吃掉黑将。',
    hint: '过河兵可连走两步。先横吃将前的士，再向前吃将。',
    aftermath: '楚军夺回彭城，汉军沿河西撤。下一战，换你护送汉王突围。',
    red: [[P.KING,4,9], [P.PAWN,3,1], [P.PAWN,6,5], [P.HORSE,2,6], [P.CANNON,7,6]],
    black: [[P.KING,4,0], [P.ADVISOR,4,1], [P.PAWN,4,4], [P.CHARIOT,8,6], [P.ELEPHANT,2,0]],
  },
  {
    id: 'xingyang', title: '荥阳突围', heroId: 'liubang', boss: 'xiangyu', turns: 2, goal: 'escape',
    story: '荥阳粮道告急。夜色中，刘邦换下王服，准备从九宫西侧穿过楚军的包围。',
    objective: '两个己方回合内，让红帅走出九宫左边界。',
    hint: '「更衣」让帅能出宫。红帅连续两回合各向左走一格即可。',
    aftermath: '汉王突出重围，转守成皋。北方的韩信也已渡过黄河。',
    red: [[P.KING,4,8], [P.PAWN,4,5], [P.ADVISOR,5,9], [P.CHARIOT,0,9], [P.ELEPHANT,6,9]],
    black: [[P.KING,4,0], [P.PAWN,6,4], [P.HORSE,7,5], [P.CHARIOT,8,7], [P.ADVISOR,5,0]],
  },
  {
    id: 'jingxing', title: '井陉奇兵', heroId: 'hanxin', boss: 'xiangyu', turns: 2, goal: 'raid',
    story: '韩信把主力列在水边，却留了一队轻骑绕向敌营。敌军把车堵在后方，换阵的时机只有一次。',
    objective: '两个己方回合内把红车送到黑方底线。',
    hint: '中兵连续两回合各进一步，第一回合点「结束回合」。兵抵底线后发动「用兵」，将兵和车换位。',
    aftermath: '奇兵得手，山口已通。楚汉两军终在垓下相遇。',
    red: [[P.KING,3,9], [P.PAWN,4,2], [P.CHARIOT,0,9], [P.HORSE,0,7], [P.CANNON,1,9]],
    black: [[P.KING,5,0], [P.PAWN,6,4], [P.HORSE,7,4], [P.PAWN,1,4], [P.ELEPHANT,2,0]],
  },
  {
    id: 'gaixia', title: '垓下合围', heroId: 'zhangliang', boss: 'xiangyu', turns: 1,
    story: '四面楚歌渐起，楚营只剩中路一线。张良还握着最后一道军令，能否在天亮前合围？',
    objective: '本回合吃掉黑将。',
    hint: '先发动「决胜」走帅，用「运筹」把左炮移到中兵后面，最后隔兵吃将。',
    aftermath: '营火渐熄，楚河汉界重归平静。六战皆捷，可在棋局复盘中重看妙手。',
    red: [[P.KING,4,9], [P.PAWN,4,6], [P.CANNON,1,7], [P.HORSE,7,9], [P.ADVISOR,5,9]],
    black: [[P.KING,4,0], [P.ADVISOR,3,0], [P.ADVISOR,5,0], [P.HORSE,6,4], [P.CHARIOT,8,3]],
  },
];

// Keep drill ids stable so existing records and replays use their original boards.
export const chapters = [...puzzles, ...drills];
export function routeFor(chapter: Chapter) {
  return chapter.puzzle ? puzzles : drills;
}

export function storyPosition(game: GameManager, chapter: Chapter) {
  let state = game.createNewGame();
  for (const [i, id] of [chapter.heroId, chapter.boss].entries()) {
    state = game.selectHero(state, state.players[i].id, createHeroCopy(getHeroById(id)!));
  }
  // In a composed position Han Xin has already spent his opening markers.
  if (chapter.puzzle && state.markers) {
    for (const player of state.players) {
      if (player.hero.id === 'hanxin') state.markers[player.color] = 0;
    }
  }
  state.board.clear();
  for (const [i, army] of [chapter.red, chapter.black].entries()) {
    const player = state.players[i];
    const reserve = [...player.pieces];
    player.pieces = army.map(([type, x, y]) => {
      const index = reserve.findIndex(p => p.type === type);
      if (index < 0 || state.board.getPiece({ x, y })) throw Error('战役布阵错误');
      const [piece] = reserve.splice(index, 1);
      state.board.setPiece({ x, y }, piece);
      return piece;
    });
  }
  state.inCheck = game.isPlayerInCheck(state, state.currentPlayer);
  return state;
}

export function storyTurn(state: GameState) {
  return 1 + Math.floor((state.turnNumber ?? 0) / 2);
}

// Apply objectives only to the new position returned by playAction. Keep its
// identity so GameManager's undo chain still points at the preceding position.
export function settleChapter(chapter: Chapter, state: GameState) {
  const last = state.moveHistory.at(-1);
  const success = chapter.goal === 'escape' ? state.players[0].pieces.some(p => p.type === P.KING && p.isAlive && p.position.x < 3)
    : chapter.goal === 'raid' ? state.players[0].pieces.some(p => p.type === P.CHARIOT && p.isAlive && p.position.y === 0)
    : chapter.goal === 'capture' ? last?.piece.color === PlayerColor.RED && last.capturedPiece?.type === P.CHARIOT
    : state.winner === PlayerColor.RED;
  if (success) {
    state.winner = PlayerColor.RED;
    state.endReason = '战役目标达成';
  } else if (state.gamePhase === GamePhase.GAME_OVER || (state.turnNumber ?? 0) >= chapter.turns * 2 - 1) {
    state.winner = PlayerColor.BLACK;
    state.endReason ??= chapter.puzzle ? '回合用尽' : '未达成战役目标';
  } else return;
  state.gamePhase = GamePhase.GAME_OVER;
}
