import axios from 'axios';
import { toDisplayDate } from './dateFormat';
import { downloadExcelRows } from './excelExport';
import { generatePDF, getPdfBlob, printPdfBlob, sharePdfWithWhatsApp } from './pdfgenerator';
import { mapCompdetPrintHeader } from './voucherPrint';

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function round3(v) {
  return Math.round(num(v) * 1000) / 1000;
}

function round2(v) {
  return Math.round(num(v) * 100) / 100;
}

function fmtDate(v) {
  return toDisplayDate(v) || String(v || '').trim();
}

function emptyTotals() {
  return { i_qnty: 0, i_weight: 0, r_qnty: 0, r_weight: 0, i_amount: 0, r_amount: 0, i_lab_amt: 0, r_lab_amt: 0, freight: 0 };
}

function addLine(totals, line) {
  totals.i_qnty += num(line.i_qnty);
  totals.i_weight += num(line.i_weight);
  totals.r_qnty += num(line.r_qnty);
  totals.r_weight += num(line.r_weight);
  totals.i_amount += num(line.i_amount);
  totals.r_amount += num(line.r_amount);
  totals.i_lab_amt += num(line.i_lab_amt);
  totals.r_lab_amt += num(line.r_lab_amt);
}

function finish(totals) {
  return {
    i_qnty: round3(totals.i_qnty),
    i_weight: round3(totals.i_weight),
    r_qnty: round3(totals.r_qnty),
    r_weight: round3(totals.r_weight),
    i_amount: round2(totals.i_amount),
    r_amount: round2(totals.r_amount),
    i_lab_amt: round2(totals.i_lab_amt),
    r_lab_amt: round2(totals.r_lab_amt),
    freight: round2(totals.freight),
    wgt_diff: round3(totals.i_weight - totals.r_weight),
  };
}

export function groupDharraLines(lines) {
  const groups = [];
  const byKey = new Map();
  const grand = emptyTotals();
  for (const line of lines || []) {
    const key = `${line.r_date}|${line.r_no}`;
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        r_date: line.r_date,
        r_date_dmy: line.r_date_dmy || fmtDate(line.r_date),
        r_no: num(line.r_no),
        truck_no: String(line.truck_no || '').trim(),
        lines: [],
        freight: 0,
        raw: emptyTotals(),
      };
      byKey.set(key, group);
      groups.push(group);
    }
    group.lines.push(line);
    if (!group.truck_no && line.truck_no) group.truck_no = String(line.truck_no).trim();
    if (!group.freight && num(line.fgt_amt)) group.freight = num(line.fgt_amt);
    addLine(group.raw, line);
  }
  for (const group of groups) {
    group.raw.freight = group.freight;
    group.totals = finish(group.raw);
    grand.i_qnty += group.totals.i_qnty;
    grand.i_weight += group.totals.i_weight;
    grand.r_qnty += group.totals.r_qnty;
    grand.r_weight += group.totals.r_weight;
    grand.i_amount += group.totals.i_amount;
    grand.r_amount += group.totals.r_amount;
    grand.i_lab_amt += group.totals.i_lab_amt;
    grand.r_lab_amt += group.totals.r_lab_amt;
    grand.freight += group.totals.freight;
  }
  return { groups, totals: finish(grand) };
}

function lineForPrint(line) {
  return {
    item_code: num(line.item_code),
    item_name: String(line.item_name || '').trim(),
    lot: num(line.lot),
    b_no_disp: `${String(line.status || '').trim()} ${num(line.b_no) || ''}`.trim(),
    sup_code: String(line.sup_code || '').trim(),
    cost_code: String(line.cost_code || '').trim(),
    god_code: String(line.god_code || '').trim(),
    i_qnty: num(line.i_qnty),
    i_weight: num(line.i_weight),
    r_qnty: num(line.r_qnty),
    r_weight: num(line.r_weight),
    rate: num(line.rate),
    i_amount: num(line.i_amount),
    r_amount: num(line.r_amount),
    truck_no: String(line.truck_no || '').trim(),
    detail: String(line.detail || '').trim(),
    i_lab_amt: num(line.i_lab_amt),
    r_lab_amt: num(line.r_lab_amt),
  };
}

