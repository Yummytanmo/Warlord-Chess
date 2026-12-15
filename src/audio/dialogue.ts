import { create } from 'zustand';
import { lines, type Take, type VoiceKey } from './voiceLines';

type Playing = { key: VoiceKey; take: Take };
export type VoiceOptions = { take?: Take; skill?: boolean; nextHero?: string };
export const useSpeaking = create<{ line?: Playing }>(() => ({}));

export function createDialogue(context: AudioContext, decode: (name: string) => Promise<AudioBuffer>) {
  const level = context.createGain();
  const backing = context.createGain();
  level.connect(context.destination);
  backing.connect(context.destination);

  const clips = new Map<string, Promise<AudioBuffer>>();
  const lastTake = new Map<string, Take>();
  let current: { source: AudioBufferSourceNode; fade: GainNode } | undefined;
  let generation = 0;
  let lastSkill: { key: string; take?: Take; time: number } | undefined;

  function stop() {
    generation++;
    if (!current) return;
    const now = context.currentTime;
    current.fade.gain.setTargetAtTime(0, now, .007);
    current.source.stop(now + .04);
    current = undefined;
    backing.gain.setTargetAtTime(1, now, .12);
    useSpeaking.setState({ line: undefined });
  }

  async function play(key: string, { take, skill, nextHero }: VoiceOptions = {}) {
    if (!Object.hasOwn(lines, key) || document.hidden) return;
    const time = performance.now();
    if (skill && lastSkill?.key === key && lastSkill.take === take && time - lastSkill.time < 5000) return;

    stop();
    const request = generation;
    const index = take ?? (lastTake.get(key) === 0 ? 1 : 0);
    const name = 'voices/' + key + '-' + (index + 1);
    const loading = clips.get(name) ?? decode(name);
    clips.set(name, loading);
    try {
      const buffer = await loading;
      if (generation !== request || document.hidden || context.state !== 'running' ||
          (skill && performance.now() - time > 1800)) return;

      const source = context.createBufferSource();
      const fade = context.createGain();
      source.buffer = buffer;
      source.connect(fade).connect(level);
      current = { source, fade };
      lastTake.set(key, index);
      if (skill) lastSkill = { key, take, time };
      source.onended = () => {
        fade.disconnect();
        if (current?.source !== source) return;
        current = undefined;
        backing.gain.setTargetAtTime(1, context.currentTime, .12);
        useSpeaking.setState({ line: undefined });
        if (nextHero && request === generation) void play(nextHero);
      };
      backing.gain.setTargetAtTime(.54, context.currentTime, .022);
      source.start(context.currentTime + (skill ? .11 : .04));
      useSpeaking.setState({ line: { key: key as VoiceKey, take: index } });
    } catch {
      clips.delete(name);
      if (request === generation) {
        stop();
        if (nextHero) void play(nextHero);
      }
    }
  }

  function volume(value: number) {
    level.gain.setTargetAtTime(value, context.currentTime, .012);
    if (!value) stop();
  }
  function reset() {
    stop();
    lastSkill = undefined;
  }
  return { backing, play, reset, volume };
}
