import { useState } from 'react';
import { GfasToolbarBtn } from './GfasToolbar';
import { toDisplayDate } from '../utils/dateFormat';
import {
  exportDharraVoucherExcel,
  exportDharraVoucherPdf,
  printDharraVoucher,
  shareDharraVoucherWhatsApp,
} from '../utils/dharraVoucherPrint';

export default function DharraPrintMenu({ open, apiBase, formData, userName, compCode, compUid, accounts, rDate, rNo, onClose }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (!open) return null;

  const ctx = { formData, userName, compCode, compUid, accounts, rDate, rNo };
  const run = async (name, fn) => {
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

  return (
    <div className="voucher-help-modal dharra-print-menu-layer" role="dialog" aria-modal="true" aria-label="Dharra print">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="dharra-print-menu voucher-help-modal__panel">
        <h3>Dharra {rNo}</h3>
        <p>Date {toDisplayDate(rDate) || rDate || '—'}</p>
        <div className="dharra-print-menu__actions">
          <GfasToolbarBtn icon="print" label={busy === 'print' ? 'Printing…' : 'Print'} disabled={!!busy} onClick={() => void run('print', () => printDharraVoucher(apiBase, ctx))} />
          <GfasToolbarBtn icon="pdf" variant="export" label={busy === 'pdf' ? 'PDF…' : 'PDF'} disabled={!!busy} onClick={() => void run('pdf', () => exportDharraVoucherPdf(apiBase, ctx))} />
          <GfasToolbarBtn icon="excel" variant="excel" label={busy === 'excel' ? 'Excel…' : 'Excel'} disabled={!!busy} onClick={() => void run('excel', () => exportDharraVoucherExcel(apiBase, ctx))} />
          <GfasToolbarBtn icon="whatsapp" variant="whatsapp" label={busy === 'whatsapp' ? 'WhatsApp…' : 'WhatsApp'} disabled={!!busy} onClick={() => void run('whatsapp', () => shareDharraVoucherWhatsApp(apiBase, ctx))} />
          <GfasToolbarBtn icon="close" label="Close" disabled={!!busy} onClick={onClose} />
        </div>
        {err ? <p className="dharra-msg dharra-msg--err">{err}</p> : null}
      </div>
    </div>
  );
}
