import {
  Move,
  MoveValidationResult,
  MoveValidator,
  GameState,
  Position,
  Piece,
  PieceType,
  PlayerColor,
  Player
} from '../types/game.js';
import { RuleContext } from '../types/rules.js';
import { isHanxinMirrorOpening } from './heroes.js';

/**
 * 象棋移动规则验证器
 * 实现各种棋子的移动逻辑验证，集成武将技能系统
 */
export class ChessMoveValidator implements MoveValidator {
  /**
   * 验证移动是否合法
   */
  validateMove(move: Move, gameState: GameState, ruleContext?: RuleContext): MoveValidationResult {
    if (gameState.mode !== 'classic') return this.validatePattern(move, gameState, ruleContext);
    const valid = this.validatePattern(move, gameState);
    if (!valid.isValid) return valid;
    const { piece, from, to } = move;
    if (gameState.board.getPiece(to)?.type === PieceType.KING) {
      return { isValid: false, reason: '经典象棋以将死或困毙取胜，不能直接吃将' };
    }

    // Test the resulting board, including removed attackers, opened files and new cannon screens.
    const board = gameState.board.clone();
    board.setPiece(from, null);
    board.setPiece(to, { ...piece });
    const king = board.getPiecesByColor(piece.color).find(p => p.type === PieceType.KING);
    if (!king) return { isValid: false, reason: '己方将帅不在棋盘上' };
    const attacker = this.classicAttacker({ ...gameState, board }, king);
    if (!attacker) return valid;
    return { isValid: false, kingUnsafe: true, reason: attacker.type === PieceType.KING
      ? '将帅不能照面' : gameState.inCheck ? '被将军时必须先解将' : '不能让己方将帅受攻击' };
  }

  // Attack patterns include the flying general. Testing legal moves here would recurse.
  classicAttacker(state: GameState, target: Piece) {
    return state.board.getAllPieces().find(piece => piece.color !== target.color &&
      this.validatePattern({ from: piece.position, to: target.position, piece, timestamp: 0 }, state).isValid);
  }

  private validatePattern(move: Move, gameState: GameState, ruleContext?: RuleContext): MoveValidationResult {
    const { from, to, piece } = move;
    const { board } = gameState;

    // 基础验证
    if (!board.isValidPosition(from) || !board.isValidPosition(to)) {
      return { isValid: false, reason: '移动位置超出棋盘范围' };
    }

    if (from.x === to.x && from.y === to.y) {
      return { isValid: false, reason: '起始位置和目标位置相同' };
    }

    // 验证棋子是否存在于起始位置
    const pieceAtFrom = board.getPiece(from);
    if (!pieceAtFrom || pieceAtFrom.id !== piece.id) {
      return { isValid: false, reason: '起始位置没有指定的棋子' };
    }

    // 验证目标位置
    const pieceAtTo = board.getPiece(to);
    if (pieceAtTo && pieceAtTo.color === piece.color) {
      return { isValid: false, reason: '目标位置有己方棋子' };
    }
    if (pieceAtTo?.type === PieceType.KING && piece.color === PlayerColor.RED && isHanxinMirrorOpening(gameState)) {
      return { isValid: false, reason: '双韩信对局中，红方首手不能吃将' };
    }

    // 获取当前玩家
    const currentPlayer = gameState.players.find(p => p.color === piece.color);

    // 根据棋子类型验证移动规则
    switch (piece.type) {
      case PieceType.KING:
        return this.validateKingMove(from, to, piece, board, currentPlayer, ruleContext);
      case PieceType.ADVISOR:
        return this.validateAdvisorMove(from, to, piece, board, currentPlayer, ruleContext);
      case PieceType.ELEPHANT:
        return this.validateElephantMove(from, to, piece, board, currentPlayer, ruleContext);
      case PieceType.HORSE:
        return this.validateHorseMove(from, to, piece, gameState, currentPlayer, ruleContext);
      case PieceType.CHARIOT:
        return this.validateChariotMove(from, to, piece, board, ruleContext);
      case PieceType.CANNON:
        return this.validateCannonMove(from, to, piece, board, ruleContext);
      case PieceType.PAWN:
        return this.validatePawnMove(from, to, piece, board, ruleContext);
      default:
        return { isValid: false, reason: '未知的棋子类型' };
    }
  }

