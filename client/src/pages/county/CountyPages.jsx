import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FloodMap from '../../components/FloodMap';
import WeekChart from '../../components/WeekChart';
import ReportDetail from '../../components/ReportDetail';
import Icon from '../../components/Icon';
import { QueueTable } from '../../components/ReportTable';
import { Bars, Card, ErrorNote, Hello, Loading, PageHead, SmsBubble, Stats, StepsBar } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/useApi';
import { ago, duration, fdt, placeLabel, SEV } from '../../lib/format';

/** The four stat figures shared by the county and state overviews. */
export function statItems(s, t) {
  return [
    [t('county.today'), s.today.total, t('county.todayNote', { voice: s.today.voice, text: s.today.text })],
    [t('county.awaiting'), s.awaiting.count, s.awaiting.oldestAt ? t('county.oldest', { d: duration(s.awaiting.oldestAt, t) }) : t('county.caughtUp')],
    [t('county.decided'), s.decidedToday.verified, t('county.rejectedN', { n: s.decidedToday.rejected })],
    [t('county.median'), s.medianMinutesToVerify == null ? '—' : t('time.min', { n: s.medianMinutesToVerify }), t('county.medianNote', { n: s.targetMinutes })],
  ];
}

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

function Tracker({ reports }) {
  const { t } = useI18n();
  const list = reports.filter((r) => ['Verified', 'Help sent', 'Resolved'].includes(r.status)).slice(0, 4);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 16 }}>
      {list.map((r) => (
        <div key={r.id}>
          <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 15 }}>
            <span className="ltr">{r.id}</span> · {placeLabel(r, t)}
          </p>
          <StepsBar status={r.status} />
        </div>
      ))}
      {!list.length && <p className="muted">{t('county.noneVerified')}</p>}
    </div>
  );
}

export function CountyHome() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const stats = useApi('/stats', { refreshMs: 30000 });
  const latest = useApi('/reports?limit=20', { refreshMs: 30000 });
  const map = useApi('/map?range=24h');
  const trends = useApi('/trends?days=7');
  const reports = (latest.data && latest.data.reports) || [];
  const [sel, setSel] = useState(null);
  const selected = sel || (reports.find((r) => r.status === 'Awaiting') || reports[0] || {}).id;
  return (
    <>
      <Hello
        title={t('nav.county.home')}
        area={t('shell.countyArea', { county: user.county })}
        sub={t('county.homeSub', { county: user.county })}
        actions={
          <>
            <Link className="btn btn-g" to="/county/sitrep">
              <Icon name="file" size={18} />
              {t('nav.county.sitrep')}
            </Link>
            <Link className="btn btn-o" to="/county/queue">
              <Icon name="inbox" size={18} />
              {t('county.openQueue')}
            </Link>
          </>
        }
      />
      <ErrorNote error={stats.error} onRetry={stats.reload} />
      {stats.data ? <Stats items={statItems(stats.data, t)} /> : <Loading />}
      <div className="row" style={{ alignItems: 'stretch' }}>
        <div style={{ flex: '1.7 1 520px' }}>
          <Card title={t('county.mapTitle')} sub={t('county.mapClick')} extra={<Link to="/county/map" className="more">{t('county.fullMap')}</Link>}>
            <div style={{ marginTop: 16 }}>{map.data ? <FloodMap data={map.data} selectedId={selected} onSelect={setSel} /> : <Loading />}</div>
          </Card>
        </div>
        <div style={{ flex: '1 1 320px' }}>
          <SideDetail id={selected} openBase="/county/queue" />
        </div>
      </div>
      <Card title={t('county.queueTitle')} sub={t('county.queueCardSub')} extra={<Link to="/county/queue" className="more">{t('common.viewAll')}</Link>}>
        {latest.data ? <QueueTable reports={reports.slice(0, 6)} onOpen={(id) => navigate(`/county/queue/${id}`)} /> : <Loading />}
      </Card>
      <div className="row">
        <div style={{ flex: '1.3 1 440px' }}>
          <Card title={t('county.week')}>{trends.data ? <WeekChart days={trends.data.days} /> : <Loading />}</Card>
        </div>
        <div style={{ flex: '1 1 320px' }}>
          <Card title={t('county.tracker')} sub={t('county.trackerSub')}>
            <Tracker reports={reports} />
            <Link className="btn btn-d" to="/county/sitrep" style={{ width: '100%', marginTop: 22 }}>
              <Icon name="file" size={18} />
              {t('county.generateSitrep')}
            </Link>
          </Card>
        </div>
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
