import type { Identity } from '@/types/multiplayer';

let identity: Identity | undefined;

export function getIdentity(): Identity {
  if (identity) return identity;
  // getRandomValues also works on plain HTTP when testing on a LAN.
  const token = crypto.getRandomValues(new Uint32Array(4)).join('-');
  try {
    const sessionId = sessionStorage.getItem('chess_session_id') || token;
    sessionStorage.setItem('chess_session_id', sessionId);
    identity = { sessionId, displayName: sessionStorage.getItem('display_name') || undefined };
  } catch {
    identity = { sessionId: token };
  }
  return identity;
}
