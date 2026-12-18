// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RequestDialog } from '@/components/game/RequestDialog';
import { requestNames, type RequestKind } from '@/types/multiplayer';
import { PlayerColor } from '@/types/game';
import { useGameStore } from '@/store/gameStore';
import { sendAction } from '@/lib/multiplayer/roomClient';

vi.mock('@/lib/multiplayer/roomClient', () => ({ sendAction: vi.fn() }));

describe.each(Object.keys(requestNames) as RequestKind[])('%s request', kind => {
  it('sends the corresponding action online', () => {
    useGameStore.getState().connectToRoom('test', PlayerColor.RED);
    useGameStore.getState().request(kind);
    expect(sendAction).toHaveBeenCalledWith({ type: 'request', kind });
  });

  it('never submits a request as a spectator', () => {
    vi.mocked(sendAction).mockClear();
    useGameStore.getState().connectToRoom('test', null);
    useGameStore.getState().request(kind);
    expect(sendAction).not.toHaveBeenCalled();
  });

  it.each([true, false])('identifies the requester and responds with %s', accept => {
    const respond = vi.fn();
    render(<RequestDialog kind={kind} opponent="测试玩家" onRespond={respond} />);
    expect(screen.getByRole('dialog')).toHaveAccessibleName(requestNames[kind] + '请求');
    expect(screen.getByText(/测试玩家/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: accept ? /^同意/ : '拒绝' }));
    expect(respond).toHaveBeenCalledWith(accept);
  });
});
