import React, { useEffect, useState } from 'react';
import {
  downloadVoucherPrintExcel,
  exportVoucherPdf,
  loadVoucherPrintPreview,
  printVoucherBrowser,
  shareVoucherWhatsApp,
} from '../utils/voucherPrint';

export default function VoucherPrintModal({
  open,
  apiBase,
  printCtx,
  format = 'voucher',
  onClose,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exportErr, setExportErr] = useState('');
  const [pack, setPack] = useState(null);
  const [busy, setBusy] = useState('');

  const compCode = printCtx?.compCode;
  const compUid = printCtx?.compUid;
  const vrType = printCtx?.vrType;
  const vrDate = printCtx?.vrDate;
  const vrNo = printCtx?.vrNo;
  const userName = printCtx?.userName;
  const formData = printCtx?.formData;

  useEffect(() => {
    if (!open) {
      setPack(null);
      setError('');
      setExportErr('');
      setBusy('');
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setExportErr('');
    setPack(null);
    loadVoucherPrintPreview(apiBase, { compCode, compUid, vrType, vrDate, vrNo, formData, userName, format })
      .then((next) => {
        if (!cancelled) setPack(next);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.error || err.message || 'Print preview failed.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, apiBase, format, compCode, compUid, vrType, vrDate, vrNo, userName, formData]);

  if (!open) return null;

  const isReceipt = format === 'receipt' || pack?.metadata?.isReceipt;
  const title = isReceipt ? 'Receipt Print — Preview' : 'Voucher Print — Preview';
  const canExport = Boolean(pack?.payload) && !loading;

  const run = async (kind, fn) => {
    if (!canExport) return;
    setBusy(kind);
    setExportErr('');
    try {
      await fn();
    } catch (err) {
      setExportErr(err?.message || String(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="voucher-help-modal" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel voucher-help-modal__panel--account voucher-print-modal">
        <header className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">{title}</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="voucher-print-modal__bar">
          <span className="voucher-print-modal__meta">
            {pack?.metadata
              ? `${pack.metadata.documentTitle} · ${isReceipt ? pack.metadata.receiptNo : pack.metadata.vrNo} · ${pack.metadata.vrDate || ''}`
              : 'Loading preview…'}
          </span>
          <div className="voucher-print-modal__actions">
            <button
              type="button"
              className="btn btn-sm"
              disabled={!canExport || Boolean(busy)}
              onClick={() => void run('print', () => printVoucherBrowser(apiBase, printCtx, pack))}
            >
              {busy === 'print' ? 'Print…' : 'Print'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!canExport || Boolean(busy)}
              onClick={() => void run('pdf', () => exportVoucherPdf(apiBase, printCtx, pack))}
            >
              {busy === 'pdf' ? 'PDF…' : 'PDF'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!canExport || Boolean(busy)}
              onClick={() => void run('wa', () => shareVoucherWhatsApp(apiBase, printCtx, pack))}
            >
              {busy === 'wa' ? 'WhatsApp…' : 'WhatsApp'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!canExport || Boolean(busy)}
              onClick={() => {
                try {
                  downloadVoucherPrintExcel(pack.payload, pack.metadata);
                } catch (err) {
                  setExportErr(err?.message || String(err));
                }
              }}
            >
              Excel
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        {error ? <p className="voucher-print-modal__error">{error}</p> : null}
        {exportErr ? <p className="voucher-print-modal__error">{exportErr}</p> : null}
        <div className="voucher-print-modal__preview-wrap">
          {loading ? <p className="voucher-help-modal__msg">Loading…</p> : null}
          {!loading && pack?.html ? (
            <iframe className="voucher-print-modal__preview" title={title} srcDoc={pack.html} />
          ) : null}
          {!loading && !error && !pack?.html ? <p className="voucher-help-modal__msg">No preview available.</p> : null}
        </div>
      </div>
    </div>
  );
}
