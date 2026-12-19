import type { PlayerColor } from '../../types/game.js';

export const quickVoices = {
  hello: '请多指教！', nice: '好棋！', wait: '稍等一下。', think: '容我想想。',
  close: '好险啊！', clever: '妙啊，妙啊！', thanks: '多谢了！', respect: '甘拜下风。',
  gg: '承让了！', again: '再来一局！',
} as const;

export const reactions = {
  '😄': '开心', '😂': '笑哭', '😮': '惊讶', '😅': '汗颜',
  '😎': '得意', '😭': '大哭', '😠': '生气', '😍': '喜欢',
  '👍': '厉害', '⚔️': '切磋', '🔥': '加油', '🎉': '恭喜',
} as const;

export const maxChatLength = 120;
export const chatHistoryLimit = 40;
export type ChatContent =
  | { kind: 'text'; text: string }
  | { kind: 'voice'; voice: keyof typeof quickVoices }
  | { kind: 'emoji'; emoji: keyof typeof reactions };

export interface ChatMessage {
  id: number;
  at: number;
  sender: string;
  role: PlayerColor | 'spectator';
  name: string;
  content: ChatContent;
}

export interface ChatSnapshot {
  version: number;
  serverTime: number;
  viewers: number;
  self: string;
  messages: ChatMessage[];
}
