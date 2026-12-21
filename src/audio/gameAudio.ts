import { useGameStore } from '@/store/gameStore';
import { checkAttacker, checkTheme } from '@/effects/checkCue';
import { GamePhase, type GameState, type PlayerColor } from '@/types/game';
import type { Cue } from './clips';
import { installPlayer, playCue, playVoice, setTrack } from './player';
import { skillVoice } from './skillVoice';

type Sound = [cue: Cue, delay?: number];

// Compare confirmed game states, never an outgoing command or a room's connection status.
export function gameSounds(before: GameState, after: GameState, color: PlayerColor | null, reduced: boolean,
  checking = !!checkAttacker(before, after)): Sound[] {
  if (after.gamePhase === GamePhase.HERO_SELECTION || before === after) return [];
  if (before.gamePhase === GamePhase.GAME_OVER && after.gamePhase === GamePhase.PLAYING &&
      before.roundId === after.roundId) return [['undo']];
  if (after.gamePhase === GamePhase.PLAYING &&
    (before.gamePhase !== GamePhase.PLAYING || before.roundId !== after.roundId)) return [['start']];
  if (before.gamePhase === GamePhase.GAME_OVER) return [];

  const sounds: Sound[] = [];
  const delta = after.moveHistory.length - before.moveHistory.length;
  const move = after.moveHistory.at(-1);
  if (delta < 0 || (after.actionCount ?? 0) < (before.actionCount ?? 0)) return [['undo']];
  if (delta === 1 && move) {
    const hit = !!move.capturedPiece;
    sounds.push([hit ? 'capture' : 'move', reduced ? 0 : hit ? .085 : .14]);
  }
  if (after.gamePhase === GamePhase.GAME_OVER) {
    const outcome = !after.winner ? 'draw' : color && color !== after.winner ? 'defeat' : 'victory';
    if (checking) return [...sounds, ['check', .24], [outcome, .85]];
    return [...sounds, [outcome, delta ? .32 : 0]];
  }

  const actor = after.players.find(p => p.color === before.currentPlayer)!;
  const previous = before.players.find(p => p.color === before.currentPlayer)!;
  const skill = actor.hero.skills.find((s, i) => s.isUsed && !previous.hero.skills[i]?.isUsed);
  const awakened = after.players.some((p, i) => p.hero.awakened && !before.players[i].hero.awakened);
  const continuation = after.turnState && after.turnState.sourceSkillId !== before.turnState?.sourceSkillId;

  if (checking) sounds.push(['check', delta ? .24 : 0]);
  else if (awakened) sounds.push(['awaken', .15]);
  else if (skill?.id === 'hanxin_yongbing' || skill?.id === 'liubang_qinzheng') sounds.push(['shift']);
  else if (skill?.id === 'fankuai_cijue' || actor.pieces.length > previous.pieces.length) sounds.push(['summon']);
  else if (skill || continuation || (after.notice && after.notice !== before.notice)) sounds.push(['skill', delta ? .2 : 0]);
  return sounds;
}

export function installGameAudio() {
  const close = installPlayer();
  function click(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest('button:enabled, a[href], summary');
    if (!target || target.closest('[data-audio-controls]')) return;
    playCue(target.matches('.hero-card') ? 'hero' : 'tap');
  }
  document.addEventListener('click', click, true);

  let joining = false;
  const unsubscribe = useGameStore.subscribe((next, prev) => {
    if (next.roomId !== prev.roomId) joining = !!next.roomId;
    const state = next.gameState;
    if (state === prev.gameState) {
      if (next.selectedPiece && next.selectedPiece !== prev.selectedPiece) playCue('pick');
      return;
    }
    setTrack(state && state.gamePhase !== GamePhase.HERO_SELECTION ? 'match' : 'menu');
    if (joining) {
      joining = false;
      return;
    }
    if (state && prev.gameState) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const attacker = checkAttacker(prev.gameState, state);
      for (const [cue, delay] of gameSounds(prev.gameState, state, next.playerColor, reduced, !!attacker)) playCue(cue, delay);
      // Announce a check instead of starting two voices on the same move.
      if (attacker) {
        playVoice(checkTheme(attacker) + '_check', { check: true });
        return;
      }
      // Wait for both choices to lock so a preview or pending selection stays private.
      if (state.mode !== 'classic' && prev.gameState.gamePhase === GamePhase.HERO_SELECTION && state.gamePhase === GamePhase.PLAYING &&
          state.roundId === prev.gameState.roundId && !state.actionCount) {
        const [red, black] = state.players;
        playVoice(red.hero.id, { nextHero: black.hero.id });
      }
      const line = skillVoice(prev.gameState, state);
      if (line) playVoice(line[0], { skill: true, take: line[1] });
    }
  });

  return () => {
    unsubscribe();
    document.removeEventListener('click', click, true);
    close();
  };
}
