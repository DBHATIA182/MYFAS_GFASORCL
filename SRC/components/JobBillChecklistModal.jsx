import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import VoucherAccountHelpModal from './VoucherAccountHelpModal';
import VoucherItemHelpModal from './VoucherItemHelpModal';
import { toDisplayDate, toOracleDate } from '../utils/dateFormat';
import { sharePdfWithWhatsApp } from '../utils/pdfgenerator';
import { downloadExcelWorkbook } from '../utils/excelExport';
import { createEnterFocusChain } from '../utils/enterFocusChain';

const reqOpts = { withCredentials: true, timeout: 60000 };

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function amt(v) {
  return num(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function wgt(v) {
  return num(v).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function qtyText(row) {
  const st = String(row.status || '').trim();
  return `${num(row.qnty)}${st ? ` ${st}` : ''}`;
}

function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** VFP jobbill_chk — job work bill list. */
export default function JobBillChecklistModal({
  open,
  apiBase,
  apiParams,
  fyMinYmd = '',
  fyMaxYmd = '',
  companyName = '',
  accounts = [],
  items = [],
  onSelect,
  onClose,
}) {
  const [filters, setFilters] = useState({
    sdt: fyMinYmd || '',
    edt: fyMaxYmd || '',
    sbno: '1',
    ebno: '999999',
    code: '',
    party_name: '',
    item_code: '',
    item_name: '',
  });
  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [help, setHelp] = useState('');
  const [busy, setBusy] = useState('');
  const focusChain = useMemo(() => createEnterFocusChain(), []);
  const helpReturnRef = useRef('chk-item');

  useEffect(() => {
    focusChain.setOrder(['chk-sdt', 'chk-edt', 'chk-sbno', 'chk-ebno', 'chk-party', 'chk-item', 'chk-show']);
    if (!open) return undefined;
    const t = window.setTimeout(() => focusChain.focusKey('chk-sdt'), 80);
    return () => window.clearTimeout(t);
  }, [open, focusChain]);
  const apiRoot = apiBase == null ? '' : String(apiBase);

  const setF = (field, value) => setFilters((f) => ({ ...f, [field]: value }));

  const onKey = (key, opts = {}) => (e) => {
    if (e.key === 'F1' && opts.help) {
      e.preventDefault();
      helpReturnRef.current = opts.after || key;
      setHelp(opts.help);
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (opts.run) {
      void run();
      return;
    }
    window.setTimeout(() => focusChain.focusNext(key), 0);
  };

  const afterHelp = () => {
    const key = helpReturnRef.current;
    if (key) window.setTimeout(() => focusChain.focusKey(key), 40);
  };

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.get(`${apiRoot}/api/job-bill/checklist`, {
        params: {
          ...apiParams,
          sdt: toOracleDate(filters.sdt),
          edt: toOracleDate(filters.edt),
          sbno: filters.sbno,
          ebno: filters.ebno,
          code: filters.code,
          item_code: filters.item_code,
        },
        ...reqOpts,
      });
      setRows(data.rows || []);
      setTotals(data.totals || null);
    } catch (err) {
      setRows([]);
      setTotals(null);
      setError(err.response?.data?.error || err.message || 'Checklist failed.');
    } finally {
      setLoading(false);
    }
  };

  const listTitle = `JOBWORK BILL LIST FROM ${toDisplayDate(filters.sdt) || ''} TO ${toDisplayDate(filters.edt) || ''}`;

  const listHtml = () => {
    const title = listTitle;
    const body = rows.map((r) => `<tr>
      <td>${esc(r.r_date)}</td><td>${esc(r.r_no)} ${esc(r.b_type)}</td><td>${esc(r.code)}</td><td>${esc(r.name)}</td>
      <td>${esc(r.item_code)}</td><td>${esc(r.item_name)}</td><td class="n">${esc(qtyText(r))}</td>
      <td class="n">${wgt(r.weight)}</td><td class="n">${amt(r.rate)}</td><td class="n">${amt(r.amount)}</td>
      <td class="n">${amt(r.job_rate)}</td><td class="n">${amt(r.job_amt)}</td><td class="n">${amt(r.oth_exp)}</td><td class="n">${amt(r.net_amt)}</td>
    </tr>`).join('');
    const foot = totals ? `<tr><td colspan="6"><strong>GRAND TOTAL</strong></td>
      <td class="n"><strong>${num(totals.qnty)}</strong></td><td class="n"><strong>${wgt(totals.weight)}</strong></td><td></td>
      <td class="n"><strong>${amt(totals.amount)}</strong></td><td></td><td class="n"><strong>${amt(totals.job_amt)}</strong></td>
      <td class="n"><strong>${amt(totals.oth_exp)}</strong></td><td class="n"><strong>${amt(totals.net_amt)}</strong></td></tr>` : '';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>body{font-family:Arial,sans-serif;font-size:12px;margin:16px} table{width:100%;border-collapse:collapse} th,td{border-bottom:1px solid #111;padding:3px 4px;text-align:left} .n{text-align:right} h2{margin:4px 0}</style>
      </head><body><div>${esc(companyName)}</div><h2>${esc(title)}</h2>
      <table><thead><tr><th>Date</th><th>No</th><th>Code</th><th>Name</th><th>Item</th><th>Item Name</th><th class="n">Qty</th><th class="n">Weight</th><th class="n">Rate</th><th class="n">Amount</th><th class="n">J Rate</th><th class="n">Job Amount</th><th class="n">Oth.Exp.</th><th class="n">Net Amount</th></tr></thead>
      <tbody>${body}${foot}</tbody></table></body></html>`;
    return html;
  };

  const pdfName = () => `${String(companyName || 'JobWork').replace(/\s+/g, '_').replace(/[^\w.-]/g, '').slice(0, 40)}_JobWorkChecklist.pdf`;

  const makePdfBlob = async () => {
    const body = listHtml().replace(/^[\s\S]*<body[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '');
    return html2pdf().set({
      margin: 6,
      filename: pdfName(),
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
    }).from(body).outputPdf('blob');
  };

  const downloadPdf = async () => {
    if (!rows.length || busy) return;
    setBusy('pdf');
    try {
      const blob = await makePdfBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdfName();
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      window.alert(err?.message || 'Could not create the PDF.');
    } finally {
      setBusy('');
    }
  };

  const shareWhatsApp = async () => {
    if (!rows.length || busy) return;
    setBusy('wa');
    try {
      const blob = await makePdfBlob();
      await sharePdfWithWhatsApp('job-work-checklist', null, {
        companyName,
        comp_code: apiParams?.comp_code,
      }, [listTitle, companyName].filter(Boolean).join('\n'), {
        prebuiltBlob: blob,
        prebuiltFilename: pdfName(),
        apiBase: apiRoot,
      });
    } catch (err) {
      window.alert(err?.message || 'Could not share on WhatsApp.');
    } finally {
      setBusy('');
    }
  };

  const downloadExcel = () => {
    if (!rows.length) return;
    downloadExcelWorkbook(
      [{
        name: 'Checklist',
        data: rows.map((r) => ({
          Date: r.r_date,
          No: r.r_no,
          Type: r.b_type,
          Code: r.code,
          Name: r.name,
          Item: r.item_code,
          'Item Name': r.item_name,
          Qty: num(r.qnty),
          'B/K/H': r.status,
          Weight: num(r.weight),
          Rate: num(r.rate),
          Amount: num(r.amount),
          'J Rate': num(r.job_rate),
          'Job Amount': num(r.job_amt),
          'Oth.Exp.': num(r.oth_exp),
          'Net Amount': num(r.net_amt),
        })),
      }],
      `${String(companyName || 'JobWork').replace(/\s+/g, '_')}_JobWorkChecklist`
    );
  };

  const printList = () => {
    const html = listHtml();
    const w = window.open('', '_blank');
    if (!w) {
      window.alert('Allow pop-ups to print the checklist.');
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    window.setTimeout(() => w.print(), 250);
  };

  if (!open) return null;

  return (
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Job work bill checklist">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel" style={{ width: 'min(1100px, 98vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">Job Work Bill Checklist</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, padding: '8px 12px', alignItems: 'end' }}>
          <label>From date<input ref={(el) => focusChain.register('chk-sdt', el)} type="date" value={filters.sdt} onChange={(e) => setF('sdt', e.target.value)} onKeyDown={onKey('chk-sdt')} /></label>
          <label>To date<input ref={(el) => focusChain.register('chk-edt', el)} type="date" value={filters.edt} onChange={(e) => setF('edt', e.target.value)} onKeyDown={onKey('chk-edt')} /></label>
          <label>From no.<input ref={(el) => focusChain.register('chk-sbno', el)} value={filters.sbno} onChange={(e) => setF('sbno', e.target.value.replace(/\D/g, ''))} onKeyDown={onKey('chk-sbno')} /></label>
          <label>To no.<input ref={(el) => focusChain.register('chk-ebno', el)} value={filters.ebno} onChange={(e) => setF('ebno', e.target.value.replace(/\D/g, ''))} onKeyDown={onKey('chk-ebno')} /></label>
          <label>Party
            <span style={{ display: 'flex', gap: 4 }}>
              <input ref={(el) => focusChain.register('chk-party', el)} value={filters.code} onChange={(e) => setF('code', e.target.value.toUpperCase())} onKeyDown={onKey('chk-party', { help: 'party', after: 'chk-item' })} />
              <button type="button" className="pb-help-btn" tabIndex={-1} onClick={() => { helpReturnRef.current = 'chk-item'; setHelp('party'); }}>⌕</button>
            </span>
          </label>
          <label>Item
            <span style={{ display: 'flex', gap: 4 }}>
              <input ref={(el) => focusChain.register('chk-item', el)} value={filters.item_code} onChange={(e) => setF('item_code', e.target.value.replace(/\D/g, ''))} onKeyDown={onKey('chk-item', { help: 'item', after: 'chk-show' })} />
              <button type="button" className="pb-help-btn" tabIndex={-1} onClick={() => { helpReturnRef.current = 'chk-show'; setHelp('item'); }}>⌕</button>
            </span>
          </label>
          <button type="button" ref={(el) => focusChain.register('chk-show', el)} className="btn btn-primary btn-sm" disabled={loading || !!busy} onClick={() => void run()} onKeyDown={onKey('chk-show', { run: true })}>Show</button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={!rows.length || !!busy} onClick={printList}>Print</button>
          <button type="button" className="btn btn-export btn-sm" disabled={!rows.length || !!busy} onClick={() => void downloadPdf()}>{busy === 'pdf' ? 'Pdf…' : 'Pdf'}</button>
          <button type="button" className="btn btn-excel btn-sm" disabled={!rows.length || !!busy} onClick={downloadExcel}>Excel</button>
          <button type="button" className="btn btn-whatsapp btn-sm" disabled={!rows.length || !!busy} onClick={() => void shareWhatsApp()}>{busy === 'wa' ? 'WhatsApp…' : 'WhatsApp'}</button>
        </div>
        {filters.party_name || filters.item_name ? (
          <p style={{ margin: '0 12px', fontSize: 12 }}>{filters.party_name} {filters.item_name}</p>
        ) : null}
        {error ? <p className="voucher-entry-form__status voucher-entry-form__status--err">{error}</p> : null}
        {loading ? <p className="voucher-entry-form__status">Loading checklist…</p> : null}
        <div className="voucher-help-modal__body" style={{ overflow: 'auto' }}>
          <table className="pb-posting-modal__table">
            <thead>
              <tr>
                <th>Date</th><th>No</th><th>Code</th><th>Name</th><th>Item</th><th>Item Name</th>
                <th className="pb-num">Qty</th><th className="pb-num">Weight</th><th className="pb-num">Rate</th>
                <th className="pb-num">Amount</th><th className="pb-num">J Rate</th><th className="pb-num">Job Amount</th>
                <th className="pb-num">Oth.Exp.</th><th className="pb-num">Net Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={`${r.r_date}-${r.r_no}-${r.b_type}-${r.trn_no}`}
                  onClick={() => onSelect?.(r)}
                  style={{ cursor: 'pointer' }}
                >
                  <td>{r.r_date}</td>
                  <td>{r.r_no} {r.b_type}</td>
                  <td>{r.code}</td>
                  <td>{r.name}</td>
                  <td>{r.item_code}</td>
                  <td>{r.item_name}</td>
                  <td className="pb-num">{qtyText(r)}</td>
                  <td className="pb-num">{wgt(r.weight)}</td>
                  <td className="pb-num">{amt(r.rate)}</td>
                  <td className="pb-num">{amt(r.amount)}</td>
                  <td className="pb-num">{amt(r.job_rate)}</td>
                  <td className="pb-num">{amt(r.job_amt)}</td>
                  <td className="pb-num">{amt(r.oth_exp)}</td>
                  <td className="pb-num">{amt(r.net_amt)}</td>
                </tr>
              ))}
            </tbody>
            {totals ? (
              <tfoot>
                <tr className="pb-posting-modal__grand">
                  <td colSpan={6}>GRAND TOTAL</td>
                  <td className="pb-num">{num(totals.qnty)}</td>
                  <td className="pb-num">{wgt(totals.weight)}</td>
                  <td />
                  <td className="pb-num">{amt(totals.amount)}</td>
                  <td />
                  <td className="pb-num">{amt(totals.job_amt)}</td>
                  <td className="pb-num">{amt(totals.oth_exp)}</td>
                  <td className="pb-num">{amt(totals.net_amt)}</td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        <VoucherAccountHelpModal
          open={help === 'party'}
          title="Party"
          accounts={accounts}
          onSelect={(code) => {
            const hit = accounts.find((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase() === String(code).trim().toUpperCase());
            setFilters((f) => ({ ...f, code, party_name: String(hit?.NAME ?? hit?.name ?? '').trim() }));
            setHelp('');
            afterHelp();
          }}
          onClose={() => { setHelp(''); afterHelp(); }}
        />
        <VoucherItemHelpModal
          open={help === 'item'}
          items={items}
          onSelect={(item) => {
            setFilters((f) => ({
              ...f,
              item_code: String(item.ITEM_CODE ?? item.item_code ?? ''),
              item_name: String(item.ITEM_NAME ?? item.item_name ?? ''),
            }));
            setHelp('');
            afterHelp();
          }}
          onClose={() => { setHelp(''); afterHelp(); }}
        />
      </div>
    </div>
  );
}