export function buildDharraChecklistPayload(lines, filters = {}) {
  const { groups, totals } = groupDharraLines(lines);
  return {
    head_name: 'DHARRA RECORDS',
    filters: {
      sdt: fmtDate(filters.sdt),
      edt: fmtDate(filters.edt),
      sno: filters.sno ? String(filters.sno) : '',
      eno: filters.eno ? String(filters.eno) : '',
      item_code: filters.item_code ? String(filters.item_code) : '',
      god_code: String(filters.god_code || '').trim(),
      cost_code: String(filters.cost_code || '').trim(),
    },
    groups: groups.map((group) => ({
      r_date: group.r_date_dmy || fmtDate(group.r_date),
      r_no: group.r_no,
      truck_no: group.truck_no,
      lines: group.lines.map(lineForPrint),
      totals: group.totals,
    })),
    totals,
  };
}

async function fetchCompany(apiBase, compCode, compUid) {
  try {
    const headerRes = await axios.get(`${apiBase || ''}/api/compdet-ledger-header`, {
      params: { comp_code: compCode, comp_uid: compUid },
      withCredentials: true,
      timeout: 15000,
    });
    return mapCompdetPrintHeader(headerRes.data);
  } catch (err) {
    console.warn('Dharra checklist: company header unavailable', err?.message || err);
    return {};
  }
}

