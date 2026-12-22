import { PieceType as P } from '../types/game';
import type { BoardAction } from './ai/settings';
import type { Chapter } from './story';
import { sameSquare, sameTarget } from './skillTargets';

const move = (x: number, y: number, tx: number, ty: number): BoardAction =>
  ({ type: 'move', from: { x, y }, to: { x: tx, y: ty } });
const pass: BoardAction = { type: 'skip' };
const swap = (piece: string): BoardAction =>
  ({ type: 'skill', skillId: 'hanxin_yongbing', target: { pieceIds: ['red-pawn-13', piece] } });

interface Tactics {
  difficulty: string;
  clue: string;
  // One row per red turn. The final entry is Black's prepared response.
  defense: BoardAction[][];
}

export interface Puzzle extends Tactics {
  theme: number;
  number: string;
}

function matches(a: BoardAction, b: BoardAction) {
  if (a.type === 'move') return b.type === 'move' && sameSquare(a.from, b.from) && sameSquare(a.to, b.to);
  if (a.type === 'skill') return b.type === 'skill' && a.skillId === b.skillId && sameTarget(a.target ?? {}, b.target ?? {});
  return b.type === 'skip';
}

// Match the complete prefix, including optional skills and passes. The first
// deviation goes back to normal search. Winning never depends on matching a line.
export function preparedReply(puzzle: Puzzle, history: BoardAction[]) {
  let i = 0;
  for (const turn of puzzle.defense) {
    for (const action of turn.slice(0, -1)) {
      if (!history[i] || !matches(history[i++], action)) return;
    }
    const reply = turn[turn.length - 1];
    if (i === history.length) return reply;
    if (!matches(history[i++], reply)) return;
  }
  return undefined;
}

