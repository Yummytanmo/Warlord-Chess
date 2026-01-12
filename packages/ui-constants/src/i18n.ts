/**
 * Internationalization (i18n) constants
 * Shared across web and mobile platforms
 */

export interface Translations {
  // Game phases
  hero_selection: string;
  playing: string;
  game_over: string;

  // Piece types
  king: string;
  advisor: string;
  elephant: string;
  horse: string;
  chariot: string;
  cannon: string;
  pawn: string;

  // Player colors
  red: string;
  black: string;

  // Skill types
  passive: string;
  active: string;
  limited: string;
  awakening: string;

  // Game actions
  new_game: string;
  undo: string;
  surrender: string;
  draw: string;
  restart: string;

  // Hero names
  xiangyu: string;
  liubang: string;
  hanxin: string;
  xiaohe: string;
  zhangliang: string;
  fankui: string;

  // Common
  cancel: string;
  confirm: string;
  loading: string;
  error: string;
  success: string;
}

/**
 * Simplified Chinese translations
 */
export const zhCN: Translations = {
  hero_selection: '选择武将',
  playing: '游戏中',
  game_over: '游戏结束',

  king: '将',
  advisor: '士',
  elephant: '象',
  horse: '马',
  chariot: '车',
  cannon: '炮',
  pawn: '兵',

  red: '红方',
  black: '黑方',

  passive: '被动技',
  active: '主动技',
  limited: '限定技',
  awakening: '觉醒技',

  new_game: '新游戏',
  undo: '悔棋',
  surrender: '认输',
  draw: '求和',
  restart: '重新开始',

  xiangyu: '项羽',
  liubang: '刘邦',
  hanxin: '韩信',
  xiaohe: '萧何',
  zhangliang: '张良',
  fankui: '樊哙',

  cancel: '取消',
  confirm: '确认',
  loading: '加载中...',
  error: '错误',
  success: '成功'
};

/**
 * English translations
 */
export const enUS: Translations = {
  hero_selection: 'Hero Selection',
  playing: 'Playing',
  game_over: 'Game Over',

  king: 'King',
  advisor: 'Advisor',
  elephant: 'Elephant',
  horse: 'Horse',
  chariot: 'Chariot',
  cannon: 'Cannon',
  pawn: 'Pawn',

  red: 'Red',
  black: 'Black',

  passive: 'Passive',
  active: 'Active',
  limited: 'Limited',
  awakening: 'Awakening',

  new_game: 'New Game',
  undo: 'Undo',
  surrender: 'Surrender',
  draw: 'Draw',
  restart: 'Restart',

  xiangyu: 'Xiang Yu',
  liubang: 'Liu Bang',
  hanxin: 'Han Xin',
  xiaohe: 'Xiao He',
  zhangliang: 'Zhang Liang',
  fankui: 'Fan Kuai',

  cancel: 'Cancel',
  confirm: 'Confirm',
  loading: 'Loading...',
  error: 'Error',
  success: 'Success'
};

/**
 * Available languages
 */
export const languages = {
  'zh-CN': zhCN,
  'en-US': enUS
};

/**
 * Get translations by language code
 */
export function getTranslations(lang: keyof typeof languages): Translations {
  return languages[lang] || enUS;
}