function buildMetadata({ payload, company, formData, userName }) {
  const filters = payload?.filters || {};
  const extra = [
    filters.sno || filters.eno ? `Vr ${filters.sno || '…'} to ${filters.eno || '…'}` : '',
    filters.item_code ? `Item ${filters.item_code}` : '',
    filters.god_code ? `Godown ${filters.god_code}` : '',
    filters.cost_code ? `Cost ${filters.cost_code}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    companyName: company.companyName || formData?.comp_name || formData?.COMP_NAME || '',
    company,
    year: formData?.comp_year ?? formData?.COMP_YEAR ?? '',
    reportTitle: payload?.head_name || 'DHARRA RECORDS',
    period: `FROM ${filters.sdt || '—'} TO ${filters.edt || '—'}${extra ? ` · ${extra}` : ''}`,
    documentTitle: payload?.head_name || 'DHARRA RECORDS',
    preparedBy: userName || '',
  };
}

async function prepared(apiBase, ctx) {
  const payload = buildDharraChecklistPayload(ctx.lines, ctx.filters);
  const company = await fetchCompany(apiBase, ctx.compCode, ctx.compUid);
  const metadata = buildMetadata({ payload, company, formData: ctx.formData, userName: ctx.userName });
  return { payload, metadata };
}

export async function exportDharraChecklistPdf(apiBase, ctx) {
  const { payload, metadata } = await prepared(apiBase, ctx);
  await generatePDF('dharra-checklist', payload, metadata);
}

export async function printDharraChecklist(apiBase, ctx) {
  const { payload, metadata } = await prepared(apiBase, ctx);
  const { blob } = await getPdfBlob('dharra-checklist', payload, metadata);
  await printPdfBlob(blob);
}

export async function shareDharraChecklistWhatsApp(apiBase, ctx) {
  const { payload, metadata } = await prepared(apiBase, ctx);
  const shareText = `${metadata.companyName}\n${metadata.reportTitle}\n${metadata.period}`;
  await sharePdfWithWhatsApp('dharra-checklist', payload, metadata, shareText);
}

function numCell(v, digits) {
  const n = num(v);
  if (!n) return '';
  return digits === 0 ? n : Number(n.toFixed(digits));
}

export function downloadDharraChecklistExcel(lines, filters, formData) {
  const { groups, totals } = groupDharraLines(lines);
  if (!groups.length) throw new Error('No rows to export.');
  const rows = [];
  for (const group of groups) {
    rows.push({
      Date: group.r_date_dmy || fmtDate(group.r_date),
      'Vr.No': group.r_no,
      Item: '',
      Lot: '',
      'B.No': '',
      'Sup Cd': '',
      'Item Name': '',
      Cost: '',
      God: '',
      'I.Qty': '',
      'I.Weight': '',
      'R.Qty': '',
      'R.Weight': '',
      Rate: '',
      'I.Amount': '',
      'R.Amount': '',
      'Truck No.': group.truck_no,
      Particulars: '',
      'I.Lab': '',
      Freight: '',
      'R.Lab': '',
      'Wgt Diff': '',
    });
    for (const line of group.lines) {
      rows.push({
        Date: '',
        'Vr.No': '',
        Item: num(line.item_code) || '',
        Lot: num(line.lot) || '',
        'B.No': `${String(line.status || '').trim()} ${num(line.b_no) || ''}`.trim(),
        'Sup Cd': String(line.sup_code || '').trim(),
        'Item Name': String(line.item_name || '').trim(),
        Cost: String(line.cost_code || '').trim(),
        God: String(line.god_code || '').trim(),
        'I.Qty': numCell(line.i_qnty, 3),
        'I.Weight': numCell(line.i_weight, 3),
        'R.Qty': numCell(line.r_qnty, 3),
        'R.Weight': numCell(line.r_weight, 3),
        Rate: numCell(line.rate, 2),
        'I.Amount': numCell(line.i_amount, 2),
        'R.Amount': numCell(line.r_amount, 2),
        'Truck No.': String(line.truck_no || '').trim(),
        Particulars: String(line.detail || '').trim(),
        'I.Lab': numCell(line.i_lab_amt, 2),
        Freight: '',
        'R.Lab': numCell(line.r_lab_amt, 2),
        'Wgt Diff': '',
      });
    }
    const t = group.totals;
    rows.push({
      Date: '',
      'Vr.No': 'TOTAL',
      Item: '',
      Lot: '',
      'B.No': '',
      'Sup Cd': '',
      'Item Name': '',
      Cost: '',
      God: '',
      'I.Qty': t.i_qnty,
      'I.Weight': t.i_weight,
      'R.Qty': t.r_qnty,
      'R.Weight': t.r_weight,
      Rate: '',
      'I.Amount': t.i_amount,
      'R.Amount': t.r_amount,
      'Truck No.': '',
      Particulars: '',
      'I.Lab': t.i_lab_amt,
      Freight: t.freight,
      'R.Lab': t.r_lab_amt,
      'Wgt Diff': t.wgt_diff,
    });
  }
  rows.push({
    Date: '',
    'Vr.No': 'GRAND TOTAL',
    Item: '',
    Lot: '',
    'B.No': '',
    'Sup Cd': '',
    'Item Name': '',
    Cost: '',
    God: '',
    'I.Qty': totals.i_qnty,
    'I.Weight': totals.i_weight,
    'R.Qty': totals.r_qnty,
    'R.Weight': totals.r_weight,
    Rate: '',
    'I.Amount': totals.i_amount,
    'R.Amount': totals.r_amount,
    'Truck No.': '',
    Particulars: '',
    'I.Lab': totals.i_lab_amt,
    Freight: totals.freight,
    'R.Lab': totals.r_lab_amt,
    'Wgt Diff': totals.wgt_diff,
  });
  const compName = String(formData?.comp_name ?? formData?.COMP_NAME ?? 'Company').trim() || 'Company';
  downloadExcelRows(rows, 'DharraChecklist', `${compName}_Dharra_Checklist_${fmtDate(filters.sdt) || ''}_${fmtDate(filters.edt) || ''}`);
}
