import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import Home from './app/Home';
import Room from './app/Room';
import { installGameAudio } from './audio/gameAudio';
import { redactTelemetryUrl } from './lib/telemetry';
import { installActivity } from './store/activity';
import './app/globals.css';

function currentRoom() {
  return location.pathname.match(/^\/room\/([^/]+)\/?$/)?.[1];
}

function App() {
  useEffect(installGameAudio, []);
  useEffect(installActivity, []);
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
      <Toaster containerClassName="game-notices" position="top-center" toastOptions={{ duration: 3000 }} />
      {roomId ? <Room key={roomId} roomId={roomId} /> : <Home openRoom={openRoom} />}
      {import.meta.env.GAME_STATS && <>
        <Analytics beforeSend={redactTelemetryUrl} />
        <SpeedInsights beforeSend={redactTelemetryUrl} />
      </>}
    </>
  );
}

const Admin = lazy(() => import('./app/Admin'));
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/^\/admin\/?$/.test(location.pathname)
      ? <Suspense fallback={null}><Admin /></Suspense>
      : <App />}
  </StrictMode>
);
