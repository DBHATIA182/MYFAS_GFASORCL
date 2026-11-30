import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import VoucherAccountHelpModal from './VoucherAccountHelpModal';
import VoucherItemHelpModal from './VoucherItemHelpModal';
import SaleExtraPostingModal from './SaleExtraPostingModal';
import SaleExtraPrintModal from './SaleExtraPrintModal';
import SaleExtraChecklistModal from './SaleExtraChecklistModal';
import { GfasToolbar, GfasToolbarBtn } from './GfasToolbar';
import { createEnterFocusChain } from '../utils/enterFocusChain';
import { toInputDateString, toOracleDate } from '../utils/dateFormat';
import {
  defaultDocDateInFinYear,
  finYearDateErrorMessage,
  resolveSaleEntryFinYear,
} from '../utils/saleEntryFinYear';
import '../styles/voucherEntryForm.css';
import '../styles/gfasToolbar.css';
import '../styles/purchaseBillForm.css';

const reqOpts = { withCredentials: true, timeout: 60000 };

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function money(n) {
  return (Math.round(num(n) * 100) / 100).toFixed(2);
}

function round2(v) {
  return Math.round((num(v) + Number.EPSILON) * 100) / 100;
}

function vfpRoundOff(gross) {
  const whole = Math.trunc(num(gross));
  const frac = round2(num(gross) - whole);
  if (frac > 0.5) return round2(1 - frac);
  return round2(frac * -1);
}

function HelpBtn({ onClick, disabled }) {
  return (
    <button type="button" className="pb-help-btn" onClick={onClick} disabled={disabled} title="F1" tabIndex={-1}>
      ⌕
    </button>
  );
}

function emptyLine(key) {
  return {
    key,
    trn_no: key,
    item_code: '',
    item_name: '',
    hsn_code: '',
    s_code: '',
    s_name: '',
    qnty: '',
    rate: '',
    amount: '',
    dis_per: '',
    dis_amt: '',
    cgst_per: '',
    cgst_amt: '',
    sgst_per: '',
    sgst_amt: '',
    igst_per: '',
    igst_amt: '',
  };
}

function emptyHeader(date, flags) {
  return {
    bill_date: date || '',
    bill_no: '',
    b_type: 'N',
    days: '0',
    code: '',
    party_name: '',
    city: '',
    gst_no: '',
    l_c: 'L',
    delv_code: '',
    consignee_name: '',
    bk_code: '',
    broker_name: '',
    gr_no: '',
    tpt: '',
    truck_no: '',
    remarks: '',
    freight: '',
    fgt_code: flags?.fgt_code || '',
    fgt_name: '',
    oth_exp1: '0.00',
    oth_cd1: flags?.roff_code || '',
    oth_name: '',
    cgst_code: flags?.cgst_code || '',
    cgst_name: '',
    sgst_code: flags?.sgst_code || '',
    sgst_name: '',
    igst_code: flags?.igst_code || '',
    igst_name: '',
    mod_reason: '',
    irn_no: '',
    ack_no: '',
    eway_no: '',
    eway_bill_date: '',
    eway_valid_date: '',
    signed_qr_code: '',
    orig_bill_no: '',
    orig_b_type: 'N',
  };
}

function taxSplit(taxPer, lc) {
  const tax = num(taxPer);
  if (String(lc || 'L').toUpperCase() === 'L') {
    const half = round2(tax / 2);
    return { cgst_per: half ? String(half) : '', sgst_per: half ? String(half) : '', igst_per: '' };
  }
  return { cgst_per: '', sgst_per: '', igst_per: tax ? String(tax) : '' };
}

function calcLine(line) {
  const amount = round2(num(line.qnty) * num(line.rate));
  const dis = num(line.dis_per) ? round2((amount * num(line.dis_per)) / 100) : round2(line.dis_amt);
  const taxable = round2(amount - dis);
  return {
    ...line,
    amount: amount ? money(amount) : '',
    dis_amt: dis ? money(dis) : '',
    cgst_amt: money(round2((taxable * num(line.cgst_per)) / 100)),
    sgst_amt: money(round2((taxable * num(line.sgst_per)) / 100)),
    igst_amt: money(round2((taxable * num(line.igst_per)) / 100)),
  };
}

