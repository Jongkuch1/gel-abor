import { useI18n } from '../i18n';
import { StatusChip, SeverityChip } from './ui';
import { ago, modeLabel, placeLabel, STATUSES, statusKey } from '../lib/format';

export function QueueTable({ reports, showCounty = false, onOpen }) {
  const { t } = useI18n();
  return (
    <div className="scroll" style={{ marginTop: 18 }}>
      <table className="t rt">
        <thead>
          <tr>
            <th>{t('table.report')}</th>
            <th>{t('table.status')}</th>
            {showCounty && <th>{t('table.county')}</th>}
            <th>{t('table.place')}</th>
            <th>{t('table.severity')}</th>
            <th>{t('table.mode')}</th>
            <th>{t('table.received')}</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr
              key={r.id}
              className="click"
              tabIndex={0}
              onClick={() => onOpen(r.id)}
              onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}
            >
              <th scope="row" className="c-id" style={{ fontWeight: 600 }}>
                <span className="ltr">{r.id}</span>
              </th>
              <td className="c-st">
                <StatusChip value={r.status} />
              </td>
              {showCounty && <td className="c-co">{r.county}</td>}
              <td className="c-pl">{placeLabel(r, t)}</td>
              <td className="c-se">
                <SeverityChip value={r.severity} />
              </td>
              <td className="c-mo">{modeLabel(r, t)}</td>
              <td className="c-ag muted">{ago(r.createdAt, t)}</td>
            </tr>
          ))}
          {!reports.length && (
            <tr>
              <td colSpan={7} className="muted">
                {t('table.empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function StatusFilters({ counts, value, onChange }) {
  const { t } = useI18n();
  return (
    <div className="tabs" style={{ marginTop: 16 }} role="tablist">
      {['All', ...STATUSES].map((f) => (
        <button
          key={f}
          role="tab"
          aria-selected={value === f}
          className={`tab ${value === f ? 'on' : ''}`}
          onClick={() => onChange(f)}
        >
          {f === 'All' ? t('filters.all') : t(`status.${statusKey(f)}`)} ({(counts && counts[f]) || 0})
        </button>
      ))}
    </div>
  );
}
