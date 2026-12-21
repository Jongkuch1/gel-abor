import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="rwrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ textAlign: 'center', maxWidth: 420 }}>
        <h1 style={{ fontSize: 28 }}>{t('notFound.title')}</h1>
        <p className="muted">{t('notFound.text')}</p>
        <Link className="btn btn-o" to="/">
          {t('notFound.home')}
        </Link>
      </div>
    </div>
  );
}
