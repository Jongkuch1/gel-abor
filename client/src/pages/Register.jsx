import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout, { GoogleButton } from './AuthLayout';
import { DemoNote } from '../components/Demo';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';

export default function Register() {
  const { t, lang } = useI18n();
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  // Set when arriving from "Continue with Google" without a matching account yet (see
  // AuthLayout's GoogleButton): a verified Google identity, still missing a phone and county.
  const google = location.state?.google || null;
  const [counties, setCounties] = useState([]);
  const [form, setForm] = useState({
    name: google?.name || '',
    phone: '',
    countyId: '',
    homePayam: '',
    password: '',
  });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/counties')
      .then((d) => {
        setCounties(d.counties);
        const live = d.counties.find((c) => c.status === 'live');
        if (live) setForm((f) => ({ ...f, countyId: String(live.id) }));
      })
      .catch((e) => setError(e.message));
  }, []);

  const county = counties.find((c) => String(c.id) === form.countyId);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'countyId' ? { homePayam: '' } : {}) }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register({
        ...form,
        password: google ? undefined : form.password,
        countyId: Number(form.countyId),
        homePayam: form.homePayam || null,
        acceptTerms: agree,
        language: lang,
        googleSignupToken: google?.token,
      });
      toast(t('auth.welcome'));
      navigate('/reporter', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="card acard">
        <h1 className="disp">{t('auth.joinTitle')}</h1>
        <p className="asub">{t('auth.joinSub')}</p>
        <DemoNote />
        {google ? (
          <p className="note ok" style={{ marginBottom: 4 }}>
            {t('auth.googleLinked', { email: google.email })}
          </p>
        ) : (
          <GoogleButton mode="signup" />
        )}
        <label className="field">
          {t('auth.fullName')}
          <input className="box" required autoComplete="name" value={form.name} onChange={set('name')} />
        </label>
        <label className="field">
          {t('auth.phoneSms')}
          <input className="box" required type="tel" dir="ltr" autoComplete="tel" placeholder="+211 92 000 0000" value={form.phone} onChange={set('phone')} />
        </label>
        <label className="field">
          {t('auth.county')}
          <select className="box" required value={form.countyId} onChange={set('countyId')}>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {county && county.payams && county.payams.length > 0 && (
          <label className="field">
            {t('auth.payam')}
            <select className="box" value={form.homePayam} onChange={set('homePayam')}>
              <option value="">{t('auth.payamNotSure')}</option>
              {county.payams.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        )}
        {!google && (
          <label className="field">
            {t('auth.password')}
            <input className="box" required type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={set('password')} />
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            {t('auth.acceptA')} <Link to="/privacy">{t('home.priv')}</Link> {t('auth.acceptB')} <Link to="/terms">{t('home.terms')}</Link>
          </span>
        </label>
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-o btn-lg" disabled={!agree || busy} style={{ width: '100%' }}>
          {t('auth.createAccount')}
        </button>
        <p className="aalt">
          {t('auth.haveAccount')} <Link to="/login">{t('auth.login')}</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
