import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Card, ErrorNote, Loading, PageHead } from '../components/ui';
import { QueueTable, StatusFilters } from '../components/ReportTable';
import ReportDetail from '../components/ReportDetail';
import CheckReceipt from '../components/CheckReceipt';
import FloodMap from '../components/FloodMap';
import Icon from '../components/Icon';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { placeLabel } from '../lib/format';

/** Downloads GET /exports/reports.csv as a file, carrying the user's session token (a plain <a> can't). */
async function downloadCsv() {
  const res = await api('/exports/reports.csv', { raw: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gel-abor-reports.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Report queue (prototype "cQueue" / "sReports"): receipt check, status filters, table. */
export default function ReportQueue({ base, state = false }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  // Opens on the work to do. Coming from one county on the state map, it opens on all its reports.
  const [status, setStatus] = useState(params.get('county') ? 'All' : 'Awaiting');
  const [sort, setSort] = useState('severity');
  const [q, setQ] = useState('');
  const [countyId, setCountyId] = useState(params.get('county') || '');
  const [exporting, setExporting] = useState(false);
  const counties = useApi(state ? '/counties' : null);

  async function doExport() {
    setExporting(true);
    try {
      await downloadCsv();
    } catch (err) {
      toast(err.message);
    } finally {
      setExporting(false);
    }
  }

  const path = useMemo(() => {
    const p = new URLSearchParams({ sort });
    if (status !== 'All') p.set('status', status);
    if (q.trim()) p.set('q', q.trim());
    if (countyId) p.set('countyId', countyId);
    return `/reports?${p}`;
  }, [status, sort, q, countyId]);
  const list = useApi(path, { refreshMs: 30000 });

  return (
    <>
      <PageHead
        title={state ? t('state.reportsTitle') : t('county.queueTitle')}
        sub={state ? t('state.reportsSub') : t('county.queueSub')}
        actions={
          <button className="btn btn-g" onClick={doExport} disabled={exporting}>
            <Icon name="download" size={18} />
            {exporting ? t('county.exporting') : t('county.exportCsv')}
          </button>
        }
      />
      <Card title={t('county.reports')}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <input className="box" style={{ flex: '1 1 220px', width: 'auto', marginTop: 0 }} placeholder={t('common.search')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          {state && (
            <select className="box" style={{ flex: '0 1 200px', width: 'auto', marginTop: 0 }} value={countyId} onChange={(e) => setCountyId(e.target.value)} aria-label={t('state.allCounties')}>
              <option value="">{t('state.allCounties')}</option>
              {((counties.data && counties.data.counties) || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <select className="box" style={{ flex: '0 1 200px', width: 'auto', marginTop: 0 }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('county.sortTime')}>
            <option value="time">{t('county.sortTime')}</option>
            <option value="severity">{t('county.sortSeverity')}</option>
          </select>
        </div>
        <StatusFilters counts={list.data && list.data.counts} value={status} onChange={setStatus} />
        <ErrorNote error={list.error} onRetry={list.reload} />
        {list.loading && !list.data ? <Loading /> : <QueueTable reports={(list.data && list.data.reports) || []} showCounty={state} onOpen={(rid) => navigate(`${base}/${rid}`)} />}
      </Card>
      <CheckReceipt reportBase={base} />
    </>
  );
}

/** One report for county or state staff (prototype "cReport" / "sReport"): detail card and its location. */
export function StaffReport({ base, state = false }) {
  const { t } = useI18n();
  const { id } = useParams();
  const detail = useApi(`/reports/${encodeURIComponent(id)}`);
  const back = (
    <Link to={base} className="back">
      ← {state ? t('state.reportsTitle') : t('county.queueTitle')}
    </Link>
  );
  if (detail.loading && !detail.data) return <Loading />;
  if (detail.error)
    return (
      <>
        {back}
        <ErrorNote error={detail.error} onRetry={detail.reload} />
      </>
    );
  const r = detail.data.report;
  return (
    <>
      <PageHead back={back} title={t('county.reportTitle', { id: r.id })} sub={`${placeLabel(r, t)}, ${r.county}`} />
      <div className="row" style={{ alignItems: 'stretch' }}>
        <div style={{ flex: '1 1 380px' }}>
          <ReportDetail data={{ ...detail.data, viewerIsStaff: true }} full onChanged={(d) => detail.setData(d)} />
        </div>
        <div style={{ flex: '1.2 1 420px' }}>
          <Card title={t('county.location')}>
            <div style={{ marginTop: 16 }}>
              {r.lat != null ? <FloodMap single={{ id: r.id, lat: r.lat, lng: r.lng, severity: r.severity, place: placeLabel(r, t), locationSource: r.locationSource }} /> : <p className="muted">{t('county.noLocation')}</p>}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
