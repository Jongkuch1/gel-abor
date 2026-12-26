import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout, { GoogleButton } from './AuthLayout';
import { DEMO_MODE } from '../lib/demo';
import { useI18n } from '../i18n';
import { useAuth, HOME_FOR_ROLE } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';

function DemoAccounts({ onPick }) {
  const { t } = useI18n();
  const [list, setList] = useState(null);
  useEffect(() => {
    api('/auth/demo-accounts')
      .then((d) => setList(d.enabled ? d.accounts : []))
      .catch(() => setList([]));
  }, []);
  if (!list || !list.length) return null;
  return (
    <fieldset className="demo">
      <legend>{t(DEMO_MODE ? 'demo.accounts' : 'auth.demoTitle')}</legend>
      <p className="small muted" style={{ margin: '0 0 4px' }}>
        {t('auth.demoSub', { password: list[0].password })}
      </p>
      {list.map((a) => (
        <button type="button" className="acct" key={a.phone} onClick={() => onPick(a)}>
          <span>
            <b style={{ fontWeight: 600 }}>{a.name}</b>
            <span className="small muted"> · {t(`roles.${a.role}`)}{a.county ? `, ${a.county}` : ''}</span>
          </span>
          <span className="small ltr">{a.phone}</span>
        </button>
      ))}
    </fieldset>
  );
}

function ResetForm({ initialPhone, onDone }) {
  const { t } = useI18n();
  const [phone, setPhone] = useState(initialPhone);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (!sent) {
        const d = await api('/auth/password-reset', { method: 'POST', body: { phone } });
        setSent(true);
        setMsg({ ok: true, text: d.devCode ? `${d.message} ${t('auth.devCode', { code: d.devCode })}` : d.message });
      } else {
        await api('/auth/password-reset', { method: 'POST', body: { phone, code, newPassword: password } });
        onDone(t('auth.resetDone'));
      }
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card acard">
      <h1 className="disp">{t('auth.resetTitle')}</h1>
      <p className="asub">{t('auth.resetSub')}</p>
      <label className="field">
        {t('auth.phone')}
        <input className="box" dir="ltr" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </label>
      {sent && (
        <>
          <label className="field">
            {t('auth.code')}
            <input className="box" dir="ltr" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required />
          </label>
          <label className="field">
            {t('auth.newPassword')}
            <input className="box" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          </label>
        </>
      )}
      {msg && <p className={msg.ok ? 'note ok' : 'err'} style={{ marginTop: 16 }} role="status">{msg.text}</p>}
      <button className="btn btn-o btn-lg" disabled={busy} style={{ marginTop: 22, width: '100%' }}>
        {sent ? t('auth.setPassword') : t('auth.sendCode')}
      </button>
      <p className="aalt">
        <button type="button" onClick={() => onDone(null)} style={{ background: 'none', border: 0, color: 'var(--p)', fontWeight: 600 }}>
          {t('auth.backToSignIn')}
        </button>
      </p>
    </form>
  );
}

export default function Login() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await signIn(phone, password);
      const next = params.get('next');
      const home = HOME_FOR_ROLE[user.role];
      navigate(next && next.startsWith(home) ? next : home, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {reset ? (
        <ResetForm
          initialPhone={phone}
          onDone={(m) => {
            setReset(false);
            if (m) toast(m);
          }}
        />
      ) : (
        <form onSubmit={submit} className="card acard">
          <h1 className="disp">{t('auth.welcomeBack')}</h1>
          <p className="asub">{t('auth.signInSub')}</p>
          <GoogleButton mode="signin" />
          <label className="field">
            {t('auth.phone')}
            <input
              className="box"
              name="phone"
              type="tel"
              dir="ltr"
              autoComplete="username"
              placeholder="+211 92 000 0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </label>
          <label className="field">
            {t('auth.password')}
            <input
              className="box"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <div className="arow">
            <button type="button" onClick={() => setReset(true)} style={{ color: 'var(--p)', fontSize: 14, fontWeight: 600, background: 'none', border: 0, padding: 0, minHeight: 44 }}>
              {t('auth.forgot')}
            </button>
          </div>
          {error && (
            <p className="err" role="alert">
              {error}
            </p>
          )}
          <DemoAccounts
            onPick={(a) => {
              setPhone(a.phone);
              setPassword(a.password);
            }}
          />
          <button className="btn btn-o btn-lg" disabled={busy} style={{ width: '100%' }}>
            {t('auth.login')}
          </button>
          <p className="aalt">
            {t('auth.noAccount')} <Link to="/register">{t('auth.createOne')}</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
