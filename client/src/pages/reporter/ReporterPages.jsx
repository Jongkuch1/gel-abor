import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DemoNote } from '../../components/Demo';
import Icon from '../../components/Icon';
import { ReceiptButton } from '../../components/ReportDetail';
import { Card, ErrorNote, Headline, Loading, PageHead, SeverityChip, SmsBubble, StatusChip, StepsBar, WaveBars, Chip } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/useApi';
import { useToast } from '../../lib/toast';
import { ago, clock, fdt, modeLabel, placeLabel, SEV, SEVERITIES, statusKey, stepOf } from '../../lib/format';
import { draftToForm, listOffline, removeOffline, saveOffline } from '../../lib/offlineQueue';

/** Sends reports saved offline. Returns how many are still waiting. */
async function flushOutbox(userId) {
  // On a shared phone, only send what this person saved.
  const drafts = (await listOffline()).filter((d) => !d.userId || d.userId === userId);
  for (const d of drafts) {
    try {
      await api('/reports', { method: 'POST', form: draftToForm(d) });
      await removeOffline(d.deviceRef);
    } catch (err) {
      // Only drop a draft the server says is invalid: it would block the queue forever. Anything
      // else (no signal, signed out, server trouble) keeps the report for the next try.
      if (err instanceof ApiError && err.status === 422) await removeOffline(d.deviceRef);
      else break;
    }
  }
  return (await listOffline()).length;
}

