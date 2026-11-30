import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { toOracleDateFromAny } from '../utils/dateFormat';

const reqOpts = { withCredentials: true, timeout: 60000 };

function fmtAmt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Ledger posted by the job work sale bill (VR_TYPE JB). */
export default function JobBillPostingModal({ open, apiBase, apiParams, rDate, rNo, bType, onClose }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const apiRoot = apiBase == null ? '' : String(apiBase);

  const load = useCallback(async () => {
    if (!apiParams?.comp_code || !rNo) return;
    setLoading(true);
    setError('');
    try {
      const { data: out } = await axios.get(`${apiRoot}/api/job-bill/posting`, {
        params: {
          ...apiParams,
          r_date: toOracleDateFromAny(rDate),
          r_no: Number(rNo) || 0,
          b_type: bType || 'N',
        },
        ...reqOpts,
      });
      setData(out);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load posting.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [apiParams, apiRoot, bType, rDate, rNo]);

  useEffect(() => {
    if (!open) return undefined;
    void load();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, load, onClose]);

  if (!open) return null;

  const rows = data?.ledger || [];
  const totals = data?.totals || {};

  return (
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Job work sale posting">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel pb-posting-modal">
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">
            Posting — JB {rNo} {bType || 'N'} · {toOracleDateFromAny(rDate) || rDate || ''}
          </h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="pb-posting-modal__summary">
          <span>
            Ledger <strong>{rows.length}</strong>
            {totals.ledger_dr || totals.ledger_cr
              ? ` (Dr ${fmtAmt(totals.ledger_dr)} / Cr ${fmtAmt(totals.ledger_cr)})`
              : ''}
          </span>
          <span className="pb-posting-modal__ok">
            {rows.length ? 'Posting found in LEDGER.' : 'No posting rows yet — save the bill first.'}
          </span>
          <button type="button" className="pb-posting-modal__refresh" onClick={() => void load()} disabled={loading}>Refresh</button>
        </div>
        {error ? <p className="voucher-entry-form__status voucher-entry-form__status--err">{error}</p> : null}
        {loading ? <p className="voucher-entry-form__status">Loading posting…</p> : null}
        <div className="voucher-help-modal__body pb-posting-modal__body">
          {!loading && !rows.length ? <p className="pb-posting-modal__empty">No LEDGER rows for this bill.</p> : null}
          {!loading && rows.length ? (
            <table className="pb-posting-modal__table">
              <thead>
                <tr>
                  <th>Trn</th>
                  <th>Code</th>
                  <th>Name</th>
                  <th className="pb-num">Dr</th>
                  <th className="pb-num">Cr</th>
                  <th>Detail</th>
                  <th>Dc</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.trn_no}-${r.code}`}>
                    <td className="pb-num">{r.trn_no || ''}</td>
                    <td>{r.code}</td>
                    <td className="pb-posting-modal__name">{r.ac_name}</td>
                    <td className="pb-num">{r.dr_amt ? fmtAmt(r.dr_amt) : ''}</td>
                    <td className="pb-num">{r.cr_amt ? fmtAmt(r.cr_amt) : ''}</td>
                    <td className="pb-posting-modal__detail">{r.detail}</td>
                    <td>{r.dc_code}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="pb-posting-modal__grand">
                  <td colSpan={3}>Grand Total</td>
                  <td className="pb-num">{fmtAmt(totals.ledger_dr || 0)}</td>
                  <td className="pb-num">{fmtAmt(totals.ledger_cr || 0)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          ) : null}
        </div>
        <div className="pb-posting-modal__foot">
          <button type="button" className="gfas-toolbar-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
