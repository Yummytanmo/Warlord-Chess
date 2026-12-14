// Start and duration in seconds within /audio/effects.mp3.
export const clips = {
  tap: [0.052, 0.2],
  hero: [0.352, 0.55],
  pick: [1.002, 0.24],
  move: [1.342, 0.36],
  capture: [1.802, 0.63],
  undo: [2.532, 0.58],
  skill: [3.212, 1.16],
  summon: [4.472, 0.94],
  shift: [5.512, 0.76],
  awaken: [6.372, 1.89],
  check: [8.362, 1.16],
  start: [9.622, 1.7],
  request: [11.422, 0.99],
  deny: [12.512, 0.26],
  victory: [12.872, 3.05],
  defeat: [16.022, 2.66],
  draw: [18.782, 2.13],
} as const;

export type Cue = keyof typeof clips;
