import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import { sharePdfWithWhatsApp } from '../utils/pdfgenerator';
import { downloadExcelWorkbook } from '../utils/excelExport';

const reqOpts = { withCredentials: true, timeout: 60000 };

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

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

function qty(v) {
  return num(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });
}

function packLabel(status) {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'K') return 'Katta';
  if (s === 'H') return 'Hkatta';
  return 'Bags';
}

function buildHtml(company, bill) {
  const h = bill?.header || {};
  const lines = bill?.lines || [];
  const totQ = lines.reduce((s, ln) => s + num(ln.qnty), 0);
  const totW = lines.reduce((s, ln) => s + num(ln.weight), 0);
  const totA = lines.reduce((s, ln) => s + num(ln.amount), 0);
  const totJ = lines.reduce((s, ln) => s + num(ln.job_amt), 0);
  const net = totJ + num(h.oth_exp_1) + num(h.oth_exp_2);
  const compName = company.COMP_NAME || '';
  const phones = [company.COMP_TEL1, company.COMP_TEL2, company.COMP_TEL3].filter(Boolean).join(', ');
  const partyLines = [h.party_add1, h.party_add2, h.party_city].filter(Boolean);
  const others = [
    num(h.oth_exp_1) ? { name: h.oth_name_1 || h.oth_cd_1 || 'Others Dr.', amount: num(h.oth_exp_1) } : null,
    num(h.oth_exp_2) ? { name: h.oth_name_2 || h.oth_cd_2 || 'Others Cr.', amount: num(h.oth_exp_2) } : null,
  ].filter(Boolean);
  const notes = [
    ['Form No.', h.form_no],
    ['P.O. No.', h.po_no],
    ['Driver', h.driver],
    ['Veh.No.', h.veh_no],
    ['Destination', h.destn],
    ['Remarks', [h.rem1, h.rem2, h.rem3].filter(Boolean).join(' ')],
  ];

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Job Work Bill ${esc(h.r_no)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111; margin: 16px; }
  .sheet { max-width: 820px; margin: 0 auto; }
  .top { display: grid; grid-template-columns: 1fr auto 1fr; gap: 8px; font-size: 12px; }
  .top h1 { margin: 0; text-align: center; font-size: 16px; letter-spacing: 0.04em; }
  .co { text-align: center; margin: 8px 0 12px; }
  .co strong { font-size: 16px; }
  .party { display: grid; grid-template-columns: 1.4fr 0.8fr; border: 1px solid #111; }
  .party div { padding: 6px 8px; }
  .party .inv { border-left: 1px solid #111; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
  th, td { border-bottom: 1px solid #111; padding: 3px 4px; }
  th { text-align: left; }
  .n { text-align: right; }
  .foot { display: grid; grid-template-columns: 1fr 280px; gap: 16px; margin-top: 8px; font-size: 12px; }
  .sign { text-align: right; margin-top: 36px; }
  @media print { body { margin: 0; } .no-print { display: none; } }
</style></head><body><div class="sheet">
  <div class="top">
    <div>TIN<br>${esc(company.GST_NO)}<br>EMAIL<br>${esc(company.EMAIL)}<br>PAN<br>${esc(company.COMP_PAN)}</div>
    <h1>JOBWORK BILL</h1>
    <div style="text-align:right">PH. ${esc(phones)}<br>FAX</div>
  </div>
  <div class="co">
    <strong>${esc(compName)}</strong><br>
    ${esc(company.COMP_ADD1)}<br>
    ${esc(company.COMP_ADD2)}
  </div>
  <div class="party">
    <div>M/S &nbsp; ${esc(h.party_name)}<br><br>${partyLines.map(esc).join('<br>')}<br><br>TIN &nbsp; ${esc(h.party_tin)}</div>
    <div class="inv">Inv.No. &nbsp; ${esc(h.r_no)} &nbsp; ${esc(h.b_type)}<br><br>Dated &nbsp; ${esc(h.r_date)}</div>
  </div>
  <table>
    <thead><tr>
      <th>Particulars</th><th class="n">Qty.</th><th class="n">Weight</th><th class="n">Rate</th>
      <th class="n">Amount</th><th class="n">Job Rate</th><th class="n">Amount</th>
    </tr></thead>
    <tbody>
      ${lines.map((ln) => `<tr>
        <td>${esc(ln.item_name || ln.item_code)} &nbsp; ${esc(packLabel(ln.status))}</td>
        <td class="n">${qty(ln.qnty)}</td>
        <td class="n">${wgt(ln.weight)}</td>
        <td class="n">${amt(ln.rate)}</td>
        <td class="n">${amt(ln.amount)}</td>
        <td class="n">${amt(ln.job_rate)}</td>
        <td class="n">${amt(ln.job_amt)}</td>
      </tr>`).join('')}
      <tr>
        <td><strong>TOTAL</strong></td>
        <td class="n"><strong>${qty(totQ)}</strong></td>
        <td class="n"><strong>${wgt(totW)}</strong></td>
        <td></td>
        <td class="n"><strong>${amt(totA)}</strong></td>
        <td></td>
        <td class="n"><strong>${amt(totJ)}</strong></td>
      </tr>
      ${others.map((o) => `<tr><td colspan="6">${esc(o.name)}</td><td class="n">${amt(o.amount)}</td></tr>`).join('')}
      <tr><td colspan="6"><strong>NET AMOUNT</strong></td><td class="n"><strong>${amt(net)}</strong></td></tr>
    </tbody>
  </table>
  <div class="foot">
    <div>${notes.map(([k, v]) => `${esc(k)} &nbsp; ${esc(v || '')}`).join('<br>')}</div>
    <div class="sign">For ${esc(compName)}<br><br><br>Auth. Signatory</div>
  </div>
</div></body></html>`;
}

/** Job work bill print — VFP jobbill_pnt. */
export default function JobBillPrintModal({ open, apiBase, apiParams, rNo, bType, onClose }) {
  const [html, setHtml] = useState('');
  const [pack, setPack] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const apiRoot = apiBase == null ? '' : String(apiBase);

  const load = useCallback(async () => {
    if (!apiParams?.comp_code || !rNo) return;
    setLoading(true);
    setError('');
    try {
      const params = { ...apiParams, r_no: rNo, b_type: bType || 'N' };
      const [billRes, coRes] = await Promise.all([
        axios.get(`${apiRoot}/api/job-bill`, { params, ...reqOpts }),
        axios.get(`${apiRoot}/api/compdet-ledger-header`, { params: apiParams, ...reqOpts }).catch(() => ({ data: {} })),
      ]);
      const company = coRes.data || {};
      const bill = billRes.data || {};
      setPack({ company, bill });
      setHtml(buildHtml(company, bill));
    } catch (err) {
      setPack(null);
      setHtml('');
      setError(err.response?.data?.error || err.message || 'Could not load the bill for print.');
    } finally {
      setLoading(false);
    }
  }, [apiParams, apiRoot, bType, rNo]);

  useEffect(() => {
    if (!open) return undefined;
    void load();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, load, onClose]);

  const pdfName = () => {
    const no = pack?.bill?.header?.r_no || rNo || 'bill';
    const co = String(pack?.company?.COMP_NAME || 'JobWork').replace(/\s+/g, '_').replace(/[^\w.-]/g, '').slice(0, 40);
    return `${co}_JobWorkBill_${no}.pdf`;
  };

  const makePdfBlob = async () => {
    const body = html.replace(/^[\s\S]*<body[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '');
    return html2pdf().set({
      margin: 8,
      filename: pdfName(),
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    }).from(body).outputPdf('blob');
  };

  const downloadPdf = async () => {
    if (!html || busy) return;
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
    if (!html || busy) return;
    setBusy('wa');
    try {
      const blob = await makePdfBlob();
      const h = pack?.bill?.header || {};
      const shareText = [`Job work bill — ${h.r_no || rNo}`, pack?.company?.COMP_NAME || '', h.r_date || ''].filter(Boolean).join('\n');
      await sharePdfWithWhatsApp('job-work-bill', null, {
        companyName: pack?.company?.COMP_NAME || '',
        comp_code: apiParams?.comp_code,
      }, shareText, { prebuiltBlob: blob, prebuiltFilename: pdfName(), apiBase: apiRoot });
    } catch (err) {
      window.alert(err?.message || 'Could not share on WhatsApp.');
    } finally {
      setBusy('');
    }
  };

  const downloadExcel = () => {
    const h = pack?.bill?.header || {};
    const lines = pack?.bill?.lines || [];
    if (!lines.length) return;
    const co = pack?.company?.COMP_NAME || 'JobWork';
    downloadExcelWorkbook(
      [{
        name: 'Job Work Bill',
        data: lines.map((ln) => ({
          Company: co,
          'Inv No': h.r_no,
          Type: h.b_type,
          Date: h.r_date,
          Party: h.party_name,
          Item: ln.item_name || ln.item_code,
          Pack: packLabel(ln.status),
          Qty: num(ln.qnty),
          Weight: num(ln.weight),
          Rate: num(ln.rate),
          Amount: num(ln.amount),
          'Job Rate': num(ln.job_rate),
          'Job Amount': num(ln.job_amt),
          'Form No': h.form_no,
          'P.O. No': h.po_no,
          Driver: h.driver,
          'Veh.No': h.veh_no,
          Destination: h.destn,
          Remarks: [h.rem1, h.rem2, h.rem3].filter(Boolean).join(' '),
        })),
      }],
      `${String(co).replace(/\s+/g, '_')}_JobWorkBill_${h.r_no || rNo}`
    );
  };

  const printNow = () => {
    if (!html) return;
    const w = window.open('', '_blank');
    if (!w) {
      window.alert('Allow pop-ups to print the bill.');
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
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Job work bill print">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel" style={{ width: 'min(920px, 96vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">Job Work Bill {rNo}</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 12px' }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={!html || loading || !!busy} onClick={printNow}>Print</button>
          <button type="button" className="btn btn-export btn-sm" disabled={!html || loading || !!busy} onClick={() => void downloadPdf()}>{busy === 'pdf' ? 'Pdf…' : 'Pdf'}</button>
          <button type="button" className="btn btn-excel btn-sm" disabled={!pack?.bill?.lines?.length || !!busy} onClick={downloadExcel}>Excel</button>
          <button type="button" className="btn btn-whatsapp btn-sm" disabled={!html || loading || !!busy} onClick={() => void shareWhatsApp()}>{busy === 'wa' ? 'WhatsApp…' : 'WhatsApp'}</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
        </div>
        {error ? <p className="voucher-entry-form__status voucher-entry-form__status--err">{error}</p> : null}
        {loading ? <p className="voucher-entry-form__status">Loading bill…</p> : null}
        {html ? (
          <iframe title="Job work bill print" srcDoc={html} style={{ flex: 1, minHeight: 420, border: 0, background: '#fff' }} />
        ) : null}
      </div>
    </div>
  );
}
