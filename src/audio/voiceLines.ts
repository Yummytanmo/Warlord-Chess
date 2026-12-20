const checkCall = ['将军！'] as const;

// Each entry maps to /audio/voices/<key>-<one-based take>.mp3.
export const lines = {
  xiangyu: ['江东子弟，随我渡江！', '西楚项羽在此！谁敢当先？'],
  xiangyu_check: checkCall,
  xiangyu_beishui: ['过了河，就别回头！', '身后是江，向前才有生路！'],
  xiangyu_bawang: ['乌骓，踏过去！', '谁拦得住我！'],

  liubang: ['这天下，咱也争上一争。', '来，陪我赌一盘天下！'],
  liubang_check: checkCall,
  liubang_genyi: ['守着九宫，哪来的天下？', '小小宫门，岂能困住朕！'],
  liubang_qinzheng: ['躲什么？到朕跟前来！', '朕亲自来，会一会你！'],
  liubang_hongmen: ['席间有变，随我来！', '这杯酒，留给项庄吧。'],

  hanxin: ['拜将台上，听我号令！', '给我三千人，我还你一座城。'],
  hanxin_check: checkCall,
  hanxin_dianbing: ['全军列阵！', '兵符在此，三军齐至！'],
  hanxin_yongbing: ['虚实易位！', '换阵，出其不意！'],
  hanxin_yishan: ['兵，自然是多多益善！', '这枚兵符，我收下了。'],

  xiaohe: ['粮道不断，汉军便不散。', '国士无双，岂能错过？'],
  xiaohe_check: checkCall,
  xiaohe_yuexia: ['备马！我去追他！', '趁着月色，还赶得上。'],
  xiaohe_chengye: ['人既归来，正好建功。', '乘胜，再进一步！'],
  xiaohe_baiye: ['进退之间，身不由己。', '这一步，也得走。'],

  zhangliang: ['落子之前，胜负已分。', '棋盘虽小，装得下天下。'],
  zhangliang_check: checkCall,
  zhangliang_yunchou: ['还有一手。', '且看此处。'],
  zhangliang_juesheng: ['胜机已至，主公先行！', '就在此刻！'],
  zhangliang_shilv: ['昔日拾履，今日得子。', '黄石公，受教了。'],

  fankuai: ['樊哙在此，谁敢近前！', '好酒！再来一斗！'],
  fankuai_check: checkCall,
  fankuai_wujian: ['舞剑？我也会！', '来，咱俩换一手！'],
  fankuai_huzhu: ['谁敢动我家大王！', '大王，退后！'],
  fankuai_cijue: ['封侯之赏，分你一半！', '有功之人，归队！'],

  yuji: ['大王，你听，楚歌还在。', '这最后一曲，为君而舞。'],
  yuji_check: checkCall,
  yuji_zhongzhen: ['同去吧，莫回头。', '既是同来，便不分离。'],
  yuji_huahun: ['此地，留一朵花吧。', '花开了，你也回来了。'],
  yuji_wenbie: ['大王，活下去！', '此身可舍，君不可失！'],
} as const;

export type VoiceKey = keyof typeof lines;
export type Take = 0 | 1;
