import axios from 'axios';
import { toDisplayDate, toOracleDateFromAny } from './dateFormat';
import { getPdfBlob, printPdfBlob } from './pdfgenerator';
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

export async function printDharraVoucher(apiBase, ctx) {
  const rNo = num(ctx?.rNo);
  const rDate = toOracleDateFromAny(ctx?.rDate) || String(ctx?.rDate || '').trim();
  if (!rNo || !rDate) throw new Error('Select a dharra from the list, then press Print.');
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
  };
  const { blob } = await getPdfBlob('dharra-voucher', payload, metadata);
  await printPdfBlob(blob);
}
