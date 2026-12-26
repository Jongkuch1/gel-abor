import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import Icon from '../components/Icon';
import { DEMO_MODE } from '../lib/demo';
import { ErrorNote, Loading } from '../components/ui';
import { useI18n } from '../i18n';
import { useApi } from '../lib/useApi';
import { useToast } from '../lib/toast';
import { fdt, modeLabel, placeLabel, statusKey } from '../lib/format';
import { downloadReceiptPdf } from '../lib/receiptPdf';

/** Printable receipt (FR4, US-R6). Print shows only the receipt; see @media print in styles.css. */
export default function Receipt() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useApi(`/receipts/${encodeURIComponent(id)}`);
  const [qr, setQr] = useState(null);
  const plainCode = data ? data.receipt.code.replace(/-/g, '') : '';
  const verifyUrl = `${window.location.origin}/verify/${plainCode}`;
  useEffect(() => {
    if (!plainCode) return;
    QRCode.toDataURL(verifyUrl, { margin: 0, width: 240, errorCorrectionLevel: 'M' }).then(setQr, () => setQr(null));
  }, [plainCode, verifyUrl]);

  if (loading) return <Loading />;
  if (error)
    return (
      <div className="rwrap">
        <div className="rbar">
          <button className="btn btn-g" onClick={() => navigate(-1)}>
            ← {t('common.back')}
          </button>
        </div>
        <div style={{ maxWidth: 560, margin: '0 auto' }}>
          <ErrorNote error={error} onRetry={reload} />
        </div>
      </div>
    );

  const rc = data.receipt;
  const r = rc.report;
  const rows = [
    [t('receipt.number'), <span className="ltr" key="id">{r.id}</span>],
    [t('receipt.sentAt'), fdt(r.createdAt, lang)],
    [t('receipt.county'), r.county],
    [t('receipt.place'), placeLabel(r, t)],
    [t('receipt.severity'), t(`severity.${r.severity}`)],
    [t('receipt.sentAs'), modeLabel(r, t)],
    [t('receipt.reportedBy'), r.reporter.name],
    [t('receipt.status'), t(`status.${statusKey(r.status)}`)],
  ];

  async function pdf() {
    toast(t('receipt.making'));
    try {
      await downloadReceiptPdf({
        code: rc.code,
        demo: DEMO_MODE,
        verifyUrl,
        rows: rows.map(([k, v]) => [k, typeof v === 'string' ? v : r.id]),
        note: `${t('receipt.keep')} ${t('receipt.statusBySms')} ${rc.statusCommand} ${t('receipt.to')} ${rc.shortcode}.`,
        printed: t('receipt.printed', { date: fdt(new Date(), lang) }),
        fileName: `Gel-Abor-receipt-${r.id}.pdf`,
      });
    } catch {
      toast(t('receipt.pdfFailed'));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(rc.code);
      toast(t('receipt.copied'));
    } catch {
      toast(t('receipt.copyBlocked'));
    }
  }

  return (
    <div className="rwrap">
      <div className="rbar noprint">
        <button className="btn btn-g" onClick={() => navigate(-1)}>
          ← {t('common.back')}
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn btn-g" onClick={copy}>
          {t('receipt.copyCode')}
        </button>
        <button className="btn btn-g" onClick={pdf}>
          <Icon name="download" size={18} />
          {t('receipt.pdf')}
        </button>
        <button className="btn btn-o" onClick={() => window.print()}>
          <Icon name="file" size={18} />
          {t('receipt.print')}
        </button>
      </div>
      <article className="rcpt" aria-label={t('receipt.title')}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div>
            <p className="wm" style={{ margin: 0, fontSize: 12 }}>Gel Abor</p>
            <p style={{ margin: '4px 0 0', color: 'var(--soft)', fontSize: 14 }}>{t('receipt.title')}</p>
          </div>
          <p style={{ margin: 0, textAlign: 'end', fontSize: 14, color: 'var(--soft)' }}>
            {t('receipt.state')}
            <br />
            {t('receipt.countyLine', { county: r.county })}
          </p>
        </div>
        {DEMO_MODE && <p className="note" style={{ margin: '14px 0 0' }}>{t('demo.receipt')}</p>}
        <div className="vcode">
          <a className="qr" href={verifyUrl} title={t('receipt.scan')} aria-label={t('receipt.scan')}>
            {qr && <img src={qr} alt="" />}
          </a>
          <div className="vtx">
            <span style={{ fontSize: 14, color: '#0C4A6E' }}>{t('receipt.code')}</span>
            <b data-testid="receipt-code">{rc.code}</b>
            <span style={{ display: 'block', fontSize: 13, color: 'var(--soft)', marginTop: 6 }}>{t('receipt.scanText')}</span>
          </div>
        </div>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p style={{ margin: 0, fontSize: 15, color: 'var(--mute)' }}>
          {t('receipt.keep')}{' '}
          {t('receipt.statusBySms')}{' '}
          <b className="ltr" style={{ fontWeight: 700 }}>
            {rc.statusCommand}
          </b>{' '}
          {t('receipt.to')} <b className="ltr">{rc.shortcode}</b>.
        </p>
        <p style={{ margin: '14px 0 0', fontSize: 15, fontWeight: 600, color: 'var(--pd)' }}>{t('receipt.notAid')}</p>
        <p style={{ margin: '22px 0 0', paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 13, color: 'var(--soft)' }}>
          {t('receipt.printed', { date: fdt(new Date(), lang) })}
        </p>
      </article>
    </div>
  );
}
