import { afterEach, expect, it, vi } from 'vitest';
import { recordVictory, syncPlayer, usePlayer } from '@/store/playerStore';
import type { Victory } from '@/lib/ai/campaign';

const victory = (stage: string): Victory => ({ stage, actions: [] });
const normal = victory('liubang/xiangyu/normal');
const hard = victory('liubang/xiangyu/hard');
const other = victory('yuji/yuji/normal');

afterEach(() => {
  usePlayer.setState(usePlayer.getInitialState(), true);
  vi.unstubAllGlobals();
});

it('按解锁顺序补传，单条棋谱校验失败不阻塞其他路线', async () => {
  usePlayer.setState({ pending: [other, hard, normal] });
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
    const { stage } = JSON.parse(body);
    sent.push(stage);
    return stage === hard.stage ? Response.json({ error: '棋谱无效' }, { status: 400 }) : Response.json({ ok: true });
  });
  await syncPlayer();
  expect(sent).toEqual([normal.stage, hard.stage, other.stage]);
  expect(usePlayer.getState().pending).toEqual([hard]);
  expect(usePlayer.getState().error).toContain('校验');
});

it('提交途中刷新最佳步数，旧响应不会清除新棋谱，较慢的记录不重复提交', async () => {
  const send = vi.fn().mockImplementation(async () => Response.json({ ok: true }));
  vi.stubGlobal('fetch', send);
  recordVictory(normal, 15);
  recordVictory({ ...normal }, 9);
  recordVictory({ ...normal }, 11);
  await syncPlayer();
  expect(send).toHaveBeenCalledTimes(2);
  expect(usePlayer.getState()).toMatchObject({ progress: { [normal.stage]: 9 }, pending: [], error: '' });
});
