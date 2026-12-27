// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { Opening } from '@/components/game/tutorial/ChessLesson';
import { lessonFor } from '@/components/game/tutorial/lessons';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor } from '@/types/game';

const { body } = lessonFor('intro').sections.find(s => s.title.startsWith('试一招'))!;
const challenge = () => screen.queryByRole('button', { name: /挑战新手刘邦/ });

function finishPractice() {
  render(<Opening body={body} />);
  expect(challenge()).toBeNull();
  for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: '走这一步' }));
  expect(screen.getByText(/马走子、吃子均不受蹩马腿限制/)).toBeTruthy();
}

beforeEach(() => useGameStore.getState().initializeGame());

it('跟练后从初始棋盘执红项羽对新手刘邦，不计入闯关', () => {
  finishPractice();
  fireEvent.click(challenge()!);
  const { gameState, ai, playerColor } = useGameStore.getState();
  expect(ai).toMatchObject({ heroId: 'xiangyu', boss: 'liubang', difficulty: 'novice' });
  expect(ai?.campaign).toBeFalsy();
  expect(playerColor).toBe(PlayerColor.RED);
  expect(gameState?.gamePhase).toBe(GamePhase.PLAYING);
  expect(gameState?.moveHistory).toEqual([]);
});

it.each(['同屏对弈', 'AI 对局', '联机选将', '观战席'])('%s跟练不会出现另开一局的入口', mode => {
  const store = useGameStore.getState();
  if (mode === '同屏对弈') store.startClassicGame();
  else if (mode === 'AI 对局') store.startAiGame({ heroId: 'yuji', boss: 'fankuai', difficulty: 'hard', color: PlayerColor.BLACK });
  else store.connectToRoom('room', mode === '联机选将' ? PlayerColor.RED : null);
  const before = useGameStore.getState();
  finishPractice();
  expect(challenge()).toBeNull();
  expect(useGameStore.getState()).toBe(before);
});
