# AI Module API Contract

**Version**: 1.0.0
**Last Updated**: 2026-01-12
**Platforms**: Web, Android

## Overview

This document defines the AI opponent module interface. The AI is shared between Web and Android platforms, providing single-player practice mode with configurable difficulty.

---

## Module Interface

### Main AI Function

```typescript
// packages/ai/src/engine.ts

interface AIEngine {
  /**
   * Calculate the best move for the current game state
   * @param gameState Current game state
   * @param difficulty AI difficulty level
   * @param timeLimit Maximum time to calculate (ms)
   * @returns Promise<AIMove> The chosen move
   */
  calculateMove(
    gameState: GameState,
    difficulty: AIDifficulty,
    timeLimit?: number
  ): Promise<AIMove>;

  /**
   * Determine if AI should activate a hero skill
   * @param gameState Current game state
   * @param difficulty AI difficulty level
   * @returns Promise<SkillDecision | null> Skill to activate, or null
   */
  shouldActivateSkill(
    gameState: GameState,
    difficulty: AIDifficulty
  ): Promise<SkillDecision | null>;

  /**
   * Reset AI state (called when starting new game)
   */
  reset(): void;

  /**
   * Cleanup resources
   */
  dispose(): void;
}
```

---

## Types

### AIMove

```typescript
interface AIMove {
  from: Position;
  to: Position;
  piece: Piece;
  score: number;          // Move evaluation score
  depth: number;          // Search depth used
  calculationTime: number; // Milliseconds
  variation?: AIMove[];   // Principal variation (next moves)
}

interface Position {
  row: number;  // 0-9
  col: number;  // 0-8
}

interface Piece {
  id: string;
  type: PieceType;
  color: 'red' | 'black';
}

type PieceType =
  | 'general'
  | 'advisor'
  | 'elephant'
  | 'horse'
  | 'chariot'
  | 'cannon'
  | 'soldier';
```

### AIDifficulty

```typescript
type AIDifficulty = 'easy' | 'medium' | 'hard';

interface DifficultyConfig {
  easy: {
    searchDepth: 2;           // Plies (half-moves)
    timeLimit: 1000;          // 1 second max
    errorRate: 0.3;           // 30% chance of suboptimal move
    randomness: 0.2;          // Add randomness to evaluations
  };
  medium: {
    searchDepth: 3;
    timeLimit: 2000;          // 2 seconds max
    errorRate: 0.1;           // 10% chance of suboptimal move
    randomness: 0.05;
  };
  hard: {
    searchDepth: 4;
    timeLimit: 5000;          // 5 seconds max
    errorRate: 0.0;           // Always play best move
    randomness: 0.0;
  };
}
```

### SkillDecision

```typescript
interface SkillDecision {
  skillId: SkillId;
  target?: Position | Piece;
  confidence: number;        // 0-1, how confident AI is in this decision
  reasoning: string;         // For debugging/testing
}
```

---

## Algorithm Specification

### Easy Difficulty

**Strategy**: Random + Greedy

```typescript
function calculateEasyMove(gameState: GameState): AIMove {
  // 1. Generate all legal moves
  const legalMoves = generateLegalMoves(gameState);

  // 2. 30% chance: pick random move
  if (Math.random() < 0.3) {
    return randomChoice(legalMoves);
  }

  // 3. Otherwise: pick move with best immediate material gain
  const bestCapture = legalMoves
    .filter(move => move.capturedPiece)
    .sort((a, b) => getPieceValue(b.capturedPiece) - getPieceValue(a.capturedPiece))
    [0];

  return bestCapture || randomChoice(legalMoves);
}
```

**Characteristics**:
- Search depth: 2 plies
- Response time: < 1 second
- Win rate: ~20% against average player

---

### Medium Difficulty

**Strategy**: Minimax with Alpha-Beta Pruning

