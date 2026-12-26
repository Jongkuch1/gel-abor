import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon';
import JongleiMap from '../../components/JongleiMap';
import Worklist from '../../components/Worklist';
import { Bars, Card, ErrorNote, Headline, Loading, PageHead, SeverityChip } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../../lib/toast';
import { duration, fdt } from '../../lib/format';

function CountyTable({ counties }) {
  const { t } = useI18n();
  const max = Math.max(1, ...counties.map((c) => c.reportsToday));
  return (
    <>
      <div className="scroll" style={{ marginTop: 16 }}>
        <table className="t">
          <thead>
            <tr>
              <th>{t('state.cName')}</th>
              <th>{t('state.cToday')}</th>
              <th>{t('state.cAwaiting')}</th>
              <th>{t('state.cMedian')}</th>
              <th>{t('state.cStatus')}</th>
            </tr>
          </thead>
          <tbody>
            {counties.map((c) => {
              const on = c.reportsToday > 0;
              const live = c.status === 'live';
              const md = c.medianMinutesToVerify;
              return (
                <tr key={c.id}>
                  <th scope="row" style={{ fontWeight: 600, color: on ? 'var(--navy)' : '#94A3B8' }}>
                    {c.name}
                  </th>
                  <td>
                    {on ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="bar" style={{ width: Math.max(8, (c.reportsToday / max) * 90) }} />
                        {c.reportsToday}
                      </div>
                    ) : (
                      <span className="muted">{t('state.noReports')}</span>
                    )}
                  </td>
                  <td>{c.awaiting}</td>
                  <td style={{ fontWeight: 600, color: md > 60 ? '#B45309' : '#166534' }}>{md == null ? '—' : t('time.min', { n: md })}</td>
                  <td>
                    <span className="chip" style={{ background: live ? '#DCFCE7' : on ? '#F3F4F6' : '#F9FAFB', color: live ? '#166534' : '#4B5563' }}>
                      {live ? t('state.live') : on ? t('state.test') : t('state.notLive')}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ margin: '12px 0 0' }}>
        {t('state.amberNote')}
      </p>
    </>
  );
}

function HealthList({ services }) {
  const { t } = useI18n();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
      {services.map((s) => {
        const ok = s.status === 'Healthy';
        return (
          <div className="hrow" key={s.key}>
            <Icon name={ok ? 'check' : 'alert'} size={20} color={ok ? '#166534' : '#0C4A6E'} width={2} />
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 600, fontSize: 15 }}>{s.name}</p>
              <p className="small muted" style={{ margin: '2px 0 0' }}>
                {s.note}
              </p>
            </div>
            <span className="chip" style={{ background: ok ? '#DCFCE7' : '#E0F2FE', color: ok ? '#166534' : '#0C4A6E' }}>
              {ok ? t('state.healthy') : s.status === 'Degraded' ? t('state.degraded') : s.status === 'Not connected' ? t('state.notConnected') : t('state.notConfirmed')}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const RANK = ['Severe', 'High', 'Moderate', 'Low', 'not_given'];
const list = (names, lang) => new Intl.ListFormat(lang === 'ar' ? 'ar' : 'en-GB', { type: 'conjunction' }).format(names);

/** Counties with flooding in the last 24 hours, worst first, then the ones we have heard nothing from. */
function FloodList({ counties, onOpen }) {
  const { t, lang } = useI18n();
  const flooded = counties.filter((c) => c.floodReports > 0).sort((a, b) => RANK.indexOf(a.worst) - RANK.indexOf(b.worst) || b.floodReports - a.floodReports);
  const quiet = counties.filter((c) => !c.floodReports && c.status !== 'not_set_up').map((c) => c.name);
  const off = counties.filter((c) => !c.floodReports && c.status === 'not_set_up').map((c) => c.name);
  return (
    <>
      <ul className="clist">
        {flooded.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onOpen(c.id)}>
              <span className="wtop">
                <b>{c.name}</b>
                <SeverityChip value={c.worst} />
              </span>
              <span className="small muted">
                {t(c.floodReports === 1 ? 'state.reportOne' : 'state.reportMany', { n: c.floodReports })}
                {', '}
                {c.awaiting ? t('state.toCheck', { n: c.awaiting, d: duration(c.oldestAwaitingAt, t) }) : t('state.allChecked')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {quiet.length > 0 && <p className="cnote">{t('state.quiet', { names: list(quiet, lang) })}</p>}
      {off.length > 0 && <p className="cnote">{t('state.notSetUpNote', { names: list(off, lang) })}</p>}
    </>
  );
}

export function StateHome() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const stats = useApi('/stats', { refreshMs: 30000 });
  const health = useApi('/health', { refreshMs: 30000 });
  const waiting = useApi('/reports?status=Awaiting&sort=severity&limit=200', { refreshMs: 30000 });
  const s = stats.data;
  const flooded = s ? s.counties.filter((c) => c.floodReports > 0) : [];
  const worst = RANK.find((k) => flooded.some((c) => c.worst === k));
  const mine = waiting.data ? waiting.data.reports.filter((r) => r.countyStatus !== 'live') : [];
  const services = (health.data && health.data.services) || [];
  const faults = services.filter((x) => x.status !== 'Healthy');
  const openCounty = (id) => navigate(`/state/reports?county=${id}`);
  return (
    <>
      <Headline
        title={!s ? t('nav.state.home') : flooded.length ? t('state.headFlood', { n: flooded.length, total: s.countiesTotal }) : t('state.headNone')}
        sub={worst && worst !== 'not_given' ? t(`state.worst.${worst}`, { names: list(flooded.filter((c) => c.worst === worst).map((c) => c.name), lang) }) : null}
        area={t('shell.stateArea')}
        actions={
          <Link className="btn btn-g" to="/state/reports">
            <Icon name="inbox" size={18} />
            {t('nav.state.reports')}
          </Link>
        }
      />
      <ErrorNote error={stats.error} onRetry={stats.reload} />
      {!s && !stats.error && <Loading />}
      {s && (
        <div className="split">
          <Card title={t('state.mapTitle')}>
            <JongleiMap counties={s.counties} onOpen={openCounty} />
          </Card>
          <Card title={t('state.listTitle')} extra={<Link to="/state/counties" className="more">{t('state.compare')}</Link>}>
            <FloodList counties={s.counties} onOpen={openCounty} />
            <dl className="facts24">
              <div>
                <dt>{t('county.today')}</dt>
                <dd>{s.today.total}</dd>
              </div>
              <div>
                <dt>{t('county.awaiting')}</dt>
                <dd>{s.awaiting.count}</dd>
              </div>
              <div>
                <dt>{t('county.medianTarget', { n: s.targetMinutes })}</dt>
                <dd>{s.medianMinutesToVerify == null ? '–' : t('time.min', { n: s.medianMinutesToVerify })}</dd>
              </div>
            </dl>
          </Card>
        </div>
      )}
      <ErrorNote error={waiting.error} onRetry={waiting.reload} />
      <section className="card flush">
        <div className="whead">
          <h2>{t('state.yours', { n: mine.length })}</h2>
          <p className="muted">{t('state.yoursSub')}</p>
        </div>
        {waiting.data ? (
          <Worklist
            reports={mine}
            openBase="/state/reports"
            showCounty
            empty={t('state.yoursEmpty')}
            onChanged={() => {
              waiting.reload(true);
              stats.reload(true);
            }}
          />
        ) : (
          !waiting.error && <Loading />
        )}
      </section>
      {services.length > 0 && (
        <Link to="/state/health" className="hline">
          <Icon name={faults.length ? 'alert' : 'check'} size={20} color={faults.length ? '#92400E' : '#166534'} width={2} />
          <span>
            <b>{t('state.healthTitle')}</b>{' '}
            {faults.length ? t('state.healthFaults', { names: list(faults.map((x) => x.name), lang) }) : t('state.healthAll')}
          </span>
          <span className="more">{t('common.open')}</span>
        </Link>
      )}
    </>
  );
}

export function Counties() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useApi('/stats', { refreshMs: 30000 });
  return (
    <>
      <PageHead title={t('state.countiesTitle')} sub={t('state.countiesSub')} />
      <Card title={t('state.allCounties')}>
        <ErrorNote error={error} onRetry={reload} />
        {loading && !data && <Loading />}
        {data && <CountyTable counties={data.counties} />}
      </Card>
    </>
  );
}

export function Health() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useApi('/health', { refreshMs: 30000 });
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    try {
      const d = await api('/sms/retry', { method: 'POST' });
      toast(t('state.retried', { n: d.requeued }));
      reload(true);
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title={t('state.healthTitle')} sub={t('state.healthOnly')} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <Card title={t('state.services')} sub={t('state.healthSub', { when: fdt(data.checkedAt, lang) })}>
            <HealthList services={data.services} />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
              <button className="btn btn-d" onClick={retry} disabled={busy}>
                {t('state.retry')}
              </button>
            </div>
          </Card>
          <Card title={t('state.events')}>
            {!data.events.length ? (
              <p className="muted">{t('state.noEvents')}</p>
            ) : (
              <div className="scroll" style={{ marginTop: 16 }}>
                <table className="t">
                  <thead>
                    <tr>
                      <th>{t('state.eTime')}</th>
                      <th>{t('state.eService')}</th>
                      <th>{t('state.eEvent')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.events.map((e) => (
                      <tr key={e.id}>
                        <td className="muted">{fdt(e.created_at, lang)}</td>
                        <td>{e.service}</td>
                        <td>{e.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}

export function AuditLog() {
  const { t, lang } = useI18n();
  const { data, error, loading, reload } = useApi('/audit?limit=200');
  return (
    <>
      <PageHead title={t('state.auditTitle')} sub={t('state.auditSub')} />
      <Card title={t('state.auditCard')}>
        <ErrorNote error={error} onRetry={reload} />
        {loading && !data && <Loading />}
        {data && !data.entries.length && <p className="muted">{t('state.noAudit')}</p>}
        {data && data.entries.length > 0 && (
          <div className="scroll" style={{ marginTop: 16 }}>
            <table className="t">
              <thead>
                <tr>
                  <th>{t('state.eTime')}</th>
                  <th>{t('state.uName')}</th>
                  <th>{t('state.uRole')}</th>
                  <th>{t('state.auditAction')}</th>
                  <th>{t('state.auditTarget')}</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="muted">{fdt(e.at, lang)}</td>
                    <th scope="row" style={{ fontWeight: 600, color: 'var(--navy)' }}>
                      {e.user}
                    </th>
                    <td>{t(`roles.${e.role}`) !== `roles.${e.role}` ? t(`roles.${e.role}`) : e.role}</td>
                    <td>{e.action}</td>
                    <td className="muted">{e.targetType}{e.targetId ? ` · ${e.targetId}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function AddUser({ counties, onDone }) {
  const { t } = useI18n();
  const [form, setForm] = useState({ name: '', phone: '', role: 'county_authority', countyId: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/users', {
        method: 'POST',
        body: { ...form, countyId: form.role === 'state_admin' || !form.countyId ? null : Number(form.countyId) },
      });
      setForm({ name: '', phone: '', role: 'county_authority', countyId: '' });
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 16 }}>
      <label className="field">
        {t('state.uName')}
        <input className="box" value={form.name} onChange={set('name')} required />
      </label>
      <label className="field">
        {t('state.uPhone')}
        <input className="box" dir="ltr" type="tel" placeholder="+211 92 000 0000" value={form.phone} onChange={set('phone')} required />
      </label>
      <label className="field">
        {t('state.uRole')}
        <select className="box" value={form.role} onChange={set('role')}>
          {['county_authority', 'state_admin', 'reporter'].map((r) => (
            <option key={r} value={r}>
              {t(`roles.${r}`)}
            </option>
          ))}
        </select>
      </label>
      {form.role !== 'state_admin' && (
        <label className="field">
          {t('state.uCounty')}
          <select className="box" value={form.countyId} onChange={set('countyId')} required>
            <option value="">{t('state.chooseCounty')}</option>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="btn btn-o" style={{ minHeight: 46 }} disabled={busy}>
        {t('state.add')}
      </button>
      {error && (
        <div style={{ flexBasis: '100%' }}>
          <ErrorNote error={error} />
        </div>
      )}
    </form>
  );
}

export function Users() {
  const { t } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useApi('/users');
  const counties = useApi('/counties');

  async function toggle(u) {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } });
      reload(true);
    } catch (err) {
      toast(err.message);
    }
  }

  return (
    <>
      <PageHead title={t('state.usersTitle')} sub={t('state.usersSub')} />
      <Card title={t('state.add')}>
        <AddUser
          counties={(counties.data && counties.data.counties) || []}
          onDone={() => {
            toast(t('state.created'));
            reload(true);
          }}
        />
      </Card>
      <Card title={t('state.accounts', { n: data ? data.users.length : 0 })}>
        <ErrorNote error={error} onRetry={reload} />
        {loading && !data && <Loading />}
        {data && (
          <div className="scroll" style={{ marginTop: 16 }}>
            <table className="t">
              <thead>
                <tr>
                  <th>{t('state.uName')}</th>
                  <th>{t('state.uRole')}</th>
                  <th>{t('state.uArea')}</th>
                  <th>{t('state.uPhone')}</th>
                  <th>{t('state.cStatus')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <th scope="row" style={{ fontWeight: 600, color: 'var(--navy)' }}>
                      {u.name}
                    </th>
                    <td>{t(`roles.${u.role}`)}</td>
                    <td>{u.county || 'Jonglei'}</td>
                    <td className="ltr">{u.phone}</td>
                    <td>
                      <span className="chip" style={{ background: u.active ? '#DCFCE7' : '#F3F4F6', color: u.active ? '#166534' : '#4B5563' }}>
                        {u.active ? t('state.active') : t('state.inactive')}
                      </span>
                    </td>
                    <td>
                      <button className="btn btn-g" style={{ minHeight: 36, padding: '4px 10px', fontSize: 13 }} onClick={() => toggle(u)}>
                        {u.active ? t('state.deactivate') : t('state.activate')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title={t('state.whatRoles')}>
        <Bars
          items={[
            [t('state.roleR'), 1, '#0284C7'],
            [t('state.roleC'), 2, '#0284C7'],
            [t('state.roleS'), 3, '#0B2239'],
          ]}
        />
      </Card>
    </>
  );
}
