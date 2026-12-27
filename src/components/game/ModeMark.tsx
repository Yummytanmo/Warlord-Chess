function Blade() {
  return <>
    <path d="M22 37V6l4-6 4 6v31z" fill="currentColor"/>
    <path d="M26 5v30l3-2V7z" fill="#5e3314" opacity=".46"/>
    <path d="M16 36l10-3 10 3 2 4-12-2-12 2zM24 40h4v9h-4zM22 49h8v3h-8z" fill="currentColor"/>
  </>;
}

// Two game pieces, crossed bronze swords and a pair of signal flags.
export function ModeMark({ mode }: { mode: 'local' | 'ai' | 'online' }) {
  return <svg className="mode-mark" viewBox="0 0 52 52" fill="none" aria-hidden="true">
    {mode === 'local' && <>
      {['将', '帅'].map((glyph, i) => <g key={glyph} transform={i ? 'translate(19 32)' : 'translate(33 19)'}>
        <circle r="16" stroke="currentColor" strokeWidth="1.6" fill="var(--mark-ink)" />
        <circle r="13.5" stroke="currentColor" strokeWidth=".9" />
        <text y="6.8" textAnchor="middle" fill="currentColor" fontFamily="var(--font-brush)" fontSize="20" letterSpacing="0">{glyph}</text>
      </g>)}
    </>}
    {mode === 'ai' && <>
      <g transform="rotate(-44 26 26)"><Blade /></g>
      <g transform="rotate(44 26 26)">
        <path d="M20 17h12v19H20z" fill="var(--mark-ink)" />
        <Blade />
      </g>
    </>}
    {mode === 'online' && <>
      <g transform="rotate(10 26 26)" fill="currentColor">
        <path d="M17 9c8-6 19 4 30-3l-8 12 8 8c-9 7-20-3-30 3z"/>
        <path d="M17 12c8-5 16 3 25-1M17 25c8-5 16 3 25-1" stroke="var(--mark-ink)" strokeWidth="1.2"/>
        <path d="M12 7h3v41h-3zM10 7l3.5-6L17 7zM11 9 1 14l9 1zM11 15 3 23l7-2z"/>
      </g>
      <path d="M23 34c6-4 11 4 21-1M19 40c6-4 11 4 21-1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
    </>}
  </svg>;
}
