import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { Chip, SeverityChip, StatusChip, StepsBar, WaveBars } from './ui';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { ago, fdt, isVoice, modeLabel, placeLabel, statusKey } from '../lib/format';

const REASONS = ['duplicate', 'outside_county', 'not_flooding', 'could_not_confirm', 'test_or_prank', 'other'];

export function ReceiptButton({ id, className = 'btn-g' }) {
  const { t } = useI18n();
  return (
    <Link className={`btn ${className}`} to={`/receipt/${id}`}>
      <Icon name="file" size={18} />
      {t('common.receipt')}
    </Link>
  );
}

function VoicePlayer({ report }) {
  const { t } = useI18n();
  const [src, setSrc] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    setSrc(null);
    setErr(null);
  }, [report.id]);
  async function load() {
    try {
      const d = await api(`/reports/${report.id}/media/audio`);
      setSrc(d.url);
    } catch (e) {
      setErr(e.message);
    }
  }
  return (
    <div className="vnote">
      {src ? (
        <audio controls autoPlay src={src} aria-label={t('detail.voiceNote')} />
      ) : (
        <>
          <button className="playb" onClick={load} aria-label={t('detail.play')}>
            ▶
          </button>
          <WaveBars n={30} />
        </>
      )}
      {err && <span className="small">{err}</span>}
    </div>
  );
}

function ActionDialog({ kind, onCancel, onConfirm, busy }) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const reject = kind === 'reject';
  return (
    <div className="modal-bg" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(reject ? { reason } : { note });
        }}
      >
        <h2 id="dlg-title" className="disp">
          {reject ? t('detail.rejectTitle') : t('detail.resolveTitle')}
        </h2>
        <p className="muted">{reject ? t('detail.rejectSub') : t('detail.resolveSub')}</p>
        {reject ? (
          <label className="field">
            {t('detail.reason')}
            <select className="box" value={reason} onChange={(e) => setReason(e.target.value)} required>
              <option value="">{t('detail.chooseReason')}</option>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`reasons.${r}`)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            {t('detail.note')}
            <textarea className="box" rows={3} value={note} onChange={(e) => setNote(e.target.value)} required />
          </label>
        )}
        <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-g" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button className="btn btn-o" disabled={busy || (reject ? !reason : !note.trim())}>
            {reject ? t('detail.reject') : t('detail.markResolved')}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Report card with voice note, receipt code and the next lifecycle actions.
 * data: { report, history, actions } from GET /api/reports/:id
 */
export default function ReportDetail({ data, full = false, openPath, onChanged }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const r = data.report;
  const actions = data.actions || [];

  useEffect(() => setError(null), [r.id]);

  async function change(to, extra = {}) {
    setBusy(true);
    setError(null);
    try {
      const d = await api(`/reports/${r.id}/status`, { method: 'POST', body: { to, from: r.status, ...extra } });
      setDialog(null);
      toast(t('detail.changed', { id: r.id, status: t(`status.${statusKey(to)}`).toLowerCase() }));
      if (onChanged) onChanged(d);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const fallback = r.countyStatus !== 'live' && actions.length > 0 && !r.isMine;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="small muted">
          <span className="ltr">{r.id}</span> · {ago(r.createdAt, t)}
        </span>
        <StatusChip value={r.status} />
      </div>
      <h3 className="disp" style={{ fontSize: 26 }}>{placeLabel(r, t)}</h3>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <SeverityChip value={r.severity} />
        <Chip>{modeLabel(r, t)}</Chip>
        {r.heldForReview && <Chip>{t('detail.held')}</Chip>}
        {r.onBehalf && <Chip>{t('detail.onBehalf')}</Chip>}
      </div>
      {r.hasAudio && <VoicePlayer report={r} />}
      {r.description ? (
        <p style={{ margin: 0, fontSize: 16 }}>
          <b style={{ fontWeight: 600 }}>{isVoice(r) ? t('detail.notes') : t('detail.message')}:</b> {r.description}
        </p>
      ) : (
        !r.hasAudio && <p className="muted" style={{ margin: 0 }}>{t('detail.noText')}</p>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t('detail.from', { who: r.reporter.name })} · <span className="ltr">{r.reporter.phone}</span> · {fdt(r.createdAt, lang)}
        {r.payam && r.placeText && r.payam !== 'not given' ? ` · ${t('detail.payam', { payam: r.payam })}` : ''}
      </p>
      {r.lat != null && (
        <p className="small muted" style={{ margin: 0 }}>
          {r.locationSource === 'gps' ? t('detail.locGps', { n: r.locationAccuracyM ?? '?' }) : t('detail.locPayam')}
        </p>
      )}
      <p style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="small muted">
          {t('detail.receiptCode')}{' '}
          <b className="ltr" style={{ color: 'var(--navy)', letterSpacing: '.08em' }}>
            {r.code}
          </b>
        </span>
        {full && <ReceiptButton id={r.id} />}
      </p>
      {full && (
        <div style={{ marginTop: 4 }}>
          <StepsBar status={r.status} />
        </div>
      )}
      {full && data.history && (
        <ol style={{ margin: 0, paddingInlineStart: 20, display: 'flex', flexDirection: 'column', gap: 6 }} className="small">
          {data.history.map((h) => (
            <li key={h.id}>
              <b style={{ fontWeight: 600 }}>{t(`status.${statusKey(h.to)}`)}</b> · {fdt(h.at, lang)} · {h.actor === 'System' ? t('detail.system') : h.actor}
              {h.reason ? ` · ${t(`reasons.${h.reason}`)}` : ''}
              {h.note ? ` · "${h.note}"` : ''}
            </li>
          ))}
        </ol>
      )}
      {fallback && <div className="note small">{t('detail.fallback')}</div>}
      {error && (
        <div className="note bad" role="alert">
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 14, borderTop: '1px solid var(--line)' }}>
        {actions.includes('Verified') && (
          <button className="btn btn-o" style={{ flex: '1 1 140px' }} disabled={busy} onClick={() => change('Verified')}>
            {t('detail.verify')}
          </button>
        )}
        {actions.includes('Rejected') && (
          <button className="btn btn-g" style={{ flex: '1 1 110px' }} disabled={busy} onClick={() => setDialog('reject')}>
            {t('detail.reject')}
          </button>
        )}
        {actions.includes('Help sent') && (
          <button className="btn btn-d" style={{ flex: '1 1 160px' }} disabled={busy} onClick={() => change('Help sent')}>
            {t('detail.markHelp')}
          </button>
        )}
        {actions.includes('Resolved') && (
          <button
            className={`btn ${r.status === 'Verified' ? 'btn-g' : 'btn-d'}`}
            style={{ flex: '1 1 160px' }}
            disabled={busy}
            onClick={() => (r.status === 'Verified' ? setDialog('resolve') : change('Resolved'))}
          >
            {r.status === 'Verified' ? t('detail.resolveNoHelp') : t('detail.markResolved')}
          </button>
        )}
        {!actions.length && (
          <p className="small muted" style={{ margin: 0 }}>
            {r.isMine && ['Awaiting', 'Verified', 'Help sent'].includes(r.status) && data.viewerIsStaff ? t('detail.ownReport') : t('detail.noAction')}
          </p>
        )}
        {!full && openPath && (
          <button className="btn btn-g" style={{ flex: '1 1 110px' }} onClick={() => navigate(openPath)}>
            {t('common.open')}
          </button>
        )}
      </div>
      {dialog && (
        <ActionDialog
          kind={dialog}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={(extra) => change(dialog === 'reject' ? 'Rejected' : 'Resolved', extra)}
        />
      )}
    </div>
  );
}
