import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import Home from './app/Home';
import Room from './app/Room';
import { installGameAudio } from './audio/gameAudio';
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

  function openRoom(id: string) {
    history.pushState(null, '', `/room/${id}`);
    setRoomId(id);
  }

  return (
    <>
      <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
      {roomId ? <Room key={roomId} roomId={roomId} /> : <Home openRoom={openRoom} />}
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
