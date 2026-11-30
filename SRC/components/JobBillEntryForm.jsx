import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import VoucherAccountHelpModal from './VoucherAccountHelpModal';
import VoucherItemHelpModal from './VoucherItemHelpModal';
import JobBillPostingModal from './JobBillPostingModal';
import JobBillPrintModal from './JobBillPrintModal';
import JobBillChecklistModal from './JobBillChecklistModal';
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

function HelpBtn({ onClick, disabled }) {
  return (
    <button type="button" className="pb-help-btn" onClick={onClick} disabled={disabled} title="Account code (F1)" tabIndex={-1}>
      ⌕
    </button>
  );
}

function weightFor(status, qnty) {
  const q = num(qnty);
  if (status === 'K') return (Math.round(q * 50 * 1000) / 1000).toFixed(3);
  if (status === 'H') return (Math.round(q * 30 * 1000) / 1000).toFixed(3);
  return (Math.round(q * 100 * 1000) / 1000).toFixed(3);
}

function emptyLine(key) {
  return {
    key,
    trn_no: key,
    item_code: '',
    item_name: '',
    qnty: '',
    status: 'B',
    weight: '',
    rate: '',
    amount: '',
    job_rate: '',
    job_amt: '',
  };
}

function emptyHeader(date) {
  return {
    r_date: date || '',
    r_no: '',
    b_type: 'N',
    code: '',
    party_name: '',
    cr_code: '',
    cr_name: '',
    form_no: '',
    po_no: '',
    driver: '',
    destn: '',
    veh_no: '',
    rem1: '',
    rem2: '',
    rem3: '',
    oth_cd_1: '',
    oth_name_1: '',
    oth_exp_1: '',
    oth_cd_2: '',
    oth_name_2: '',
    oth_exp_2: '',
    mod_reason: '',
    orig_r_no: '',
    orig_b_type: '',
  };
}

function applyLineCalc(line, field, value) {
  const next = { ...line, [field]: value };
  if (field === 'status') {
    const st = String(value || 'B').toUpperCase().slice(0, 1);
    next.status = st === 'K' || st === 'H' || st === 'B' ? st : 'B';
  }
  if (field === 'status' || field === 'qnty') next.weight = weightFor(next.status || 'B', next.qnty);
  if (field === 'weight' || field === 'rate' || field === 'qnty' || field === 'status') {
    next.amount = money(num(next.weight) * num(next.rate));
  }
  if (field === 'weight' || field === 'job_rate' || field === 'qnty' || field === 'status') {
    next.job_amt = money((num(next.weight) * num(next.job_rate)) / 100);
  }
  return next;
}

