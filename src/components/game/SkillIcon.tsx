import {
  ArrowLeftRight, Award, Castle, Flame, Compass, Crown, Feather, Flag, Flower2,
  HeartHandshake, Moon, Mountain, Scroll, Shield, Sword, Swords, Tent, Users, Waves, Wind,
  type LucideIcon,
} from 'lucide-react';

const emblems: Record<string, LucideIcon> = {
  xiangyu_beishui: Waves, xiangyu_bawang: Flame,
  liubang_genyi: Wind, liubang_qinzheng: Crown, liubang_hongmen: Tent,
  hanxin_dianbing: Flag, hanxin_yongbing: ArrowLeftRight, hanxin_yishan: Users,
  xiaohe_yuexia: Moon, xiaohe_chengye: Castle, xiaohe_baiye: Mountain,
  zhangliang_yunchou: Compass, zhangliang_juesheng: Scroll, zhangliang_shilv: Feather,
  fankuai_wujian: Swords, fankuai_huzhu: Shield, fankuai_cijue: Award,
  yuji_zhongzhen: HeartHandshake, yuji_huahun: Flower2, yuji_wenbie: Sword,
};

export function SkillIcon({ id }: { id: string }) {
  const Icon = emblems[id] ?? Scroll;
  return <span className="skill-icon" aria-hidden><Icon size={20} strokeWidth={1.65} /></span>;
}
