import { SkillType as T, type GameState, type Hero, type Skill, type GameContext, type SkillResult } from '../types/game.js';

export function isHanxinMirrorOpening(state: GameState) {
  // 点兵会增加操作次数，但首手以棋谱中的第一步走子为准。
  return state.moveHistory.length === 0 && state.players.every(player => player.hero.id === 'hanxin');
}

function skill(id: string, name: string, type: T, description: string, applyRules?: Skill['applyRules']): Skill {
  return { id, name, type, description, isUsed: false, canUse() { return !this.isUsed; }, applyRules };
}

export class HeroClass implements Hero {
  id: string;
  name: string;
  skills: Skill[];
  awakened: boolean = false;
  avatar?: string;
  description?: string;

  constructor(id: string, name: string, skills: Skill[], avatar?: string, description?: string) {
    this.id = id;
    this.name = name;
    this.skills = skills;
    this.avatar = avatar;
    this.description = description;
  }

  // 获取可用技能
  getAvailableSkills(): Skill[] {
    return this.skills.filter(skill => skill.canUse());
  }

  // 使用技能
  useSkill(skillId: string, context: GameContext): SkillResult {
    const skill = this.skills.find(s => s.id === skillId);
    if (!skill) {
      return { success: false, message: '技能不存在' };
    }

    if (!skill.canUse()) {
      return { success: false, message: '技能不可用' };
    }

    return skill.execute?.(context) ?? { success: false, message: '请通过棋局发动技能' };
  }

  // 觉醒武将
  awaken(): void {
    this.awakened = true;
  }

  // 重置技能状态（新游戏时使用）
  resetSkills(): void {
    this.skills.forEach(skill => {
      skill.isUsed = false;
    });
    this.awakened = false;
  }
}

export const AVAILABLE_HEROES = [
  new HeroClass('xiangyu', '项羽', [
    skill('xiangyu_beishui', '背水', T.PASSIVE, '未过河的兵可沿本列一步移至对岸第一格。起步时已过河的兵可连续行动两步，两步均可吃子。', ({ moveRules }) => {
      moveRules.pawn.canCrossRiverDirectly = true;
    }),
    skill('xiangyu_bawang', '霸王', T.LOCKED, '马走子、吃子均不受蹩马腿限制。', ({ moveRules }) => {
      moveRules.horse.ignoreLegBlock = true;
    }),
  ], '/art/heroes.webp', '西楚霸王 · 兵马突袭'),
  new HeroClass('liubang', '刘邦', [
    skill('liubang_genyi', '更衣', T.PASSIVE, '将帅可走出九宫。', ({ moveRules }) => { moveRules.king.canLeavePalace = true; }),
    skill('liubang_qinzheng', '亲征', T.LIMITED, '走棋前，横拉敌将至己将同列，移除沿途棋子并结束回合。拉后照面则不能发动。若拉出九宫，敌将此后只能飞将。'),
    skill('liubang_hongmen', '鸿门', T.PASSIVE, '士可出九宫，不能过河。象不受塞象眼限制。', ({ moveRules }) => {
      moveRules.advisor.canLeavePalace = true;
      moveRules.elephant.ignoreHeartBlock = true;
    }),
  ], '/art/heroes.webp', '汉高祖 · 灵活布阵'),
  new HeroClass('hanxin', '韩信', [
    skill('hanxin_dianbing', '点兵', T.LOCKED, '开局只留中兵，得两枚兵符。回合开始可用至多两符，每符在己方半场放一兵。满五符清空两条卒林线，再任选线上五处放兵。'),
    skill('hanxin_yongbing', '用兵', T.LIMITED, '回合结束时，可交换己方一兵和另一枚己方棋子的位置。'),
    skill('hanxin_yishan', '益善', T.PASSIVE, '每吃一枚敌方兵卒，或己方车、马、炮每被吃一枚，得一枚兵符。转化兵和直接移除的棋子不计。'),
  ], '/art/heroes.webp', '兵仙 · 调兵遣将'),
  new HeroClass('xiaohe', '萧何', [
    skill('xiaohe_yuexia', '月下', T.LIMITED, '回合开始时，选己方在场、离场各一子，结束回合。下回合开始时，两子回到各自开局位置。'),
    skill('xiaohe_chengye', '成也', T.AWAKENING, '「月下」两子归位时，从中选定一枚非车棋子，本局不可改选。该子每次吃子后可再移动一步。'),
    skill('xiaohe_baiye', '败也', T.LOCKED, '将帅行动后，必须再行动一次将帅。'),
  ], '/art/heroes.webp', '汉相 · 召回旧部'),
  new HeroClass('zhangliang', '张良', [
    skill('zhangliang_yunchou', '运筹', T.PASSIVE, '将帅行动后，可再移动己方一枚非车棋子。'),
    skill('zhangliang_juesheng', '决胜', T.LIMITED, '行动阶段开始时，可先额外行动一次将帅。'),
    skill('zhangliang_shilv', '拾履', T.AWAKENING, '将帅首次吃子时，可在己方九宫空位添加一枚与被吃子同名的己方棋子。'),
  ], '/art/heroes.webp', '谋圣 · 连环妙计'),
  new HeroClass('fankuai', '樊哙', [
    skill('fankuai_wujian', '舞剑', T.LIMITED, '己方回合可移除双方各一枚同名棋子，将帅、兵卒除外。'),
    skill('fankuai_huzhu', '护主', T.AWAKENING, '将帅首次被吃时，防止此次吃子，令进攻棋子复原，获得「赐爵」。'),
    skill('fankuai_cijue', '赐爵', T.LIMITED, '护主后，可将双方任意一枚离场棋子放回棋盘空位。'),
  ], '/art/heroes.webp', '舞阳侯 · 舍身护主'),
  new HeroClass('yuji', '虞姬', [
    skill('yuji_zhongzhen', '忠贞', T.LOCKED, '己方棋子被吃后，若还有同名子，须再移除一枚。己方添子时，在新子一步可移动的空位复制一枚。'),
    skill('yuji_huahun', '花魂', T.ACTIVE, '己子被吃后，可任选己方同名棋子的原位种花，须无子、无花。敌子经过或落在花上即消花，炮越过也算。对方下回合结束时，空位上的花可换成兵或原棋种。新子和「忠贞」复制的棋子本回合均不能行动。'),
    skill('yuji_wenbie', '刎别', T.LOCKED, '将帅被吃时，选两枚己方兵与进攻棋子一同移除，复原将帅。不足两兵无法救将，无兵立即落败。'),
  ], '/art/yuji.webp?v=2', '楚姬 · 以花续阵'),
];

export function getHeroById(id: string) {
  return AVAILABLE_HEROES.find(hero => hero.id === id);
}

export function getAllHeroes() {
  return [...AVAILABLE_HEROES];
}

export function createHeroCopy(hero: HeroClass) {
  return new HeroClass(hero.id, hero.name, hero.skills.map(s => ({ ...s })), hero.avatar, hero.description);
}
