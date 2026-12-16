import { afterEach, expect, it, vi } from 'vitest';
import { recordVictory, recoverPlayer, refreshProfile, syncPlayer, usePlayer } from '@/store/playerStore';
import type { Victory } from '@/lib/ai/campaign';

const victory = (stage: string): Victory => ({ stage, actions: [] });
const normal = victory('liubang/xiangyu/normal');
const hard = victory('liubang/xiangyu/hard');
const other = victory('yuji/yuji/normal');

afterEach(() => {
  usePlayer.setState(usePlayer.getInitialState(), true);
  vi.unstubAllGlobals();
});

it('离线成绩未上传时不切换档案，保留当前身份和待同步棋谱', async () => {
  const send = vi.fn().mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', send);
  const { key } = usePlayer.getState();
  usePlayer.setState({ pending: [normal], progress: { [normal.stage]: 11 } });
  await expect(recoverPlayer('ABCD-2345-EFGH-6789-JKLM-NPQR')).rejects.toThrow('待同步');
  expect(send).toHaveBeenCalledTimes(1);
  expect(usePlayer.getState()).toMatchObject({ key, pending: [normal], progress: { [normal.stage]: 11 } });
});

it('从其他设备同步改名和新关卡，同时保留本地更短的棋谱', async () => {
  usePlayer.setState({ progress: { [normal.stage]: 9 } });
  vi.stubGlobal('fetch', async () => Response.json({
    name: '江上客', emailBound: true, backedUp: true,
    progress: { [normal.stage]: 11, [hard.stage]: 21 },
  }));
  await refreshProfile();
  expect(usePlayer.getState()).toMatchObject({
    name: '江上客', emailBound: true, backedUp: true, progress: { [normal.stage]: 9, [hard.stage]: 21 },
  });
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

it('仅首次通关触发保存提示，重玩同一关也不重复', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ ok: true }));
  recordVictory(normal, 10);
  await syncPlayer();
  expect(usePlayer.getState().firstWin).toBe(true);
  recordVictory(normal, 12);
  expect(usePlayer.getState().firstWin).toBe(false);
  recordVictory(hard, 13);
  await syncPlayer();
  expect(usePlayer.getState().firstWin).toBe(false);
});
