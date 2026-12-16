import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import toast, { Toaster } from 'react-hot-toast';
import { finishWeChat } from './store/playerStore';
import Home from './app/Home';
import Room from './app/Room';
import { installGameAudio } from './audio/gameAudio';
import './app/globals.css';

function currentRoom() {
  return location.pathname.match(/^\/room\/([^/]+)\/?$/)?.[1];
}

function App() {
  useEffect(installGameAudio, []);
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

const root = createRoot(document.getElementById('root')!);
async function start() {
  if (new URLSearchParams(location.search).get('state')?.startsWith('wc')) {
    root.render(<main className="cover" role="status">正在登录微信…</main>);
    try {
      if (await finishWeChat()) toast.success('微信登录成功');
    } catch (error) {
      toast.error(error instanceof Error && /微信|档案/.test(error.message) ? error.message : '登录失败，请联网重试。');
    }
  }
  root.render(<StrictMode><App /></StrictMode>);
}
void start();
