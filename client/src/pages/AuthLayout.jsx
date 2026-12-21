import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleIcon, Logo, Wave } from '../components/Brand';
import LanguageMenu from '../components/LanguageMenu';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { useAuth, HOME_FOR_ROLE } from '../lib/auth';
import { GOOGLE_CLIENT_ID, loadGoogleIdentity } from '../lib/google';

/** Sign-in and sign-up frame from the latest prototype: compound photo behind a white card, water wave below. */
export default function AuthLayout({ children }) {
  const { t } = useI18n();
  return (
    <div className="auth" style={{ '--abg': 'url(/img/compound.jpg)' }}>
      <div style={{ position: 'absolute', top: 16, insetInlineEnd: 16 }}>
        <LanguageMenu />
      </div>
      <Logo />
      {children}
      <p className="afoot">
        <Link to="/">← {t('auth.backHome')}</Link>
      </p>
      <Wave className="awave" />
    </div>
  );
}

/**
 * "Continue with Google" (FR25). With a VITE_GOOGLE_CLIENT_ID configured, this renders Google's
 * own Identity Services button and completes a real sign-in against POST /api/auth/google.
 * Without one (no client ID has been created for this deployment yet) it explains that instead,
 * which is the only part of this flow that still needs an operator to set something up.
 */
export function GoogleButton({ mode = 'signin' }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { signInWithGoogle } = useAuth();
  const slotRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    let cancelled = false;
    loadGoogleIdentity()
      .then((google) => {
        if (cancelled || !slotRef.current) return;
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async ({ credential }) => {
            try {
              const result = await signInWithGoogle(credential);
              if (result.needsRegistration) {
                navigate('/register', { state: { google: result.signup } });
              } else {
                navigate(HOME_FOR_ROLE[result.user.role], { replace: true });
              }
            } catch (err) {
              toast(err.message);
            }
          },
        });
        slotRef.current.innerHTML = '';
        google.accounts.id.renderButton(slotRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'signup' ? 'signup_with' : 'signin_with',
          logo_alignment: 'left',
          width: Math.min(slotRef.current.offsetWidth || 320, 400),
          locale: lang,
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [lang, mode, navigate, signInWithGoogle, toast]);

  if (!GOOGLE_CLIENT_ID || failed) {
    return (
      <>
        <button type="button" className="gbtn" onClick={() => toast(t('auth.googleSoon'))}>
          <GoogleIcon />
          {t('auth.google')}
        </button>
        <div className="or">
          <span />
          {t('auth.or')}
          <span />
        </div>
      </>
    );
  }

  return (
    <>
      <div ref={slotRef} className="gbtn-slot" style={{ display: 'flex', justifyContent: 'center' }} />
      <div className="or">
        <span />
        {t('auth.or')}
        <span />
      </div>
    </>
  );
}
