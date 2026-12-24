import axios from 'axios';
import { toOracleDate } from './dateFormat';
import { generatePDF, sharePdfWithWhatsApp, getPdfBlob, printPdfBlob, buildReportHtml } from './pdfgenerator';
import { downloadExcelRows } from './excelExport';
import { printHtmlDocument } from './openPrintPreviewWindow';
import { rowFieldAny } from './rowFieldCI';

function textVal(row, keys) {
  for (const k of keys) {
    const v = rowFieldAny(row, [k, String(k).toLowerCase()]);
    if (v != null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}

export function mapCompdetPrintHeader(row) {
  if (!row || typeof row !== 'object') return {};
  return {
    companyName: textVal(row, ['COMP_NAME', 'comp_name']),
    add1: textVal(row, ['COMP_ADD1', 'comp_add1']),
    add2: textVal(row, ['COMP_ADD2', 'comp_add2']),
    email: textVal(row, ['EMAIL', 'email']),
    tel1: textVal(row, ['COMP_TEL1', 'comp_tel1']),
    tel2: textVal(row, ['COMP_TEL2', 'comp_tel2']),
    tel3: textVal(row, ['COMP_TEL3', 'comp_tel3']),
    cin: textVal(row, ['CIN_NO', 'cin_no']),
    pan: textVal(row, ['COMP_PAN', 'comp_pan']),
    gst: textVal(row, ['GST_NO', 'gst_no', 'GSTIN']),
    fssai: textVal(row, ['FSSAI_NO', 'fssai_no']),
    billSlogan: textVal(row, ['BILL_SLOGAN', 'bill_slogan', 'G_BILL_SLOGAN']),
    bHeader: textVal(row, ['B_HEADER', 'b_header', 'G_B_HEADER']),
  };
}

export async function fetchVoucherPrintBundle(apiBase, { compCode, compUid, vrType, vrDate, vrNo, format }) {
  const oracleDt = toOracleDate(vrDate);
  const no = Number(vrNo) || 0;
  if (!compCode || !oracleDt || !no) {
    throw new Error('Save or load a voucher (date + number) before printing.');
  }
  const params = {
    comp_code: compCode,
    comp_uid: compUid,
    vr_type: vrType,
    vr_date: oracleDt,
    vr_no: no,
    ...(format ? { format } : {}),
  };
  const printRes = await axios.get(`${apiBase}/api/voucher-entry/print`, {
    params,
    withCredentials: true,
    timeout: 30000,
  });
  let company = {};
  try {
    const headerRes = await axios.get(`${apiBase}/api/compdet-ledger-header`, {
      params: { comp_code: compCode, comp_uid: compUid },
      withCredentials: true,
      timeout: 15000,
    });
    company = mapCompdetPrintHeader(headerRes.data);
  } catch (err) {
    console.warn('Voucher print: company header unavailable', err?.message || err);
  }
  const payload = printRes.data;
  return { payload, company };
}

export function buildVoucherPrintMetadata({ payload, company, formData, userName, vrType }) {
  const h = payload?.header || {};
  const party = payload?.party || {};
  const isReceipt = payload?.format === 'receipt';
  return {
    companyName: company.companyName || formData?.comp_name || formData?.COMP_NAME || '',
    company,
    vrType: vrType || payload?.vr_type || 'CV',
    documentTitle: payload?.document_title || 'VOUCHER',
    format: payload?.format || 'voucher',
    isReceipt,
    vrDate: h.vr_date,
    vrNo: h.document_no ?? h.vr_no,
    receiptNo: h.receipt_no ?? h.r_c_no ?? h.vr_no,
    receiptType: h.type,
    preparedBy: userName || '',
    partyTel: party.tel || '',
    partyName: party.name || '',
    partyCode: party.code || '',
    autoOpen: false,
  };
}

export async function loadVoucherPrintPreview(apiBase, ctx) {
  const { payload, company } = await fetchVoucherPrintBundle(apiBase, ctx);
  const metadata = buildVoucherPrintMetadata({ payload, company, ...ctx });
  const html = buildReportHtml('voucher-print', payload, metadata);
  return { payload, metadata, html };
}

export async function exportVoucherPdf(apiBase, ctx, prepared = null) {
  const pack = prepared || (await loadVoucherPrintPreview(apiBase, ctx));
  await generatePDF('voucher-print', pack.payload, pack.metadata);
}

export async function shareVoucherWhatsApp(apiBase, ctx, prepared = null) {
  const pack = prepared || (await loadVoucherPrintPreview(apiBase, ctx));
  const metadata = pack.metadata;
  const label = metadata.isReceipt ? 'Receipt' : metadata.documentTitle;
  const no = metadata.isReceipt ? metadata.receiptNo : metadata.vrNo;
  const shareText = `${metadata.companyName} — ${label} No. ${no} dated ${metadata.vrDate}`;
  await sharePdfWithWhatsApp('voucher-print', pack.payload, metadata, shareText);
}

function isMobilePrintContext() {
  if (typeof document !== 'undefined' && document.querySelector('.app--mobile')) return true;
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches) return true;
  return false;
}

function wrapVoucherPrintDocument(innerHtml, title) {
  const safeTitle = String(title || 'Voucher Print').replace(/</g, '&lt;');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safeTitle}</title>
    <style>@page { size: A4 portrait; margin: 6mm; } body { margin: 0; background: #fff; }</style>
    </head><body>${innerHtml || ''}</body></html>`;
}

export async function printVoucherBrowser(apiBase, ctx, prepared = null) {
  const pack = prepared || (await loadVoucherPrintPreview(apiBase, ctx));
  if (isMobilePrintContext() && pack.html) {
    const title = pack.metadata?.isReceipt
      ? `Receipt ${pack.metadata.receiptNo || ''}`
      : `${pack.metadata?.documentTitle || 'Voucher'} ${pack.metadata?.vrNo || ''}`;
    printHtmlDocument(wrapVoucherPrintDocument(pack.html, title), { preferNewWindow: true, title });
    return;
  }
  const { blob } = await getPdfBlob('voucher-print', pack.payload, pack.metadata);
  await printPdfBlob(blob);
}

export function downloadVoucherPrintExcel(payload, metadata) {
  const company = String(metadata?.companyName || 'Company').replace(/\s+/g, '_');
  if (metadata?.isReceipt || payload?.format === 'receipt') {
    const rows = (payload?.receipt_lines || [])
      .filter((ln) => !ln.blank)
      .map((ln) => ({
        'Receipt Date': metadata.vrDate || '',
        'Receipt No.': metadata.receiptNo || '',
        Party: metadata.partyName || '',
        'Bill Date': ln.bill_date || '',
        'Bill No.': ln.bill_no || '',
        'Bill Amount': Number(ln.bill_amt) || 0,
        'Int. Amount': Number(ln.int_amt) || 0,
        Total: Number(ln.total) || 0,
        'Cash Received': Number(ln.cash_received) || 0,
      }));
    if (!rows.length) throw new Error('No receipt lines to export.');
    downloadExcelRows(rows, 'Receipt', `${company}_Receipt_${metadata.receiptNo || 'doc'}`);
    return;
  }
  const rows = (payload?.voucher_lines || []).map((ln) => ({
    'Vr.Date': metadata?.vrDate || '',
    'Vr.No': metadata?.vrNo || '',
    Code: ln.code || '',
    Name: ln.name || '',
    Detail: ln.detail || '',
    'Chq.No.': ln.chq_no || '',
    'Dr.Amount': Number(ln.dr_amt) || 0,
    'Cr.Amount': Number(ln.cr_amt) || 0,
  }));
  if (!rows.length) throw new Error('No voucher lines to export.');
  downloadExcelRows(rows, 'Voucher', `${company}_Voucher_${metadata?.vrNo || 'doc'}`);
}
