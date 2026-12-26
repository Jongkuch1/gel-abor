import { Link } from 'react-router-dom';
import { Logo } from './Brand';
import LanguageMenu from './LanguageMenu';
import { useI18n } from '../i18n';
import { useAuth, HOME_FOR_ROLE } from '../lib/auth';

/** Top bar of the public pages (home, help, privacy, terms). */
export function SiteNav({ languages = true }) {
  const { t } = useI18n();
  const { user } = useAuth();
  return (
    <header className="nav">
      <div className="wrap">
        <Logo />
        <nav className="links" aria-label={t('common.mainMenu')}>
          <Link to="/#how">{t('home.how')}</Link>
          <Link to="/#features">{t('home.feat')}</Link>
          <Link to="/#faq">{t('home.faq')}</Link>
        </nav>
        <div className="navr">
          {user ? (
            <Link className="tlink" to={HOME_FOR_ROLE[user.role]}>
              {t('home.dashboard')}
            </Link>
          ) : (
            <Link className="tlink" to="/login">
              {t('home.signin')}
            </Link>
          )}
          <Link className="btn btn-o" to={user ? HOME_FOR_ROLE[user.role] : '/register'}>
            {t('home.report')}
          </Link>
          {languages && <LanguageMenu />}
        </div>
      </div>
    </header>
  );
}

/** Four-column footer from the latest prototype. */
export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="fgrid4">
          <div className="fbrand">
            <Logo />
            <p>{t('home.foot')}</p>
          </div>
          <nav aria-label={t('home.fc1')}>
            <h3>{t('home.fc1')}</h3>
            <Link to="/#how">{t('home.how')}</Link>
            <Link to="/#features">{t('home.feat')}</Link>
            <Link to="/#faq">{t('home.faq')}</Link>
          </nav>
          <nav aria-label={t('home.fc2')}>
            <h3>{t('home.fc2')}</h3>
            <Link to="/login">{t('home.signin')}</Link>
            <Link to="/register">{t('home.fAcc')}</Link>
            <Link to="/verify">{t('home.fChk')}</Link>
          </nav>
          <div>
            <h3>{t('home.fc3')}</h3>
            <Link to="/help">{t('home.helpL')}</Link>
            <Link to="/privacy">{t('home.priv')}</Link>
            <Link to="/terms">{t('home.terms')}</Link>
          </div>
        </div>
        <div className="fbot">
          <span>{t('home.rights', { year: new Date().getFullYear() })}</span>
        </div>
      </div>
    </footer>
  );
}