  private validateKingMove(from: Position, to: Position, piece: Piece, board: GameState['board'], player?: Player, ruleContext?: RuleContext): MoveValidationResult {
    // 飞将不受九宫和「亲征」限制，只可吃同列、无遮挡的敌将。
    if (from.x === to.x && board.getPiece(to)?.type === PieceType.KING && !board.isPathBlocked(from, to)) {
      return { isValid: true };
    }
    if (player?.kingLocked) return { isValid: false, reason: '被亲征锁住的将帅只能飞将' };

    const dx = Math.abs(to.x - from.x);
    const dy = Math.abs(to.y - from.y);

    if (!((dx === 1 && dy === 0) || (dx === 0 && dy === 1))) {
      return { isValid: false, reason: '除飞将外，将帅只能横走或直走一格' };
    }

    // 检查更衣技能：将可以出九宫
    if (ruleContext?.moveRules.king.canLeavePalace) {
      return { isValid: true, reason: '更衣技能：将可以出九宫' };
    }

    // 必须在九宫内
    if (!board.isInPalace(to, piece.color)) {
      return { isValid: false, reason: '将/帅不能离开九宫' };
    }

    return { isValid: true };
  }

  /**
   * 验证士的移动
   * 只能在九宫内斜走，每次只能走一格
   */
  private validateAdvisorMove(from: Position, to: Position, piece: Piece, board: any, _player?: Player, ruleContext?: RuleContext): MoveValidationResult {
    // 检查鸿门技能：士可以出九宫但不能过河
    if (ruleContext?.moveRules.advisor.canLeavePalace) {
      // 鸿门技能：士可以出九宫但不能过河
      if (board.hasRiverCrossed(to, piece.color)) {
        return { isValid: false, reason: '鸿门技能：士不能过河' };
      }

      // 只能斜走一格
      const dx = Math.abs(to.x - from.x);
      const dy = Math.abs(to.y - from.y);
      if (dx === 1 && dy === 1) {
        return { isValid: true, reason: '鸿门技能：士可以出九宫' };
      }
      return { isValid: false, reason: '士只能斜走一格' };
    }

    // 必须在九宫内
    if (!board.isInPalace(to, piece.color)) {
      return { isValid: false, reason: '士不能离开九宫' };
    }

    // 只能斜走一格
    const dx = Math.abs(to.x - from.x);
    const dy = Math.abs(to.y - from.y);

    if (dx === 1 && dy === 1) {
      return { isValid: true };
    }

    return { isValid: false, reason: '士只能斜走一格' };
  }

  /**
   * 验证象的移动
   * 只能斜走两格（田字格），不能过河，不能被象心阻挡
   */
  private validateElephantMove(from: Position, to: Position, piece: Piece, board: any, _player?: Player, ruleContext?: RuleContext): MoveValidationResult {
    // 不能过河
    if (board.hasRiverCrossed(to, piece.color)) {
      return { isValid: false, reason: '象不能过河' };
    }

    // 只能走田字格（斜走两格）
    const dx = to.x - from.x;
    const dy = to.y - from.y;

    if (Math.abs(dx) !== 2 || Math.abs(dy) !== 2) {
      return { isValid: false, reason: '象只能走田字格' };
    }

    // 检查象心是否被阻挡
    const elephantHeartX = from.x + dx / 2;
    const elephantHeartY = from.y + dy / 2;
    const elephantHeart = { x: elephantHeartX, y: elephantHeartY };

    if (board.getPiece(elephantHeart)) {
      // 检查规则上下文是否允许忽略象心阻挡
      if (ruleContext?.moveRules.elephant.ignoreHeartBlock) {
        // 允许忽略象心
      } else {
        return { isValid: false, reason: '象眼被塞（象心有棋子）' };
      }
    }

    return { isValid: true };
  }

  /**
   * 验证马的移动
   * 走日字格，可能被拌马腿
   */
  private validateHorseMove(from: Position, to: Position, _piece: Piece, gameState: GameState, _player?: Player, ruleContext?: RuleContext): MoveValidationResult {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const { board } = gameState;

    // 检查是否是日字格移动
    const isValidLShape = this.isHorseJump(from, to);

    if (!isValidLShape) {
      return { isValid: false, reason: '马只能走日字格' };
    }

    // 检查拌马腿
    let legX: number, legY: number;
    if (Math.abs(dx) === 2) {
      // 横向移动两格，检查横向的拌马腿
      legX = from.x + dx / 2;
      legY = from.y;
    } else {
      // 纵向移动两格，检查纵向的拌马腿
      legX = from.x;
      legY = from.y + dy / 2;
    }

    const legPosition = { x: legX, y: legY };

    const ignoresLeg = ruleContext?.moveRules.horse.ignoreLegBlock &&
      (gameState.heroRulesVersion !== 1 || !board.getPiece(to));
    if (!ignoresLeg && board.getPiece(legPosition)) {
      return { isValid: false, reason: '马被拌腿' };
    }

    return { isValid: true };
  }

