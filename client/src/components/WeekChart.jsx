import { useI18n } from '../i18n';
import { SEV } from '../lib/format';

const ORDER = ['Severe', 'High', 'Moderate', 'Low'];

/** Stacked bars per day by severity, in the map's colours (prototype "Reports this week"). */
export default function WeekChart({ days, height = 220 }) {
  const { t, lang } = useI18n();
  const max = Math.max(4, ...days.map((d) => d.total));
  const label = (iso, i) => {
    if (i === days.length - 1) return t('trends.today');
    return new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar' : 'en-GB', { weekday: 'short' });
  };
  return (
    <>
      <div
        style={{ display: 'flex', alignItems: 'flex-end', gap: 14, height, marginTop: 22, paddingBottom: 26, borderBottom: '1px solid #F1F5F9' }}
        role="img"
        aria-label={t('trends.chartLabel')}
      >
        {days.map((d, i) => (
          <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', position: 'relative' }}>
            <span className="small" style={{ fontWeight: 600 }}>
              {d.total}
            </span>
            <div style={{ width: '100%', maxWidth: 44, display: 'flex', flexDirection: 'column-reverse', borderRadius: '6px 6px 0 0', overflow: 'hidden' }}>
              {ORDER.map((s) => (
                <i key={s} style={{ display: 'block', height: (d.bySeverity[s] / max) * (height - 50), background: SEV[s][2] }} />
              ))}
              <i style={{ display: 'block', height: (d.bySeverity.not_given / max) * (height - 50), background: SEV.not_given[2] }} />
            </div>
            <span className="small muted" style={{ position: 'absolute', bottom: -24 }}>
              {label(d.date, i)}
            </span>
          </div>
        ))}
      </div>
      <p className="small muted" style={{ margin: '30px 0 0' }}>
        {t('trends.chartNote')}
      </p>
    </>
  );
}
