import { useState } from 'react';
import ReportDetail from './ReportDetail';
import { ErrorNote, Loading, SeverityChip } from './ui';
import { useI18n } from '../i18n';
import { ago, modeLabel, placeLabel } from '../lib/format';
import { useApi } from '../lib/useApi';
import { usePhone } from '../lib/usePhone';

function Detail({ id, openBase, onChanged }) {
  const d = useApi(`/reports/${encodeURIComponent(id)}`);
  // useApi keeps the last report while the next one loads: never show buttons for the wrong one.
  if (!d.data || d.data.report.id !== id) return d.error ? <ErrorNote error={d.error} onRetry={d.reload} /> : <Loading />;
  return <ReportDetail data={{ ...d.data, viewerIsStaff: true }} openPath={`${openBase}/${id}`} onChanged={onChanged} />;
}

/**
 * Reports that need the same next step, most severe first, with the chosen one open.
 * On a computer it opens beside the list, on a phone it opens in its place in the list.
 */
export default function Worklist({ reports, openBase, empty, showCounty = false, onChanged }) {
  const { t } = useI18n();
  const phone = usePhone();
  const [sel, setSel] = useState(null);
  const current = reports.find((r) => r.id === sel) || reports[0];
  if (!current) return <p className="wempty">{empty}</p>;
  const detail = <Detail key={current.id} id={current.id} openBase={openBase} onChanged={onChanged} />;
  return (
    <div className="work">
      <ul className="wlist">
        {reports.map((r) =>
          phone && r.id === current.id ? (
            <li key={r.id}>{detail}</li>
          ) : (
            <li key={r.id}>
              <button type="button" className="wrow" aria-pressed={r.id === current.id} onClick={() => setSel(r.id)}>
                <span className="wtop">
                  <b>{showCounty ? `${placeLabel(r, t)}, ${r.county}` : placeLabel(r, t)}</b>
                  <SeverityChip value={r.severity} />
                </span>
                <span className="wtext">{r.description || t('detail.noText')}</span>
                <span className="wtop small muted">
                  <span>{modeLabel(r, t)}</span>
                  <span>{ago(r.createdAt, t)}</span>
                </span>
              </button>
            </li>
          )
        )}
      </ul>
      {!phone && <div className="wdetail">{detail}</div>}
    </div>
  );
}
