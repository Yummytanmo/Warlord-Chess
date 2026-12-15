import { memo, type CSSProperties } from 'react';
import './river.css';

// Distant silhouettes follow the valley. Each wing pivots around the same body.
const birds = [[0, 13, .66], [22, 5, .8], [46, 9, 1], [67, 22, .78], [84, 26, .53]];

export const RiverScene = memo(function RiverScene() {
  return (
    <div className="river-scene" aria-hidden="true">
      <div className="valley-mist" />
      <div className="valley-mist east" />
      <div className="river-light">
        {Array.from({ length: 15 }, (_, i) => (
          <i key={i} style={{ left: (i * 37 % 89) + '%', top: (i * 23 % 100) + '%',
            animationDelay: -i * .63 + 's', animationDuration: 2 + i % 4 * .47 + 's' }} />
        ))}
      </div>
      <div className="wild-geese">
        {birds.map(([left, top, scale], i) => (
          <svg viewBox="0 0 30 24" key={i} style={{ left: left + '%', top: top + '%', width: 13 * scale + '%', animationDelay: -i * .31 + 's' }}>
            <path d="M15 12Q11 4 0 5Q9 6 14 14L16 14Q21 5 30 4Q20 3 15 12Z" />
          </svg>
        ))}
      </div>
      {[5, 84, 22, 68, 95, 14, 79, 34, 59, 2, 90, 29, 73, 9, 53, 18].map((x, i) => (
        <i key={i} className={i % 4 === 0 ? 'wind-leaf' : 'gold-dust'}
          style={{ left: x + '%', '--gust': (i % 3 - 1) * 7 + 9 + 'vw',
            '--flight': 10 + (i * 7 % 9) + 's', '--offset': -(i * 3.74 % 13) + 's',
            '--size': .65 + (i * 3 % 7) * .12 } as CSSProperties} />
      ))}
    </div>
  );
});