type PuzzleLevel = Omit<Chapter, 'puzzle'> & { puzzle: Tactics };
const original: PuzzleLevel[] = [
  {
    id: 'hongmen-sacrifice', title: '鸿门赴宴', heroId: 'fankuai', boss: 'xiangyu', turns: 3,
    story: '鸿门宴上，楚军在中路设下两道关隘。樊哙只有一次拔剑的机会。',
    hint: '中路有两枚黑子。哪一枚能用技能移走？怎样引开另一枚？',
    aftermath: '红车沉底吃炮，红马护住落点，逼士离开中路。此时再用「舞剑」撤去双马，红帅飞将。若先撤马，黑将就能亲自吃车。',
    red: [[P.KING,4,7], [P.CHARIOT,0,5], [P.HORSE,1,1]],
    black: [[P.KING,4,0], [P.CANNON,3,4], [P.ADVISOR,4,1], [P.ADVISOR,5,0], [P.HORSE,4,4]],
    puzzle: {
      difficulty: '进阶', clue: '红车不必活到最后。先把黑炮逼到底线，车吃炮后，谁能吃回这辆车？',
      defense: [
        [move(0,5,0,0), pass, move(3,4,3,0)],
        [move(0,0,3,0), pass, move(4,1,3,0)],
      ],
    },
  },
  {
    id: 'chencang-decoy', title: '暗度陈仓', heroId: 'hanxin', boss: 'xiangyu', turns: 3,
    story: '栈道已断，韩信手中再无兵符。汉军只剩一枚孤兵，远在侧翼，如何叩开中军大门？',
    hint: '哪枚红子能一步抵达将前？它自己能叫将吗？',
    aftermath: '红炮抵近黑将后，用「用兵」换上孤兵。黑将若吃兵，就会露出飞将线。士来吃兵则堵住了黑将的退路，红车可沉底追杀。',
    red: [[P.KING,4,8], [P.CHARIOT,2,6], [P.PAWN,1,1], [P.CANNON,4,5]],
    black: [[P.KING,4,0], [P.ADVISOR,5,2], [P.CHARIOT,8,7]],
    puzzle: {
      difficulty: '进阶', clue: '把孤兵送到黑将面前。先算黑士吃兵后的底线，再算黑将左右避让的退路。',
      defense: [
        [move(4,5,4,1), swap('red-cannon-9'), move(5,2,4,1)],
        [move(2,6,2,0), move(4,0,3,0)],
      ],
    },
  },
  {
    id: 'pengcheng-horse', title: '彭城反击', heroId: 'xiangyu', boss: 'hanxin', turns: 4,
    story: '汉军兵符用尽，仍有士象守宫。项羽的轻骑已绕到敌后，偏偏前路横着自家步兵。',
    hint: '若先动兵，黑将能往哪里逃？想想马能不能越过这枚兵。',
    aftermath: '借「霸王」越过己兵，先跳马将军，再让马落到底线做炮架。等黑将离开底线，过河兵用「背水」连进两步，把它赶回炮口。',
    red: [[P.KING,3,9], [P.CANNON,1,0], [P.PAWN,2,3], [P.HORSE,3,3]],
    black: [[P.KING,3,1], [P.HORSE,3,6], [P.ADVISOR,4,1], [P.ADVISOR,5,2], [P.CANNON,5,6], [P.ELEPHANT,8,4]],
    puzzle: {
      difficulty: '困难', clue: '底炮缺一座炮架。试试先用马将军，再让这匹马帮炮将军。',
      defense: [
        [move(3,3,1,2), move(3,1,3,0)],
        [move(1,2,2,0), move(3,0,3,1)],
        [move(2,3,2,2), move(2,2,2,1), move(3,1,3,0)],
      ],
    },
  },
  {
    id: 'xingyang-pin', title: '荥阳突围', heroId: 'liubang', boss: 'xiangyu', turns: 5,
    story: '荥阳城外，一枚汉兵深入敌阵。楚骑在侧，刘邦要亲自出城，把这枚孤兵变成诱饵。',
    hint: '「亲征」不能让两将直接照面。哪枚棋子能先挡住两将，随后又威胁黑将？',
    aftermath: '先用「更衣」走出九宫，与红兵同列。车沉底逼将离开底线，再用「亲征」锁将。黑马吃兵后，弃车引马，打通飞将线。',
    red: [[P.KING,3,9], [P.CHARIOT,0,6], [P.PAWN,2,2], [P.HORSE,8,5]],
    black: [[P.KING,5,0], [P.ADVISOR,3,2], [P.ADVISOR,5,2], [P.CANNON,5,4], [P.HORSE,6,2]],
    puzzle: {
      difficulty: '困难', clue: '先把黑将逼到离红兵一步的位置，再拉出宫。若马来吃兵，试着让它不得不去吃车。',
      defense: [
        [move(3,9,2,9), move(6,2,4,3)],
        [move(0,6,0,0), move(5,0,5,1)],
        [{ type: 'skill', skillId: 'liubang_qinzheng' }, move(4,3,2,2)],
        [move(0,0,0,1), move(2,2,0,1)],
      ],
    },
  },
  {
    id: 'jingxing-relay', title: '井陉奇兵', heroId: 'hanxin', boss: 'xiangyu', turns: 5,
    story: '背水一战，兵符已尽。楚营的两名守士分列两翼。汉军只有一门孤炮，能否借敌军之力攻破两翼？',
    hint: '两边的士既能护将，也能当炮架。若一边撤士，谁能补上这个位置？',
    aftermath: '平炮借右士叫将，当回合就用「用兵」交换兵马。士撤，兵补炮架。马再从左翼将军，逼黑将走到另一名士的身后。',
    red: [[P.KING,4,8], [P.CANNON,0,5], [P.PAWN,1,3], [P.HORSE,6,3]],
    black: [[P.KING,5,0], [P.ADVISOR,3,2], [P.ADVISOR,5,2], [P.ELEPHANT,6,4], [P.CANNON,8,5]],
    puzzle: {
      difficulty: '险局', clue: '先照将，再趁回合结束时把马送到左翼。换过去的兵和马都要各自接上一将。',
      defense: [
        [move(0,5,5,5), swap('red-horse-1'), move(5,2,4,1)],
        [move(6,3,5,3), move(5,0,4,0)],
        [move(1,3,2,1), move(4,0,3,0)],
        [move(5,5,3,5), move(3,0,3,1)],
      ],
    },
  },
  {
    id: 'gaixia-battery', title: '垓下合围', heroId: 'zhangliang', boss: 'xiangyu', turns: 5,
    story: '四面楚歌，楚将仍有车、马、士、象层层相护。张良手中只剩一道军令，须用在最紧要的一刻。',
    hint: '车沉底后，若黑车来挡，急着吃车会让哪枚守子回防？',
    aftermath: '先不吃拦路的车，跳马将军，逼黑将离开中路。再吃车将军，把黑将赶到士旁。「决胜」走帅，接「运筹」调炮，再平炮借士杀将。',
    red: [[P.KING,3,8], [P.HORSE,0,0], [P.CANNON,2,2], [P.CHARIOT,8,5]],
    black: [[P.KING,4,0], [P.ADVISOR,4,1], [P.ADVISOR,5,2], [P.ELEPHANT,4,2], [P.HORSE,2,1], [P.CHARIOT,6,3]],
    puzzle: {
      difficulty: '绝境', clue: '先用马将军，再吃车。等黑将走到士旁，想想「决胜」能让炮在同一回合走几次。',
      defense: [
        [move(8,5,8,0), move(6,3,6,0)],
        [move(0,0,2,1), move(4,0,5,0)],
        [move(8,0,6,0), move(5,0,5,1)],
        [{ type: 'skill', skillId: 'zhangliang_juesheng' }, move(3,8,3,7), move(2,2,2,3), move(2,3,5,3), move(4,1,3,0)],
      ],
    },
  },
];