```typescript
function calculateMediumMove(gameState: GameState): AIMove {
  const depth = 3;
  const timeLimit = 2000;

  // Minimax with alpha-beta pruning
  const [score, move] = minimax(
    gameState,
    depth,
    -Infinity,
    Infinity,
    true
  );

  return {
    ...move,
    score,
    depth,
    calculationTime: Date.now() - startTime,
  };
}

function minimax(
  gameState: GameState,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean
): [number, AIMove] {
  if (depth === 0 || gameState.phase === 'game_over') {
    return [evaluate(gameState), null];
  }

  const moves = generateLegalMoves(gameState);
  let bestMove = null;

  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      const newGameState = applyMove(gameState, move);
      const [eval] = minimax(newGameState, depth - 1, alpha, beta, false);

      if (eval > maxEval) {
        maxEval = eval;
        bestMove = move;
      }
      alpha = Math.max(alpha, eval);
      if (beta <= alpha) break;  // Prune
    }
    return [maxEval, bestMove];
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      const newGameState = applyMove(gameState, move);
      const [eval] = minimax(newGameState, depth - 1, alpha, beta, true);

      if (eval < minEval) {
        minEval = eval;
        bestMove = move;
      }
      beta = Math.min(beta, eval);
      if (beta <= alpha) break;  // Prune
    }
    return [minEval, bestMove];
  }
}
```

**Characteristics**:
- Search depth: 3 plies
- Response time: < 2 seconds
- Win rate: ~40-60% against average player

---

### Hard Difficulty

**Strategy**: Enhanced Minimax + Position Evaluation

```typescript
function calculateHardMove(gameState: GameState): AIMove {
  const depth = 4;
  const timeLimit = 5000;

  // Iterative deepening (return best move found if time runs out)
  let bestMove = null;
  let startTime = Date.now();

  for (let currentDepth = 1; currentDepth <= depth; currentDepth++) {
    const [score, move] = minimax(
      gameState,
      currentDepth,
      -Infinity,
      Infinity,
      true
    );

    bestMove = { ...move, score, depth: currentDepth };

    if (Date.now() - startTime > timeLimit) {
      break;  // Time limit reached
    }
  }

  return {
    ...bestMove,
    calculationTime: Date.now() - startTime,
  };
}

function evaluate(gameState: GameState): number {
  let score = 0;

  // 1. Material balance
  score += evaluateMaterial(gameState);

  // 2. Piece position bonus (e.g., central control)
  score += evaluatePositions(gameState);

  // 3. King safety
  score += evaluateKingSafety(gameState);

  // 4. Mobility (number of legal moves)
  score += evaluateMobility(gameState);

  return score;
}

function evaluateMaterial(gameState: GameState): number {
  const pieceValues = {
    general: 10000,
    chariot: 900,
    cannon: 450,
    horse: 400,
    elephant: 200,
    advisor: 200,
    soldier: 100,
  };

  let score = 0;
  for (const [key, piece] of gameState.board.pieces) {
    const value = pieceValues[piece.type];
    score += piece.color === 'black' ? value : -value;
  }
  return score;
}

function evaluatePositions(gameState: GameState): number {
  // Bonus for pieces in advantageous positions
  // e.g., soldiers across river, horses not blocked
  return 0;  // Simplified
}

function evaluateKingSafety(gameState: GameState): number {
  // Penalty for exposed king
  return 0;  // Simplified
}

function evaluateMobility(gameState: GameState): number {
  // Bonus for having more legal moves
  return 0;  // Simplified
}
```

**Characteristics**:
- Search depth: 4 plies (iterative deepening)
- Response time: < 5 seconds
- Win rate: ~60-80% against average player

---

## Skill Usage AI

### Skill Activation Decision

