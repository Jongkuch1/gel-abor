import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FloodMap from '../../components/FloodMap';
import WeekChart from '../../components/WeekChart';
import ReportDetail from '../../components/ReportDetail';
import Icon from '../../components/Icon';
import Worklist from '../../components/Worklist';
import { Bars, Card, ErrorNote, Headline, Loading, PageHead, SmsBubble } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/useApi';
import { ago, duration, fdt, SEV } from '../../lib/format';

/** Selected report shown beside a map (prototype "detail"). */
export function SideDetail({ id, openBase }) {
  const { t } = useI18n();
  const d = useApi(id ? `/reports/${encodeURIComponent(id)}` : null);
  if (!id)
    return (
      <Card>
        <p className="muted" style={{ margin: 0 }}>
          {t('county.pick')}
        </p>
      </Card>
    );
  if (!d.data) return d.error ? <ErrorNote error={d.error} onRetry={d.reload} /> : <Loading />;
  return <ReportDetail data={{ ...d.data, viewerIsStaff: true }} openPath={`${openBase}/${id}`} onChanged={(x) => d.setData(x)} />;
}

// The county's three open steps, in the order a report goes through them.
const STEPS = ['Awaiting', 'Verified', 'Help sent'];
const STEP_KEY = { Awaiting: 'check', Verified: 'help', 'Help sent': 'close' };

export function CountyHome() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const stats = useApi('/stats', { refreshMs: 30000 });
  const lists = {
    Awaiting: useApi('/reports?status=Awaiting&sort=severity&limit=50', { refreshMs: 30000 }),
    Verified: useApi('/reports?status=Verified&sort=severity&limit=50', { refreshMs: 30000 }),
    'Help sent': useApi('/reports?status=Help%20sent&sort=severity&limit=50', { refreshMs: 30000 }),
  };
  const map = useApi('/map?range=24h', { refreshMs: 30000 });
  const trends = useApi('/trends?days=7');
  const [step, setStep] = useState('Awaiting');
  const waiting = lists.Awaiting.data;
  const list = lists[step];
  const counts = (waiting && waiting.counts) || {};
  const n = counts.Awaiting || 0;
  const severe = waiting ? waiting.reports.filter((r) => r.severity === 'Severe').length : 0;
  const s = stats.data;

  function refresh() {
    [...Object.values(lists), stats, map].forEach((x) => x.reload(true));
  }

  return (
    <>
      <Headline
        title={!waiting ? t('nav.county.home') : n === 0 ? t('county.headNone') : t(n === 1 ? 'county.headOne' : 'county.headMany', { n })}
        sub={
          waiting && n > 0 && s && s.awaiting.oldestAt
            ? `${severe ? t(severe === 1 ? 'county.severeOne' : 'county.severeMany', { n: severe }) : ''} ${t('county.oldestWait', { d: duration(s.awaiting.oldestAt, t) })}`.trim()
            : null
        }
        area={t('shell.countyArea', { county: user.county })}
        actions={
          <Link className="btn btn-g" to="/county/sitrep">
            <Icon name="file" size={18} />
            {t('nav.county.sitrep')}
          </Link>
        }
      />
      <ErrorNote error={list.error} onRetry={list.reload} />
      <section className="card flush">
        <div className="wtabs" role="tablist" aria-label={t('county.stepsLabel')}>
          {STEPS.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={step === k} onClick={() => setStep(k)}>
              <b>{counts[k] ?? '–'}</b>
              <span>{t(`county.step.${STEP_KEY[k]}`)}</span>
            </button>
          ))}
        </div>
        {list.data ? (
          <Worklist key={step} reports={list.data.reports} openBase="/county/queue" empty={t(`county.stepEmpty.${STEP_KEY[step]}`)} onChanged={refresh} />
        ) : (
          !list.error && <Loading />
        )}
      </section>
      <div className="split">
        <Card title={t('county.mapToday')} extra={<Link to="/county/map" className="more">{t('county.fullMap')}</Link>}>
          <div style={{ marginTop: 16 }}>{map.data ? <FloodMap data={map.data} onSelect={(id) => navigate(`/county/queue/${id}`)} /> : <Loading />}</div>
        </Card>
        <Card title={t('county.week')} extra={<Link to="/county/trends" className="more">{t('nav.county.trends')}</Link>}>
          {trends.data ? <WeekChart days={trends.data.days} height={150} /> : <Loading />}
          <ErrorNote error={stats.error} onRetry={stats.reload} />
          {s && (
            <dl className="facts24">
              <div>
                <dt>{t('county.today')}</dt>
                <dd>{s.today.total}</dd>
              </div>
              <div>
                <dt>{t('county.decided')}</dt>
                <dd>{s.decidedToday.verified}</dd>
              </div>
              <div>
                <dt>{t('county.medianTarget', { n: s.targetMinutes })}</dt>
                <dd>{s.medianMinutesToVerify == null ? '–' : t('time.min', { n: s.medianMinutesToVerify })}</dd>
              </div>
            </dl>
          )}
        </Card>
      </div>
    </>
  );
}