const batteries: PuzzleLevel[] = [
  {
    id: 'borrow-king', title: '借将搭台', heroId: 'liubang', boss: 'xiangyu', turns: 4,
    story: '楚将在底线，身旁的士护住了左翼。刘邦要让这枚士自己让出位置，再把楚将请回来。',
    hint: '车能控住将的落脚处。先别急着用「亲征」，想想底线上的士该往哪里走。',
    aftermath: '炮沉底借士将军，逼士回中。再用「亲征」把黑将拉到车前，红帅护车，黑将只得退回中路。红车进底，正好给炮搭架。',
    red: [[P.KING,3,8], [P.CANNON,0,4], [P.CHARIOT,3,1]],
    black: [[P.KING,4,0], [P.ADVISOR,3,0], [P.HORSE,6,1], [P.CHARIOT,6,4]],
    puzzle: {
      difficulty: '困难', clue: '左炮沉底逼士回中，再拉将。黑将退回后，试着让车占住刚才士的位置。',
      defense: [
        [move(0,4,0,0), move(3,0,4,1)],
        [{ type: 'skill', skillId: 'liubang_qinzheng' }, move(3,0,4,0)],
        [move(3,1,3,0), move(4,0,5,0)],
      ],
    },
  },
  {
    id: 'patient-pawn', title: '悬兵待发', heroId: 'xiangyu', boss: 'hanxin', turns: 5,
    story: '项羽的孤兵刚过河。汉营两士轮番挡炮，进兵太快，反倒会放走黑将。',
    hint: '过河兵可以只走一步。哪一步能架好炮，再走反而会坏事？',
    aftermath: '先平炮借士叫将。士撤，兵横走一步便停，再次架炮。等士回来挡炮，红马吃掉另一士逼将退底，兵再连进两步吃士，接替它做炮架。',
    red: [[P.KING,4,8], [P.CANNON,3,5], [P.PAWN,4,4], [P.HORSE,2,2]],
    black: [[P.KING,5,1], [P.ADVISOR,3,0], [P.ADVISOR,5,2], [P.ELEPHANT,8,2], [P.CHARIOT,2,7]],
    puzzle: {
      difficulty: '险局', clue: '右士撤走后，兵横移到炮前，点「跳过」。接着让马吃左士，最后再让兵吃右士。',
      defense: [
        [move(3,5,5,5), move(5,2,4,1)],
        [move(4,4,5,4), pass, move(4,1,5,2)],
        [move(2,2,3,0), move(5,1,5,0)],
        [move(5,4,5,3), move(5,3,5,2), move(5,0,5,1)],
      ],
    },
  },
  {
    id: 'twin-cannons', title: '双炮叠影', heroId: 'hanxin', boss: 'xiangyu', turns: 5,
    story: '黑将近在咫尺，贴身的炮却打不到它。楚马正等着封路，韩信要把这条窄路交给两门炮。',
    hint: '将前的炮若换成兵，谁会被迫离开原位？先给红帅找个能封住中路的位置。',
    aftermath: '红帅占中，「用兵」把贴将炮换成兵。另一炮平过来借兵将军，黑马只得堵炮。兵吃马引将吃回，换到侧翼的炮再平回来，双炮重叠收官。',
    red: [[P.KING,3,8], [P.CANNON,6,4], [P.CANNON,3,3], [P.PAWN,6,3]],
    black: [[P.KING,3,2], [P.ADVISOR,5,0], [P.ADVISOR,5,2], [P.ELEPHANT,6,0], [P.HORSE,2,4]],
    puzzle: {
      difficulty: '绝境', clue: '帅平中，兵换贴将炮。右侧下方的炮先来，等兵吃马、黑将吃兵后，另一炮再来。',
      defense: [
        [move(3,8,4,8), swap('red-cannon-10'), move(3,2,3,1)],
        [move(6,4,3,4), move(2,4,3,2)],
        [move(3,3,3,2), move(3,1,3,2)],
        [move(6,3,3,3), move(3,2,3,1)],
      ],
    },
  },
];

