import { create } from 'zustand';
import { clips, type Cue } from './clips';
import { createDialogue, type VoiceOptions } from './dialogue';

type Track = 'menu' | 'match';
export const defaults = { music: 32, effects: 68, voice: 82, muted: false };
const storageKey = 'warlord-chess.audio';

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    const volume = (n: unknown, fallback: number) =>
      typeof n === 'number' && n >= 0 && n <= 100 ? n : fallback;
    return {
      music: volume(saved?.music, defaults.music),
      effects: volume(saved?.effects, defaults.effects),
      voice: volume(saved?.voice, defaults.voice),
      muted: saved?.muted === true,
    };
  } catch { return defaults; }
}

export const useSound = create(readSettings);
export const trackNames = { menu: '云水初逢', match: '楚河夜鼓' };

function createPlayer() {
  const context = new AudioContext({ latencyHint: 'interactive' });
  const music = context.createGain();
  const effects = context.createGain();
  const dialogue = createDialogue(context, decode);
  music.connect(dialogue.backing);
  effects.connect(dialogue.backing);
  const voices = new Set<AudioBufferSourceNode>();
  let samples: Promise<AudioBuffer | undefined> | undefined;
  let generation = 0;
  let loading: { track: Track } | undefined;
  let current: { track: Track; source: AudioBufferSourceNode; gain: GainNode } | undefined;

  async function decode(name: string) {
    const response = await fetch('/audio/' + name + '.mp3');
    if (!response.ok) throw new Error('Audio unavailable');
    return context.decodeAudioData(await response.arrayBuffer());
  }

  function stopEffects() {
    generation++;
    for (const voice of voices) voice.stop();
    voices.clear();
  }

  async function changeTrack(track: Track) {
    if (loading?.track === track) return;
    if (current?.track === track) {
      loading = undefined;
      return;
    }
    const request = { track };
    loading = request;
    try {
      const buffer = await decode(track);
      if (loading !== request || context.state === 'closed') return;
      const now = context.currentTime;
      if (current) {
        current.gain.gain.setTargetAtTime(0, now, .24);
        current.source.stop(now + 1.3);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + .85);
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain).connect(music);
      source.onended = () => gain.disconnect();
      source.start();
      current = { track, source, gain };
    } catch {
      // A failed audio request must never interrupt the match.
    } finally {
      if (loading === request) loading = undefined;
    }
  }

  function sync(track: Track) {
    const settings = useSound.getState();
    const now = context.currentTime;
    const musicVolume = settings.muted ? 0 : settings.music / 100;
    const effectVolume = settings.muted ? 0 : settings.effects / 100;
    dialogue.volume(settings.muted ? 0 : settings.voice / 100);
    music.gain.setTargetAtTime(musicVolume, now, .035);
    effects.gain.setTargetAtTime(effectVolume, now, .012);
    if (effectVolume) {
      samples ??= decode('effects').catch(() => { samples = undefined; return undefined; });
    } else stopEffects();
    if (musicVolume) void changeTrack(track);
    else loading = undefined;
  }

  function play(cue: Cue, delay: number) {
    if (!samples || document.hidden || useSound.getState().muted || !useSound.getState().effects) return;
    const when = context.currentTime + delay;
    const batch = generation;
    void samples.then(buffer => {
      if (!buffer || batch !== generation || context.state !== 'running' || document.hidden || context.currentTime > when + .35) return;
      const [offset, duration] = clips[cue];
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(effects);
      source.onended = () => voices.delete(source);
      voices.add(source);
      source.start(Math.max(context.currentTime, when), offset, duration);
    });
  }

  function visibility() {
    if (document.hidden) {
      stopEffects();
      dialogue.reset();
      void context.suspend().catch(() => {});
    } else if (context.state !== 'running') {
      void context.resume().catch(() => {});
    }
  }

  return { sync, play, dialogue, stopEffects, visibility, close: () => context.close() };
}

let player: ReturnType<typeof createPlayer> | undefined;
let track: Track = 'menu';

export function playCue(cue: Cue, delay = 0) {
  if (cue === 'undo' || cue === 'start') {
    player?.stopEffects();
    player?.dialogue.reset();
  }
  player?.play(cue, delay);
}

export function playVoice(key: string, options?: VoiceOptions) {
  const { muted, voice } = useSound.getState();
  if (!muted && voice) void player?.dialogue.play(key, options);
}

export function stopChatVoice() {
  player?.dialogue.stopChat();
}

export function setTrack(next: Track) {
  if (track === next) return;
  player?.dialogue.reset();
  track = next;
  player?.sync(track);
}

export function installPlayer() {
  function unlock() {
    if (document.hidden || typeof AudioContext === 'undefined') return;
    if (!player) {
      try { player = createPlayer(); } catch { return; }
      player.sync(track);
    }
    player.visibility();
  }
  const visibility = () => player?.visibility();
  const unsubscribe = useSound.subscribe(settings => {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Private browsing */ }
    player?.sync(track);
  });
  const gestures = ['pointerdown', 'touchend', 'keydown', 'click'];
  for (const event of gestures) document.addEventListener(event, unlock, true);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    unsubscribe();
    for (const event of gestures) document.removeEventListener(event, unlock, true);
    document.removeEventListener('visibilitychange', visibility);
    player?.dialogue.reset();
    void player?.close();
    player = undefined;
  };
}
