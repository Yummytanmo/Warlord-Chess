import { usePlayer } from '@/store/playerStore';
import type { Identity } from '@/types/multiplayer';

let identity: Identity | undefined;
const resumeKey = 'warlord-chess.resume';
const seatKey = (roomId: string) => 'warlord-chess.seat.' + roomId;
interface SavedMatch { roomId: string; sessionId: string }

// One count per browser, one expiring presence per tab. Never reuse a seat credential.
export function viewerIdentity() {
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const key = 'warlord-chess.viewer';
  let viewerId = token();
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[a-f0-9]{32}$/.test(saved)) viewerId = saved;
    else localStorage.setItem(key, viewerId);
  } catch { /* Private browsing can still watch and chat. */ }
  return { viewerId, tabId: token() };
}

export function savedMatch(): SavedMatch | undefined {
  try {
    const entry = JSON.parse(localStorage.getItem(resumeKey) ?? 'null');
    if (typeof entry?.roomId === 'string' && /^[a-f0-9-]{36}$/.test(entry.roomId) &&
        typeof entry.sessionId === 'string' && entry.sessionId.length > 0 && entry.sessionId.length <= 128) return entry;
  } catch { /* Storage is optional. */ }
  return undefined;
}

export function rememberMatch(roomId: string, sessionId: string) {
  // Keep each tab on its own side even when another tab updates the home shortcut.
  try { sessionStorage.setItem(seatKey(roomId), sessionId); } catch { /* Storage is optional. */ }
  try { localStorage.setItem(resumeKey, JSON.stringify({ roomId, sessionId })); } catch { /* Private browsing */ }
}

export function forgetMatch(roomId: string, sessionId: string) {
  try {
    const saved = savedMatch();
    if (saved?.roomId === roomId && saved.sessionId === sessionId) localStorage.removeItem(resumeKey);
  } catch { /* Private browsing */ }
}

// A saved seat is only used in its own room, never for creating or joining other rooms.
export function roomIdentity(roomId: string): Identity {
  try {
    const sessionId = sessionStorage.getItem(seatKey(roomId));
    if (sessionId && sessionId.length <= 128) return { sessionId };
  } catch { /* Use the in-memory session. */ }
  const saved = savedMatch();
  return saved?.roomId === roomId ? { sessionId: saved.sessionId } : getIdentity();
}

export function getIdentity(): Identity {
  const displayName = usePlayer.getState().name;
  if (identity) return { ...identity, displayName };
  // getRandomValues also works on plain HTTP when testing on a LAN.
  const token = crypto.getRandomValues(new Uint32Array(4)).join('-');
  try {
    const saved = sessionStorage.getItem('chess_session_id');
    const sessionId = saved && saved.length <= 128 ? saved : token;
    sessionStorage.setItem('chess_session_id', sessionId);
    identity = { sessionId, displayName };
  } catch {
    identity = { sessionId: token, displayName };
  }
  return identity;
}
