import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DEMO_MODE } from '../lib/demo';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { fdt } from '../lib/format';

/** Public "Check a receipt" page. The QR code on every receipt opens /verify/CODE. No sign-in needed. */
export default function Verify() {
  const { code: param } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [value, setValue] = useState(param || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setValue(param || '');
    setResult(null);
    setError(null);
    if (!param) return;
    api(`/receipts/verify/${encodeURIComponent(param)}`)
      .then(setResult)
      .catch((e) => setError(e.message));
  }, [param]);

  const r = result && result.match && result.report;
  return (
    <div className="rwrap">
      <div className="vpage">
        <div className="noprint" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <Link to="/" className="logo" dir="ltr">
            <span className="wm" style={{ fontSize: 12 }}>Gel Abor</span>
          </Link>
          <button className="btn btn-g" onClick={() => navigate(-1)}>
            ← {t('common.back')}
          </button>
        </div>
        <div className="card" style={{ padding: 24 }}>
          <h1 className="disp" style={{ fontSize: 28, margin: 0 }}>{t('verify.title')}</h1>
          <p style={{ margin: '8px 0 0', color: 'var(--mute)' }}>{t('verify.sub')}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const c = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
              if (c) navigate(`/verify/${c}`);
            }}
            style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16, alignItems: 'flex-end' }}
          >
            <label className="field" style={{ flex: '1 1 220px' }}>
              {t('verify.label')}
              <input className="box" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. HS3Y-ZB3V" autoComplete="off" dir="ltr" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }} />
            </label>
            <button className="btn btn-o" style={{ minHeight: 46 }}>{t('check.button')}</button>
          </form>
          {error && <div className="vres bad" role="status">{error}</div>}
          {result && r && (
            <div className="vres ok" role="status">
              <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#166534' }}>{t('verify.valid')}</p>
              <p style={{ margin: '6px 0 0', color: 'var(--mute)' }}>{t(DEMO_MODE ? 'demo.receipt' : 'verify.validSub')}</p>
              <dl>
                <dt>{t('verify.code')}</dt>
                <dd className="ltr">{result.code}</dd>
                <dt>{t('verify.report')}</dt>
                <dd className="ltr">{r.id}</dd>
                <dt>{t('receipt.sentAt')}</dt>
                <dd>{fdt(r.createdAt, lang)}</dd>
                <dt>{t('receipt.county')}</dt>
                <dd>{r.county}</dd>
                <dt>{t('receipt.place')}</dt>
                <dd>{r.place}</dd>
                <dt>{t('receipt.reportedBy')}</dt>
                <dd>{r.reporter}</dd>
                <dt>{t('verify.status')}</dt>
                <dd>{r.status}</dd>
              </dl>
              <p className="small muted" style={{ margin: '12px 0 0' }}>{t('verify.limited')}</p>
            </div>
          )}
          {result && !result.match && (
            <div className="vres bad" role="status">
              <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#991B1B' }}>{t('verify.noMatch')}</p>
              <p style={{ margin: '6px 0 0', color: 'var(--mute)' }}>{t('verify.noMatchSub', { code: param })}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
