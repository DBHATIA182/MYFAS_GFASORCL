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

function qty(v) {
  return num(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });
}

function buildHtml(company, bill) {
  const h = bill?.header || {};
  const lines = bill?.lines || [];
  const gst = num(h.cgst_amt) + num(h.sgst_amt) + num(h.igst_amt);
  const title = gst ? 'TAX INVOICE' : 'BILL OF SUPPLY';
  const billedLines = [h.add1, h.add2, h.add3, h.city, h.state].filter(Boolean);
  const shippedLines = [h.consignee_add1, h.consignee_add2, h.consignee_add3, h.consignee_city, h.consignee_state].filter(Boolean);
  const sameParty = !h.delv_code || String(h.delv_code).trim() === String(h.code || '').trim();
  const shippedAddress = shippedLines.length ? shippedLines : (sameParty ? billedLines : []);
  const shippedGst = h.consignee_gst || (sameParty ? h.gst_no : '');
  const rows = lines
    .map(
      (ln) => `<tr>
        <td>${esc(ln.trn_no)}</td>
        <td>${esc(ln.item_name)}</td>
        <td>${esc(ln.hsn_code)}</td>
        <td class="n">${qty(ln.qnty)}</td>
        <td class="n">${amt(ln.rate)}</td>
        <td class="n">${amt(ln.amount)}</td>
        <td class="n">${amt(ln.dis_amt)}</td>
        <td class="n">${amt(ln.taxable)}</td>
        <td class="n">${amt(ln.cgst_amt)}</td>
        <td class="n">${amt(ln.sgst_amt)}</td>
        <td class="n">${amt(ln.igst_amt)}</td>
      </tr>`
    )
    .join('');
  return `<div style="font-family:Arial,sans-serif;font-size:12px;color:#111;padding:12px;">
    <div style="text-align:center;font-weight:700;">${esc(title)}</div>
    <div style="text-align:center;font-size:11px;">
      TIN ${esc(company.GST_NO || '')} &nbsp; EMAIL ${esc(company.EMAIL || '')} &nbsp; PAN ${esc(company.COMP_PAN || '')}<br/>
      PH ${esc([company.COMP_TEL1, company.COMP_TEL2, company.COMP_TEL3].filter(Boolean).join(' / '))}
    </div>
    <div style="text-align:center;font-size:16px;font-weight:700;margin-top:4px;">${esc(company.COMP_NAME || '')}</div>
    <div style="text-align:center;">${esc([company.COMP_ADD1, company.COMP_ADD2].filter(Boolean).join(', '))}</div>
    <table style="width:100%;margin-top:8px;font-size:12px;border-collapse:collapse;"><tr>
      <td style="vertical-align:top;width:38%;border:1px solid #444;padding:6px;">
        <b>Billed to</b><br/>
        ${esc(h.party_name)}<br/>
        ${esc(billedLines.join(', '))}<br/>
        ${h.gst_no ? `GSTIN ${esc(h.gst_no)}` : ''}
      </td>
      <td style="vertical-align:top;width:38%;border:1px solid #444;padding:6px;">
        <b>Shipped to</b><br/>
        ${esc(h.consignee_name || h.party_name)}<br/>
        ${esc(shippedAddress.join(', '))}<br/>
        ${shippedGst ? `GSTIN ${esc(shippedGst)}` : ''}
      </td>
      <td style="vertical-align:top;border:1px solid #444;padding:6px;">
        <b>Inv.No</b> ${esc(h.bill_no)} ${esc(h.b_type || 'N')}<br/>
        <b>Dated</b> ${esc(h.bill_date)}<br/>
        <b>Due</b> ${esc(h.days || 0)} days<br/>
        GR ${esc(h.gr_no)} &nbsp; Tpt ${esc(h.tpt)} &nbsp; Truck ${esc(h.truck_no)}
      </td>
    </tr></table>
    <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:11px;">
      <thead><tr>
        ${['#', 'Item', 'HSN', 'Qty', 'Rate', 'Amount', 'Disc', 'Taxable', 'CGST', 'SGST', 'IGST']
          .map((c) => `<th style="border:1px solid #444;padding:3px;background:#f3f3f3;">${c}</th>`)
          .join('')}
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <table style="width:280px;margin-left:auto;margin-top:8px;font-size:12px;">
      <tr><td>Total</td><td style="text-align:right;">${amt(h.taxable)}</td></tr>
      <tr><td>CGST</td><td style="text-align:right;">${amt(h.cgst_amt)}</td></tr>
      <tr><td>SGST</td><td style="text-align:right;">${amt(h.sgst_amt)}</td></tr>
      <tr><td>IGST</td><td style="text-align:right;">${amt(h.igst_amt)}</td></tr>
      <tr><td>Freight</td><td style="text-align:right;">${amt(h.freight)}</td></tr>
      <tr><td>Round Off</td><td style="text-align:right;">${amt(h.oth_exp1)}</td></tr>
      <tr><td><b>Net Amount</b></td><td style="text-align:right;"><b>${amt(h.bill_amt)}</b></td></tr>
    </table>
    <div style="margin-top:8px;">Remarks: ${esc(h.remarks)}</div>
    ${h.irn_no ? `<div style="margin-top:4px;font-size:10px;">IRN ${esc(h.irn_no)} &nbsp; ACK ${esc(h.ack_no)}</div>` : ''}
    <div style="margin-top:28px;text-align:right;">For ${esc(company.COMP_NAME || '')}<br/><br/>Auth. Signatory</div>
    <style>.n{text-align:right;border:1px solid #444;padding:3px;} td{border:1px solid #444;padding:3px;}</style>
  </div>`;
}

