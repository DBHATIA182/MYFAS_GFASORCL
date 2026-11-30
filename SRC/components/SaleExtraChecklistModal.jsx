import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import { sharePdfWithWhatsApp } from '../utils/pdfgenerator';
import { downloadExcelWorkbook } from '../utils/excelExport';
import { createEnterFocusChain } from '../utils/enterFocusChain';
import { toOracleDate } from '../utils/dateFormat';

const reqOpts = { withCredentials: true, timeout: 60000 };

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function amt(v) {
  return num(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function SaleExtraChecklistModal({
  open,
  apiBase,
  apiParams,
  fyMinYmd,
  fyMaxYmd,
  companyName,
  accounts,
  items,
  onSelect,
  onClose,
}) {
  const apiRoot = apiBase == null ? '' : String(apiBase);
  const focusChain = useMemo(() => createEnterFocusChain(), []);
  const helpReturnRef = useRef('chk-show');
  const [filters, setFilters] = useState({
    sdt: fyMinYmd || '',
    edt: fyMaxYmd || '',
    code: '',
    party_name: '',
    s_code: '',
    s_name: '',
    item_code: '',
    item_name: '',
    mlc: '',
  });
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState('');
  const [error, setError] = useState('');
  const [help, setHelp] = useState('');

  useEffect(() => {
    focusChain.setOrder(['chk-sdt', 'chk-edt', 'chk-party', 'chk-sale', 'chk-item', 'chk-mlc', 'chk-show']);
    if (!open) return undefined;
    const t = window.setTimeout(() => focusChain.focusKey('chk-sdt'), 80);
    return () => window.clearTimeout(t);
  }, [open, focusChain]);

  const setF = (key, value) => setFilters((f) => ({ ...f, [key]: value }));

  const nameOf = (code) => {
    const c = String(code || '').trim().toUpperCase();
    const hit = (accounts || []).find((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase() === c);
    return String(hit?.NAME ?? hit?.name ?? '');
  };

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await axios.get(`${apiRoot}/api/sale-extra/checklist`, {
        params: {
          ...apiParams,
          sdt: toOracleDate(filters.sdt),
          edt: toOracleDate(filters.edt),
          code: filters.code.trim(),
          s_code: filters.s_code.trim(),
          item_code: Number(filters.item_code) || 0,
          mlc: filters.mlc,
        },
        ...reqOpts,
      });
      setRows(Array.isArray(data?.rows) ? data.rows : []);
    } catch (err) {
      setRows([]);
      setError(err.response?.data?.error || err.message || 'Could not load the list.');
    } finally {
      setBusy(false);
    }
  };

  const onKey = (key, opts = {}) => (e) => {
    if (e.key === 'F1' && opts.help) {
      e.preventDefault();
      helpReturnRef.current = opts.after || 'chk-show';
      setHelp(opts.help);
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (opts.run) {
      void run();
      return;
    }
    focusChain.focusNext(key);
  };

  const afterHelp = () => {
    window.setTimeout(() => focusChain.focusKey(helpReturnRef.current), 40);
  };

  const totals = useMemo(() => {
    if (!rows.length) return null;
    return rows.reduce((s, r) => ({
      qnty: s.qnty + num(r.qnty),
      amount: s.amount + num(r.amount),
      dis: s.dis + num(r.dis_amt),
      cgst: s.cgst + num(r.cgst_amt),
      sgst: s.sgst + num(r.sgst_amt),
      igst: s.igst + num(r.igst_amt),
      gst: s.gst + num(r.cgst_amt) + num(r.sgst_amt) + num(r.igst_amt),
      freight: s.freight + num(r.freight),
      roundoff: s.roundoff + num(r.oth_exp1),
      net: s.net + num(r.bill_amt),
    }), { qnty: 0, amount: 0, dis: 0, cgst: 0, sgst: 0, igst: 0, gst: 0, freight: 0, roundoff: 0, net: 0 });
  }, [rows]);

  const listHtml = () => {
    const body = rows
      .map(
        (r) => `<tr>
          <td>${r.bill_date}</td><td>${r.bill_no}</td><td>${r.b_type}</td>
          <td>${r.code}</td><td>${r.name}</td><td>${r.item_code}</td><td>${r.item_name}</td>
          <td style="text-align:right">${amt(r.qnty)}</td>
          <td style="text-align:right">${amt(r.amount)}</td>
          <td style="text-align:right">${amt(num(r.cgst_amt) + num(r.sgst_amt) + num(r.igst_amt))}</td>
          <td style="text-align:right">${amt(r.bill_amt)}</td>
        </tr>`
      )
      .join('');
    const foot = totals
      ? `<tr><td colspan="7"><strong>GRAND TOTAL</strong></td>
          <td style="text-align:right"><strong>${amt(totals.qnty)}</strong></td>
          <td style="text-align:right"><strong>${amt(totals.amount)}</strong></td>
          <td style="text-align:right"><strong>${amt(totals.gst)}</strong></td>
          <td style="text-align:right"><strong>${amt(totals.net)}</strong></td></tr>`
      : '';
    const html = `<h3>${companyName || ''} — SALE TAX INVOICE LIST</h3>
      <p>${filters.sdt} to ${filters.edt}</p>
      <table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:11px;">
        <tr><th>Date</th><th>No</th><th>Type</th><th>Code</th><th>Name</th><th>Item</th><th>Item Name</th><th>Qty</th><th>Amount</th><th>GST</th><th>Net</th></tr>
        ${body}
        ${foot}
      </table>`;
    return html;
  };

  const printList = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><body>${listHtml()}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  const makePdfBlob = async () => {
    const host = document.createElement('div');
    host.innerHTML = listHtml();
    return html2pdf().set({
      margin: 6,
      filename: 'Sale-Other-Checklist.pdf',
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
    }).from(host).outputPdf('blob');
  };

  const downloadPdf = async () => {
    if (!rows.length || exportBusy) return;
    setExportBusy('pdf');
    try {
      const blob = await makePdfBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Sale-Other-Checklist.pdf';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      window.alert(err?.message || 'Could not create the PDF.');
    } finally {
      setExportBusy('');
    }
  };

  const shareWhatsApp = async () => {
    if (!rows.length || exportBusy) return;
    setExportBusy('wa');
    try {
      const blob = await makePdfBlob();
      await sharePdfWithWhatsApp('sale-other-item', null, {
        companyName: companyName || '',
        comp_code: apiParams?.comp_code,
      }, `Sale other item list\n${companyName || ''}`, {
        prebuiltBlob: blob,
        prebuiltFilename: 'Sale-Other-Checklist.pdf',
        apiBase: apiRoot,
      });
    } catch (err) {
      window.alert(err?.message || 'Could not share on WhatsApp.');
    } finally {
      setExportBusy('');
    }
  };

  const downloadExcel = () => {
    const data = rows.map((r) => ({
      Date: r.bill_date,
      No: r.bill_no,
      Type: r.b_type,
      Code: r.code,
      Name: r.name,
      GST: r.gst_no,
      'Sale Code': r.s_code,
      'Sale Name': r.s_name,
      Item: r.item_code,
      'Item Name': r.item_name,
      Qty: r.qnty,
      Rate: r.rate,
      Amount: r.amount,
      Disc: r.dis_amt,
      CGST: r.cgst_amt,
      SGST: r.sgst_amt,
      IGST: r.igst_amt,
      Freight: r.freight,
      'Round Off': r.oth_exp1,
      'Net Amount': r.bill_amt,
      Truck: r.truck_no,
    }));
    if (totals) {
      data.push({
        Date: 'GRAND TOTAL',
        No: '',
        Type: '',
        Code: '',
        Name: '',
        GST: '',
        'Sale Code': '',
        'Sale Name': '',
        Item: '',
        'Item Name': '',
        Qty: totals.qnty,
        Rate: '',
        Amount: totals.amount,
        Disc: totals.dis,
        CGST: totals.cgst,
        SGST: totals.sgst,
        IGST: totals.igst,
        Freight: totals.freight,
        'Round Off': totals.roundoff,
        'Net Amount': totals.net,
        Truck: '',
      });
    }
    downloadExcelWorkbook([{ name: 'Checklist', data }], 'Sale-Other-Checklist');
  };

  if (!open) return null;

  return (
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Sale other item checklist">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel" style={{ width: 'min(1100px, 98vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">Sale Tax Invoice List</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 12px 8px', alignItems: 'end' }}>
          <label>From<br /><input ref={(el) => focusChain.register('chk-sdt', el)} type="date" value={filters.sdt} onChange={(e) => setF('sdt', e.target.value)} onKeyDown={onKey('chk-sdt')} /></label>
          <label>To<br /><input ref={(el) => focusChain.register('chk-edt', el)} type="date" value={filters.edt} onChange={(e) => setF('edt', e.target.value)} onKeyDown={onKey('chk-edt')} /></label>
          <label>Customer<br /><input ref={(el) => focusChain.register('chk-party', el)} value={filters.code} onChange={(e) => setF('code', e.target.value.toUpperCase())} onBlur={() => setF('party_name', nameOf(filters.code))} onKeyDown={onKey('chk-party', { help: 'party', after: 'chk-sale' })} style={{ width: 90 }} /></label>
          <span style={{ minWidth: 120 }}>{filters.party_name}</span>
          <label>Sale code<br /><input ref={(el) => focusChain.register('chk-sale', el)} value={filters.s_code} onChange={(e) => setF('s_code', e.target.value.toUpperCase())} onBlur={() => setF('s_name', nameOf(filters.s_code))} onKeyDown={onKey('chk-sale', { help: 'sale', after: 'chk-item' })} style={{ width: 90 }} /></label>
          <label>Item<br /><input ref={(el) => focusChain.register('chk-item', el)} value={filters.item_code} onChange={(e) => setF('item_code', e.target.value)} onKeyDown={onKey('chk-item', { help: 'item', after: 'chk-mlc' })} style={{ width: 80 }} /></label>
          <label>L/C<br />
            <select ref={(el) => focusChain.register('chk-mlc', el)} value={filters.mlc} onChange={(e) => setF('mlc', e.target.value)} onKeyDown={onKey('chk-mlc')}>
              <option value="">All</option>
              <option value="L">Local</option>
              <option value="C">Central</option>
            </select>
          </label>
          <button type="button" ref={(el) => focusChain.register('chk-show', el)} className="btn btn-primary btn-sm" onClick={run} onKeyDown={onKey('chk-show', { run: true })} disabled={busy}>Show</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={printList} disabled={!rows.length || !!exportBusy} tabIndex={-1}>Print</button>
          <button type="button" className="btn btn-export btn-sm" onClick={() => void downloadPdf()} disabled={!rows.length || !!exportBusy} tabIndex={-1}>{exportBusy === 'pdf' ? 'Pdf…' : 'Pdf'}</button>
          <button type="button" className="btn btn-excel btn-sm" onClick={downloadExcel} disabled={!rows.length || !!exportBusy} tabIndex={-1}>Excel</button>
          <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => void shareWhatsApp()} disabled={!rows.length || !!exportBusy} tabIndex={-1}>{exportBusy === 'wa' ? 'WhatsApp…' : 'WhatsApp'}</button>
        </div>
        {error ? <p className="voucher-help-modal__hint">{error}</p> : null}
        <div className="voucher-help-modal__table-wrap" style={{ overflow: 'auto' }}>
          <table className="voucher-help-modal__table voucher-help-modal__table--account">
            <thead>
              <tr>
                {['Date', 'No', 'Type', 'Code', 'Name', 'Item', 'Item Name', 'Qty', 'Amount', 'GST', 'Net'].map((c) => <th key={c}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.bill_no}-${r.trn_no}-${i}`} onClick={() => onSelect?.(r)} style={{ cursor: 'pointer' }}>
                  <td>{r.bill_date}</td>
                  <td>{r.bill_no}</td>
                  <td>{r.b_type}</td>
                  <td>{r.code}</td>
                  <td>{r.name}</td>
                  <td>{r.item_code}</td>
                  <td>{r.item_name}</td>
                  <td className="voucher-help-modal__num">{amt(r.qnty)}</td>
                  <td className="voucher-help-modal__num">{amt(r.amount)}</td>
                  <td className="voucher-help-modal__num">{amt(num(r.cgst_amt) + num(r.sgst_amt) + num(r.igst_amt))}</td>
                  <td className="voucher-help-modal__num">{amt(r.bill_amt)}</td>
                </tr>
              ))}
              {!rows.length ? <tr><td colSpan={11}>No bills in this range.</td></tr> : null}
            </tbody>
            {totals ? (
              <tfoot>
                <tr className="pb-posting-modal__grand">
                  <td colSpan={7}><strong>GRAND TOTAL</strong></td>
                  <td className="voucher-help-modal__num"><strong>{amt(totals.qnty)}</strong></td>
                  <td className="voucher-help-modal__num"><strong>{amt(totals.amount)}</strong></td>
                  <td className="voucher-help-modal__num"><strong>{amt(totals.gst)}</strong></td>
                  <td className="voucher-help-modal__num"><strong>{amt(totals.net)}</strong></td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        {help === 'party' || help === 'sale' ? (
          <AccountPick
            accounts={accounts}
            title={help === 'sale' ? 'Sale account' : 'Customer'}
            onSelect={(code) => {
              if (help === 'party') setFilters((f) => ({ ...f, code, party_name: nameOf(code) }));
              if (help === 'sale') setFilters((f) => ({ ...f, s_code: code, s_name: nameOf(code) }));
              setHelp('');
              afterHelp();
            }}
            onClose={() => { setHelp(''); afterHelp(); }}
          />
        ) : null}
        {help === 'item' ? (
          <ItemPick
            items={items}
            onSelect={(item) => {
              const code = String(item.ITEM_CODE ?? item.item_code ?? '');
              const name = String(item.ITEM_NAME ?? item.item_name ?? '');
              setFilters((f) => ({ ...f, item_code: code, item_name: name }));
              setHelp('');
              afterHelp();
            }}
            onClose={() => { setHelp(''); afterHelp(); }}
          />
        ) : null}
      </div>
    </div>
  );
}

function AccountPick({ accounts, title, onSelect, onClose }) {
  const [q, setQ] = useState('');
  const rows = (accounts || []).filter((a) => {
    const blob = `${a.CODE ?? a.code ?? ''} ${a.NAME ?? a.name ?? ''}`.toUpperCase();
    return blob.includes(q.trim().toUpperCase());
  }).slice(0, 80);
  return (
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog">
      <button type="button" className="voucher-help-modal__backdrop" onClick={onClose} />
      <div className="voucher-help-modal__panel voucher-help-modal__panel--account">
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">{title}</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code or name" style={{ margin: 8 }} />
        <div className="voucher-help-modal__table-wrap">
          <table className="voucher-help-modal__table">
            <tbody>
              {rows.map((a) => {
                const code = String(a.CODE ?? a.code ?? '').trim();
                return (
                  <tr key={code} onClick={() => onSelect(code)} style={{ cursor: 'pointer' }}>
                    <td>{code}</td>
                    <td>{a.NAME ?? a.name}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ItemPick({ items, onSelect, onClose }) {
  const [q, setQ] = useState('');
  const rows = (items || []).filter((it) => {
    const blob = `${it.ITEM_CODE ?? it.item_code ?? ''} ${it.ITEM_NAME ?? it.item_name ?? ''}`.toUpperCase();
    return blob.includes(q.trim().toUpperCase());
  }).slice(0, 80);
  return (
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog">
      <button type="button" className="voucher-help-modal__backdrop" onClick={onClose} />
      <div className="voucher-help-modal__panel voucher-help-modal__panel--account">
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">Item</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item code or name" style={{ margin: 8 }} />
        <div className="voucher-help-modal__table-wrap">
          <table className="voucher-help-modal__table">
            <tbody>
              {rows.map((it) => {
                const code = String(it.ITEM_CODE ?? it.item_code ?? '');
                return (
                  <tr key={code} onClick={() => onSelect(it)} style={{ cursor: 'pointer' }}>
                    <td>{code}</td>
                    <td>{it.ITEM_NAME ?? it.item_name}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
