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

export const minPasswordLength = 10;
export const maxPasswordLength = 128;
export type EmailAction = 'bind' | 'login' | 'password';
export const pieceSkins = ['classic', 'jade'] as const;
export type PieceSkin = typeof pieceSkins[number];
export interface PlayerProfile {
  libraryId?: string;
  name?: string;
  progress: Progress;
  emailBound: boolean;
  wechatBound?: boolean;
  avatar?: string | null;
  pieceSkin?: PieceSkin;
  backedUp: boolean;
}