export function MapPage({ base, title }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [range, setRange] = useState('24h');
  const [sel, setSel] = useState(null);
  const { data, error, loading, reload } = useApi(`/map?range=${range}`);
  const selected = sel || (data && data.features[0] && data.features[0].properties.id);
  return (
    <>
      <PageHead title={t('county.mapTitle')} sub={t('county.mapSub')} />
      <div className="row" style={{ alignItems: 'stretch' }}>
        <div style={{ flex: '2 1 560px' }}>
          <Card
            title={title || user.county || t('shell.stateArea')}
            extra={
              <div className="tabs" role="tablist">
                {['24h', '7d', '30d'].map((r) => (
                  <button key={r} role="tab" aria-selected={range === r} className={`tab ${range === r ? 'on' : ''}`} onClick={() => setRange(r)}>
                    {t(`county.range.${r}`)}
                  </button>
                ))}
              </div>
            }
          >
            <ErrorNote error={error} onRetry={reload} />
            <div style={{ marginTop: 16 }}>{loading && !data ? <Loading /> : data && <FloodMap big data={data} selectedId={selected} onSelect={setSel} />}</div>
          </Card>
        </div>
        <div style={{ flex: '1 1 300px' }}>
          <SideDetail id={selected} openBase={base} />
        </div>
      </div>
    </>
  );
}

export const CountyMap = () => <MapPage base="/county/queue" />;

export function Trends() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useApi('/trends?days=7');
  const today = data && data.days[data.days.length - 1];
  return (
    <>
      <PageHead title={t('county.trendsTitle')} sub={t('county.trendsSub')} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <Card title={t('county.week')}>
            <WeekChart days={data.days} />
          </Card>
          <div className="row">
            <div style={{ flex: '1 1 320px' }}>
              <Card title={t('county.bySeverity')}>
                <Bars items={['Severe', 'High', 'Moderate', 'Low'].map((s) => [t(`severity.${s}`), today.bySeverity[s], SEV[s][2]])} />
              </Card>
            </div>
            <div style={{ flex: '1 1 320px' }}>
              <Card title={t('county.byChannel')}>
                <Bars
                  items={[
                    [t('county.channel.webVoice'), today.byChannel.webVoice, '#0284C7'],
                    [t('county.channel.webText'), today.byChannel.webText, '#0284C7'],
                    [t('county.channel.voice'), today.byChannel.voice, '#0284C7'],
                    [t('county.channel.sms'), today.byChannel.sms, '#0284C7'],
                    [t('county.channel.ussd'), today.byChannel.ussd, '#0284C7'],
                  ]}
                />
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  );
}

