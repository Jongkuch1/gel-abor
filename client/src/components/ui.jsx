import Icon from './Icon';
import { useI18n } from '../i18n';
import { SEV, ST, statusKey, stepOf, longDate } from '../lib/format';

export function SeverityChip({ value }) {
  const { t } = useI18n();
  const c = SEV[value] || SEV.not_given;
  return (
    <span className="chip" style={{ background: c[0], color: c[1] }}>
      {t(`severity.${value}`)}
    </span>
  );
}

export function StatusChip({ value }) {
  const { t } = useI18n();
  const c = ST[value] || ST.Awaiting;
  return (
    <span className="chip" style={{ background: c[0], color: c[1] }}>
      <Icon name={c[2]} size={14} color={c[1]} width={2} />
      {t(`status.${statusKey(value)}`)}
    </span>
  );
}

export function Chip({ children }) {
  return (
    <span className="chip" style={{ background: '#F1F5F9', color: '#334155' }}>
      {children}
    </span>
  );
}

export function StepsBar({ status }) {
  const { t } = useI18n();
  const labels = [t('steps.reported'), t('steps.verified'), t('steps.helpOrganised'), t('steps.resolved')];
  const at = stepOf(status);
  return (
    <div className="steps" aria-label={t(`status.${statusKey(status)}`)}>
      {labels.map((x, i) => (
        <div key={x} className={i <= at && status !== 'Rejected' ? 'on' : ''}>
          <i />
          <span>{x}</span>
        </div>
      ))}
    </div>
  );
}

export function Card({ title, sub, extra, children, style, className = '' }) {
  return (
    <section className={`card ${className}`} style={style}>
      {(title || extra) && (
        <div className="ch">
          <div>
            {title && <h2>{title}</h2>}
            {sub && <p className="muted">{sub}</p>}
          </div>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, sub, back, actions }) {
  return (
    <>
      {back}
      <div className="phead">
        <div>
          <h1 className="disp">{title}</h1>
          {sub && <p className="sub">{sub}</p>}
        </div>
        {actions && (
          <div className="row" style={{ gap: 10 }}>
            {actions}
          </div>
        )}
      </div>
    </>
  );
}

/** Dashboard head that says what is happening now, in one sentence, with the area and date under it. */
export function Headline({ title, sub, area, actions }) {
  const { lang } = useI18n();
  return (
    <div className="phead headline">
      <div>
        <h1 className="disp">{title}</h1>
        {sub && <p className="lead">{sub}</p>}
        <p className="meta">
          <Icon name="pin" size={15} />
          {area}
          <Icon name="clock" size={15} style={{ marginInlineStart: 8 }} />
          {longDate(new Date(), lang)}
        </p>
      </div>
      {actions}
    </div>
  );
}

export function WaveBars({ n = 30 }) {
  return (
    <div className="wave" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ height: `${20 + Math.round(70 * Math.abs(Math.sin(i * 1.7)))}%` }} />
      ))}
    </div>
  );
}

/** Horizontal bars: [label, value, colour]. */
export function Bars({ items }) {
  const mx = Math.max(1, ...items.map((x) => x[1]));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
      {items.map(([l, v, c]) => (
        <div key={l}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{l}</span>
            <b style={{ fontWeight: 600 }}>{v}</b>
          </div>
          <div style={{ background: '#F1F5F9', borderRadius: 2, marginTop: 6 }}>
            <div className="bar" style={{ display: 'block', width: `${(v / mx) * 100}%`, background: c }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="loading">{t('common.loading')}</div>;
}

export function ErrorNote({ error, onRetry }) {
  const { t } = useI18n();
  if (!error) return null;
  return (
    <div className="note bad" role="alert">
      {error.message}{' '}
      {onRetry && (
        <button className="btn btn-g btn-sm" onClick={() => onRetry()} style={{ marginInlineStart: 8 }}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export function SmsBubble({ body, at }) {
  return (
    <div className="sms">
      <p style={{ margin: 0, color: '#1F2937' }} dir="ltr">
        {body}
      </p>
      {at && (
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {at}
        </p>
      )}
    </div>
  );
}

export const linkStyle = {};