function useOutbox() {
  const { user } = useAuth();
  const userId = user && user.id;
  const [waiting, setWaiting] = useState(0);
  const refresh = useCallback(async () => setWaiting((await listOffline()).length), []);
  const flush = useCallback(async () => setWaiting(await flushOutbox(userId)), [userId]);
  useEffect(() => {
    if (navigator.onLine) flush();
    else refresh();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [refresh, flush]);
  return { waiting, flush };
}

/** List of the reporter's reports as cards with the progress bar (prototype "myList"). */
function MyList({ reports, selected }) {
  const { t } = useI18n();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
      {reports.map((r) => (
        <Link key={r.id} to={`/reporter/reports/${r.id}`} className={`ritem${selected === r.id ? ' on' : ''}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusChip value={r.status} />
            <span className="small muted">
              <span className="ltr">{r.id}</span> · {ago(r.createdAt, t)}
            </span>
          </div>
          <p style={{ margin: '10px 0 8px', fontSize: 16, fontWeight: 600, color: 'var(--navy)' }}>{r.description || placeLabel(r, t)}</p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
            <SeverityChip value={r.severity} />
            <span className="small muted">
              {modeLabel(r, t)} · {placeLabel(r, t)}
            </span>
          </div>
          <StepsBar status={r.status} />
        </Link>
      ))}
      {!reports.length && <p className="muted">{t('reporter.noReports')}</p>}
    </div>
  );
}

function SmsList({ messages }) {
  const { t, lang } = useI18n();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
      {messages.map((m) => (
        <SmsBubble key={m.id} body={m.body} at={fdt(m.at, lang)} />
      ))}
      {!messages.length && <p className="muted">{t('reporter.noSms')}</p>}
    </div>
  );
}

/** The newest report: where it is now, in words and as four steps. */
function LatestReport({ report: r }) {
  const { t } = useI18n();
  const at = stepOf(r.status);
  const rejected = r.status === 'Rejected';
  return (
    <section className="card latest">
      <div className="wtop">
        <h2>{t('reporter.latest')}</h2>
        <SeverityChip value={r.severity} />
      </div>
      <p className="lplace">{placeLabel(r, t)}</p>
      <p style={{ margin: '2px 0 0' }}>{r.description || modeLabel(r, t)}</p>
      {!rejected && (
        <ol className="track">
          {['reported', 'verified', 'helpOrganised', 'resolved'].map((k, i) => (
            <li key={k} className={i <= at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>
              <i>{i <= at && <Icon name="check" size={14} color="#fff" width={3} />}</i>
              {t(`steps.${k}`)}
            </li>
          ))}
        </ol>
      )}
      <p className="lnow">{t(`reporter.now.${statusKey(r.status)}`)}</p>
      <div className="lfoot">
        <Link to={`/reporter/reports/${r.id}`} className="btn btn-g">
          {t('reporter.openReport')}
        </Link>
        <span className="small muted">
          <span className="ltr">{r.id}</span>, {t('reporter.sentAgo', { ago: ago(r.createdAt, t) }).toLowerCase()}
        </span>
      </div>
    </section>
  );
}

export function ReporterHome() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi('/reports/mine', { refreshMs: 30000 });
  const sms = useApi('/sms/mine', { refreshMs: 30000 });
  const { waiting, flush } = useOutbox();
  const mine = (data && data.reports) || [];
  const earlier = mine.slice(1, 5);
  const messages = ((sms.data && sms.data.messages) || []).slice(0, 2);
  return (
    <>
      <Headline title={t('reporter.hi', { name: user.name.split(' ')[0] })} area={user.homePayam ? `${user.homePayam}, ${user.county}` : user.county} />
      <section className="rbig">
        <Link to="/reporter/new" className="rgo">
          <span className="rmic">
            <Icon name="mic" size={52} color="#0369A1" width={1.8} />
          </span>
          <span>
            <b className="disp">{t('reporter.newBtn')}</b>
            <span>{t('reporter.bigSub')}</span>
          </span>
        </Link>
        <Link to="/reporter/new?type=1" className="rtype">
          {t('reporter.typeShort')}
        </Link>
      </section>
      {waiting > 0 && (
        <div className="note" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {t('reporter.offlineWaiting', { n: waiting })}
          <button
            className="btn btn-g"
            onClick={async () => {
              await flush();
              reload();
            }}
          >
            {t('reporter.sendNow')}
          </button>
        </div>
      )}
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && !mine.length && (
        <Card title={t('reporter.nextTitle')}>
          <ol className="next">
            {['one', 'two', 'three'].map((k) => (
              <li key={k}>{t(`reporter.next.${k}`, { county: user.county })}</li>
            ))}
          </ol>
        </Card>
      )}
      {mine.length > 0 && (
        <div className="split">
          <LatestReport report={mine[0]} />
          <div className="stack">
            {messages.length > 0 && (
              <Card title={t('reporter.lastSms')} extra={<Link to="/reporter/sms" className="more">{t('common.viewAll')}</Link>}>
                <SmsList messages={messages} />
              </Card>
            )}
            {earlier.length > 0 && (
              <Card title={t('reporter.earlier')} extra={<Link to="/reporter/reports" className="more">{t('common.viewAll')}</Link>}>
                <ul className="rows">
                  {earlier.map((r) => (
                    <li key={r.id}>
                      <Link to={`/reporter/reports/${r.id}`}>
                        <span>
                          <b>{placeLabel(r, t)}</b>
                          <span className="small muted">{ago(r.createdAt, t)}</span>
                        </span>
                        <StatusChip value={r.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// Same cap as a phone-call recording (server config.voice.maxSeconds / VOICE_MAX_SECONDS,
// default 120). The server enforces this too (see audioSeconds in reports.js) — this is what
// keeps a reporter from ever hitting that rejection, not the only thing stopping them.
const MAX_RECORD_SECONDS = 120;

function Recorder({ value, onChange }) {
  const { t } = useI18n();
  const [rec, setRec] = useState(null);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState(null);
  const started = useRef(0);

  useEffect(() => {
    if (!rec) return undefined;
    const id = setInterval(() => {
      const elapsed = (Date.now() - started.current) / 1000;
      setSecs(elapsed);
      if (elapsed >= MAX_RECORD_SECONDS) rec.stop();
    }, 250);
    return () => clearInterval(id);
  }, [rec]);

  async function start() {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const seconds = Math.min((Date.now() - started.current) / 1000, MAX_RECORD_SECONDS);
        onChange({ blob: new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), seconds });
        setRec(null);
      };
      started.current = Date.now();
      setSecs(0);
      mr.start();
      setRec(mr);
    } catch {
      setErr(t('reporter.micBlocked'));
    }
  }

  const label = rec ? t('reporter.recording', { d: clock(secs) }) : value ? t('reporter.recorded', { d: clock(value.seconds) }) : t('reporter.tapRecord');
  return (
    <>
      <button
        type="button"
        className={`recb${rec ? ' on' : ''}`}
        aria-label={rec ? t('reporter.stop') : t('reporter.record')}
        onClick={() => (rec ? rec.stop() : start())}
      >
        <Icon name="mic" size={54} color="#fff" width={1.8} />
      </button>
      <p style={{ margin: '8px 0 0', fontSize: 19, fontWeight: 600, color: 'var(--navy)' }} aria-live="polite">
        {label}
      </p>
      {!value && !rec && (
        <p className="small muted" style={{ margin: '2px 0 0' }}>
          {t('reporter.recordLimit', { max: clock(MAX_RECORD_SECONDS) })}
        </p>
      )}
      {value && !rec && (
        <div style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="vnote">
            <Icon name="mic" size={20} color="#0369A1" />
            <WaveBars n={32} />
          </div>
          <audio controls src={URL.createObjectURL(value.blob)} />
          <button type="button" className="btn btn-g" style={{ alignSelf: 'center' }} onClick={() => onChange(null)}>
            {t('reporter.remove')}
          </button>
        </div>
      )}
      {err && <p className="err">{err}</p>}
    </>
  );
}

const SEV_HINT = { Low: 'reporter.sevHelp.Low', Moderate: 'reporter.sevHelp.Moderate', High: 'reporter.sevHelp.High', Severe: 'reporter.sevHelp.Severe' };

/** Optional GPS fix for the report. Asked for only when tapped, and works without network. */
function LocationField({ value, onChange }) {
  const { t } = useI18n();
  const [state, setState] = useState('idle');
  function locate() {
    if (!navigator.geolocation) return setState('failed');
    setState('busy');
    return navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // A fix this loose (common on computers) says less than the payam does.
        if (coords.accuracy > 5000) return setState('failed');
        setState('idle');
        return onChange({ lat: coords.latitude, lng: coords.longitude, accuracy: Math.round(coords.accuracy) });
      },
      () => setState('failed'),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }
    );
  }
  return (
    <div aria-live="polite">
      <p className="field" style={{ margin: '0 0 8px' }}>
        {t('reporter.gpsTitle')}
      </p>
      {value ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{t('reporter.gpsAdded', { n: value.accuracy })}</span>
          <button type="button" className="btn btn-g" onClick={() => onChange(null)}>
            {t('reporter.remove')}
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-g" disabled={state === 'busy'} onClick={locate}>
          <Icon name="pin" size={18} />
          {state === 'busy' ? t('reporter.gpsBusy') : t('reporter.gpsAdd')}
        </button>
      )}
      <p className="small muted" style={{ margin: '6px 0 0' }}>
        {state === 'failed' && !value ? t('reporter.gpsFailed') : t('reporter.gpsNote')}
      </p>
    </div>
  );
}

/** New report in three steps (prototype): record, details, sent. */
export function NewReport() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  useOutbox(); // sends saved reports if the signal returns while this page is open
  const [params] = useSearchParams();
  const [step, setStep] = useState(1);
  const [audio, setAudio] = useState(null);
  // payam starts blank even if the reporter has a home payam on file: a flood they are
  // reporting may not be where they live, so they choose it explicitly every time.
  const [form, setForm] = useState({ description: '', payam: '', placeText: '', severity: '' });
  const [photo, setPhoto] = useState(null);
  const [gps, setGps] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const canContinue = audio || form.description.trim().length >= 2;

  function reset() {
    setStep(1);
    setAudio(null);
    setPhoto(null);
    setGps(null);
    setSent(null);
    setForm({ description: '', payam: '', placeText: '', severity: '' });
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const draft = {
      deviceRef: crypto.randomUUID(),
      severity: form.severity,
      payam: form.payam || undefined,
      placeText: form.placeText.trim() || undefined,
      description: form.description.trim() || undefined,
      audio: audio ? audio.blob : null,
      audioSeconds: audio ? audio.seconds : 0,
      photo,
      gps,
      userId: user.id,
    };
    try {
      const d = await api('/reports', { method: 'POST', form: draftToForm(draft) });
      setSent(d);
      setStep(3);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'network') {
        await saveOffline(draft);
        toast(t('reporter.savedOffline'));
        setSent({ offline: true });
        setStep(3);
      } else setError(err);
    } finally {
      setBusy(false);
    }
  }

  const steps = [t('reporter.stepRecord'), t('reporter.stepDetails'), t('reporter.stepSent')];
  return (
    <>
      <PageHead title={t('reporter.newTitle')} sub={t('reporter.newSub')} />
      <DemoNote />
      <div className="card">
        <ol className="stp" aria-label={t('reporter.steps')}>
          {steps.map((x, i) => (
            <li key={x} className={step > i ? 'on' : ''} aria-current={step === i + 1 ? 'step' : undefined}>
              <span>{i + 1}</span>
              {x}
            </li>
          ))}
        </ol>

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, padding: '28px 0 8px' }}>
            <Recorder value={audio} onChange={setAudio} />
            <details style={{ width: '100%', maxWidth: 460 }} open={!!form.description || params.has('type')}>
              <summary style={{ cursor: 'pointer', color: 'var(--mute)', minHeight: 44, display: 'flex', alignItems: 'center' }}>{t('reporter.typeInstead')}</summary>
              <textarea className="box" rows={3} placeholder={t('reporter.typePlaceholder')} aria-label={t('reporter.typeInstead')} value={form.description} onChange={set('description')} maxLength={1000} />
            </details>
            <button className="btn btn-o btn-lg" disabled={!canContinue} onClick={() => setStep(2)}>
              {t('reporter.continue')}
              <Icon name="arrow" size={18} />
            </button>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'grid', gap: 22, maxWidth: 620, marginTop: 22 }}>
            <label className="field">
              {t('reporter.place')}
              <select className="box" value={form.payam} onChange={set('payam')}>
                <option value="">{t('reporter.payamSelect')}</option>
                {(user.countyPayams || []).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('reporter.placeText')}
              <input className="box" value={form.placeText} onChange={set('placeText')} maxLength={120} />
            </label>
            <LocationField value={gps} onChange={setGps} />
            <div>
              <p className="field" style={{ margin: '0 0 8px' }}>
                {t('reporter.severityQ')}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8 }}>
                {SEVERITIES.map((k) => (
                  <button key={k} type="button" className={`opt${form.severity === k ? ' on' : ''}`} aria-pressed={form.severity === k} onClick={() => setForm((f) => ({ ...f, severity: k }))}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <i style={{ width: 10, height: 10, borderRadius: '50%', background: SEV[k][2] }} />
                      {t(`severity.${k}`)}
                    </span>
                    <span className="small muted" style={{ display: 'block', fontWeight: 400, marginTop: 2 }}>
                      {t(SEV_HINT[k])}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              {t('reporter.photo')}
              <input type="file" accept="image/*" capture="environment" className="box" onChange={(e) => setPhoto(e.target.files[0] || null)} />
            </label>
            <ErrorNote error={error} />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-g" onClick={() => setStep(1)}>
                {t('common.back')}
              </button>
              <button className="btn btn-o" disabled={busy || !form.severity} onClick={submit}>
                {busy ? t('reporter.sending') : t('reporter.send')}
                <Icon name="arrow" size={18} />
              </button>
            </div>
          </div>
        )}

        {step === 3 && sent && sent.offline && (
          <div style={{ textAlign: 'center', padding: '24px 0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <h2 className="disp" style={{ fontSize: 26 }}>
              {t('reporter.offlineTitle')}
            </h2>
            <p className="muted" style={{ margin: 0, maxWidth: 480 }}>
              {t('reporter.savedOffline')}
            </p>
            <Link className="btn btn-g" to="/reporter">
              {t('nav.reporter.home')}
            </Link>
          </div>
        )}

        {step === 3 && sent && sent.report && (
          <div style={{ textAlign: 'center', padding: '24px 0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <span className="sq" style={{ width: 64, height: 64, borderRadius: '50%', background: '#DCFCE7' }}>
              <Icon name="check" size={32} color="#166534" width={2.2} />
            </span>
            <h2 className="disp" style={{ fontSize: 28 }}>
              {t('reporter.sentTitle', { id: sent.report.id })}
            </h2>
            <p className="muted" style={{ margin: 0, maxWidth: 480 }}>
              {t(`reporter.sentSub.${sent.alerted || 'queue'}`, { county: sent.report.county })}
            </p>
            {sent.smsBody && (
              <div className="sms" style={{ maxWidth: 460, textAlign: 'start' }}>
                <p style={{ margin: 0 }}>{sent.smsBody}</p>
                <p className="small muted" style={{ margin: '6px 0 0' }}>
                  {t('time.justNow')}
                </p>
              </div>
            )}
            {sent.report.code && (
              <div className="vcode" style={{ maxWidth: 460, width: '100%', margin: 0, justifyContent: 'center' }}>
                <div className="vtx">
                  <span style={{ fontSize: 14, color: '#0C4A6E' }}>{t('reporter.yourCode')}</span>
                  <b>{sent.report.code}</b>
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <ReceiptButton id={sent.report.id} className="btn-d" />
              <Link className="btn btn-g" to="/reporter/reports">
                {t('reporter.seeMine')}
              </Link>
              <button className="btn btn-o" onClick={reset}>
                {t('reporter.again')}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function MyReports() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useApi('/reports/mine');
  const n = data ? data.reports.length : 0;
  return (
    <>
      <PageHead title={t('reporter.myReports')} sub={t('reporter.myReportsSub')} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data ? (
        <Loading />
      ) : (
        <Card title={t('reporter.count', { n })}>
          <MyList reports={(data && data.reports) || []} />
        </Card>
      )}
    </>
  );
}

/** One of the reporter's reports (prototype "rReport"). */
export function MyReport() {
  const { t } = useI18n();
  const { id } = useParams();
  const { data, error, loading, reload } = useApi(`/reports/${encodeURIComponent(id)}`);
  const sms = useApi('/sms/mine');
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote error={error} onRetry={reload} />;
  const r = data.report;
  const msgs = ((sms.data && sms.data.messages) || []).filter((m) => m.reportId === r.id);
  return (
    <>
      <PageHead
        back={
          <Link to="/reporter/reports" className="back">
            ← {t('reporter.myReports')}
          </Link>
        }
        title={`${r.id} · ${placeLabel(r, t)}`}
        sub={t('reporter.sentAgo', { ago: ago(r.createdAt, t) })}
      />
      <div className="row">
        <div style={{ flex: '1.3 1 420px' }}>
          <Card title={t('reporter.whereStands')}>
            <div style={{ marginTop: 16 }}>
              <StatusChip value={r.status} />
            </div>
            <div style={{ marginTop: 16 }}>
              <StepsBar status={r.status} />
            </div>
            {r.description && <p style={{ margin: '20px 0 0', fontSize: 16 }}>{r.description}</p>}
            <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <SeverityChip value={r.severity} />
              <Chip>{modeLabel(r, t)}</Chip>
            </div>
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <span className="muted">
                {t('detail.receiptCode')}{' '}
                <b className="ltr" style={{ color: 'var(--navy)', letterSpacing: '.08em' }}>
                  {r.code}
                </b>
              </span>
              <ReceiptButton id={r.id} className="btn-d" />
            </div>
          </Card>
        </div>
        <div style={{ flex: '1 1 300px' }}>
          <Card title={t('reporter.messagesAbout')}>
            <SmsList messages={msgs} />
          </Card>
        </div>
      </div>
    </>
  );
}

export function SmsUpdates() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useApi('/sms/mine', { refreshMs: 30000 });
  return (
    <>
      <PageHead title={t('reporter.smsTitle')} sub={t('reporter.smsSub')} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data ? (
        <Loading />
      ) : (
        <Card title={t('reporter.messages')}>
          <SmsList messages={(data && data.messages) || []} />
        </Card>
      )}
    </>
  );
}
