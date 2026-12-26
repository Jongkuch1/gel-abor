import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon';
import { QueueTable } from '../../components/ReportTable';
import { Bars, Card, ErrorNote, Hello, Loading, PageHead, Stats } from '../../components/ui';
import { statItems } from '../county/CountyPages';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../../lib/toast';
import { fdt } from '../../lib/format';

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

export function StateHome() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const stats = useApi('/stats', { refreshMs: 30000 });
  const health = useApi('/health', { refreshMs: 30000 });
  const latest = useApi('/reports?limit=6', { refreshMs: 30000 });
  const s = stats.data;
  return (
    <>
      <Hello
        title={t('nav.state.home')}
        area={t('shell.stateArea')}
        sub={t('state.homeSub')}
        actions={
          <Link className="btn btn-o" to="/state/reports">
            <Icon name="inbox" size={18} />
            {t('nav.state.reports')}
          </Link>
        }
      />
      <ErrorNote error={stats.error} onRetry={stats.reload} />
      {!s && <Loading />}
      {s && (
        <Stats
          items={[
            statItems(s, t)[0],
            statItems(s, t)[1],
            [t('state.counties'), t('state.countiesOf', { n: s.countiesReporting, total: s.countiesTotal }), t('state.countiesNote', { names: s.liveCounties.join(', ') || '—' })],
            statItems(s, t)[3],
          ]}
        />
      )}
      <div className="row">
        <div style={{ flex: '1.6 1 520px' }}>
          <Card title={t('state.countiesTitle')} sub={t('state.countiesCardSub')} extra={<Link to="/state/counties" className="more">{t('state.details')}</Link>}>
            {s ? <CountyTable counties={s.counties} /> : <Loading />}
          </Card>
        </div>
        <div style={{ flex: '1 1 320px' }}>
          <Card title={t('state.healthTitle')} sub={t('state.checked30')} extra={<Link to="/state/health" className="more">{t('common.open')}</Link>}>
            {health.data ? <HealthList services={health.data.services} /> : <Loading />}
          </Card>
        </div>
      </div>
      <Card title={t('state.latest')} sub={t('state.latestSub')} extra={<Link to="/state/reports" className="more">{t('nav.state.reports')}</Link>}>
        {latest.data ? <QueueTable reports={latest.data.reports} showCounty onOpen={(id) => navigate(`/state/reports/${id}`)} /> : <Loading />}
      </Card>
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
