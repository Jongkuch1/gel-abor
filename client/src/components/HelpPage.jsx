import { PageHead, Card } from './ui';
import { useI18n } from '../i18n';

export default function HelpPage({ role }) {
  const { t } = useI18n();
  const raw = t(`help.${role}`);
  const items = Array.isArray(raw) ? raw : [];
  return (
    <>
      <PageHead title={t('help.title')} sub={t(`help.sub.${role}`)} />
      <Card title={t('help.common')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 18 }}>
          {items.map(([q, a]) => (
            <div key={q}>
              <h3 style={{ fontSize: 18 }}>{q}</h3>
              <p className="muted" style={{ margin: '6px 0 0' }}>
                {a}
              </p>
            </div>
          ))}
        </div>
      </Card>
      <div className="note">{t('help.helpline')}</div>
    </>
  );
}
