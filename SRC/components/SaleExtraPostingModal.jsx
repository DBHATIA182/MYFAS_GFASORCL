import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { toOracleDateFromAny } from '../utils/dateFormat';

const reqOpts = { withCredentials: true, timeout: 60000 };

function fmtAmt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Ledger posted by Sale Other Item (VR_TYPE SX). */
export default function SaleExtraPostingModal({ open, apiBase, apiParams, billDate, billNo, bType, onClose }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const apiRoot = apiBase == null ? '' : String(apiBase);

  const load = useCallback(async () => {
    if (!apiParams?.comp_code || !billNo) return;
    setLoading(true);
    setError('');
    try {
      const { data: out } = await axios.get(`${apiRoot}/api/sale-extra/posting`, {
        params: {
          ...apiParams,
          bill_date: toOracleDateFromAny(billDate),
          bill_no: Number(billNo) || 0,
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
  }, [apiParams, apiRoot, bType, billDate, billNo]);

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
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Sale other item posting">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel pb-posting-modal">
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">
            Posting — SX {billNo} {bType || 'N'} · {toOracleDateFromAny(billDate) || billDate || ''}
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
        </div>
        {loading ? <p className="voucher-help-modal__hint">Loading…</p> : null}
        {error ? <p className="voucher-help-modal__hint">{error}</p> : null}
        <div className="voucher-help-modal__table-wrap">
          <table className="voucher-help-modal__table voucher-help-modal__table--account">
            <thead>
              <tr>
                <th>Trn</th>
                <th>Code</th>
                <th>Account</th>
                <th>Dr</th>
                <th>Cr</th>
                <th>Detail</th>
                <th>DC</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.trn_no}-${r.code}-${i}`}>
                  <td>{r.trn_no}</td>
                  <td>{r.code}</td>
                  <td>{r.ac_name}</td>
                  <td className="voucher-help-modal__num">{fmtAmt(r.dr_amt)}</td>
                  <td className="voucher-help-modal__num">{fmtAmt(r.cr_amt)}</td>
                  <td>{r.detail}</td>
                  <td>{r.dc_code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