export default function SaleExtraEntryForm({ apiBase, formData, userName, onBack }) {
  const compCode = formData?.comp_code ?? formData?.COMP_CODE ?? '';
  const compUid = formData?.comp_uid ?? formData?.COMP_UID ?? '';
  const compYear = formData?.comp_year ?? formData?.COMP_YEAR ?? '';
  const { fyMinYmd, fyMaxYmd } = resolveSaleEntryFinYear(formData, null);
  const defaultDate = defaultDocDateInFinYear(fyMinYmd, fyMaxYmd);
  const apiParams = useMemo(
    () => ({ comp_code: compCode, comp_uid: compUid, comp_year: compYear }),
    [compCode, compUid, compYear]
  );
  const apiRoot = apiBase == null ? '' : String(apiBase);
  const focusChain = useMemo(() => createEnterFocusChain(), []);
  const helpReturnRef = useRef('hdr-cons');
  const keyRef = useRef(2);

  const [header, setHeader] = useState(() => emptyHeader(defaultDate));
  const [lines, setLines] = useState(() => [emptyLine(1)]);
  const [mode, setMode] = useState('view');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [items, setItems] = useState([]);
  const [flags, setFlags] = useState({});
  const [help, setHelp] = useState('');
  const [helpLine, setHelpLine] = useState(null);
  const [itemLine, setItemLine] = useState(null);
  const [listOpen, setListOpen] = useState(false);
  const [listRows, setListRows] = useState([]);
  const [printOpen, setPrintOpen] = useState(false);
  const [postingOpen, setPostingOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const roundManual = useRef(false);

  const editable = mode === 'new' || mode === 'edit';

  useEffect(() => {
    if (!compCode) return undefined;
    let cancel = false;
    (async () => {
      try {
        const [ac, look] = await Promise.all([
          axios.get(`${apiRoot}/api/accounts`, { params: apiParams, ...reqOpts }),
          axios.get(`${apiRoot}/api/sale-extra/lookups`, { params: apiParams, ...reqOpts }),
        ]);
        if (cancel) return;
        setAccounts(Array.isArray(ac.data) ? ac.data : ac.data?.rows || []);
        setItems(Array.isArray(look.data?.items) ? look.data.items : []);
        setFlags(look.data || {});
      } catch (err) {
        if (!cancel) setStatus(err.response?.data?.error || err.message || 'Could not load lookups.');
      }
    })();
    return () => { cancel = true; };
  }, [apiParams, apiRoot, compCode]);

  const nameOf = useCallback((code) => {
    const c = String(code || '').trim().toUpperCase();
    const hit = accounts.find((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase() === c);
    return String(hit?.NAME ?? hit?.name ?? '');
  }, [accounts]);

  useEffect(() => {
    if (!accounts.length) return;
    setHeader((h) => ({
      ...h,
      fgt_name: h.fgt_code ? nameOf(h.fgt_code) : h.fgt_name,
      oth_name: h.oth_cd1 ? nameOf(h.oth_cd1) : h.oth_name,
      cgst_name: h.cgst_code ? nameOf(h.cgst_code) : h.cgst_name,
      sgst_name: h.sgst_code ? nameOf(h.sgst_code) : h.sgst_name,
      igst_name: h.igst_code ? nameOf(h.igst_code) : h.igst_name,
      broker_name: h.bk_code ? nameOf(h.bk_code) : h.broker_name,
    }));
  }, [accounts, nameOf]);

  const totals = useMemo(() => {
    const taxable = round2(lines.reduce((s, ln) => s + (num(ln.amount) - num(ln.dis_amt)), 0));
    const cgst = round2(lines.reduce((s, ln) => s + num(ln.cgst_amt), 0));
    const sgst = round2(lines.reduce((s, ln) => s + num(ln.sgst_amt), 0));
    const igst = round2(lines.reduce((s, ln) => s + num(ln.igst_amt), 0));
    const freight = round2(header.freight);
    const gross = round2(taxable + cgst + sgst + igst + freight);
    const roundoff = roundManual.current ? round2(header.oth_exp1) : vfpRoundOff(gross);
    return { taxable, cgst, sgst, igst, freight, roundoff, net: round2(gross + roundoff) };
  }, [lines, header.freight, header.oth_exp1]);

  useEffect(() => {
    if (roundManual.current) return;
    const next = totals.roundoff ? money(totals.roundoff) : '0.00';
    setHeader((h) => (h.oth_exp1 === next ? h : { ...h, oth_exp1: next }));
  }, [totals.roundoff]);

  const focusOrder = useMemo(() => {
    const keys = ['hdr-bno', 'hdr-btype', 'hdr-date', 'hdr-party', 'hdr-cons', 'hdr-due', 'hdr-broker'];
    lines.forEach((ln) => {
      keys.push(`ln-${ln.key}-item`, `ln-${ln.key}-scode`, `ln-${ln.key}-qty`, `ln-${ln.key}-rate`, `ln-${ln.key}-dis`, `ln-${ln.key}-cgst`, `ln-${ln.key}-sgst`, `ln-${ln.key}-igst`);
    });
    keys.push('hdr-gr', 'hdr-tpt', 'hdr-truck', 'hdr-rem', 'hdr-cgst', 'hdr-sgst', 'hdr-igst', 'hdr-fgt', 'hdr-fgtamt', 'hdr-less', 'hdr-lessamt', 'hdr-reason', 'hdr-irn', 'hdr-ack', 'hdr-eway', 'hdr-ewaydt', 'hdr-ewayvalid');
    return keys;
  }, [lines]);

  useEffect(() => {
    focusChain.setOrder(focusOrder);
  }, [focusChain, focusOrder]);

  const setHdr = (key, value) => setHeader((h) => ({ ...h, [key]: value }));

  const fillParty = async (code, field) => {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return;
    try {
      const { data } = await axios.get(`${apiRoot}/api/sale-extra/party`, {
        params: { ...apiParams, code: c },
        ...reqOpts,
      });
      if (!data?.found) {
        setStatus('Invalid account code.');
        return;
      }
      if (field === 'party') {
        setHeader((h) => {
          const keepConsignee = h.delv_code && h.delv_code !== h.code;
          return {
            ...h,
            code: c,
            party_name: data.name || '',
            city: data.city || '',
            gst_no: data.gst_no || '',
            l_c: data.l_c || 'L',
            ...(keepConsignee ? {} : { delv_code: c, consignee_name: data.name || '' }),
          };
        });
        setLines((rows) => rows.map((ln) => {
          if (!ln.item_code) return ln;
          const item = items.find((it) => String(it.item_code) === String(ln.item_code));
          if (!item) return ln;
          return calcLine({ ...ln, ...taxSplit(item.tax_per, data.l_c || 'L') });
        }));
        roundManual.current = false;
      } else if (field === 'cons') {
        setHeader((h) => ({ ...h, delv_code: c, consignee_name: data.name || '' }));
      }
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'Could not read the account.');
    }
  };

  const applyItem = (lineKey, item) => {
    const code = String(item?.item_code ?? item?.ITEM_CODE ?? '').trim();
    const full = items.find((it) => String(it.item_code ?? it.ITEM_CODE) === code) || item || {};
    const sCode = String(full.s_code ?? full.S_CODE ?? '').trim().toUpperCase();
    setLines((rows) => rows.map((ln) => {
      if (ln.key !== lineKey) return ln;
      return calcLine({
        ...ln,
        item_code: code,
        item_name: full.item_name || full.ITEM_NAME || item?.item_name || '',
        hsn_code: full.hsn_code || full.HSN_CODE || '',
        s_code: sCode,
        s_name: full.s_name || full.S_NAME || nameOf(sCode),
        ...taxSplit(full.tax_per ?? full.TAX_PER, header.l_c),
      });
    }));
    roundManual.current = false;
  };

  const patchLine = (lineKey, field, value) => {
    roundManual.current = false;
    setLines((rows) => rows.map((ln) => (ln.key === lineKey ? calcLine({ ...ln, [field]: value }) : ln)));
  };

  const onKey = (key, opts = {}) => (e) => {
    if (!editable) return;
    if (e.key === 'F1' && opts.help) {
      e.preventDefault();
      helpReturnRef.current = opts.after || key;
      if (opts.help === 'item') setItemLine(opts.lineKey);
      else {
        if (opts.lineKey != null) setHelpLine(opts.lineKey);
        setHelp(opts.help);
      }
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (opts.append) {
      const line = lines.find((ln) => ln.key === opts.lineKey);
      if (line?.item_code) {
        const nextKey = keyRef.current;
        keyRef.current += 1;
        setLines((rows) => [...rows, emptyLine(nextKey)]);
        window.setTimeout(() => focusChain.focusKey(`ln-${nextKey}-item`), 40);
        return;
      }
    }
    focusChain.focusNext(key);
  };

  const afterHelp = () => {
    window.setTimeout(() => focusChain.focusKey(helpReturnRef.current), 40);
  };

  const applyLoaded = useCallback((data) => {
    const h = data?.header || {};
    roundManual.current = true;
    setHeader({
      ...emptyHeader(defaultDate, flags),
      bill_date: toInputDateString(h.bill_date) || defaultDate,
      bill_no: h.bill_no ? String(h.bill_no) : '',
      b_type: h.b_type || 'N',
      days: h.days != null ? String(h.days) : '0',
      code: h.code || '',
      party_name: h.party_name || '',
      city: h.city || '',
      gst_no: h.gst_no || '',
      l_c: h.l_c || 'L',
      delv_code: h.delv_code || '',
      consignee_name: h.consignee_name || '',
      bk_code: h.bk_code || '',
      broker_name: h.broker_name || '',
      gr_no: h.gr_no || '',
      tpt: h.tpt || '',
      truck_no: h.truck_no || '',
      remarks: h.remarks || '',
      freight: h.freight ? String(h.freight) : '',
      fgt_code: h.fgt_code || '',
      fgt_name: nameOf(h.fgt_code),
      oth_exp1: h.oth_exp1 != null ? money(h.oth_exp1) : '0.00',
      oth_cd1: h.oth_cd1 || '',
      oth_name: nameOf(h.oth_cd1),
      cgst_code: h.cgst_code || '',
      cgst_name: nameOf(h.cgst_code),
      sgst_code: h.sgst_code || '',
      sgst_name: nameOf(h.sgst_code),
      igst_code: h.igst_code || '',
      igst_name: nameOf(h.igst_code),
      mod_reason: h.mod_reason || '',
      irn_no: h.irn_no || '',
      ack_no: h.ack_no || '',
      eway_no: h.eway_no || '',
      eway_bill_date: h.eway_bill_date || '',
      eway_valid_date: h.eway_valid_date || '',
      signed_qr_code: h.signed_qr_code || '',
      orig_bill_no: h.bill_no ? String(h.bill_no) : '',
      orig_b_type: h.b_type || 'N',
    });
    const loaded = (data?.lines || []).map((ln, idx) => calcLine({
      key: idx + 1,
      trn_no: ln.trn_no || idx + 1,
      item_code: ln.item_code ? String(ln.item_code) : '',
      item_name: ln.item_name || '',
      hsn_code: ln.hsn_code || '',
      s_code: ln.s_code || '',
      s_name: ln.s_name || '',
      qnty: ln.qnty != null ? String(ln.qnty) : '',
      rate: ln.rate != null ? String(ln.rate) : '',
      amount: ln.amount != null ? String(ln.amount) : '',
      dis_per: ln.dis_per ? String(ln.dis_per) : '',
      dis_amt: ln.dis_amt ? String(ln.dis_amt) : '',
      cgst_per: ln.cgst_per ? String(ln.cgst_per) : '',
      cgst_amt: ln.cgst_amt != null ? money(ln.cgst_amt) : '',
      sgst_per: ln.sgst_per ? String(ln.sgst_per) : '',
      sgst_amt: ln.sgst_amt != null ? money(ln.sgst_amt) : '',
      igst_per: ln.igst_per ? String(ln.igst_per) : '',
      igst_amt: ln.igst_amt != null ? money(ln.igst_amt) : '',
    }));
    keyRef.current = (loaded.length || 1) + 1;
    setLines(loaded.length ? loaded : [emptyLine(1)]);
    setMode('view');
  }, [defaultDate, flags, nameOf]);

  const loadBill = useCallback(async (billNo, bType) => {
    if (!billNo) return;
    setBusy(true);
    try {
      const { data } = await axios.get(`${apiRoot}/api/sale-extra`, {
        params: { ...apiParams, bill_no: billNo, b_type: bType || 'N' },
        ...reqOpts,
      });
      applyLoaded(data);
      setStatus(`Sale bill ${billNo} opened.`);
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'Could not open the bill.');
    } finally {
      setBusy(false);
    }
  }, [apiParams, apiRoot, applyLoaded]);

  const startNew = async () => {
    setBusy(true);
    try {
      const { data } = await axios.get(`${apiRoot}/api/sale-extra/next-no`, { params: apiParams, ...reqOpts });
      roundManual.current = false;
      const next = emptyHeader(defaultDate, flags);
      next.bill_no = String(data.bill_no || '');
      next.fgt_name = nameOf(next.fgt_code);
      next.oth_name = nameOf(next.oth_cd1);
      next.cgst_name = nameOf(next.cgst_code);
      next.sgst_name = nameOf(next.sgst_code);
      next.igst_name = nameOf(next.igst_code);
      setHeader(next);
      keyRef.current = 2;
      setLines([emptyLine(1)]);
      setMode('new');
      setStatus('New sale other item.');
      window.setTimeout(() => focusChain.focusKey('hdr-bno'), 40);
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'Could not start a new bill.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const dateMsg = finYearDateErrorMessage(header.bill_date, fyMinYmd, fyMaxYmd);
    if (dateMsg) {
      setStatus(dateMsg);
      window.alert(dateMsg);
      return;
    }
    if (!header.code.trim() || !header.delv_code.trim()) {
      window.alert('Customer and consignee are required.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post(`${apiRoot}/api/sale-extra`, {
        ...apiParams,
        mode,
        user_name: userName,
        bill_date: toOracleDate(header.bill_date),
        bill_no: Number(header.bill_no) || 0,
        b_type: header.b_type || 'N',
        orig_bill_no: Number(header.orig_bill_no) || 0,
        orig_b_type: header.orig_b_type || 'N',
        fy_s_date: fyMinYmd ? toOracleDate(fyMinYmd) : '',
        fy_e_date: fyMaxYmd ? toOracleDate(fyMaxYmd) : '',
        days: num(header.days),
        code: header.code.trim(),
        delv_code: header.delv_code.trim(),
        bk_code: header.bk_code.trim(),
        gr_no: header.gr_no,
        tpt: header.tpt,
        truck_no: header.truck_no,
        remarks: header.remarks,
        freight: num(header.freight),
        fgt_code: header.fgt_code.trim(),
        oth_exp1: totals.roundoff,
        oth_cd1: header.oth_cd1.trim(),
        cgst_code: header.cgst_code.trim(),
        sgst_code: header.sgst_code.trim(),
        igst_code: header.igst_code.trim(),
        mod_reason: header.mod_reason,
        irn_no: header.irn_no,
        ack_no: header.ack_no,
        eway_no: header.eway_no,
        eway_bill_date: header.eway_bill_date,
        eway_valid_date: header.eway_valid_date,
        signed_qr_code: header.signed_qr_code,
        lines: lines.filter((ln) => ln.item_code).map((ln) => ({
          trn_no: ln.trn_no,
          item_code: Number(ln.item_code) || 0,
          s_code: ln.s_code,
          qnty: num(ln.qnty),
          rate: num(ln.rate),
          dis_per: num(ln.dis_per),
          dis_amt: num(ln.dis_amt),
          cgst_per: num(ln.cgst_per),
          sgst_per: num(ln.sgst_per),
          igst_per: num(ln.igst_per),
        })),
      }, reqOpts);
      setStatus(data.message || 'Saved.');
      await loadBill(data.bill_no, data.b_type);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Save failed.';
      setStatus(msg);
      window.alert(msg);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!header.orig_bill_no) return;
    if (!window.confirm(`Delete sale bill ${header.orig_bill_no}?`)) return;
    setBusy(true);
    try {
      await axios.delete(`${apiRoot}/api/sale-extra`, {
        params: { ...apiParams, bill_no: header.orig_bill_no, b_type: header.orig_b_type || 'N' },
        ...reqOpts,
      });
      setHeader(emptyHeader(defaultDate, flags));
      setLines([emptyLine(1)]);
      setMode('view');
      setStatus('Bill deleted.');
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Delete failed.';
      setStatus(msg);
      window.alert(msg);
    } finally {
      setBusy(false);
    }
  };

  const openList = async () => {
    setBusy(true);
    try {
      const { data } = await axios.get(`${apiRoot}/api/sale-extra/list`, { params: apiParams, ...reqOpts });
      setListRows(Array.isArray(data) ? data : []);
      setListOpen(true);
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'Could not load the list.');
    } finally {
      setBusy(false);
    }
  };

  const pickAccount = (code) => {
    const name = nameOf(code);
    if (help === 'party') {
      setHeader((h) => ({ ...h, code, party_name: name }));
      void fillParty(code, 'party');
    }
    if (help === 'cons') setHeader((h) => ({ ...h, delv_code: code, consignee_name: name }));
    if (help === 'broker') {
      if (!String(code || '').trim().toUpperCase().startsWith('B')) return;
      setHeader((h) => ({ ...h, bk_code: code, broker_name: name }));
    }
    if (help === 'sale' && helpLine != null) {
      setLines((rows) => rows.map((ln) => (ln.key === helpLine ? { ...ln, s_code: code, s_name: name } : ln)));
    }
    if (help === 'cgst') setHeader((h) => ({ ...h, cgst_code: code, cgst_name: name }));
    if (help === 'sgst') setHeader((h) => ({ ...h, sgst_code: code, sgst_name: name }));
    if (help === 'igst') setHeader((h) => ({ ...h, igst_code: code, igst_name: name }));
    if (help === 'fgt') setHeader((h) => ({ ...h, fgt_code: code, fgt_name: name }));
    if (help === 'less') setHeader((h) => ({ ...h, oth_cd1: code, oth_name: name }));
    setHelp('');
    afterHelp();
  };

  return (
    <div className="sx-bill">
      <style>{`
        .sx-bill { display:flex; flex-direction:column; gap:8px; padding:8px; max-width:100%; min-width:0; }
        .sx-bill input, .sx-bill select { font-size:13px; min-height:28px; }
        .sx-fields { display:flex; flex-wrap:wrap; gap:8px 12px; align-items:end; }
        .sx-fields label { display:flex; flex-direction:column; gap:2px; font-size:13px; min-width:0; }
        .sx-fields input { width:7.5rem; }
        .sx-fields input[type="date"] { width:11rem; }
        .sx-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
        .sx-party { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
        .sx-code { display:flex; gap:4px; align-items:center; min-width:0; }
        .sx-code input[type="text"], .sx-code input:not([type]) { width:88px; }
        .sx-name { min-width:180px; background:#f6f6f6; }
        .sx-grid-wrap { overflow:auto; border:1px solid #c8c8c8; }
        .sx-grid { border-collapse:collapse; min-width:1180px; width:100%; font-size:12px; }
        .sx-grid th, .sx-grid td { border:1px solid #ddd; padding:2px 4px; }
        .sx-grid th { background:#f3f1e6; position:sticky; top:0; }
        .sx-grid .sx-code { flex-wrap: nowrap; }
        .sx-grid .sx-code input { width: 72px; min-width: 56px; }
        .sx-num { text-align:right; }
        .sx-foot { display:grid; grid-template-columns: 1fr 320px; gap:12px; }
        .sx-tot { display:grid; grid-template-columns: 90px 1fr 90px; gap:4px; align-items:center; }
        .sx-status { min-height:18px; color:#333; font-size:12px; }
        @media (max-width: 760px) {
          .sx-bill { overflow-x: hidden; }
          .sx-fields { display:grid; grid-template-columns: 1fr 1fr; }
          .sx-fields input, .sx-fields input[type="date"] { width: 100%; }
          .sx-party { display:grid; grid-template-columns: 6.4rem minmax(0, 1fr); align-items:center; }
          .sx-party__extra { grid-column: 2; }
          .sx-code { display:grid; grid-template-columns: minmax(0, 1fr) 40px; }
          .sx-code input, .sx-name { width: 100% !important; min-width: 0; }
          .sx-name { grid-column: 1 / -1; }
          .sx-row { display:grid; grid-template-columns: 6.4rem minmax(0, 1fr); align-items:center; }
          .sx-row input { width:100% !important; min-width:0 !important; flex:none; }
          .sx-foot, .sx-tot { grid-template-columns: 1fr; }
          .sx-bill input, .sx-bill select { min-height:40px; font-size:16px; }
          .sx-bill .pb-help-btn { min-width:40px; min-height:40px; }
          .sx-grid-wrap { max-width: 100%; }
        }
        .app--mobile .sx-bill { overflow-x: hidden; }
        .app--mobile .sx-fields { display:grid; grid-template-columns: 1fr 1fr; }
        .app--mobile .sx-fields input, .app--mobile .sx-fields input[type="date"] { width: 100%; }
        .app--mobile .sx-party { display:grid; grid-template-columns: 6.4rem minmax(0, 1fr); align-items:center; }
        .app--mobile .sx-party__extra { grid-column: 2; }
        .app--mobile .sx-code { display:grid; grid-template-columns: minmax(0, 1fr) 40px; }
        .app--mobile .sx-code input, .app--mobile .sx-name { width: 100% !important; min-width: 0; }
        .app--mobile .sx-name { grid-column: 1 / -1; }
        .app--mobile .sx-row { display:grid; grid-template-columns: 6.4rem minmax(0, 1fr); align-items:center; }
        .app--mobile .sx-row input { width:100% !important; min-width:0 !important; flex:none; }
        .app--mobile .sx-foot, .app--mobile .sx-tot { grid-template-columns: 1fr; }
        .app--mobile .sx-bill input, .app--mobile .sx-bill select { min-height:40px; font-size:16px; }
        .app--mobile .sx-bill .pb-help-btn { min-width:40px; min-height:40px; }
        .app--mobile .sx-grid-wrap { max-width: 100%; }
      `}</style>
      <GfasToolbar>
        <GfasToolbarBtn icon="add" label="New" onClick={startNew} disabled={busy || editable} />
        <GfasToolbarBtn icon="edit" label="Edit" onClick={() => header.orig_bill_no && setMode('edit')} disabled={busy || !header.orig_bill_no || editable} />
        <GfasToolbarBtn icon="delete" label="Delete" variant="danger" onClick={remove} disabled={busy || !header.orig_bill_no || editable} />
        <GfasToolbarBtn icon="save" label="Save" variant="primary" onClick={save} disabled={busy || !editable} />
        <GfasToolbarBtn icon="list" label="List" onClick={openList} disabled={busy} />
        <GfasToolbarBtn icon="print" label="Print" onClick={() => setPrintOpen(true)} disabled={busy || mode !== 'view' || !header.orig_bill_no} />
        <GfasToolbarBtn icon="voucher" label="Posting" onClick={() => setPostingOpen(true)} disabled={busy || mode !== 'view' || !header.orig_bill_no} />
        <GfasToolbarBtn icon="checklist" label="Checklist" onClick={() => setChecklistOpen(true)} disabled={busy} />
        <GfasToolbarBtn icon="close" label="Close" onClick={onBack} disabled={busy} />
      </GfasToolbar>
      <div className="sx-status">{status}</div>
      <div className="sx-fields">
        <label>Bill No.
          <input ref={(el) => focusChain.register('hdr-bno', el)} value={header.bill_no} disabled={!editable} inputMode="numeric" onChange={(e) => setHdr('bill_no', e.target.value)} onKeyDown={onKey('hdr-bno')} />
        </label>
        <label>Type
          <input ref={(el) => focusChain.register('hdr-btype', el)} value={header.b_type} disabled={!editable} maxLength={1} onChange={(e) => setHdr('b_type', e.target.value.toUpperCase())} onKeyDown={onKey('hdr-btype')} />
        </label>
        <label>Date
          <input ref={(el) => focusChain.register('hdr-date', el)} type="date" value={header.bill_date} disabled={!editable} onChange={(e) => setHdr('bill_date', e.target.value)} onKeyDown={onKey('hdr-date')} />
        </label>
        <label>Due
          <input ref={(el) => focusChain.register('hdr-due', el)} value={header.days} disabled={!editable} inputMode="numeric" onChange={(e) => setHdr('days', e.target.value)} onKeyDown={onKey('hdr-due')} />
        </label>
        <label>L/C
          <input value={header.l_c} readOnly title="Local or Central, from the customer" />
        </label>
      </div>
      <div className="sx-party">
        <span>Customer</span>
        <div className="sx-code">
          <input ref={(el) => focusChain.register('hdr-party', el)} value={header.code} disabled={!editable} onChange={(e) => setHdr('code', e.target.value.toUpperCase())} onBlur={() => fillParty(header.code, 'party')} onKeyDown={onKey('hdr-party', { help: 'party', after: 'hdr-cons' })} />
          <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-cons'; setHelp('party'); }} />
          <input className="sx-name" value={header.party_name} readOnly />
        </div>
        {header.city || header.gst_no ? <span className="sx-party__extra">{[header.city, header.gst_no].filter(Boolean).join(' · ')}</span> : null}
      </div>
      <div className="sx-party">
        <span>Consignee</span>
        <div className="sx-code">
          <input ref={(el) => focusChain.register('hdr-cons', el)} value={header.delv_code} disabled={!editable} onChange={(e) => setHdr('delv_code', e.target.value.toUpperCase())} onBlur={() => fillParty(header.delv_code, 'cons')} onKeyDown={onKey('hdr-cons', { help: 'cons', after: 'hdr-due' })} />
          <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-due'; setHelp('cons'); }} />
          <input className="sx-name" value={header.consignee_name} readOnly />
        </div>
      </div>
      <div className="sx-party">
        <span>Broker</span>
        <div className="sx-code">
          <input ref={(el) => focusChain.register('hdr-broker', el)} value={header.bk_code} disabled={!editable} onChange={(e) => setHdr('bk_code', e.target.value.toUpperCase())} onBlur={(e) => {
            const c = String(e.target.value || '').trim().toUpperCase();
            if (c && !c.startsWith('B')) {
              setStatus('Broker code must start with B.');
              setHeader((h) => ({ ...h, bk_code: '', broker_name: '' }));
              return;
            }
            setHeader((h) => ({ ...h, bk_code: c, broker_name: nameOf(c) }));
          }} onKeyDown={onKey('hdr-broker', { help: 'broker', after: lines[0] ? `ln-${lines[0].key}-item` : 'hdr-gr' })} />
          <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = lines[0] ? `ln-${lines[0].key}-item` : 'hdr-gr'; setHelp('broker'); }} />
          <input className="sx-name" value={header.broker_name} readOnly />
        </div>
      </div>
      <div className="sx-grid-wrap">
        <table className="sx-grid">
          <thead>
            <tr>
              {['S.No.', 'Item', 'Item Name', 'S.Code', 'S.Name', 'Qty.', 'Rate', 'Amount', 'Dis.%', 'Dis.Amt', 'Cgst%', 'Cgst Amt.', 'Sgst%', 'Sgst Amt.', 'Igst%', 'Igst Amt.'].map((c) => <th key={c}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {lines.map((ln, idx) => {
              const last = idx === lines.length - 1;
              return (
                <tr key={ln.key}>
                  <td>{ln.trn_no}</td>
                  <td>
                    <div className="sx-code">
                      <input ref={(el) => focusChain.register(`ln-${ln.key}-item`, el)} value={ln.item_code} disabled={!editable} onChange={(e) => patchLine(ln.key, 'item_code', e.target.value)} onBlur={() => {
                        const item = items.find((it) => String(it.item_code) === String(ln.item_code).trim());
                        if (item) applyItem(ln.key, item);
                      }} onKeyDown={onKey(`ln-${ln.key}-item`, { help: 'item', lineKey: ln.key, after: `ln-${ln.key}-scode` })} />
                      <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = `ln-${ln.key}-scode`; setItemLine(ln.key); }} />
                    </div>
                  </td>
                  <td><input value={ln.item_name} readOnly /></td>
                  <td>
                    <div className="sx-code">
                      <input ref={(el) => focusChain.register(`ln-${ln.key}-scode`, el)} value={ln.s_code} disabled={!editable} onChange={(e) => patchLine(ln.key, 's_code', e.target.value.toUpperCase())} onBlur={(e) => {
                        const code = String(e.target.value || '').trim().toUpperCase();
                        setLines((rows) => rows.map((r) => (r.key === ln.key ? { ...r, s_code: code, s_name: nameOf(code) } : r)));
                      }} onKeyDown={onKey(`ln-${ln.key}-scode`, { help: 'sale', lineKey: ln.key, after: `ln-${ln.key}-qty` })} />
                      <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = `ln-${ln.key}-qty`; setHelpLine(ln.key); setHelp('sale'); }} />
                    </div>
                  </td>
                  <td><input value={ln.s_name} readOnly /></td>
                  <td><input className="sx-num" ref={(el) => focusChain.register(`ln-${ln.key}-qty`, el)} value={ln.qnty} disabled={!editable} inputMode="decimal" onChange={(e) => patchLine(ln.key, 'qnty', e.target.value)} onKeyDown={onKey(`ln-${ln.key}-qty`)} /></td>
                  <td><input className="sx-num" ref={(el) => focusChain.register(`ln-${ln.key}-rate`, el)} value={ln.rate} disabled={!editable} inputMode="decimal" onChange={(e) => patchLine(ln.key, 'rate', e.target.value)} onKeyDown={onKey(`ln-${ln.key}-rate`)} /></td>
                  <td><input className="sx-num" value={ln.amount} readOnly /></td>
                  <td><input className="sx-num" ref={(el) => focusChain.register(`ln-${ln.key}-dis`, el)} value={ln.dis_per} disabled={!editable} inputMode="decimal" onChange={(e) => patchLine(ln.key, 'dis_per', e.target.value)} onKeyDown={onKey(`ln-${ln.key}-dis`)} /></td>
                  <td><input className="sx-num" value={ln.dis_amt} readOnly /></td>
                  <td><input className="sx-num" ref={(el) => focusChain.register(`ln-${ln.key}-cgst`, el)} value={ln.cgst_per} disabled={!editable} inputMode="decimal" onChange={(e) => {
                    const value = e.target.value;
                    roundManual.current = false;
                    setLines((rows) => rows.map((r) => (r.key === ln.key ? calcLine({ ...r, cgst_per: value, sgst_per: value }) : r)));
                  }} onKeyDown={onKey(`ln-${ln.key}-cgst`)} /></td>
                  <td><input className="sx-num" value={ln.cgst_amt} readOnly /></td>
                  <td><input className="sx-num" ref={(el) => focusChain.register(`ln-${ln.key}-sgst`, el)} value={ln.sgst_per} disabled={!editable} inputMode="decimal" onChange={(e) => patchLine(ln.key, 'sgst_per', e.target.value)} onKeyDown={onKey(`ln-${ln.key}-sgst`)} /></td>
                  <td><input className="sx-num" value={ln.sgst_amt} readOnly /></td>
                  <td><input className="sx-num" ref={(el) => focusChain.register(`ln-${ln.key}-igst`, el)} value={ln.igst_per} disabled={!editable} inputMode="decimal" onChange={(e) => patchLine(ln.key, 'igst_per', e.target.value)} onKeyDown={onKey(`ln-${ln.key}-igst`, { append: last, lineKey: ln.key })} /></td>
                  <td><input className="sx-num" value={ln.igst_amt} readOnly /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="sx-foot">
        <div>
          <div className="sx-row">
            <span>G.R.No.</span>
            <input ref={(el) => focusChain.register('hdr-gr', el)} value={header.gr_no} disabled={!editable} onChange={(e) => setHdr('gr_no', e.target.value)} onKeyDown={onKey('hdr-gr')} />
            <span>Tpt</span>
            <input ref={(el) => focusChain.register('hdr-tpt', el)} value={header.tpt} disabled={!editable} onChange={(e) => setHdr('tpt', e.target.value)} onKeyDown={onKey('hdr-tpt')} />
            <span>Truck</span>
            <input ref={(el) => focusChain.register('hdr-truck', el)} value={header.truck_no} disabled={!editable} onChange={(e) => setHdr('truck_no', e.target.value)} onKeyDown={onKey('hdr-truck')} />
          </div>
          <div className="sx-row">
            <span>Remarks</span>
            <input ref={(el) => focusChain.register('hdr-rem', el)} value={header.remarks} disabled={!editable} style={{ flex: 1, minWidth: 200 }} onChange={(e) => setHdr('remarks', e.target.value)} onKeyDown={onKey('hdr-rem')} />
          </div>
          <div className="sx-row">
            <span>Mod. Reason</span>
            <input ref={(el) => focusChain.register('hdr-reason', el)} value={header.mod_reason} disabled={!editable} style={{ flex: 1, minWidth: 200 }} onChange={(e) => setHdr('mod_reason', e.target.value)} onKeyDown={onKey('hdr-reason')} />
          </div>
          <div className="sx-row">
            <span>IRN No.</span>
            <input ref={(el) => focusChain.register('hdr-irn', el)} value={header.irn_no} disabled={!editable} style={{ flex: 1 }} onChange={(e) => setHdr('irn_no', e.target.value)} onKeyDown={onKey('hdr-irn')} />
          </div>
          <div className="sx-row">
            <span>ACK.No.</span>
            <input ref={(el) => focusChain.register('hdr-ack', el)} value={header.ack_no} disabled={!editable} onChange={(e) => setHdr('ack_no', e.target.value)} onKeyDown={onKey('hdr-ack')} />
            <span>Eway Bill No.</span>
            <input ref={(el) => focusChain.register('hdr-eway', el)} value={header.eway_no} disabled={!editable} onChange={(e) => setHdr('eway_no', e.target.value)} onKeyDown={onKey('hdr-eway')} />
          </div>
          <div className="sx-row">
            <span>Eway Date</span>
            <input ref={(el) => focusChain.register('hdr-ewaydt', el)} value={header.eway_bill_date} disabled={!editable} onChange={(e) => setHdr('eway_bill_date', e.target.value)} onKeyDown={onKey('hdr-ewaydt')} />
            <span>Eway Valid</span>
            <input ref={(el) => focusChain.register('hdr-ewayvalid', el)} value={header.eway_valid_date} disabled={!editable} onChange={(e) => setHdr('eway_valid_date', e.target.value)} onKeyDown={onKey('hdr-ewayvalid')} />
          </div>
        </div>
        <div className="sx-tot">
          <span>Total</span><span /><input className="sx-num" readOnly value={money(totals.taxable)} />
          <span>CGST</span>
          <div className="sx-code">
            <input ref={(el) => focusChain.register('hdr-cgst', el)} value={header.cgst_code} disabled={!editable} onChange={(e) => setHdr('cgst_code', e.target.value.toUpperCase())} onBlur={() => setHdr('cgst_name', nameOf(header.cgst_code))} onKeyDown={onKey('hdr-cgst', { help: 'cgst', after: 'hdr-sgst' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-sgst'; setHelp('cgst'); }} />
          </div>
          <input className="sx-num" readOnly value={money(totals.cgst)} />
          <span>SGST</span>
          <div className="sx-code">
            <input ref={(el) => focusChain.register('hdr-sgst', el)} value={header.sgst_code} disabled={!editable} onChange={(e) => setHdr('sgst_code', e.target.value.toUpperCase())} onBlur={() => setHdr('sgst_name', nameOf(header.sgst_code))} onKeyDown={onKey('hdr-sgst', { help: 'sgst', after: 'hdr-igst' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-igst'; setHelp('sgst'); }} />
          </div>
          <input className="sx-num" readOnly value={money(totals.sgst)} />
          <span>IGST</span>
          <div className="sx-code">
            <input ref={(el) => focusChain.register('hdr-igst', el)} value={header.igst_code} disabled={!editable} onChange={(e) => setHdr('igst_code', e.target.value.toUpperCase())} onBlur={() => setHdr('igst_name', nameOf(header.igst_code))} onKeyDown={onKey('hdr-igst', { help: 'igst', after: 'hdr-fgt' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-fgt'; setHelp('igst'); }} />
          </div>
          <input className="sx-num" readOnly value={money(totals.igst)} />
          <span>Freight</span>
          <div className="sx-code">
            <input ref={(el) => focusChain.register('hdr-fgt', el)} value={header.fgt_code} disabled={!editable} onChange={(e) => setHdr('fgt_code', e.target.value.toUpperCase())} onBlur={() => setHdr('fgt_name', nameOf(header.fgt_code))} onKeyDown={onKey('hdr-fgt', { help: 'fgt', after: 'hdr-fgtamt' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-fgtamt'; setHelp('fgt'); }} />
          </div>
          <input className="sx-num" ref={(el) => focusChain.register('hdr-fgtamt', el)} value={header.freight} disabled={!editable} inputMode="decimal" onChange={(e) => { roundManual.current = false; setHdr('freight', e.target.value); }} onKeyDown={onKey('hdr-fgtamt')} />
          <span>Round Off</span>
          <div className="sx-code">
            <input ref={(el) => focusChain.register('hdr-less', el)} value={header.oth_cd1} disabled={!editable} onChange={(e) => setHdr('oth_cd1', e.target.value.toUpperCase())} onBlur={() => setHdr('oth_name', nameOf(header.oth_cd1))} onKeyDown={onKey('hdr-less', { help: 'less', after: 'hdr-lessamt' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-lessamt'; setHelp('less'); }} />
          </div>
          <input className="sx-num" ref={(el) => focusChain.register('hdr-lessamt', el)} value={header.oth_exp1} disabled={!editable} inputMode="decimal" onChange={(e) => { roundManual.current = true; setHdr('oth_exp1', e.target.value); }} onKeyDown={onKey('hdr-lessamt')} />
          <span>Net Amount</span><span />
          <input className="sx-num" readOnly value={money(totals.net)} />
        </div>
      </div>

      <VoucherAccountHelpModal
        open={!!help}
        title={help === 'broker' ? 'Broker (code starts with B)' : help === 'sale' ? 'Sale account (F1)' : 'Account help (F1)'}
        accounts={help === 'broker' ? accounts.filter((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase().startsWith('B')) : accounts}
        onSelect={pickAccount}
        onClose={() => { setHelp(''); setHelpLine(null); afterHelp(); }}
      />
      <VoucherItemHelpModal
        open={itemLine != null}
        items={items}
        onSelect={(item) => {
          applyItem(itemLine, item);
          setItemLine(null);
          afterHelp();
        }}
        onClose={() => { setItemLine(null); afterHelp(); }}
      />
      <SaleExtraChecklistModal
        open={checklistOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        fyMinYmd={fyMinYmd}
        fyMaxYmd={fyMaxYmd}
        companyName={formData?.comp_name ?? formData?.COMP_NAME ?? ''}
        accounts={accounts}
        items={items}
        onSelect={(row) => {
          setChecklistOpen(false);
          void loadBill(row.bill_no, row.b_type);
        }}
        onClose={() => setChecklistOpen(false)}
      />
      <SaleExtraPrintModal
        open={printOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        billNo={header.orig_bill_no || header.bill_no}
        bType={header.orig_b_type || header.b_type}
        onClose={() => setPrintOpen(false)}
      />
      <SaleExtraPostingModal
        open={postingOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        billDate={header.bill_date}
        billNo={header.orig_bill_no || header.bill_no}
        bType={header.orig_b_type || header.b_type}
        onClose={() => setPostingOpen(false)}
      />
      {listOpen ? (
        <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Sale other item list">
          <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={() => setListOpen(false)} />
          <div className="voucher-help-modal__panel voucher-help-modal__panel--account">
            <div className="voucher-help-modal__head">
              <h3 className="voucher-help-modal__title">Sale Other Item</h3>
              <button type="button" className="voucher-help-modal__close" onClick={() => setListOpen(false)}>×</button>
            </div>
            <p className="voucher-help-modal__hint">Click a bill to open it.</p>
            <div className="voucher-help-modal__table-wrap">
              <table className="voucher-help-modal__table voucher-help-modal__table--account">
                <thead>
                  <tr><th>Date</th><th>Bill No.</th><th>Type</th><th>Party</th><th>Net</th></tr>
                </thead>
                <tbody>
                  {listRows.map((r) => (
                    <tr key={`${r.bill_no}-${r.b_type}`} onClick={() => { setListOpen(false); void loadBill(r.bill_no, r.b_type); }} style={{ cursor: 'pointer' }}>
                      <td>{r.bill_date}</td>
                      <td>{r.bill_no}</td>
                      <td>{r.b_type}</td>
                      <td>{r.party_name}</td>
                      <td className="voucher-help-modal__num">{money(r.bill_amt)}</td>
                    </tr>
                  ))}
                  {!listRows.length ? <tr><td colSpan={5}>No sale other bills.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
