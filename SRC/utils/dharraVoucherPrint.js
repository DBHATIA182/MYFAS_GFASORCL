import axios from 'axios';
import { toDisplayDate, toOracleDateFromAny } from './dateFormat';
import { downloadExcelRows } from './excelExport';
import { buildReportHtml, generatePDF, getPdfBlob, printPdfBlob, sharePdfWithWhatsApp } from './pdfgenerator';
import { mapCompdetPrintHeader } from './voucherPrint';
import { apiUrl } from './resolveApiBase';

const reqOpts = { withCredentials: true, timeout: 120000 };

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function accountName(accounts, code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return '';
  const found = (accounts || []).find((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase() === c);
  return String(found?.NAME ?? found?.name ?? '').trim();
}

function lineForPrint(line) {
  return {
    item_code: num(line.item_code),
    item_name: String(line.item_name || '').trim(),
    lot: num(line.lot),
    b_no_disp: `${String(line.status || '').trim()} ${num(line.b_no) || ''}`.trim(),
    god_code: String(line.god_code || '').trim(),
    sup_code: String(line.sup_code || '').trim(),
    sup_name: String(line.sup_name || '').trim(),
    qnty: num(line.qnty),
    packing: num(line.packing),
    b_qty: num(line.b_qty),
    b_wgt: num(line.b_wgt),
    weight: num(line.weight),
    rate: num(line.rate),
    amount: num(line.amount),
    lab_amt: num(line.lab_amt),
    stich_amt: num(line.stich_amt),
    cost_code: String(line.cost_code || '').trim(),
    detail: String(line.detail || '').trim(),
  };
}

function sumLines(lines) {
  return (lines || []).reduce(
    (s, line) => ({
      qnty: s.qnty + num(line.qnty),
      weight: s.weight + num(line.weight),
      amount: s.amount + num(line.amount),
      lab_amt: s.lab_amt + num(line.lab_amt),
    }),
    { qnty: 0, weight: 0, amount: 0, lab_amt: 0 }
  );
}

export function buildDharraVoucherPayload(record, accounts) {
  const header = record?.header || {};
  const issue = (record?.issue || []).filter((line) => num(line.item_code)).map(lineForPrint);
  const received = (record?.received || []).filter((line) => num(line.item_code)).map(lineForPrint);
  return {
    header: {
      r_date: toDisplayDate(header.r_date) || String(header.r_date || '').trim(),
      r_no: num(header.r_no),
      ref_no: String(header.ref_no || '').trim(),
      truck_no: String(header.truck_no || '').trim(),
      remarks: String(header.remarks || '').trim(),
      labour_code: String(header.labour_code || '').trim(),
      labour_name: String(header.labour_name || '').trim() || accountName(accounts, header.labour_code),
      sticher_code: String(header.sticher_code || '').trim(),
      sticher_name: accountName(accounts, header.sticher_code),
      e_labour: num(header.e_labour),
      l_d_code: String(header.l_d_code || '').trim(),
      l_d_name: accountName(accounts, header.l_d_code),
      l_c_code: String(header.l_c_code || '').trim(),
      l_c_name: accountName(accounts, header.l_c_code),
    },
    issue,
    received,
    issue_totals: sumLines(issue),
    received_totals: sumLines(received),
  };
}

async function fetchCompany(apiBase, compCode, compUid) {
  try {
    const headerRes = await axios.get(apiUrl(apiBase, '/api/compdet-ledger-header'), {
      params: { comp_code: compCode, comp_uid: compUid },
      ...reqOpts,
    });
    return mapCompdetPrintHeader(headerRes.data);
  } catch (err) {
    console.warn('Dharra print: company header unavailable', err?.message || err);
    return {};
  }
}

async function prepareDharraVoucher(apiBase, ctx) {
  const rNo = num(ctx?.rNo);
  const rDate = toOracleDateFromAny(ctx?.rDate) || String(ctx?.rDate || '').trim();
  if (!rNo || !rDate) throw new Error('Select a dharra, then press Print.');
  const { data } = await axios.get(apiUrl(apiBase, '/api/dharra'), {
    params: {
      comp_code: ctx.compCode,
      comp_uid: ctx.compUid,
      user_name: ctx.userName || '',
      r_no: rNo,
      r_date: rDate,
    },
    ...reqOpts,
  });
  const payload = buildDharraVoucherPayload(data, ctx.accounts);
  const company = await fetchCompany(apiBase, ctx.compCode, ctx.compUid);
  const metadata = {
    companyName: company.companyName || ctx.formData?.comp_name || ctx.formData?.COMP_NAME || '',
    company,
    year: ctx.formData?.comp_year ?? ctx.formData?.COMP_YEAR ?? '',
    reportTitle: 'DHARRA',
    documentTitle: 'Dharra',
    vrNo: payload.header.r_no,
    period: `Date ${payload.header.r_date || '—'} · No. ${payload.header.r_no || '—'}`,
    preparedBy: ctx.userName || '',
    compCode: ctx.compCode,
    comp_code: ctx.compCode,
  };
  return { payload, metadata };
}

function excelLine(side, line, pack, bWgt) {
  return {
    Side: side,
    Item: line.item_code || '',
    'Item Name': line.item_name || '',
    Lot: line.lot || '',
    'B.No': line.b_no_disp || '',
    God: line.god_code || '',
    Sup: line.sup_code || '',
    Qty: line.qnty || '',
    'Pkg / B.Qty': pack || '',
    'B.Wgt': bWgt || '',
    Weight: line.weight || '',
    Rate: line.rate || '',
    Amount: line.amount || '',
    Lab: line.lab_amt || '',
    Cost: line.cost_code || '',
    Detail: line.detail || '',
  };
}

export function downloadDharraVoucherExcel(payload, formData) {
  const h = payload?.header || {};
  const rows = [
    { Side: 'DATE', Item: h.r_date, 'Item Name': 'NO', Lot: h.r_no, 'B.No': 'REF', God: h.ref_no, Sup: 'TRUCK', Qty: h.truck_no },
    { Side: 'LABOUR', Item: h.labour_code, 'Item Name': h.labour_name, Lot: 'STITCHER', 'B.No': h.sticher_code, God: h.sticher_name },
    { Side: 'FREIGHT', Item: h.e_labour || '', 'Item Name': 'FGT.DR', Lot: h.l_d_code, 'B.No': h.l_d_name, God: 'CR', Sup: h.l_c_code, Qty: h.l_c_name },
    { Side: 'DETAIL', 'Item Name': h.remarks },
  ];
  for (const line of payload?.issue || []) rows.push(excelLine('ISSUE', line, line.b_qty, line.b_wgt));
  rows.push(excelLine('ISSUE TOTAL', payload?.issue_totals || {}, '', ''));
  for (const line of payload?.received || []) rows.push(excelLine('RECEIVED', line, line.packing, ''));
  rows.push(excelLine('RECEIVED TOTAL', payload?.received_totals || {}, '', ''));
  const company = formData?.comp_name || formData?.COMP_NAME || 'Dharra';
  downloadExcelRows(rows, 'Dharra', `${company}_Dharra_${h.r_no || 'doc'}`);
}

export async function loadDharraVoucherPrint(apiBase, ctx) {
  const prepared = await prepareDharraVoucher(apiBase, ctx);
  const body = buildReportHtml('dharra-voucher', prepared.payload, prepared.metadata);
  const previewHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff;}body{padding:12px;}</style></head><body>${body}</body></html>`;
  return { ...prepared, previewHtml };
}

export async function printPreparedDharra(payload, metadata) {
  const { blob } = await getPdfBlob('dharra-voucher', payload, metadata);
  await printPdfBlob(blob);
}

export async function exportPreparedDharraPdf(payload, metadata) {
  await generatePDF('dharra-voucher', payload, metadata);
}

export async function sharePreparedDharraWhatsApp(payload, metadata) {
  const shareText = `${metadata.companyName || ''}\nDHARRA\n${metadata.period || ''}`.trim();
  await sharePdfWithWhatsApp('dharra-voucher', payload, metadata, shareText);
}

export async function printDharraVoucher(apiBase, ctx) {
  const { payload, metadata } = await prepareDharraVoucher(apiBase, ctx);
  const { blob } = await getPdfBlob('dharra-voucher', payload, metadata);
  await printPdfBlob(blob);
}

export async function exportDharraVoucherPdf(apiBase, ctx) {
  const { payload, metadata } = await prepareDharraVoucher(apiBase, ctx);
  await generatePDF('dharra-voucher', payload, metadata);
}

export async function shareDharraVoucherWhatsApp(apiBase, ctx) {
  const { payload, metadata } = await prepareDharraVoucher(apiBase, ctx);
  const shareText = `${metadata.companyName}\nDHARRA\n${metadata.period}`;
  await sharePdfWithWhatsApp('dharra-voucher', payload, metadata, shareText);
}

export async function exportDharraVoucherExcel(apiBase, ctx) {
  const { payload } = await prepareDharraVoucher(apiBase, ctx);
  downloadDharraVoucherExcel(payload, ctx.formData);
}
