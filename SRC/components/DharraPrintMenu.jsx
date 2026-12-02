import { useEffect, useState } from 'react';
import { toDisplayDate } from '../utils/dateFormat';
import {
  downloadDharraVoucherExcel,
  exportPreparedDharraPdf,
  loadDharraVoucherPrint,
  printPreparedDharra,
  sharePreparedDharraWhatsApp,
} from '../utils/dharraVoucherPrint';

export default function DharraPrintMenu({ open, apiBase, formData, userName, compCode, compUid, accounts, rDate, rNo, onClose }) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [pack, setPack] = useState(null);

  useEffect(() => {
    if (!open) {
      setPack(null);
      setErr('');
      setBusy('');
      return undefined;
    }
    let cancel = false;
    setLoading(true);
    setErr('');
    setPack(null);
    loadDharraVoucherPrint(apiBase, { formData, userName, compCode, compUid, accounts, rDate, rNo })
      .then((data) => {
        if (!cancel) setPack(data);
      })
      .catch((e) => {
        if (!cancel) setErr(e.response?.data?.error || e.message || 'Could not open the dharra.');
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [open, apiBase, formData, userName, compCode, compUid, accounts, rDate, rNo]);

  if (!open) return null;

  const ready = Boolean(pack?.payload);
  const run = async (name, fn) => {
    if (!ready) return;
    setBusy(name);
    setErr('');
    try {
      await fn();
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Export failed.');
    } finally {
      setBusy('');
    }
  };

  const shownDate = pack?.payload?.header?.r_date || toDisplayDate(rDate) || rDate || '—';
  const shownNo = pack?.payload?.header?.r_no || rNo || '—';

  return (
    <div className="voucher-help-modal dharra-print-menu-layer" role="dialog" aria-modal="true" aria-label="Dharra print preview">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="dharra-print-menu dharra-print-menu--preview voucher-help-modal__panel">
        <header className="dharra-print-menu__bar">
          <strong>Dharra {shownNo} · {shownDate}</strong>
          <div className="dharra-print-menu__actions">
            <button type="button" className="btn btn-sm btn-secondary" disabled={!ready || !!busy} onClick={() => void run('print', () => printPreparedDharra(pack.payload, pack.metadata))}>
              {busy === 'print' ? 'Printing…' : 'Print'}
            </button>
            <button type="button" className="btn btn-sm btn-export" disabled={!ready || !!busy} onClick={() => void run('pdf', () => exportPreparedDharraPdf(pack.payload, pack.metadata))}>
              {busy === 'pdf' ? 'PDF…' : 'PDF'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-excel"
              disabled={!ready || !!busy}
              onClick={() => {
                try {
                  downloadDharraVoucherExcel(pack.payload, formData);
                } catch (e) {
                  setErr(e?.message || 'Excel failed.');
                }
              }}
            >
              Excel
            </button>
            <button type="button" className="btn btn-sm btn-whatsapp" disabled={!ready || !!busy} onClick={() => void run('whatsapp', () => sharePreparedDharraWhatsApp(pack.payload, pack.metadata))}>
              {busy === 'whatsapp' ? 'WhatsApp…' : 'WhatsApp'}
            </button>
            <button type="button" className="btn btn-sm" disabled={!!busy} onClick={onClose}>Close</button>
          </div>
        </header>
        {err ? <p className="dharra-msg dharra-msg--err">{err}</p> : null}
        <div className="dharra-print-menu__preview">
          {loading ? <p>Opening dharra…</p> : null}
          {!loading && pack?.previewHtml ? (
            <iframe title="Dharra preview" className="dharra-print-menu__frame" srcDoc={pack.previewHtml} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
