import { useEffect, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { brushFont, registerBrush } from '@/app/brush';
import { useEffects } from '@/effects/preferences';
import './boardGate.css';

type Status = 'loading' | 'ready' | 'slow' | 'failed';

export function BoardGate({ children, replay = false }: { children: ReactNode; replay?: boolean }) {
  return useBoardLoading(replay ? '正在打开复盘' : '正在进入对局') ?? children;
}

// A whole lesson can contain several diagrams. Retry the font once for all of them.
export function useBoardLoading(title: string) {
  const [face, setFace] = useState(brushFont);
  const [status, setStatus] = useState<Status>(() => face?.status === 'loaded' ? 'ready' : 'loading');
  const { active } = useEffects();

  useEffect(() => {
    if (!face) return;
    if (face.status === 'loaded') {
      setStatus('ready');
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => setStatus('slow'), 12000);
    void face.load().then(() => {
      if (!cancelled) setStatus('ready');
    }, () => {
      if (!cancelled) setStatus('failed');
    }).finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [face]);

  function retry() {
    const next = registerBrush();
    setFace(next);
    setStatus(next?.status === 'loaded' ? 'ready' : 'loading');
  }

  if (status === 'ready') return null;
  const error = !face ? '无法加载棋字' : status === 'failed' ? '棋字加载失败' : status === 'slow' ? '棋字加载较慢' : '';
  return <div className="board-loading">
    <div className="loading-seal" data-spin={active && !error}
      role={error ? undefined : 'progressbar'} aria-label={error ? undefined : '棋字加载中'} />
    {error ? <>
      <h2 role="alert">{error}</h2>
      <p>{!face ? '请使用支持网页字体的新版浏览器' : status === 'slow' ? '可以继续等待，也可以重新加载' : '请检查网络连接后重试'}</p>
      {face && <button onClick={retry}>
        <RefreshCw size={17} />重新加载
      </button>}
    </> : <>
      <h2>{title}</h2>
      <p>加载书法棋字…</p>
    </>}
  </div>;
}