  /**
   * 检查移动是否是马的跳跃（日字格移动）
   */
  private isHorseJump(from: Position, to: Position): boolean {
    const dx = Math.abs(to.x - from.x);
    const dy = Math.abs(to.y - from.y);
    return (dx === 2 && dy === 1) || (dx === 1 && dy === 2);
  }

  /**
   * 验证车的移动
   * 只能直线移动，路径不能被阻挡
   */
  private validateChariotMove(from: Position, to: Position, _piece: Piece, board: any, _ruleContext?: RuleContext): MoveValidationResult {
    // 只能直线移动
    if (!board.isOnSameLine(from, to)) {
      return { isValid: false, reason: '车只能直线移动' };
    }

    // 检查路径是否被阻挡
    if (board.isPathBlocked(from, to)) {
      return { isValid: false, reason: '车的移动路径被阻挡' };
    }

    return { isValid: true };
  }

  /**
   * 验证炮的移动
   * 不吃子时直线移动且路径不能被阻挡
   * 吃子时必须隔一个棋子
   */
  private validateCannonMove(from: Position, to: Position, _piece: Piece, board: any, _ruleContext?: RuleContext): MoveValidationResult {
    // 只能直线移动
    if (!board.isOnSameLine(from, to)) {
      return { isValid: false, reason: '炮只能直线移动' };
    }

    const targetPiece = board.getPiece(to);

    if (!targetPiece) {
      // 不吃子，路径必须畅通
      if (board.isPathBlocked(from, to)) {
        return { isValid: false, reason: '炮移动时路径被阻挡' };
      }
    } else {
      // 吃子，必须隔一个棋子
      const piecesInPath = this.countPiecesInPath(from, to, board);
      if (piecesInPath !== 1) {
        return { isValid: false, reason: '炮吃子必须隔一个棋子' };
      }
    }

    return { isValid: true };
  }

  /**
   * 验证兵/卒的移动
   * 未过河只能向前，过河后可以横走
   */
  private validatePawnMove(from: Position, to: Position, piece: Piece, board: any, ruleContext?: RuleContext): MoveValidationResult {
    const dx = to.x - from.x;
    const dy = to.y - from.y;

    const hasRiverCrossed = board.hasRiverCrossed(from, piece.color);

    if (!hasRiverCrossed && ruleContext?.moveRules.pawn.canCrossRiverDirectly && dx === 0 &&
        to.y === (piece.color === PlayerColor.RED ? 4 : 5) && !board.getPiece(to) && !board.isPathBlocked(from, to)) {
      return { isValid: true };
    }

    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      return { isValid: false, reason: '兵/卒只能走一格' };
    }

    if (!hasRiverCrossed) {
      // 未过河，只能向前
      const forwardDirection = piece.color === PlayerColor.RED ? -1 : 1;
      if (dy !== forwardDirection || dx !== 0) {
        return { isValid: false, reason: '兵/卒未过河时只能向前' };
      }
    } else {
      // 已过河，可以横走或继续向前，但不能后退
      if (dx !== 0 && dy !== 0) {
        return { isValid: false, reason: '兵不能斜走' };
      }

      // 不能后退
      const backwardDirection = piece.color === PlayerColor.RED ? 1 : -1;
      if (dy === backwardDirection) {
        return { isValid: false, reason: '兵不能后退' };
      }
    }

    return { isValid: true };
  }

  /**
   * 计算路径中的棋子数量（不包括起点和终点）
   */
  private countPiecesInPath(from: Position, to: Position, board: any): number {
    const dx = Math.sign(to.x - from.x);
    const dy = Math.sign(to.y - from.y);

    let count = 0;
    let currentX = from.x + dx;
    let currentY = from.y + dy;

    while (currentX !== to.x || currentY !== to.y) {
      if (board.getPiece({ x: currentX, y: currentY })) {
        count++;
      }
      currentX += dx;
      currentY += dy;
    }

    return count;
  }

  /**
   * 获取棋子的所有可能移动位置
   */
  getValidMoves(piece: Piece, gameState: GameState, ruleContext?: RuleContext): Position[] {
    const validMoves: Position[] = [];
    const { board } = gameState;

    // 将帅照面、背水和车炮都可能沿直线跨越多格，具体走法由 validateMove 判定。
    const from = piece.position;
    const straight = piece.type === PieceType.KING || piece.type === PieceType.CHARIOT ||
      piece.type === PieceType.CANNON || piece.type === PieceType.PAWN;
    const { width, height } = board.BOARD_SIZE;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (straight ? x !== from.x && y !== from.y : Math.abs(x - from.x) > 2 || Math.abs(y - from.y) > 2) continue;
        const to = { x, y };
        const result = this.validateMove({ from, to, piece, timestamp: 0 }, gameState, ruleContext);
        if (result.isValid) {
          validMoves.push(to);
        }
      }
    }

    return validMoves;
  }
}
