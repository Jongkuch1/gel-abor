import { useId } from 'react';
import COUNTIES from '../assets/jonglei-counties.json';
import GEO from '../assets/jonglei-rivers-borders.json';
import { useI18n } from '../i18n';
import { SEV, SEVERITIES } from '../lib/format';

// Official county borders (OCHA and the National Bureau of Statistics, via geoBoundaries), simplified.
// Drawn as plain SVG so the page needs no map tiles and stays readable on a slow connection.
const BOX = { west: 30.12, east: 33.6, south: 5.78, north: 9.6 };
const K = Math.cos((7.7 * Math.PI) / 180);
const SCALE = 200;
const W = (BOX.east - BOX.west) * K * SCALE;
const H = (BOX.north - BOX.south) * SCALE;
const xy = ([lng, lat]) => [((lng - BOX.west) * K * SCALE).toFixed(1), ((BOX.north - lat) * SCALE).toFixed(1)];
const line = (points) => `M${points.map((p) => xy(p).join(' ')).join('L')}`;

const SHAPES = COUNTIES.counties.map((c) => ({ name: c.name, d: c.rings.map((r) => `${line(r)}Z`).join('') }));
const RIVERS = GEO.rivers.map(line).join('');
// Where each name sits, moved off the county's middle where a neighbour or the river is too close.
const LABELS = {
  'Twic East': [31.33, 7.06],
  'Bor South': [32.0, 6.45],
  Duk: [31.25, 7.62],
  Ayod: [30.95, 8.3],
  Fangak: [30.57, 8.99],
  'Canal/Pigi': [31.5, 9.12],
  Uror: [32.12, 7.55],
  Nyirol: [32.1, 8.62],
  Akobo: [32.88, 7.82],
};
const INK = { Severe: '#fff', High: '#0B2239', Moderate: '#0B2239', Low: '#fff' };

/** Jonglei's nine counties, each filled with the colour of its worst report in the last 24 hours. */
export default function JongleiMap({ counties, onOpen }) {
  const { t } = useI18n();
  const hatch = useId();
  const byName = Object.fromEntries(counties.map((c) => [c.name, c]));
  const describe = (c) => {
    if (c.floodReports) return `${t(`severity.${c.worst}`)}, ${t('state.floodCount', { n: c.floodReports })}`;
    return c.status === 'not_set_up' ? t('state.legendNotSetUp') : t('state.legendNone');
  };
  return (
    <div>
      <svg className="jmap" viewBox={`0 0 ${W.toFixed(0)} ${H.toFixed(0)}`} role="group" aria-label={t('state.mapTitle')}>
        <defs>
          <pattern id={hatch} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="9" height="9" fill="#fff" />
            <path d="M0 0V9" stroke="#CBD5E1" strokeWidth="3" />
          </pattern>
        </defs>
        {SHAPES.map(({ name, d }) => {
          const c = byName[name];
          if (!c) return null;
          const fill = c.floodReports ? SEV[c.worst][2] : c.status === 'not_set_up' ? `url(#${hatch})` : '#E2E8F0';
          return (
            <path
              key={name}
              d={d}
              fill={fill}
              tabIndex={0}
              role="link"
              aria-label={`${name}: ${describe(c)}`}
              onClick={() => onOpen(c.id)}
              onKeyDown={(e) => e.key === 'Enter' && onOpen(c.id)}
            />
          );
        })}
        <path className="river" d={RIVERS} />
        {SHAPES.map(({ name }) => {
          const c = byName[name];
          if (!c) return null;
          const [x, y] = xy(LABELS[name]);
          const on = c.floodReports > 0;
          return (
            <text key={name} x={x} y={y} fill={on ? INK[c.worst] || '#fff' : '#334155'} className={on ? undefined : 'halo'} aria-hidden="true">
              <tspan x={x}>{name}</tspan>
              {on && (
                <tspan x={x} dy="26" className="n">
                  {t(c.floodReports === 1 ? 'state.reportOne' : 'state.reportMany', { n: c.floodReports })}
                </tspan>
              )}
            </text>
          );
        })}
      </svg>
      <ul className="legend">
        {[...SEVERITIES].reverse().map((k) => (
          <li key={k}>
            <i style={{ background: SEV[k][2] }} />
            {t(`severity.${k}`)}
          </li>
        ))}
        <li>
          <i style={{ background: '#E2E8F0' }} />
          {t('state.legendNone')}
        </li>
        <li>
          <i className="hatch" />
          {t('state.legendNotSetUp')}
        </li>
      </ul>
      <p className="small muted" style={{ margin: '8px 0 0' }}>
        {t('state.mapCredit')}
      </p>
    </div>
  );
}
