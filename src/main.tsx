import { lazy, StrictMode, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import Home from './app/Home';
import { registerBrush } from './app/brush';
import Room from './app/Room';
import { installGameAudio } from './audio/gameAudio';
import { redactTelemetryUrl } from './lib/telemetry';
import { installActivity } from './store/activity';
import { installLibrary } from './store/library';
import { useEffects } from './effects/preferences';
import './app/globals.css';
import './app/folio.css';
import './app/sceneChange.css';

function currentRoom() {
  return location.pathname.match(/^\/room\/([^/]+)\/?$/)?.[1];
}

function App() {
  useEffect(installGameAudio, []);
  useEffect(installActivity, []);
  useEffect(installLibrary, []);
  const { active } = useEffects();
  useLayoutEffect(() => {
    // Radix mounts full-screen dialogs outside the React root.
    document.documentElement.dataset.sceneMotion = active ? 'on' : 'off';
  }, [active]);
  const [roomId, setRoomId] = useState(currentRoom);
  useEffect(() => {
    const onPopState = () => setRoomId(currentRoom());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function openRoom(id: string, watch = false) {
    history.pushState(null, '', '/room/' + id + (watch ? '?watch=1' : ''));
    setRoomId(id);
  }

  return (
    <>
      <Toaster containerClassName="game-notices" position="top-center" toastOptions={{
        duration: 3000,
        className: 'game-notice',
        success: { iconTheme: { primary: 'var(--scene-gold)', secondary: 'var(--scene-ink)' } },
        error: { iconTheme: { primary: 'var(--red-side)', secondary: 'var(--scene-ink)' } },
      }} />
      {roomId ? <Room key={roomId} roomId={roomId} /> : <Home openRoom={openRoom} />}
      {import.meta.env.GAME_STATS && <>
        <Analytics beforeSend={redactTelemetryUrl} />
        <SpeedInsights beforeSend={redactTelemetryUrl} />
      </>}
    </>
  );
}

const Admin = lazy(() => import('./app/Admin'));
registerBrush();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/^\/admin\/?$/.test(location.pathname)
      ? <Suspense fallback={null}><Admin /></Suspense>
      : <App />}
  </StrictMode>
);
