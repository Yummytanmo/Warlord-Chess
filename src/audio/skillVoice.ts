import { skillCue } from '@/effects/skillCue';
import type { GameState } from '@/types/game';
import type { Take } from './voiceLines';

export function skillVoice(before: GameState, after: GameState): [key: string, take?: Take] | undefined {
  const cue = skillCue(before, after);
  if (!cue || cue.followUp) return;
  return cue.take === undefined ? [cue.id] : [cue.id, cue.take];
}
