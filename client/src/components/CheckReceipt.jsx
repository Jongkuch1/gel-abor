import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { checkCodeInput, fdt, placeLabel, statusKey } from '../lib/format';
import { Card } from './ui';

/** "Check a receipt" box for county and state staff (UC5). */
export default function CheckReceipt({ reportBase }) {
  const { t, lang } = useI18n();
  const [value, setValue] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const { code, error } = checkCodeInput(value);
    if (error) {
      setResult({ kind: 'bad', text: t(error === 'forbidden' ? 'check.forbidden' : 'check.length') });
      return;
    }
    setBusy(true);
    try {
      const d = await api('/receipts/check', { method: 'POST', body: { code } });
      if (!d.match) setResult({ kind: 'bad', title: t('check.noMatchTitle'), text: t('check.noMatch') });
      else if (!d.inScope) setResult({ kind: 'warn', title: t('check.validTitle'), text: t('check.otherCounty', { county: d.county }) });
      else {
        const r = d.report;
        setResult({
          kind: 'ok',
          title: t('check.validTitle'),
          text: t('check.valid', {
            code: d.code,
            id: r.id,
            place: placeLabel(r, t),
            county: r.county,
            date: fdt(r.createdAt, lang),
            who: r.reporter.name,
            status: t(`status.${statusKey(r.status)}`).toLowerCase(),
          }),
          link: `${reportBase}/${r.id}`,
        });
      }
    } catch (err) {
      setResult({ kind: 'bad', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('check.title')} sub={t('check.sub')}>
      <form onSubmit={submit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14, alignItems: 'flex-end' }}>
        <label className="field" style={{ flex: '1 1 220px' }}>
          {t('check.label')}
          <input
            id="vc"
            className="box"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('check.placeholder')}
            autoComplete="off"
            dir="ltr"
            style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}
          />
        </label>
        <button className="btn btn-o" style={{ minHeight: 46 }} disabled={busy || !value.trim()}>
          {t('check.button')}
        </button>
      </form>
      {result && (
        <div className={`note ${result.kind === 'ok' ? 'ok' : result.kind === 'bad' ? 'bad' : ''}`} style={{ marginTop: 14 }} role="status">
          {result.title && <b style={{ fontWeight: 700 }}>{result.title} </b>}
          {result.text}{' '}
          {result.link && <Link to={result.link}>{t('check.open')}</Link>}
        </div>
      )}
    </Card>
  );
}
