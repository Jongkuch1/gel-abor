import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { Logo } from './Brand';
import LanguageMenu from './LanguageMenu';
import { Loading } from './ui';
import { useI18n } from '../i18n';
import { useAuth, HOME_FOR_ROLE } from '../lib/auth';
import { useApi } from '../lib/useApi';

const NAV = {
  reporter: [
    ['/reporter', 'home', 'nav.reporter.home', true],
    ['/reporter/new', 'mic', 'nav.reporter.new'],
    ['/reporter/reports', 'list', 'nav.reporter.reports'],
    ['/reporter/sms', 'msg', 'nav.reporter.sms'],
    ['/reporter/help', 'help', 'nav.reporter.help'],
  ],
  county_authority: [
    ['/county', 'home', 'nav.county.home', true],
    ['/county/queue', 'inbox', 'nav.county.queue'],
    ['/county/map', 'map', 'nav.county.map'],
    ['/county/trends', 'chart', 'nav.county.trends'],
    ['/county/sitrep', 'file', 'nav.county.sitrep'],
    ['/county/reporters', 'users', 'nav.county.reporters'],
    ['/county/help', 'help', 'nav.county.help'],
  ],
  state_admin: [
    ['/state', 'home', 'nav.state.home', true],
    ['/state/counties', 'map', 'nav.state.counties'],
    ['/state/reports', 'inbox', 'nav.state.reports'],
    ['/state/health', 'server', 'nav.state.health'],
    ['/state/users', 'users', 'nav.state.users'],
    ['/state/audit', 'file', 'nav.state.audit'],
    ['/state/help', 'help', 'nav.state.help'],
  ],
};

// The four pages kept in reach of the thumb on a phone. The menu button still opens all of them.
const TABS = {
  reporter: ['/reporter', '/reporter/new', '/reporter/reports', '/reporter/sms'],
  county_authority: ['/county', '/county/queue', '/county/map', '/county/sitrep'],
  state_admin: ['/state', '/state/counties', '/state/reports', '/state/health'],
};

function Bell({ role }) {
  const { t } = useI18n();
  const staff = role !== 'reporter';
  const { data } = useApi(staff ? '/stats' : '/sms/mine', { refreshMs: 30000 });
  const count = staff ? data && data.awaiting.count : data && data.messages.filter((m) => Date.now() - new Date(m.at) < 86400000).length;
  const to = role === 'reporter' ? '/reporter/sms' : role === 'county_authority' ? '/county/queue' : '/state/reports';
  return (
    <Link to={to} className="iconb" aria-label={count ? `${t('common.notifications')}, ${count}` : t('common.notifications')}>
      <Icon name="bell" size={20} />
      {count ? <span className="badge">{count}</span> : null}
    </Link>
  );
}

export function where(user, t) {
  if (user.role === 'reporter') {
    return t('where.reporter', { place: user.homePayam ? `${user.homePayam}, ${user.county}` : user.county });
  }
  if (user.role === 'county_authority') return t('where.county', { county: user.county });
  return t('where.state');
}

export function RequireRole({ role }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (role && user.role !== role) return <Navigate to={HOME_FOR_ROLE[user.role]} replace />;
  return <Outlet />;
}

const ROLE_KEY = { reporter: 'reporter', county_authority: 'county', state_admin: 'state' };

/** Area shown in the top bar: "Kongor, Twic East", "Twic East County", "Jonglei State". */
function area(user, t) {
  if (user.role === 'reporter') return user.homePayam ? `${user.homePayam}, ${user.county}` : user.county;
  if (user.role === 'county_authority') return t('shell.countyArea', { county: user.county });
  return t('shell.stateArea');
}

/** Dashboard frame from the latest prototype: white sidebar with labels, breadcrumb top bar, account menu. */
export default function Shell() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const items = NAV[user.role];
  const current = [...items].reverse().find(([to, , , end]) => (end ? pathname === to : pathname.startsWith(to)));
  const roleName = t(`roles.${user.role}`);
  const initial = (user.name || '?').trim()[0].toUpperCase();
  const helpTo = `/${ROLE_KEY[user.role]}/help`;
  const logOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className={`app${open ? ' navopen' : ''}`}>
      <aside className="side" id="side">
        <Logo to={HOME_FOR_ROLE[user.role]} />
        <p className="rolehd">{roleName}</p>
        <nav aria-label={roleName}>
          {items.map(([to, icon, label, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}>
              <Icon name={icon} size={20} />
              <span>{t(label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sfoot">
          <button className="out" onClick={logOut}>
            <Icon name="out" size={20} />
            <span>{t('common.logOut')}</span>
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <button className="iconb menub" aria-label={t('shell.openMenu')} aria-expanded={open} aria-controls="side" onClick={() => setOpen((o) => !o)}>
            <Icon name="menu" size={22} />
          </button>
          <nav className="crumb" aria-label="Breadcrumb">
            <span className="r">{roleName}</span>
            <span className="r" aria-hidden="true">
              /
            </span>
            <b>{current ? t(current[2]) : ''}</b>
          </nav>
          <span style={{ flex: 1 }} />
          <span className="area">
            <Icon name="pin" size={16} />
            {area(user, t)}
          </span>
          <Bell role={user.role} />
          <LanguageMenu compact />
          <details className="umenu">
            <summary aria-label={user.name}>
              <span className="av">{initial}</span>
              <span className="un">{user.name}</span>
              <Icon name="down" size={14} />
            </summary>
            <div className="pop">
              <p>
                <b>{user.name}</b>
                <br />
                <span className="muted">{where(user, t)}</span>
              </p>
              <Link to={helpTo}>
                <Icon name="help" size={18} />
                {t('nav.reporter.help')}
              </Link>
              <button onClick={logOut}>
                <Icon name="out" size={18} />
                {t('common.logOut')}
              </button>
            </div>
          </details>
        </header>
        <main className="content">
          <div>
            <Outlet />
          </div>
        </main>
        <nav className="tabbar" aria-label={t('shell.tabs')}>
          {TABS[user.role].map((path) => {
            const [to, icon, label, end] = items.find(([p]) => p === path);
            return (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}>
                <Icon name={icon} size={22} />
                <span>{t(label)}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