```typescript
async function shouldActivateSkill(
  gameState: GameState,
  difficulty: AIDifficulty
): Promise<SkillDecision | null> {
  const heroId = gameState.heroes.black;  // Assume AI plays black
  const skills = getAvailableSkills(heroId, gameState);

  // Filter skills on cooldown
  const availableSkills = skills.filter(
    skill => skill.currentCooldown === 0
  );

  if (availableSkills.length === 0) {
    return null;
  }

  // Choose skill based on difficulty
  switch (difficulty) {
    case 'easy':
      // 20% chance to activate random skill
      if (Math.random() < 0.2) {
        return {
          skillId: randomChoice(availableSkills).skillId,
          confidence: 0.5,
          reasoning: 'Random activation',
        };
      }
      return null;

    case 'medium':
      // Activate skill if it provides tactical advantage
      return evaluateSkillTactics(availableSkills, gameState);

    case 'hard':
      // Activate skill optimally using minimax
      return evaluateSkillOptimally(availableSkills, gameState);
  }
}

function evaluateSkillTactics(
  skills: HeroSkill[],
  gameState: GameState
): SkillDecision | null {
  // Heuristic evaluation of each skill
  for (const skill of skills) {
    const advantage = evaluateSkillAdvantage(skill, gameState);

    if (advantage > 50) {  // Threshold
      return {
        skillId: skill.skillId,
        confidence: Math.min(advantage / 100, 1),
        reasoning: `Tactical advantage: ${advantage}`,
      };
    }
  }

  return null;
}

function evaluateSkillAdvantage(
  skill: HeroSkill,
  gameState: GameState
): number {
  // Simulate skill effect and evaluate resulting position
  // Returns advantage score (-100 to 100)
  return 0;  // Simplified
}
```

---

## Hero-Specific AI Behavior

### 项羽 (Xiangyu) - Domineering Spirit

**AI Behavior**:
- **Easy**: Randomly activates when low on pieces
- **Medium**: Activates when about to capture high-value piece
- **Hard**: Activates when checkmate is possible in 2 moves

```typescript
function xiangyuSkillAI(gameState: GameState, difficulty: AIDifficulty) {
  const pieces = countPieces(gameState, 'black');

  switch (difficulty) {
    case 'easy':
      return pieces < 10;  // Activate when losing pieces
    case 'medium':
      return canCaptureHighValuePiece(gameState);
    case 'hard':
      return canCheckmateInTwo(gameState);
  }
}
```

### 刘邦 (Liubang) - Recruit Talents

**AI Behavior**:
- Activates when behind in material
- Prefends to reinforce threatened pieces

### 韩信 (Hanxin) - Surprise Attack

**AI Behavior**:
- Activates when opponent's king is exposed
- Targets high-value pieces in enemy territory

### 萧何 (Xiaohe) - Support (Passive)

**AI Behavior**:
- Passive skill, no activation needed
- AI takes advantage of cooldown reduction automatically

### 张良 (Zhangliang) - Strategy

**AI Behavior**:
- Activates when complex tactical sequence available
- Prefers board positions with multiple threats

### 樊哙 (Fankui) - Protection

**AI Behavior**:
- Activates when king is in check
- Prioritizes protecting general over attacking

---

## Performance Considerations

### Web Worker Support

```typescript
// Run AI calculations in web worker to avoid blocking UI
class WorkerAIEngine implements AIEngine {
  private worker: Worker;

  constructor() {
    this.worker = new Worker('ai-worker.js');
  }

  async calculateMove(
    gameState: GameState,
    difficulty: AIDifficulty,
    timeLimit?: number
  ): Promise<AIMove> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.worker.terminate();
        reject(new Error('AI calculation timeout'));
      }, timeLimit || 5000);

      this.worker.onmessage = (e) => {
        clearTimeout(timeout);
        resolve(e.data);
      };

      this.worker.onerror = (error) => {
        clearTimeout(timeout);
        reject(error);
      };

      this.worker.postMessage({
        type: 'calculateMove',
        gameState,
        difficulty,
      });
    });
  }
}
```

### Android Implementation

