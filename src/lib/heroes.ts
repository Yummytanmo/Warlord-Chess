import { SkillType as T, type Hero, type Skill, type GameContext, type SkillResult } from '../types/game.js';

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
    skill('xiangyu_beishui', '背水', T.PASSIVE, '兵可直进两格过河。过河后可横走两格，或一前一横，途中不能穿子。', ({ moveRules }) => {
      moveRules.pawn.canCrossRiverDirectly = true;
      moveRules.pawn.canMoveTwoStepsAfterRiver = true;
    }),
    skill('xiangyu_bawang', '霸王', T.PASSIVE, '马未受攻击时无视蹩马腿。己方不能连续两手走马。', ({ moveRules }) => {
      moveRules.horse.ignoreLegBlock = true;
      moveRules.horse.limitConsecutiveJumps = true;
    }),
  ], '/art/heroes.webp', '西楚霸王 · 兵马突袭'),
  new HeroClass('liubang', '刘邦', [
    skill('liubang_genyi', '更衣', T.PASSIVE, '将帅可走出九宫。', ({ moveRules }) => { moveRules.king.canLeavePalace = true; }),
    skill('liubang_qinzheng', '亲征', T.LIMITED, '两将不同列时，将敌将横移至己将所在列，清除横移途中的敌子并结束回合。不得出宫或照面。'),
    skill('liubang_hongmen', '鸿门', T.PASSIVE, '士可出九宫，不能过河。象不受塞象眼限制。', ({ moveRules }) => {
      moveRules.advisor.canLeavePalace = true;
      moveRules.elephant.ignoreHeartBlock = true;
    }),
  ], '/art/heroes.webp', '汉高祖 · 灵活布阵'),
  new HeroClass('hanxin', '韩信', [
    skill('hanxin_dianbing', '点兵', T.ACTIVE, '开局撤去五兵，获得两枚兵符。每回合可用至多两枚，每枚在己方半场空位放一兵。'),
    skill('hanxin_yongbing', '用兵', T.LIMITED, '交换己方一个兵与另一枚非兵棋子，结束回合。将帅不得出宫。'),
    skill('hanxin_yishan', '益善', T.PASSIVE, '任一车、马、炮或原生兵离场得一符。满五符清空两条兵线上的非将棋子，自动在己方兵线布五兵。'),
  ], '/art/heroes.webp', '兵仙 · 调兵遣将'),
  new HeroClass('xiaohe', '萧何', [
    skill('xiaohe_yuexia', '月下', T.LIMITED, '选择己方在场一子和阵亡一子（不含将帅），结束回合。下回合两子归位，原位被占则顺延。'),
    skill('xiaohe_chengye', '成也', T.AWAKENING, '月下归位后，这两枚棋子吃子可再走一步，不能再次吃子。'),
    skill('xiaohe_baiye', '败也', T.PASSIVE, '移动将帅后，若有合法落点，必须再走一步将帅。'),
  ], '/art/heroes.webp', '汉相 · 召回旧部'),
  new HeroClass('zhangliang', '张良', [
    skill('zhangliang_yunchou', '运筹', T.PASSIVE, '走将帅后，可额外移动一枚非车、非将帅的己方棋子。'),
    skill('zhangliang_juesheng', '决胜', T.LIMITED, '仅在首次被将军时可发动。先走将帅解围，再走一步将帅。'),
    skill('zhangliang_shilv', '拾履', T.AWAKENING, '将帅首次吃子后，可在己方九宫空位添一枚与所吃棋子同类的己方棋子。'),
  ], '/art/heroes.webp', '谋圣 · 连环妙计'),
  new HeroClass('fankuai', '樊哙', [
    skill('fankuai_wujian', '舞剑', T.LIMITED, '选择双方各一枚同类棋子同时移除，不能选择将帅。'),
    skill('fankuai_huzhu', '护主', T.LIMITED, '被将军时自动将一枚进攻棋子送回空着的开局位置，不能送回将帅。'),
    skill('fankuai_cijue', '赐爵', T.AWAKENING, '舞剑、护主均触发后，可在任意空位复活一枚己方阵亡棋子。'),
  ], '/art/heroes.webp', '舞阳侯 · 舍身护主'),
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
