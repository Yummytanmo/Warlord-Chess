import { PieceType as P } from '../types/game';
import type { BoardAction } from './ai/settings';
import type { Chapter } from './story';
import { sameSquare, sameTarget } from './skillTargets';

const move = (x: number, y: number, tx: number, ty: number): BoardAction =>
  ({ type: 'move', from: { x, y }, to: { x: tx, y: ty } });
const pass: BoardAction = { type: 'skip' };
const swap = (piece: string): BoardAction =>
  ({ type: 'skill', skillId: 'hanxin_yongbing', target: { pieceIds: ['red-pawn-13', piece] } });

export interface Puzzle {
  difficulty: string;
  clue: string;
  // One row per red turn. The final entry is Black's prepared response.
  defense: BoardAction[][];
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

export const puzzles: (Chapter & { puzzle: Puzzle })[] = [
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
