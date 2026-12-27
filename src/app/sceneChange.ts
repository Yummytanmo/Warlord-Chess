import { flushSync } from 'react-dom';

// Only local navigation uses snapshots. Room updates, clocks and moves always
// commit immediately. Browsers without snapshots use the CSS entrance alone.
export function changeScene(update: () => void) {
  const root = document.documentElement;
  if (root.hasAttribute('data-capturing')) return;
  if (!document.startViewTransition || document.hidden || root.dataset.sceneMotion !== 'on') {
    update();
    return;
  }

  // The old screen can still receive a second click before capture completes.
  root.setAttribute('data-capturing', '');
  const commit = () => {
    root.removeAttribute('data-capturing');
    flushSync(update);
  };
  try {
    document.startViewTransition(commit);
  } catch (error) {
    // Snapshot creation can fail before the browser takes over the callback.
    if (!root.hasAttribute('data-capturing')) throw error;
    commit();
  }
}
