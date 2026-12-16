import type { Progress } from './ai/campaign.js';

export const playerKey = /^(?:d1_)?[0-9a-f]{64}$/;
export const recoveryAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const recoveryLength = 24;
export function normalizeCode(code: string) {
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}
export function validCode(code: string) {
  return code.length === recoveryLength && [...code].every(c => recoveryAlphabet.includes(c));
}

export type LoginMode = 'qr' | 'inApp' | 'openInWeChat' | 'openInBrowser' | 'unavailable';
export interface PlayerProfile {
  name?: string;
  progress: Progress;
  wechat: boolean;
  backedUp: boolean;
}
