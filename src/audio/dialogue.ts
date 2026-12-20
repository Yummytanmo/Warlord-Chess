import { create } from 'zustand';
import { quickVoices } from '@/lib/multiplayer/chat';
import { lines, type Take, type VoiceKey } from './voiceLines';

type Playing = { key: VoiceKey; take: Take };
export type VoiceOptions = { take?: Take; skill?: boolean; check?: boolean; nextHero?: string; chat?: 'auto' | 'replay' };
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
  let playing: 'hero' | 'chat' | undefined;
  let queued: { key: string; time: number } | undefined;
  let lastSkill: { key: string; take?: Take; time: number } | undefined;

  function stop() {
    generation++;
    playing = undefined;
    if (!current) return;
    const now = context.currentTime;
    current.fade.gain.setTargetAtTime(0, now, .007);
    current.source.stop(now + .04);
    current = undefined;
    backing.gain.setTargetAtTime(1, now, .12);
    useSpeaking.setState({ line: undefined });
  }

  function finish(nextHero?: string) {
    playing = undefined;
    if (nextHero) return void play(nextHero);
    const pending = queued;
    queued = undefined;
    if (pending && performance.now() - pending.time < 8000) void play(pending.key, { chat: 'auto' });
  }

  async function play(key: string, { take, skill, check, nextHero, chat }: VoiceOptions = {}) {
    if (!Object.hasOwn(chat ? quickVoices : lines, key) || document.hidden) return;
    const time = performance.now();
    // Hold only the newest automatic reply while a hero is speaking. Explicit replay wins.
    if (chat === 'auto' && playing === 'hero') {
      queued = { key, time };
      return;
    }
    if (skill && lastSkill?.key === key && lastSkill.take === take && time - lastSkill.time < 5000) return;

    stop();
    playing = chat ? 'chat' : 'hero';
    if (chat) queued = undefined;
    const request = generation;
    const hasVariants = !chat && lines[key as VoiceKey].length > 1;
    const index = hasVariants ? (take ?? (lastTake.get(key) === 0 ? 1 : 0)) : 0;
    const name = chat ? 'chat/' + key : 'voices/' + key + '-' + (index + 1);
    const loading = clips.get(name) ?? decode(name);
    clips.set(name, loading);
    try {
      const buffer = await loading;
      if (generation !== request) return;
      const age = performance.now() - time;
      if (document.hidden || context.state !== 'running' || (check && age > 950) ||
          ((skill || chat === 'auto') && age > 1800)) return finish();

      const source = context.createBufferSource();
      const fade = context.createGain();
      source.buffer = buffer;
      source.connect(fade).connect(level);
      current = { source, fade };
      if (hasVariants) lastTake.set(key, index);
      if (skill) lastSkill = { key, take, time };
      source.onended = () => {
        fade.disconnect();
        if (current?.source !== source) return;
        current = undefined;
        backing.gain.setTargetAtTime(1, context.currentTime, .12);
        useSpeaking.setState({ line: undefined });
        finish(nextHero);
      };
      backing.gain.setTargetAtTime(.54, context.currentTime, .022);
      source.start(context.currentTime + (check ? Math.max(0, .16 - age / 1000) : skill ? .11 : .04));
      if (!chat) useSpeaking.setState({ line: { key: key as VoiceKey, take: index } });
    } catch {
      clips.delete(name);
      if (request === generation) {
        stop();
        finish(nextHero);
      }
    }
  }

  function volume(value: number) {
    level.gain.setTargetAtTime(value, context.currentTime, .012);
    if (!value) reset();
  }
  function reset() {
    stop();
    queued = undefined;
    lastSkill = undefined;
  }
  function stopChat() {
    queued = undefined;
    if (playing === 'chat') stop();
  }
  return { backing, play, reset, volume, stopChat };
}