const counters: PuzzleLevel[] = [
  {
    id: 'sword-relief', title: '撤车腾马', heroId: 'fankuai', boss: 'xiangyu', turns: 4,
    story: '楚车直指红帅。樊哙的马看似绕远，恰能把黑将从底线赶回炮口。',
    hint: '如何解将又不耽误出马？想想「舞剑」值得用在哪一对棋子上。',
    aftermath: '「舞剑」撤掉双车解将，马连跳两次，把黑将逼回原处。炮再进到马后，黑将守在原线就挨炮，退回底线则落入马口。',
    red: [[P.KING,4,7], [P.CHARIOT,2,3], [P.CANNON,8,6], [P.HORSE,4,4]],
    black: [[P.KING,5,1], [P.CHARIOT,4,5], [P.ADVISOR,5,2], [P.ADVISOR,3,2], [P.HORSE,3,4]],
    puzzle: {
      difficulty: '困难', clue: '撤车后，马先向右上跳到黑宫外，再跳到底线下方一格。炮和马要在同一横线。',
      defense: [
        [{ type: 'skill', skillId: 'fankuai_wujian', target: { pieceIds: ['red-chariot-0', 'black-chariot-0'] } },
          move(4,4,6,3), move(5,1,5,0)],
        [move(6,3,7,1), move(5,0,5,1)],
        [move(8,6,8,1), move(5,1,5,0)],
      ],
    },
  },
  {
    id: 'edge-pawn', title: '底兵横刀', heroId: 'xiangyu', boss: 'xiangyu', turns: 4,
    story: '黑马直扑红帅，黑车随时准备回防。红兵再走一步就到底了，它还能怎么追将？',
    hint: '先找一步既能解将又能将军的棋。黑车拦住后，先看底线，别忙着兑车。',
    aftermath: '车吃马解将，逼黑车回防。兵吃掉底士，再横走一步叫将，把黑将赶离底线。此时车吃车，黑将再进就被红马截住。',
    red: [[P.KING,4,9], [P.PAWN,3,1], [P.HORSE,6,0], [P.CHARIOT,3,7]],
    black: [[P.KING,5,0], [P.HORSE,5,7], [P.ADVISOR,3,0], [P.ADVISOR,3,2], [P.CHARIOT,8,6]],
    puzzle: {
      difficulty: '险局', clue: '车吃马后，用「背水」先吃底士再横逼黑将。等黑将离开底线，再吃拦路车。',
      defense: [
        [move(3,7,5,7), move(8,6,5,6)],
        [move(3,1,3,0), move(3,0,4,0), move(5,0,5,1)],
        [move(5,7,5,6), move(5,1,5,2)],
      ],
    },
  },
  {
    id: 'double-command', title: '两度运筹', heroId: 'zhangliang', boss: 'hanxin', turns: 4,
    story: '黑车已压到红方底线。张良既要避开车锋，又要在这一个回合内，把远在左翼的炮运到右翼。',
    hint: '「决胜」之后仍可正常走帅。如果两次都走帅，能用几次「运筹」？',
    aftermath: '「决胜」走帅，调炮离开底线。再走帅，第二次「运筹」把炮调到右士身后。黑将移到中路，走帅调马再将。最后平炮借马，黑车反将也来不及。',
    red: [[P.KING,4,9], [P.CANNON,1,0], [P.HORSE,2,4]],
    black: [[P.KING,5,0], [P.CHARIOT,1,9], [P.ADVISOR,4,1], [P.ADVISOR,5,2]],
    puzzle: {
      difficulty: '绝境', clue: '点「决胜」，两次进帅各调一次炮，先退三格再平到右士后。下一回合退帅调马，用马做最后的炮架。',
      defense: [
        [{ type: 'skill', skillId: 'zhangliang_juesheng' }, move(4,9,4,8), move(1,0,1,3),
          move(4,8,4,7), move(1,3,5,3), move(5,0,4,0)],
        [move(4,7,4,8), move(2,4,3,2), move(4,0,3,0)],
        [move(5,3,3,3), move(1,9,4,9)],
      ],
    },
  },
];

export const puzzleThemes = [
  { title: '引敌离位', levels: original.slice(0, 3) },
  { title: '连环设伏', levels: original.slice(3) },
  { title: '借炮破阵', levels: batteries },
  { title: '解围反击', levels: counters },
].map(({ title, levels }, theme) => ({
  title,
  levels: levels.map((level, i) => ({
    ...level, puzzle: { ...level.puzzle, theme, number: (theme + 1) + '-' + (i + 1) },
  })),
}));

// IDs belong to the saved games. Chapter and level numbers are for display only.
export const puzzles = puzzleThemes.flatMap(theme => theme.levels);
