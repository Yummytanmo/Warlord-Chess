import type { Identity } from '@/types/multiplayer';

let identity: Identity | undefined;

export function getIdentity(): Identity {
  if (identity) return identity;
  // getRandomValues also works on plain HTTP when testing on a LAN.
  const token = crypto.getRandomValues(new Uint32Array(4)).join('-');
  try {
    const saved = sessionStorage.getItem('chess_session_id');
    const sessionId = saved && saved.length <= 128 ? saved : token;
    sessionStorage.setItem('chess_session_id', sessionId);
    const displayName = sessionStorage.getItem('display_name');
    identity = { sessionId, displayName: displayName && displayName.length <= 64 ? displayName : undefined };
  } catch {
    identity = { sessionId: token };
  }
  return identity;
}