export default function JobBillEntryForm({ apiBase, formData, userName, onBack }) {
  const compCode = formData?.comp_code ?? formData?.COMP_CODE ?? '';
  const compUid = formData?.comp_uid ?? formData?.COMP_UID ?? '';
  const compYear = formData?.comp_year ?? formData?.COMP_YEAR ?? '';
  const { fyMinYmd, fyMaxYmd } = resolveSaleEntryFinYear(formData, null);
  const defaultDate = defaultDocDateInFinYear(fyMinYmd, fyMaxYmd);
  const apiParams = useMemo(
    () => ({ comp_code: compCode, comp_uid: compUid, comp_year: compYear }),
    [compCode, compUid, compYear]
  );

  const [header, setHeader] = useState(() => emptyHeader(defaultDate));
  const [lines, setLines] = useState(() => [emptyLine(1)]);
  const [mode, setMode] = useState('view');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [items, setItems] = useState([]);
  const [help, setHelp] = useState('');
  const [itemLine, setItemLine] = useState(null);
  const [listOpen, setListOpen] = useState(false);
  const [listRows, setListRows] = useState([]);
  const [printOpen, setPrintOpen] = useState(false);
  const [postingOpen, setPostingOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const focusChain = useMemo(() => createEnterFocusChain(), []);
  const helpReturnRef = useRef('');

  const editable = mode === 'new' || mode === 'edit';

  useEffect(() => {
    const keys = ['hdr-rno', 'hdr-btype', 'hdr-date', 'hdr-party', 'hdr-cr'];
    lines.forEach((ln) => {
      keys.push(
        `ln-${ln.key}-item`,
        `ln-${ln.key}-qnty`,
        `ln-${ln.key}-status`,
        `ln-${ln.key}-weight`,
        `ln-${ln.key}-rate`,
        `ln-${ln.key}-job`
      );
    });
    keys.push(
      'hdr-form', 'hdr-po', 'hdr-driver', 'hdr-veh', 'hdr-destn', 'hdr-rem', 'hdr-reason',
      'hdr-oth1', 'hdr-oth1amt', 'hdr-oth2', 'hdr-oth2amt'
    );
    focusChain.setOrder(keys);
  }, [focusChain, lines]);

  useEffect(() => {
    if (!compCode) return;
    let cancel = false;
    (async () => {
      try {
        const [acc, it] = await Promise.all([
          axios.get(`${apiBase}/api/accounts`, { params: apiParams, ...reqOpts }),
          axios.get(`${apiBase}/api/purchaselist-items`, { params: apiParams, ...reqOpts }),
        ]);
        if (cancel) return;
        setAccounts(Array.isArray(acc.data) ? acc.data : []);
        setItems(Array.isArray(it.data) ? it.data : []);
      } catch (err) {
        if (!cancel) setStatus(err.response?.data?.error || err.message || 'Could not load help lists.');
      }
    })();
    return () => {
      cancel = true;
    };
  }, [apiBase, apiParams, compCode]);

  const nameOf = useCallback(
    (code) => {
      const c = String(code || '').trim().toUpperCase();
      const hit = accounts.find((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase() === c);
      return String(hit?.NAME ?? hit?.name ?? '').trim();
    },
    [accounts]
  );

  useEffect(() => {
    if (!accounts.length) return;
    setHeader((h) => ({
      ...h,
      party_name: nameOf(h.code) || h.party_name,
      cr_name: nameOf(h.cr_code) || h.cr_name,
      oth_name_1: nameOf(h.oth_cd_1),
      oth_name_2: nameOf(h.oth_cd_2),
    }));
  }, [accounts, nameOf]);

  const totals = useMemo(() => {
    const qnty = lines.reduce((s, ln) => s + num(ln.qnty), 0);
    const weight = lines.reduce((s, ln) => s + num(ln.weight), 0);
    const amount = lines.reduce((s, ln) => s + num(ln.amount), 0);
    const job = lines.reduce((s, ln) => s + num(ln.job_amt), 0);
    const net = job + num(header.oth_exp_1) + num(header.oth_exp_2);
    return { qnty, weight, amount, job, net };
  }, [header.oth_exp_1, header.oth_exp_2, lines]);

  const applyLoaded = useCallback((data) => {
    const h = data?.header || {};
    setHeader({
      ...emptyHeader(defaultDate),
      r_date: toInputDateString(h.r_date) || defaultDate,
      r_no: h.r_no ? String(h.r_no) : '',
      b_type: h.b_type || 'N',
      code: h.code || '',
      party_name: h.party_name || '',
      cr_code: h.cr_code || '',
      cr_name: h.cr_name || '',
      form_no: h.form_no || '',
      po_no: h.po_no || '',
      driver: h.driver || '',
      destn: h.destn || '',
      veh_no: h.veh_no || '',
      rem1: h.rem1 || '',
      rem2: h.rem2 || '',
      rem3: h.rem3 || '',
      oth_cd_1: h.oth_cd_1 || '',
      oth_name_1: '',
      oth_exp_1: h.oth_exp_1 ? String(h.oth_exp_1) : '',
      oth_cd_2: h.oth_cd_2 || '',
      oth_name_2: '',
      oth_exp_2: h.oth_exp_2 ? String(h.oth_exp_2) : '',
      mod_reason: h.mod_reason || '',
      orig_r_no: h.r_no ? String(h.r_no) : '',
      orig_b_type: h.b_type || 'N',
    });
    const loaded = (data?.lines || []).map((ln, idx) => ({
      key: idx + 1,
      trn_no: ln.trn_no || idx + 1,
      item_code: ln.item_code ? String(ln.item_code) : '',
      item_name: ln.item_name || '',
      qnty: ln.qnty != null ? String(ln.qnty) : '',
      status: ln.status || 'B',
      weight: ln.weight != null ? String(ln.weight) : '',
      rate: ln.rate != null ? String(ln.rate) : '',
      amount: ln.amount != null ? String(ln.amount) : '',
      job_rate: ln.job_rate != null ? String(ln.job_rate) : '',
      job_amt: ln.job_amt != null ? String(ln.job_amt) : '',
    }));
    setLines(loaded.length ? loaded : [emptyLine(1)]);
    setMode('view');
  }, [defaultDate]);

  const loadBill = useCallback(async (rNo, bType) => {
    if (!rNo) return;
    setBusy(true);
    try {
      const { data } = await axios.get(`${apiBase}/api/job-bill`, {
        params: { ...apiParams, r_no: rNo, b_type: bType || 'N' },
        ...reqOpts,
      });
      applyLoaded(data);
      setStatus(`Job work bill ${rNo} loaded.`);
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'Load failed.');
    } finally {
      setBusy(false);
    }
  }, [apiBase, apiParams, applyLoaded]);

  const startNew = async () => {
    setBusy(true);
    try {
      const { data } = await axios.get(`${apiBase}/api/job-bill/next-no`, { params: apiParams, ...reqOpts });
      setHeader({
        ...emptyHeader(defaultDate),
        r_no: String(data.r_no || 1),
        r_date: defaultDate,
      });
      setLines([emptyLine(1), emptyLine(2)]);
      setMode('new');
      setStatus('New job work bill.');
      window.setTimeout(() => focusChain.focusKey('hdr-rno'), 60);
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'Could not start a new bill.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const fyErr = finYearDateErrorMessage(header.r_date, fyMinYmd, fyMaxYmd, 'Date');
    if (fyErr) {
      setStatus(fyErr);
      window.alert(fyErr);
      return;
    }
    const payloadLines = lines.filter((ln) => String(ln.item_code || '').trim());
    if (!header.code.trim() || !header.cr_code.trim() || !payloadLines.length) {
      const msg = 'Dr.Code, Cr.Code and at least one item are required.';
      setStatus(msg);
      window.alert(msg);
      return;
    }
    if (num(header.oth_exp_1) && !header.oth_cd_1.trim()) {
      setStatus('Enter Others Dr. code.');
      window.alert('Enter Others Dr. code.');
      setHelp('oth1');
      return;
    }
    if (num(header.oth_exp_2) && !header.oth_cd_2.trim()) {
      setStatus('Enter Others Cr. code.');
      window.alert('Enter Others Cr. code.');
      setHelp('oth2');
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post(
        `${apiBase}/api/job-bill`,
        {
          ...apiParams,
          mode,
          user_name: userName,
          r_date: toOracleDate(header.r_date),
          r_no: Number(header.r_no) || 0,
          b_type: header.b_type || 'N',
          orig_r_no: Number(header.orig_r_no) || 0,
          orig_b_type: header.orig_b_type || '',
          fy_s_date: fyMinYmd ? toOracleDate(fyMinYmd) : '',
          fy_e_date: fyMaxYmd ? toOracleDate(fyMaxYmd) : '',
          code: header.code.trim(),
          cr_code: header.cr_code.trim(),
          form_no: header.form_no,
          po_no: header.po_no,
          driver: header.driver,
          destn: header.destn,
          veh_no: header.veh_no,
          rem1: header.rem1,
          rem2: header.rem2,
          rem3: header.rem3,
          oth_cd_1: header.oth_cd_1,
          oth_exp_1: num(header.oth_exp_1),
          oth_cd_2: header.oth_cd_2,
          oth_exp_2: num(header.oth_exp_2),
          mod_reason: header.mod_reason,
          lines: payloadLines.map((ln, idx) => ({
            trn_no: idx + 1,
            item_code: Number(ln.item_code) || 0,
            qnty: num(ln.qnty),
            status: ln.status || 'B',
            weight: num(ln.weight),
            rate: num(ln.rate),
            amount: num(ln.amount),
            job_rate: num(ln.job_rate),
            job_amt: num(ln.job_amt),
          })),
        },
        reqOpts
      );
      if (data?.header) applyLoaded(data);
      setStatus(data.message || 'Saved.');
      window.alert(data.message || 'Saved.');
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Save failed.';
      setStatus(msg);
      window.alert(msg);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!header.r_no) return;
    if (!window.confirm(`Delete job work bill ${header.r_no}?`)) return;
    setBusy(true);
    try {
      const { data } = await axios.delete(`${apiBase}/api/job-bill`, {
        params: { ...apiParams, r_no: header.r_no, b_type: header.b_type || 'N' },
        ...reqOpts,
      });
      setHeader(emptyHeader(defaultDate));
      setLines([emptyLine(1)]);
      setMode('view');
      setStatus(data.message || 'Deleted.');
      window.alert(data.message || 'Deleted.');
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
      const { data } = await axios.get(`${apiBase}/api/job-bill/list`, { params: apiParams, ...reqOpts });
      setListRows(Array.isArray(data) ? data : []);
      setListOpen(true);
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || 'List failed.');
    } finally {
      setBusy(false);
    }
  };

  const setHdr = (field, value) => setHeader((h) => ({ ...h, [field]: value }));

  const bindItemName = (lineKey) => {
    setLines((rows) => rows.map((r) => {
      if (r.key !== lineKey) return r;
      const hit = items.find((it) => String(it.ITEM_CODE ?? it.item_code) === String(r.item_code));
      return { ...r, item_name: String(hit?.ITEM_NAME ?? hit?.item_name ?? '') };
    }));
  };

  const onKey = (key, opts = {}) => (e) => {
    if (e.key === 'F1') {
      e.preventDefault();
      if (opts.help) {
        helpReturnRef.current = opts.afterHelp || key;
        setHelp(opts.help);
      } else if (opts.itemKey != null) {
        helpReturnRef.current = `ln-${opts.itemKey}-qnty`;
        setItemLine(opts.itemKey);
      }
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (opts.itemKey != null) bindItemName(opts.itemKey);
    if (opts.appendAfter != null) {
      const idx = lines.findIndex((l) => l.key === opts.appendAfter);
      const line = lines[idx];
      if (idx === lines.length - 1 && String(line?.item_code || '').trim()) {
        const nextKey = lines.reduce((m, l) => Math.max(m, l.key), 0) + 1;
        setLines((rows) => [...rows, emptyLine(nextKey)]);
        window.setTimeout(() => focusChain.focusKey(`ln-${nextKey}-item`), 50);
        return;
      }
    }
    window.setTimeout(() => focusChain.focusNext(key), 0);
  };

  const afterHelp = () => {
    const key = helpReturnRef.current;
    helpReturnRef.current = '';
    if (key) window.setTimeout(() => focusChain.focusKey(key), 40);
  };

  return (
    <div className="purchase-bill-form voucher-entry-form job-bill-form">
      <style>{`
        .job-bill-form { background: #ece9d8; }
        .job-bill-row { display: grid; grid-template-columns: 72px 88px 28px 52px minmax(160px, 1fr); gap: 6px; align-items: center; margin-bottom: 4px; }
        .job-bill-sheet { padding: 8px 12px 4px; font-size: 13px; }
        .job-bill-sheet input, .job-bill-foot input { box-sizing: border-box; height: 22px; }
        .job-bill-name { grid-column: 4 / span 2; }
        .job-bill-code { display: flex; gap: 4px; align-items: center; }
        .job-bill-code input:first-child { width: 88px; }
        .job-bill-date { width: 150px; }
        .job-bill-foot { display: grid; grid-template-columns: minmax(280px, 1fr) minmax(360px, 1.1fr); gap: 12px; padding: 8px 12px 12px; }
        .job-bill-meta, .job-bill-totals { display: grid; grid-template-columns: 88px 1fr; gap: 4px 8px; align-items: center; }
        .job-bill-totals { grid-template-columns: 88px 1fr 88px; }
        .job-bill-totals .job-bill-amt { width: 88px; text-align: right; }
        .job-bill-total-row { display: flex; gap: 6px; justify-content: flex-end; }
        .job-bill-total-row input { width: 72px; text-align: right; }
        .job-bill-form table input { min-width: 52px; width: 100%; box-sizing: border-box; }
        .job-bill-form table td:nth-child(3) { min-width: 140px; }
        .job-bill-date-wrap { display: contents; }
        .job-bill-lines { overflow-x: auto; padding: 0 12px; -webkit-overflow-scrolling: touch; }
        @media (max-width: 760px) {
          .job-bill-form { max-width: 100%; overflow-x: hidden; }
          .job-bill-row { grid-template-columns: 6.4rem minmax(0, 1fr) 2.6rem; }
          .job-bill-name { grid-column: 1 / -1; width: 100%; }
          .job-bill-date-wrap { display: grid; grid-column: 1 / -1; grid-template-columns: 6.4rem minmax(0, 1fr); align-items: center; gap: 8px; }
          .job-bill-date { width: 100%; }
          .job-bill-sheet input, .job-bill-foot input, .job-bill-form table input { min-height: 40px; height: auto; font-size: 16px; }
          .job-bill-form .pb-help-btn { min-width: 40px; min-height: 40px; }
          .job-bill-foot { grid-template-columns: 1fr; padding: 8px; }
          .job-bill-meta { grid-template-columns: 6.4rem minmax(0, 1fr); }
          .job-bill-totals { grid-template-columns: 6.4rem minmax(0, 1fr) 6.2rem; }
          .job-bill-totals .job-bill-amt { width: 100%; }
          .job-bill-totals > span:empty { display: none; }
          .job-bill-total-row { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; }
          .job-bill-total-row input { width: 100%; min-width: 0; }
          .job-bill-code { display: flex; flex-wrap: wrap; min-width: 0; width: 100%; }
          .job-bill-code input:first-child { width: auto; flex: 1; min-width: 0; }
          .job-bill-code input[readOnly] { flex: 1 1 100%; width: 100% !important; min-width: 0; }
          .job-bill-lines { max-width: 100%; padding: 0 8px; }
        }
        .app--mobile .job-bill-form { max-width: 100%; overflow-x: hidden; }
        .app--mobile .job-bill-row { grid-template-columns: 6.4rem minmax(0, 1fr) 2.6rem; }
        .app--mobile .job-bill-name { grid-column: 1 / -1; width: 100%; }
        .app--mobile .job-bill-date-wrap { display: grid; grid-column: 1 / -1; grid-template-columns: 6.4rem minmax(0, 1fr); align-items: center; gap: 8px; }
        .app--mobile .job-bill-date { width: 100%; }
        .app--mobile .job-bill-sheet input,
        .app--mobile .job-bill-foot input,
        .app--mobile .job-bill-form table input { min-height: 40px; height: auto; font-size: 16px; }
        .app--mobile .job-bill-form .pb-help-btn { min-width: 40px; min-height: 40px; }
        .app--mobile .job-bill-foot { grid-template-columns: 1fr; padding: 8px; }
        .app--mobile .job-bill-meta { grid-template-columns: 6.4rem minmax(0, 1fr); }
        .app--mobile .job-bill-totals { grid-template-columns: 6.4rem minmax(0, 1fr) 6.2rem; }
        .app--mobile .job-bill-totals .job-bill-amt { width: 100%; }
        .app--mobile .job-bill-totals > span:empty { display: none; }
        .app--mobile .job-bill-total-row { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; }
        .app--mobile .job-bill-total-row input { width: 100%; min-width: 0; }
        .app--mobile .job-bill-code { display: flex; flex-wrap: wrap; min-width: 0; width: 100%; }
        .app--mobile .job-bill-code input:first-child { width: auto; flex: 1; min-width: 0; }
        .app--mobile .job-bill-code input[readOnly] { flex: 1 1 100%; width: 100% !important; min-width: 0; }
        .app--mobile .job-bill-lines { max-width: 100%; padding: 0 8px; }
      `}</style>
      <GfasToolbar>
        <GfasToolbarBtn icon="add" label="New" onClick={startNew} disabled={busy || editable} />
        <GfasToolbarBtn icon="edit" label="Edit" onClick={() => header.r_no && setMode('edit')} disabled={busy || !header.r_no || editable} />
        <GfasToolbarBtn icon="delete" label="Delete" variant="danger" onClick={remove} disabled={busy || !header.r_no || editable} />
        <GfasToolbarBtn icon="save" label="Save" variant="primary" onClick={save} disabled={busy || !editable} />
        <GfasToolbarBtn icon="list" label="List" onClick={openList} disabled={busy} />
        <GfasToolbarBtn icon="print" label="Print" onClick={() => setPrintOpen(true)} disabled={busy || mode !== 'view' || !header.orig_r_no} />
        <GfasToolbarBtn icon="voucher" label="Posting" onClick={() => setPostingOpen(true)} disabled={busy || mode !== 'view' || !header.orig_r_no} />
        <GfasToolbarBtn icon="checklist" label="Checklist" onClick={() => setChecklistOpen(true)} disabled={busy} />
        <GfasToolbarBtn icon="close" label="Close" onClick={onBack} disabled={busy} />
      </GfasToolbar>
      <p className="purchase-bill-form__status">{status}</p>

      <div className="job-bill-sheet">
        <div className="job-bill-row">
          <span>Sr.No.</span>
          <input ref={(el) => focusChain.register('hdr-rno', el)} value={header.r_no} disabled={!editable} onChange={(e) => setHdr('r_no', e.target.value.replace(/\D/g, ''))} onKeyDown={onKey('hdr-rno')} />
          <input ref={(el) => focusChain.register('hdr-btype', el)} value={header.b_type} maxLength={1} disabled={!editable} onChange={(e) => setHdr('b_type', e.target.value.toUpperCase().slice(0, 1) || 'N')} title="Bill type" onKeyDown={onKey('hdr-btype')} />
          <div className="job-bill-date-wrap">
            <span>Date</span>
            <input ref={(el) => focusChain.register('hdr-date', el)} className="job-bill-date" type="date" value={header.r_date} disabled={!editable} onChange={(e) => setHdr('r_date', e.target.value)} onKeyDown={onKey('hdr-date')} />
          </div>
        </div>
        <div className="job-bill-row">
          <span>Dr.Code</span>
          <input ref={(el) => focusChain.register('hdr-party', el)} value={header.code} disabled={!editable} onChange={(e) => setHdr('code', e.target.value.toUpperCase())} onBlur={() => setHdr('party_name', nameOf(header.code))} onKeyDown={onKey('hdr-party', { help: 'party', afterHelp: 'hdr-cr' })} />
          <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-cr'; setHelp('party'); }} />
          <input className="job-bill-name" value={header.party_name} readOnly />
        </div>
        <div className="job-bill-row">
          <span>Cr.Code</span>
          <input ref={(el) => focusChain.register('hdr-cr', el)} value={header.cr_code} disabled={!editable} onChange={(e) => setHdr('cr_code', e.target.value.toUpperCase())} onBlur={() => setHdr('cr_name', nameOf(header.cr_code))} onKeyDown={onKey('hdr-cr', { help: 'cr', afterHelp: lines[0] ? `ln-${lines[0].key}-item` : 'hdr-form' })} />
          <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = lines[0] ? `ln-${lines[0].key}-item` : 'hdr-form'; setHelp('cr'); }} />
          <input className="job-bill-name" value={header.cr_name} readOnly />
        </div>
      </div>

      <div className="job-bill-lines">
        <table className="purchase-bill-form__lines">
          <thead>
            <tr>
              <th>S.No</th><th>Item</th><th>Item Name</th><th>Qnty.</th><th>B/K/H</th><th>Weight</th><th>Rate</th><th>Amount</th><th>Job Rate</th><th>Job Amt.</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((ln) => (
              <tr key={ln.key}>
                <td>{ln.trn_no}</td>
                <td>
                  <input
                    ref={(el) => focusChain.register(`ln-${ln.key}-item`, el)}
                    value={ln.item_code}
                    disabled={!editable}
                    inputMode="numeric"
                    onChange={(e) => setLines((rows) => rows.map((r) => (r.key === ln.key ? { ...r, item_code: e.target.value.replace(/\D/g, '') } : r)))}
                    onBlur={() => bindItemName(ln.key)}
                    onKeyDown={onKey(`ln-${ln.key}-item`, { itemKey: ln.key })}
                  />
                </td>
                <td>{ln.item_name}</td>
                {['qnty', 'status', 'weight', 'rate', 'amount', 'job_rate', 'job_amt'].map((field) => {
                  const focusId = field === 'job_rate' ? `ln-${ln.key}-job` : `ln-${ln.key}-${field}`;
                  const skipFocus = field === 'amount' || field === 'job_amt';
                  return (
                  <td key={field}>
                    <input
                      ref={skipFocus ? undefined : (el) => focusChain.register(focusId, el)}
                      value={ln[field]}
                      disabled={!editable || skipFocus}
                      inputMode={field === 'status' ? 'text' : 'decimal'}
                      onChange={(e) => {
                        const value = field === 'status' ? e.target.value.toUpperCase().slice(0, 1) : e.target.value;
                        setLines((rows) => rows.map((r) => (r.key === ln.key ? applyLineCalc(r, field, value) : r)));
                      }}
                      onKeyDown={skipFocus ? undefined : onKey(focusId, field === 'job_rate' ? { appendAfter: ln.key } : undefined)}
                    />
                  </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="job-bill-foot">
        <div className="job-bill-meta">
          <span>Form No.</span>
          <input ref={(el) => focusChain.register('hdr-form', el)} value={header.form_no} disabled={!editable} onChange={(e) => setHdr('form_no', e.target.value)} onKeyDown={onKey('hdr-form')} />
          <span>P.O.No.</span>
          <input ref={(el) => focusChain.register('hdr-po', el)} value={header.po_no} disabled={!editable} onChange={(e) => setHdr('po_no', e.target.value)} onKeyDown={onKey('hdr-po')} />
          <span>Driver</span>
          <input ref={(el) => focusChain.register('hdr-driver', el)} value={header.driver} disabled={!editable} onChange={(e) => setHdr('driver', e.target.value)} onKeyDown={onKey('hdr-driver')} />
          <span>Veh.No.</span>
          <input ref={(el) => focusChain.register('hdr-veh', el)} value={header.veh_no} disabled={!editable} onChange={(e) => setHdr('veh_no', e.target.value)} onKeyDown={onKey('hdr-veh')} />
          <span>Destn.</span>
          <input ref={(el) => focusChain.register('hdr-destn', el)} value={header.destn} disabled={!editable} onChange={(e) => setHdr('destn', e.target.value)} onKeyDown={onKey('hdr-destn')} />
          <span>Remarks</span>
          <input ref={(el) => focusChain.register('hdr-rem', el)} value={header.rem1} disabled={!editable} onChange={(e) => setHdr('rem1', e.target.value)} onKeyDown={onKey('hdr-rem')} />
          <span>Mod. Reason</span>
          <input ref={(el) => focusChain.register('hdr-reason', el)} value={header.mod_reason} disabled={!editable} onChange={(e) => setHdr('mod_reason', e.target.value)} onKeyDown={onKey('hdr-reason')} />
        </div>
        <div className="job-bill-totals">
          <span>Total</span>
          <div className="job-bill-total-row">
            <input readOnly value={totals.qnty || '0'} title="Quantity" />
            <input readOnly value={totals.weight.toFixed(3)} title="Weight" />
            <input readOnly value={money(totals.amount)} title="Amount" />
            <input readOnly value={money(totals.job)} title="Job amount" />
          </div>
          <span />
          <span>Others Dr.</span>
          <div className="job-bill-code">
            <input ref={(el) => focusChain.register('hdr-oth1', el)} value={header.oth_cd_1} disabled={!editable} placeholder="Code" onChange={(e) => setHdr('oth_cd_1', e.target.value.toUpperCase())} onBlur={() => setHdr('oth_name_1', nameOf(header.oth_cd_1))} onKeyDown={onKey('hdr-oth1', { help: 'oth1', afterHelp: 'hdr-oth1amt' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-oth1amt'; setHelp('oth1'); }} />
            <input value={header.oth_name_1} readOnly title="Account name" style={{ width: 140 }} />
          </div>
          <input ref={(el) => focusChain.register('hdr-oth1amt', el)} className="job-bill-amt" value={header.oth_exp_1} disabled={!editable} inputMode="decimal" onChange={(e) => setHdr('oth_exp_1', e.target.value)} onKeyDown={onKey('hdr-oth1amt')} />
          <span>Others Cr.</span>
          <div className="job-bill-code">
            <input ref={(el) => focusChain.register('hdr-oth2', el)} value={header.oth_cd_2} disabled={!editable} placeholder="Code" onChange={(e) => setHdr('oth_cd_2', e.target.value.toUpperCase())} onBlur={() => setHdr('oth_name_2', nameOf(header.oth_cd_2))} onKeyDown={onKey('hdr-oth2', { help: 'oth2', afterHelp: 'hdr-oth2amt' })} />
            <HelpBtn disabled={!editable} onClick={() => { helpReturnRef.current = 'hdr-oth2amt'; setHelp('oth2'); }} />
            <input value={header.oth_name_2} readOnly title="Account name" style={{ width: 140 }} />
          </div>
          <input ref={(el) => focusChain.register('hdr-oth2amt', el)} className="job-bill-amt" value={header.oth_exp_2} disabled={!editable} inputMode="decimal" onChange={(e) => setHdr('oth_exp_2', e.target.value)} onKeyDown={onKey('hdr-oth2amt')} />
          <span>Net Amount</span>
          <span />
          <input className="job-bill-amt" readOnly value={money(totals.net)} />
        </div>
      </div>

      <VoucherAccountHelpModal
        open={!!help}
        title="Account help (F1)"
        accounts={accounts}
        onSelect={(code) => {
          if (help === 'party') setHeader((h) => ({ ...h, code, party_name: nameOf(code) }));
          if (help === 'cr') setHeader((h) => ({ ...h, cr_code: code, cr_name: nameOf(code) }));
          if (help === 'oth1') setHeader((h) => ({ ...h, oth_cd_1: code, oth_name_1: nameOf(code) }));
          if (help === 'oth2') setHeader((h) => ({ ...h, oth_cd_2: code, oth_name_2: nameOf(code) }));
          setHelp('');
          afterHelp();
        }}
        onClose={() => { setHelp(''); afterHelp(); }}
      />
      <VoucherItemHelpModal
        open={itemLine != null}
        items={items}
        onSelect={(item) => {
          const code = String(item.ITEM_CODE ?? item.item_code ?? '');
          const name = String(item.ITEM_NAME ?? item.item_name ?? '');
          setLines((rows) => rows.map((r) => (r.key === itemLine ? { ...r, item_code: code, item_name: name } : r)));
          setItemLine(null);
          afterHelp();
        }}
        onClose={() => { setItemLine(null); afterHelp(); }}
      />
      <JobBillChecklistModal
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
          void loadBill(row.r_no, row.b_type);
        }}
        onClose={() => setChecklistOpen(false)}
      />
      <JobBillPrintModal
        open={printOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        rNo={header.orig_r_no || header.r_no}
        bType={header.orig_b_type || header.b_type}
        onClose={() => setPrintOpen(false)}
      />
      <JobBillPostingModal
        open={postingOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        rDate={header.r_date}
        rNo={header.orig_r_no || header.r_no}
        bType={header.orig_b_type || header.b_type}
        onClose={() => setPostingOpen(false)}
      />
      {listOpen ? (
        <div className="voucher-help-modal voucher-help-modal--open" role="dialog" aria-modal="true" aria-label="Job work sale bill list">
          <button type="button" className="voucher-help-modal__backdrop" aria-label="Close" onClick={() => setListOpen(false)} />
          <div className="voucher-help-modal__panel voucher-help-modal__panel--account">
            <div className="voucher-help-modal__head">
              <h3 className="voucher-help-modal__title">Job Work Sale Bill list</h3>
              <button type="button" className="voucher-help-modal__close" onClick={() => setListOpen(false)} aria-label="Close">×</button>
            </div>
            <p className="voucher-help-modal__hint" style={{ padding: '0 16px' }}>Click a bill to open it.</p>
            <div className="voucher-help-modal__body">
              {!listRows.length ? <p className="pb-posting-modal__empty">No job work bills.</p> : null}
              {listRows.length ? (
                <table className="voucher-help-modal__table voucher-help-modal__table--account">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Sr.No.</th>
                      <th>Type</th>
                      <th>Party</th>
                      <th className="voucher-help-modal__num">Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listRows.map((row) => (
                      <tr
                        key={`${row.r_date}-${row.r_no}-${row.b_type}`}
                        className="voucher-help-modal__row"
                        onClick={() => { setListOpen(false); loadBill(row.r_no, row.b_type); }}
                      >
                        <td>{row.r_date}</td>
                        <td>{row.r_no}</td>
                        <td>{row.b_type}</td>
                        <td>{row.party_name}</td>
                        <td className="voucher-help-modal__num">{money(row.bill_amt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
