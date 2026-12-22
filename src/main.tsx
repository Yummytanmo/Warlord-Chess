import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import Home from './app/Home';
import Room from './app/Room';
import { installLibrary } from './store/library';
import { installGameAudio } from './audio/gameAudio';
import './app/globals.css';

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
      <Toaster containerClassName="game-notices" position="top-center" toastOptions={{ duration: 3000 }} />
      {roomId ? <Room key={roomId} roomId={roomId} /> : <Home openRoom={openRoom} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
