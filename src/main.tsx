import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import Home from './app/Home';
import { registerBrush } from './app/brush';
import Room from './app/Room';
import { installGameAudio } from './audio/gameAudio';
import { installLibrary } from './store/library';
import './app/globals.css';
import './app/folio.css';

function currentRoom() {
  return location.pathname.match(/^\/room\/([^/]+)\/?$/)?.[1];
}

function App() {
  useEffect(installGameAudio, []);
  useEffect(installLibrary, []);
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
    </>
  );
}

registerBrush();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