export default function SaleExtraPrintModal({ open, apiBase, apiParams, billNo, bType, onClose }) {
  const [html, setHtml] = useState('');
  const [pack, setPack] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const apiRoot = apiBase == null ? '' : String(apiBase);

  const load = useCallback(async () => {
    if (!apiParams?.comp_code || !billNo) return;
    setError('');
    try {
      const [billRes, coRes] = await Promise.all([
        axios.get(`${apiRoot}/api/sale-extra`, {
          params: { ...apiParams, bill_no: billNo, b_type: bType || 'N' },
          ...reqOpts,
        }),
        axios.get(`${apiRoot}/api/compdet-ledger-header`, { params: apiParams, ...reqOpts }),
      ]);
      const next = { bill: billRes.data, company: coRes.data || {} };
      setPack(next);
      setHtml(buildHtml(next.company, next.bill));
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Could not load the bill.');
      setHtml('');
    }
  }, [apiParams, apiRoot, billNo, bType]);

  useEffect(() => {
    if (!open) return undefined;
    void load();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, load, onClose]);

  const pdfName = () => `Sale-Other-${billNo || ''}.pdf`;

  const makePdfBlob = async () => {
    const host = document.createElement('div');
    host.innerHTML = html;
    return html2pdf().set({
      margin: 8,
      filename: pdfName(),
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    }).from(host).outputPdf('blob');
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
      const shareText = [`Sale other item — ${h.bill_no || billNo}`, pack?.company?.COMP_NAME || '', h.bill_date || ''].filter(Boolean).join('\n');
      await sharePdfWithWhatsApp('sale-other-item', null, {
        companyName: pack?.company?.COMP_NAME || '',
        comp_code: apiParams?.comp_code,
      }, shareText, { prebuiltBlob: blob, prebuiltFilename: pdfName(), apiBase: apiRoot });
    } catch (err) {
      window.alert(err?.message || 'Could not share the PDF.');
    } finally {
      setBusy('');
    }
  };

  const downloadExcel = () => {
    const h = pack?.bill?.header || {};
    const lines = pack?.bill?.lines || [];
    downloadExcelWorkbook(
      [{
        name: 'Sale Other',
        data: lines.map((ln) => ({
          'Bill No': h.bill_no,
          Date: h.bill_date,
          Party: h.party_name,
          Item: ln.item_name,
          Qty: ln.qnty,
          Rate: ln.rate,
          Amount: ln.amount,
          Disc: ln.dis_amt,
          Taxable: ln.taxable,
          CGST: ln.cgst_amt,
          SGST: ln.sgst_amt,
          IGST: ln.igst_amt,
          'Net Amount': h.bill_amt,
        })),
      }],
      `Sale-Other-${billNo || ''}`
    );
  };

  const printSheet = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><head><title>Sale Other ${billNo}</title></head><body>${html}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  if (!open) return null;

  return (
    <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Sale other item print">
      <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className="voucher-help-modal__panel" style={{ width: 'min(980px, 96vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="voucher-help-modal__head">
          <h3 className="voucher-help-modal__title">Sale Other Item — {billNo}</h3>
          <button type="button" className="voucher-help-modal__close" onClick={onClose}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 8, padding: '0 12px 8px' }}>
          <button type="button" onClick={printSheet} disabled={!html}>Print</button>
          <button type="button" onClick={downloadPdf} disabled={!html || !!busy}>{busy === 'pdf' ? 'PDF…' : 'Pdf'}</button>
          <button type="button" onClick={downloadExcel} disabled={!pack}>Excel</button>
          <button type="button" onClick={shareWhatsApp} disabled={!html || !!busy}>{busy === 'wa' ? 'WhatsApp…' : 'WhatsApp'}</button>
        </div>
        {error ? <p className="voucher-help-modal__hint">{error}</p> : null}
        <div style={{ overflow: 'auto', background: '#fff', margin: '0 12px 12px', border: '1px solid #ddd' }} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}