const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function Sitrep() {
  const { t } = useI18n();
  const { user } = useAuth();
  const now = new Date();
  const [from, setFrom] = useState(toLocalInput(new Date(now.getTime() - 86400000)));
  const [to, setTo] = useState(toLocalInput(now));
  const [countyId, setCountyId] = useState('');
  const counties = useApi(user.role === 'state_admin' ? '/counties' : null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function generate(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
      if (countyId) body.countyId = Number(countyId);
      setResult(await api('/sitreps', { method: 'POST', body }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title={t('county.sitrepTitle')} sub={t('county.sitrepSub')} />
      <Card title={t('county.sitrepCard')}>
        <form onSubmit={generate} style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', margin: '16px 0' }}>
          <label className="field">
            {t('county.from')}
            <input type="datetime-local" className="box" value={from} onChange={(e) => setFrom(e.target.value)} required />
          </label>
          <label className="field">
            {t('county.to')}
            <input type="datetime-local" className="box" value={to} onChange={(e) => setTo(e.target.value)} required />
          </label>
          {counties.data && (
            <label className="field">
              {t('table.county')}
              <select className="box" value={countyId} onChange={(e) => setCountyId(e.target.value)}>
                <option value="">{t('state.allCounties')}</option>
                {counties.data.counties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="btn btn-o" style={{ minHeight: 46 }} disabled={busy}>
            <Icon name="file" size={18} />
            {result ? t('county.regenerate') : t('county.generate')}
          </button>
          {result && (
            <button type="button" className="btn btn-g" style={{ minHeight: 46 }} onClick={() => navigator.clipboard.writeText(result.text)}>
              {t('county.copyText')}
            </button>
          )}
        </form>
        <ErrorNote error={error} />
        {result ? <pre className="rep">{result.text}</pre> : <p className="muted">{t('county.pressGenerate')}</p>}
      </Card>
    </>
  );
}

export function Reporters() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload, setData } = useApi('/reporters');
  const review = useApi('/sms/review');
  const [reveal, setReveal] = useState(null);
  const [reason, setReason] = useState('');
  const [revealError, setRevealError] = useState(null);

  async function doReveal(e) {
    e.preventDefault();
    setRevealError(null);
    try {
      const d = await api(`/reporters/${reveal.id}/reveal`, { method: 'POST', body: { reason } });
      setData((s) => ({ ...s, reporters: s.reporters.map((x) => (x.id === reveal.id ? { ...x, phone: d.phone } : x)) }));
      setReveal(null);
      setReason('');
    } catch (err) {
      setRevealError(err);
    }
  }

  const n = data ? data.reporters.length : 0;
  return (
    <>
      <PageHead title={t('county.reportersTitle')} sub={t('county.reportersSub', { county: user.county || 'Jonglei' })} />
      <Card title={t('county.reportersCount', { n })}>
        <ErrorNote error={error} onRetry={reload} />
        {loading && !data && <Loading />}
        {data && (
          <div className="scroll" style={{ marginTop: 16 }}>
            <table className="t">
              <thead>
                <tr>
                  <th>{t('county.rName')}</th>
                  <th>{t('county.rPayam')}</th>
                  <th>{t('county.rCount')}</th>
                  <th>{t('county.rLast')}</th>
                  <th>{t('county.rPhone')}</th>
                </tr>
              </thead>
              <tbody>
                {data.reporters.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" style={{ fontWeight: 600, color: 'var(--navy)' }}>
                      {r.name}
                    </th>
                    <td>{r.payam || '—'}</td>
                    <td>{r.reportCount}</td>
                    <td className="muted">{r.lastReportAt ? ago(r.lastReportAt, t) : '—'}</td>
                    <td>
                      <span className="ltr">{r.phone}</span>{' '}
                      {user.role === 'county_authority' && r.phone.includes('•') && (
                        <button className="btn btn-g" style={{ minHeight: 36, padding: '4px 10px', fontSize: 13 }} onClick={() => setReveal(r)}>
                          {t('county.reveal')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {review.data && review.data.messages.length > 0 && (
        <Card title={t('county.unreadable')} sub={t('county.unreadableSub')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16, maxWidth: 560 }}>
            {review.data.messages.map((m) => (
              <SmsBubble key={m.id} body={m.body} at={`${m.from} · ${fdt(m.at)}`} />
            ))}
          </div>
        </Card>
      )}
      {reveal && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-labelledby="rv-title">
          <form className="modal" onSubmit={doReveal}>
            <h2 id="rv-title" className="disp">
              {t('county.revealTitle', { name: reveal.name })}
            </h2>
            <p className="muted">{t('county.revealReason')}</p>
            <label className="field">
              {t('detail.reason')}
              <input className="box" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} required />
            </label>
            {revealError && <ErrorNote error={revealError} />}
            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn btn-g" onClick={() => setReveal(null)}>
                {t('common.cancel')}
              </button>
              <button className="btn btn-o">{t('county.reveal')}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
