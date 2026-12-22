import { useEffect, useState } from 'react';
import { preparedReply } from '@/lib/storyPuzzles';
import { fallbackAction } from '@/lib/ai/search';
import { levels, type AiSettings, type BoardAction, type SearchRequest } from '@/lib/ai/settings';
import { useGameStore } from '@/store/gameStore';
import type { GameState } from '@/types/game';

export function AiTurn({ state, ai }: { state: GameState; ai: AiSettings }) {
  const [failed, setFailed] = useState(false);
  const level = levels[ai.difficulty];
  const boss = state.players.find(p => p.color !== ai.color)!.hero;
  useEffect(() => {
    if (failed) return;
    let worker: Worker | undefined;
    let timer: number;
    let settled = false;
    const start = performance.now();
    const pause = state.decisions?.length || state.turnState ? 430 : 660;

    function finish(action?: BoardAction) {
      if (settled) return;
      settled = true;
      worker?.terminate();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const store = useGameStore.getState();
        if (store.gameState !== state) return;
        if (action && store.playAi(state, action)) return;
        // Even without a worker, check every immediate reply before taking material.
        const fallback = fallbackAction(state);
        if (fallback && store.playAi(state, fallback)) return;
        setFailed(true);
      }, Math.max(0, pause - (performance.now() - start)));
    }

    const { chapter, replayActions } = useGameStore.getState();
    const prepared = chapter?.puzzle && preparedReply(chapter.puzzle, replayActions);
    if (prepared) {
      finish(prepared);
      return () => window.clearTimeout(timer);
    }

    try {
      worker = new Worker(new URL('../../lib/ai/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<BoardAction | undefined>) => finish(data);
      worker.onerror = event => { event.preventDefault(); finish(); };
      worker.onmessageerror = () => finish();
      timer = window.setTimeout(() => finish(), level.ms + 1800);
      // Strip skill functions. The worker restores them from the same hero definitions.
      worker.postMessage({ snapshot: JSON.parse(JSON.stringify(state)), difficulty: ai.difficulty } satisfies SearchRequest);
    } catch {
      finish();
    }
    return () => {
      settled = true;
      worker?.terminate();
      window.clearTimeout(timer);
    };
  }, [state, ai, failed, level]);

  if (failed) return <><span>擂主未能落子</span><button onClick={() => setFailed(false)}>重试</button></>;
  const choice = state.decisions?.[0];
  const skill = choice ? '结算技能' : state.turnState?.phase === 'extra_move' ? '考虑追加移动' : '思考中';
  return <>
    <b className={'turn ' + state.currentPlayer}>{boss.name} · {level.name}</b>
    <span className="skill-notice">擂主{skill}…</span>
  </>;
}