```typescript
// Use JavaScriptCore on Android (same as Web)
// No native module needed

export const aiEngine: AIEngine = {
  calculateMove: async (gameState, difficulty, timeLimit) => {
    // Same algorithm as Web
    return calculateMove(gameState, difficulty, timeLimit);
  },

  shouldActivateSkill: async (gameState, difficulty) => {
    return evaluateSkillActivation(gameState, difficulty);
  },

  reset: () => {
    // Reset AI state (e.g., transposition tables)
  },

  dispose: () => {
    // Cleanup
  },
};
```

---

## Testing

### Unit Tests

```typescript
import { describe, it, expect } from 'vitest';
import { aiEngine } from '@warlord-chess/ai';

describe('AI Engine', () => {
  it('should return a legal move', async () => {
    const gameState = createTestGameState();
    const move = await aiEngine.calculateMove(gameState, 'medium');

    expect(move).toBeDefined();
    expect(move.from).toBeDefined();
    expect(move.to).toBeDefined();
    expect(validateMove(gameState, move)).toBe(true);
  });

  it('should respect time limit on hard difficulty', async () => {
    const gameState = createTestGameState();
    const startTime = Date.now();

    const move = await aiEngine.calculateMove(gameState, 'hard', 3000);

    const elapsed = Date.now() - startTime;
    expect(elapsed).toBeLessThan(3500);  // 500ms buffer
  });

  it('should activate skill strategically on medium', async () => {
    const gameState = createTestGameState({
      currentTurn: 'black',
      heroes: { red: 'xiangyu', black: 'liubang' },
    });

    const decision = await aiEngine.shouldActivateSkill(gameState, 'medium');

    if (decision) {
      expect(decision.skillId).toBeDefined();
      expect(decision.confidence).toBeGreaterThan(0);
    }
  });
});
```

### Performance Benchmarks

```typescript
describe('AI Performance', () => {
  it('should calculate easy move in < 1s', async () => {
    const gameState = createComplexMidgameState();
    const start = Date.now();

    await aiEngine.calculateMove(gameState, 'easy');

    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('should calculate medium move in < 2s', async () => {
    const gameState = createComplexMidgameState();
    const start = Date.now();

    await aiEngine.calculateMove(gameState, 'medium');

    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('should calculate hard move in < 5s', async () => {
    const gameState = createComplexMidgameState();
    const start = Date.now();

    await aiEngine.calculateMove(gameState, 'hard');

    expect(Date.now() - start).toBeLessThan(5000);
  });
});
```

---

## Future Enhancements

### Opening Book

```typescript
interface OpeningMove {
  moves: string[];  // Notation sequence
  response: AIMove;
  weight: number;   // Probability of choosing
}

const OPENING_BOOK: OpeningMove[] = [
  {
    moves: ['车一平二'],
    response: { from: [0, 0], to: [0, 1] },
    weight: 0.5,
  },
  // ... more opening moves
];

function useOpeningBook(gameState: GameState): AIMove | null {
  const moveCount = gameState.moveHistory.length;

  if (moveCount < 10) {  // Use book for first 10 moves
    const bookMove = findInOpeningBook(gameState);
    if (bookMove) {
      return bookMove;
    }
  }

  return null;
}
```

### Endgame Tablebase

```typescript
// Precomputed perfect play for endgames
function useEndgameTablebase(gameState: GameState): AIMove | null {
  const pieceCount = countPieces(gameState);

  if (pieceCount <= 5) {  // Use tablebase for endgames
    return lookupTablebase(gameState);
  }

  return null;
}
```

---

## Next Steps

1. ✅ AI module contract defined
2. 📋 Implement minimax algorithm in `packages/ai/src/`
3. 📋 Implement skill evaluation logic
4. 📋 Add opening book and endgame tablebase
5. ⏳ Write unit tests
6. ⏳ Integrate with Web and Android apps

---

**Document Version**: 1.0
**Last Updated**: 2026-01-12
**Status**: ✅ Complete
