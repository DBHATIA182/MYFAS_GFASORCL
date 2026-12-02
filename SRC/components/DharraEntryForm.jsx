import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { GfasToolbar, GfasToolbarBtn } from './GfasToolbar';
import VoucherAccountHelpModal from './VoucherAccountHelpModal';
import VoucherItemHelpModal from './VoucherItemHelpModal';
import VoucherGridHelpModal from './VoucherGridHelpModal';
import PurchaseBillPostingModal from './PurchaseBillPostingModal';
import VoucherDmyDateInput from './VoucherDmyDateInput';
import { toInputDateString, toOracleDateFromAny } from '../utils/dateFormat';
import { createEnterFocusChain } from '../utils/enterFocusChain';
import { apiUrl } from '../utils/resolveApiBase';
import { defaultDocDateInFinYear, resolveSaleEntryFinYear } from '../utils/saleEntryFinYear';
import { computePackingWeights } from '../utils/saleBillCalc';
import DharraPrintMenu from './DharraPrintMenu';
import '../styles/voucherEntryForm.css';
import '../styles/dharraForm.css';

const reqOpts = { withCredentials: true, timeout: 120000 };
const BKH = ['B', 'K', 'H'];
const LOT_HELP_COLUMNS = [
  { key: 'b_no', label: 'B_no', align: 'right' },
  { key: 'sup_code', label: 'SCODE' },
  { key: 'sup_name', label: 'Sup_name' },
  { key: 'item_code', label: 'ITEM', align: 'right' },
  { key: 'item_name', label: 'INAME' },
  { key: 'lot', label: 'Lot' },
  { key: 'status', label: 'U' },
  { key: 'god_code', label: 'GD' },
  { key: 'vr_date', label: 'ARV.DATE' },
  { key: 'rqty', label: 'Rqty', align: 'right' },
  { key: 'sqty', label: 'Sqty', align: 'right' },
  { key: 'b_qty', label: 'Bqty', align: 'right' },
  { key: 'b_wgt', label: 'Bwgt', align: 'right', format: (v) => (v == null || v === '' ? '' : Number(v).toFixed(3)) },
  { key: 'remarks', label: 'Remarks' },
  { key: 'rate', label: 'Rate', align: 'right' },
  { key: 'msup_name', label: 'Msup_name' },
];
const ISSUE_FIELDS = ['item_code', 'bard_item_code', 'lot', 'status', 'god_code', 'sup_code', 'b_no', 'b_qty', 'b_wgt', 'qnty', 'weight', 'rate', 'cost_code', 'detail', 'bard_item_code1', 'bard_qnty1', 'lab_rate', 'lab_amt', 'stich_rate', 'stich_amt', 'oth_amt'];
const REC_FIELDS = ['item_code', 'bard_item_code', 'lot', 'status', 'god_code', 'sup_code', 'qnty', 'packing', 'weight', 'b_no', 'rate', 'cost_code', 'detail', 'bard_item_code1', 'bard_qnty1', 'lab_rate', 'lab_amt', 'stich_rate', 'stich_amt', 'exp_date'];

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function fmt(n, d = 3) {
  return num(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function lineAmount(weight, rate, wgtkq) {
  const w = num(weight);
  const r = num(rate);
  if (!w || !r) return 0;
  const raw = wgtkq === 'Q' ? w * r : (w * r) / 100;
  return Math.round(raw * 100) / 100;
}

function blankLine(side) {
  return {
    key: `${side}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    trn_no: '',
    item_code: '',
    item_name: '',
    bard_item_code: '',
    lot: '',
    status: 'B',
    god_code: '',
    sup_code: '',
    sup_name: '',
    b_no: '',
    b_qty: '',
    b_wgt: '',
    qnty: '',
    packing: '',
    weight: '',
    rate: '',
    amount: '',
    cost_code: '',
    detail: '',
    bard_item_code1: '',
    bard_qnty1: '',
    lab_rate: '',
    lab_amt: '',
    stich_rate: '',
    stich_amt: '',
    oth_amt: '',
    exp_date: '',
  };
}

function withKeys(rows, side) {
  return (rows || []).map((row, i) => ({ ...blankLine(side), ...row, key: `${side}-${i}-${row.trn_no || i}` }));
}

const GOD_COLS = [
  { key: 'god_code', label: 'Code' },
  { key: 'god_name', label: 'Name' },
];
const COST_COLS = [
  { key: 'cost_code', label: 'Code' },
  { key: 'cost_name', label: 'Name' },
];

export default function DharraEntryForm({ apiBase, formData, userName, onBack, onOpenChecklist }) {
  const compCode = formData?.comp_code ?? formData?.COMP_CODE ?? '';
  const compUid = formData?.comp_uid ?? formData?.COMP_UID;
  const fy = resolveSaleEntryFinYear(formData);
  const defaultDate = defaultDocDateInFinYear(fy.fyMinYmd, fy.fyMaxYmd) || toInputDateString(new Date());
  const apiParams = useMemo(
    () => ({ comp_code: compCode, comp_uid: compUid, user_name: userName || '' }),
    [compCode, compUid, userName]
  );

  const [perms, setPerms] = useState({ canOpen: true, canAdd: true, canEdit: true, canDelete: true });
  const [wgtkq, setWgtkq] = useState('K');
  const [header, setHeader] = useState({
    r_date: defaultDate,
    r_no: '',
    ref_no: '',
    labour_code: '',
    labour_name: '',
    sticher_code: '',
    e_lab_rate: '',
    e_labour: '',
    e_lab_cal: '',
    l_d_code: '',
    l_c_code: '',
    truck_no: '',
    remarks: '',
    mod_reason: '',
  });
  const [issue, setIssue] = useState(() => [blankLine('i')]);
  const [received, setReceived] = useState(() => [blankLine('r')]);
  const [mode, setMode] = useState('view');
  const [orig, setOrig] = useState({ r_date: '', r_no: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [listTab, setListTab] = useState('vouchers');
  const [listFrom, setListFrom] = useState(fy.fyMinYmd || defaultDate);
  const [listTo, setListTo] = useState(fy.fyMaxYmd || defaultDate);
  const [vouchers, setVouchers] = useState([]);
  const [lines, setLines] = useState([]);
  const [picked, setPicked] = useState(null);
  const [printTarget, setPrintTarget] = useState(null);
  const [items, setItems] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [godowns, setGodowns] = useState([]);
  const [costs, setCosts] = useState([]);
  const [help, setHelp] = useState(null);

  const editable = mode === 'new' || mode === 'edit';
  const focusChain = useRef(createEnterFocusChain()).current;
  const lotHelpOpts = useRef({ side: 'issue', key: '', item_code: '', allItems: false });
  const [lotHelp, setLotHelp] = useState({
    open: false,
    side: 'issue',
    key: '',
    rows: [],
    loading: false,
    error: '',
    item_code: '',
    allItems: false,
  });
  const [lotItemHelpOpen, setLotItemHelpOpen] = useState(false);
  const [postingOpen, setPostingOpen] = useState(false);
  const filledItemRef = useRef(new Map());
  const bnoPending = useRef(new Set());

  const accountName = (code) => {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return '';
    const found = accounts.find((a) => String(a.CODE ?? a.code ?? '').trim().toUpperCase() === c);
    return String(found?.NAME ?? found?.name ?? '').trim();
  };

  const totals = useMemo(() => {
    const sum = (rows, key) => rows.reduce((s, r) => s + num(r[key]), 0);
    return {
      iq: sum(issue, 'qnty'),
      iw: sum(issue, 'weight'),
      ia: sum(issue, 'amount'),
      il: sum(issue, 'lab_amt'),
      rq: sum(received, 'qnty'),
      rw: sum(received, 'weight'),
      ra: sum(received, 'amount'),
      rl: sum(received, 'lab_amt'),
    };
  }, [issue, received]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [permRes, ctxRes, itemRes, acctRes, godRes, costRes] = await Promise.all([
          axios.get(apiUrl(apiBase, '/api/dharra/user-permissions'), { params: apiParams, ...reqOpts }),
          axios.get(apiUrl(apiBase, '/api/dharra/context'), { params: apiParams, ...reqOpts }).catch(() => ({ data: {} })),
          axios.get(apiUrl(apiBase, '/api/item-master-list'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
          axios.get(apiUrl(apiBase, '/api/accounts'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
          axios.get(apiUrl(apiBase, '/api/godown-list'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
          axios.get(apiUrl(apiBase, '/api/cost-mast-list'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        setPerms(permRes.data || {});
        const gk = String(ctxRes.data?.wgt_k_q || 'K').trim().toUpperCase().charAt(0) || 'K';
        setWgtkq(gk === 'K' || gk === 'Q' || gk === 'X' || gk === 'W' ? gk : 'K');
        const itemRows = Array.isArray(itemRes.data) ? itemRes.data : itemRes.data?.items || [];
        setItems(
          itemRows.map((r) => ({
            item_code: r.item_code ?? r.ITEM_CODE,
            item_name: r.item_name ?? r.ITEM_NAME ?? '',
            unit_type: r.unit_type ?? r.UNIT_TYPE ?? '',
          }))
        );
        const acctRows = Array.isArray(acctRes.data) ? acctRes.data : acctRes.data?.accounts || [];
        setAccounts(acctRows);
        const godRows = Array.isArray(godRes.data) ? godRes.data : godRes.data?.rows || [];
        setGodowns(
          godRows.map((g) => ({
            god_code: g.god_code ?? g.GOD_CODE ?? '',
            god_name: g.god_name ?? g.GOD_NAME ?? '',
          }))
        );
        const costRows = Array.isArray(costRes.data) ? costRes.data : costRes.data?.rows || [];
        setCosts(
          costRows.map((c) => ({
            cost_code: c.cost_code ?? c.COST_CODE ?? '',
            cost_name: c.cost_name ?? c.COST_NAME ?? c.NAME ?? '',
          }))
        );
      } catch (e) {
        if (!cancelled) setErr(e.response?.data?.error || e.message || 'Could not open Dharra.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, apiParams, compCode, compUid]);

  useEffect(() => {
    if (formData?.dharraOpenList) setListOpen(true);
  }, [formData?.dharraOpenList]);

  const setHead = (key, value) => setHeader((h) => ({ ...h, [key]: value }));

  const patchLine = (side, key, patch) => {
    const apply = (rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row));
    if (side === 'issue') setIssue(apply);
    else setReceived(apply);
  };

  const ensureReceivedBno = async (key) => {
    if (bnoPending.current.has(key)) return;
    bnoPending.current.add(key);
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/next-bno'), { params: apiParams, ...reqOpts });
      setReceived((rows) => {
        const row = rows.find((r) => r.key === key);
        if (!row || num(row.b_no)) return rows;
        let bno = num(data?.b_no) || 1;
        const used = new Set(rows.filter((r) => r.key !== key && num(r.b_no)).map((r) => num(r.b_no)));
        while (used.has(bno)) bno += 1;
        return rows.map((r) => (r.key === key ? { ...r, b_no: String(bno) } : r));
      });
    } catch (e) {
      bnoPending.current.delete(key);
      setErr(e.response?.data?.error || e.message || 'B.No not available.');
    }
  };

  const onLine = (side, row, field, value) => {
    const patch = { [field]: value };
    const next = { ...row, [field]: value };
    if (side === 'received' && (field === 'qnty' || field === 'packing')) {
      const item = items.find((it) => String(it.item_code ?? '').replace(/\D/g, '') === String(next.item_code ?? '').replace(/\D/g, ''));
      const packed = computePackingWeights(next.qnty, next.packing, wgtkq, item?.unit_type);
      if (packed) {
        next.weight = String(packed.weight);
        patch.weight = next.weight;
      }
      if (!num(row.b_no)) void ensureReceivedBno(row.key);
    }
    if (side === 'issue' && (field === 'qnty' || field === 'b_qty' || field === 'b_wgt')) {
      const q = num(next.qnty);
      const bq = num(next.b_qty);
      const bw = num(next.b_wgt);
      if (q && bq) {
        const w = q === bq ? bw : Math.round(((q * bw) / bq) * 1000) / 1000;
        next.weight = w ? String(w) : '';
        patch.weight = next.weight;
      }
    }
    if (field === 'qnty' || field === 'packing' || field === 'weight' || field === 'rate' || field === 'lab_rate' || field === 'stich_rate' || field === 'b_qty' || field === 'b_wgt') {
      patch.amount = lineAmount(next.weight, next.rate, wgtkq) || '';
      patch.lab_amt = num(next.qnty) && num(next.lab_rate) ? Math.round(num(next.qnty) * num(next.lab_rate) * 100) / 100 : next.lab_amt;
      patch.stich_amt =
        num(next.qnty) && num(next.stich_rate) ? Math.round(num(next.qnty) * num(next.stich_rate) * 100) / 100 : next.stich_amt;
    }
    patchLine(side, row.key, patch);
  };

  const loadRecord = useCallback(
    async (rNo, rDate) => {
      setBusy(true);
      setErr('');
      try {
        const { data } = await axios.get(apiUrl(apiBase, '/api/dharra'), {
          params: { ...apiParams, r_no: rNo, r_date: toOracleDateFromAny(rDate) || rDate },
          ...reqOpts,
        });
        const h = data.header || {};
        setHeader({
          r_date: h.r_date || defaultDate,
          r_no: h.r_no || '',
          ref_no: h.ref_no || '',
          labour_code: h.labour_code || '',
          labour_name: h.labour_name || '',
          sticher_code: h.sticher_code || '',
          e_lab_rate: h.e_lab_rate || '',
          e_labour: h.e_labour || '',
          e_lab_cal: h.e_lab_cal || '',
          l_d_code: h.l_d_code || '',
          l_c_code: h.l_c_code || '',
          truck_no: h.truck_no || '',
          remarks: h.remarks || '',
          mod_reason: '',
        });
        const issueRows = withKeys(data.issue, 'i').concat(blankLine('i'));
        const recRows = withKeys(data.received, 'r').concat(blankLine('r'));
        filledItemRef.current = new Map(recRows.filter((r) => r.item_code).map((r) => [r.key, String(r.item_code)]));
        setIssue(issueRows);
        setReceived(recRows);
        setOrig({ r_date: h.r_date || '', r_no: h.r_no || '' });
        setMode('view');
        setStatus(`Dharra ${h.r_no} loaded.`);
      } catch (e) {
        setErr(e.response?.data?.error || e.message || 'Load failed.');
      } finally {
        setBusy(false);
      }
    },
    [apiBase, apiParams, defaultDate]
  );

  const startNew = async () => {
    if (!perms.canAdd) return setErr('You Can Not Add');
    setBusy(true);
    setErr('');
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/next-no'), {
        params: { ...apiParams, r_date: toOracleDateFromAny(defaultDate) || defaultDate },
        ...reqOpts,
      });
      setHeader({
        r_date: defaultDate,
        r_no: data.r_no || 1,
        ref_no: '',
        labour_code: '',
        labour_name: '',
        sticher_code: '',
        e_lab_rate: '',
        e_labour: '',
        e_lab_cal: '',
        l_d_code: '',
        l_c_code: '',
        truck_no: '',
        remarks: '',
        mod_reason: '',
      });
      filledItemRef.current = new Map();
      bnoPending.current = new Set();
      setIssue([blankLine('i')]);
      setReceived([blankLine('r')]);
      setOrig({ r_date: '', r_no: '' });
      setMode('new');
      setStatus('New dharra. Enter issue and received lines, then Save.');
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Could not start a new dharra.');
    } finally {
      setBusy(false);
    }
  };

  const refreshNo = async (dateValue) => {
    if (mode !== 'new' && mode !== 'edit') return;
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/next-no'), {
        params: { ...apiParams, r_date: toOracleDateFromAny(dateValue) || dateValue },
        ...reqOpts,
      });
      setHead('r_no', data.r_no || 1);
    } catch (_) {
      /* keep the typed number */
    }
  };

  const save = async () => {
    if (!editable) return;
    setBusy(true);
    setErr('');
    try {
      const { data } = await axios.post(
        apiUrl(apiBase, '/api/dharra/save'),
        {
          ...apiParams,
          comp_year: fy.compYear,
          fy_min: fy.fyMinYmd,
          fy_max: fy.fyMaxYmd,
          mode,
          orig_r_date: orig.r_date,
          orig_r_no: orig.r_no,
          header,
          issue,
          received,
        },
        reqOpts
      );
      setStatus(`Dharra ${data.r_no} saved.`);
      await loadRecord(data.r_no, data.r_date);
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (mode !== 'view' || !header.r_no) return;
    if (!perms.canDelete) return setErr('You Can Not Delete');
    const reason = window.prompt('Reason for deletion');
    if (!reason || !reason.trim()) return;
    if (!window.confirm(`Delete dharra ${header.r_no}?`)) return;
    setBusy(true);
    setErr('');
    try {
      await axios.post(
        apiUrl(apiBase, '/api/dharra/delete'),
        { ...apiParams, r_date: header.r_date, r_no: header.r_no, mod_reason: reason.trim() },
        reqOpts
      );
      setStatus(`Dharra ${header.r_no} deleted.`);
      filledItemRef.current = new Map();
      bnoPending.current = new Set();
      setHeader((h) => ({ ...h, r_no: '', mod_reason: '' }));
      setIssue([blankLine('i')]);
      setReceived([blankLine('r')]);
      setMode('view');
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const listBoot = useRef(false);
  const runList = async () => {
    setBusy(true);
    setErr('');
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/list'), {
        params: {
          ...apiParams,
          from: toOracleDateFromAny(listFrom) || listFrom,
          to: toOracleDateFromAny(listTo) || listTo,
        },
        ...reqOpts,
      });
      setVouchers(data.vouchers || []);
      setLines(data.lines || []);
      setPicked(null);
      setListOpen(true);
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'List failed.');
    } finally {
      setBusy(false);
    }
  };

  const openPicked = () => {
    if (!picked?.r_no) {
      setErr('Select a dharra from the list.');
      return;
    }
    setListOpen(false);
    void loadRecord(picked.r_no, picked.r_date);
  };

  const editPicked = async () => {
    if (!picked?.r_no) {
      setErr('Select a dharra from the list.');
      return;
    }
    if (!perms.canEdit) {
      setErr('You Can Not Edit');
      return;
    }
    setListOpen(false);
    await loadRecord(picked.r_no, picked.r_date);
    setMode('edit');
  };

  const deletePicked = async () => {
    if (!picked?.r_no) {
      setErr('Select a dharra from the list.');
      return;
    }
    if (!perms.canDelete) {
      setErr('You Can Not Delete');
      return;
    }
    const reason = window.prompt('Reason for deletion');
    if (!reason || !reason.trim()) return;
    if (!window.confirm(`Delete dharra ${picked.r_no}?`)) return;
    setBusy(true);
    setErr('');
    try {
      await axios.post(
        apiUrl(apiBase, '/api/dharra/delete'),
        { ...apiParams, r_date: picked.r_date, r_no: picked.r_no, mod_reason: reason.trim() },
        reqOpts
      );
      setStatus(`Dharra ${picked.r_no} deleted.`);
      if (String(header.r_no) === String(picked.r_no)) {
        filledItemRef.current = new Map();
        bnoPending.current = new Set();
        setHeader((h) => ({ ...h, r_no: '', mod_reason: '' }));
        setIssue([blankLine('i')]);
        setReceived([blankLine('r')]);
        setMode('view');
      }
      setPicked(null);
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/list'), {
        params: {
          ...apiParams,
          from: toOracleDateFromAny(listFrom) || listFrom,
          to: toOracleDateFromAny(listTo) || listTo,
        },
        ...reqOpts,
      });
      setVouchers(data.vouchers || []);
      setLines(data.lines || []);
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!formData?.dharraOpenList || listBoot.current) return;
    listBoot.current = true;
    void runList();
  });

  const lineFocusKey = (side, key, field) => `${side}-${key}-${field}`;

  useEffect(() => {
    const keys = ['hdr-date', 'hdr-no', 'hdr-ref', 'hdr-truck', 'hdr-labour', 'hdr-sticher', 'hdr-fgt', 'hdr-ldr', 'hdr-lcr', 'hdr-remarks'];
    if (mode === 'edit') keys.push('hdr-reason');
    for (const row of issue) for (const field of ISSUE_FIELDS) keys.push(lineFocusKey('issue', row.key, field));
    for (const row of received) for (const field of REC_FIELDS) keys.push(lineFocusKey('received', row.key, field));
    focusChain.setOrder(keys);
  }, [focusChain, issue, mode, received]);

  const openLotHelp = async (side, row, opts = {}) => {
    const allItems = opts.allItems === true;
    const itemCode = allItems ? '' : String(opts.item_code ?? row?.item_code ?? '').trim();
    lotHelpOpts.current = { side, key: row.key, item_code: itemCode, allItems };
    setLotItemHelpOpen(false);
    setLotHelp({ open: true, side, key: row.key, rows: [], loading: true, error: '', item_code: itemCode, allItems });
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/sale-bill-entry/lot-help'), {
        params: {
          ...apiParams,
          ...(itemCode ? { item_code: itemCode } : {}),
          bill_date: toOracleDateFromAny(header.r_date) || undefined,
          ...(!allItems && String(row?.sup_code || '').trim() ? { sup_code: String(row.sup_code).trim() } : {}),
        },
        ...reqOpts,
      });
      setLotHelp({
        open: true,
        side,
        key: row.key,
        rows: Array.isArray(data) ? data : [],
        loading: false,
        error: '',
        item_code: itemCode,
        allItems,
      });
    } catch (e) {
      setLotHelp({
        open: true,
        side,
        key: row.key,
        rows: [],
        loading: false,
        error: e.response?.data?.error || e.message || 'Lot help not available.',
        item_code: itemCode,
        allItems,
      });
    }
  };

  const fillReceivedItem = async (key, itemCode) => {
    const code = String(itemCode ?? '').replace(/\D/g, '');
    if (!code) return;
    if (filledItemRef.current.get(key) === code) return;
    filledItemRef.current.set(key, code);
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/item-defaults'), {
        params: { ...apiParams, item_code: code },
        ...reqOpts,
      });
      setReceived((rows) => {
        let lot = num(data?.lot) || 1;
        const usedLots = new Set(rows.filter((r) => r.key !== key && String(r.item_code) === code).map((r) => num(r.lot)));
        while (usedLots.has(lot)) lot += 1;
        return rows.map((r) => {
          if (r.key !== key) return r;
          const patch = {
            item_code: code,
            item_name: data?.item_name || r.item_name || '',
            lot: String(lot),
            sup_code: data?.s_code || '',
            sup_name: data?.s_name || '',
          };
          if (!num(r.b_no)) {
            let bno = num(data?.b_no) || 1;
            const usedB = new Set(rows.filter((x) => x.key !== key && num(x.b_no)).map((x) => num(x.b_no)));
            while (usedB.has(bno)) bno += 1;
            patch.b_no = String(bno);
            bnoPending.current.add(key);
          }
          return { ...r, ...patch };
        });
      });
    } catch (e) {
      filledItemRef.current.delete(key);
      setErr(e.response?.data?.error || e.message || 'Item defaults failed.');
    }
  };

  const applyLotPick = (picked) => {
    const { side, key } = lotHelpOpts.current;
    if (!key || !picked) return;
    const rows = side === 'received' ? received : issue;
    const current = rows.find((r) => r.key === key);
    const patch = {
      item_code: String(picked.item_code ?? ''),
      item_name: String(picked.item_name ?? '').trim(),
      lot: String(picked.lot ?? '').trim(),
      status: String(picked.status ?? 'B').trim() || 'B',
      b_no: String(picked.b_no ?? '').trim(),
      god_code: String(picked.god_code ?? '').trim(),
      sup_code: String(picked.sup_code ?? '').trim(),
      sup_name: String(picked.sup_name ?? '').trim(),
      b_qty: picked.b_qty != null && picked.b_qty !== '' ? String(picked.b_qty) : '',
      b_wgt: picked.b_wgt != null && picked.b_wgt !== '' ? String(picked.b_wgt) : '',
    };
    if (num(picked.rate)) patch.rate = String(picked.rate);
    if (String(picked.cost_code || '').trim()) patch.cost_code = String(picked.cost_code).trim();
    const next = { ...(current || {}), ...patch };
    patch.amount = lineAmount(next.weight, next.rate, wgtkq) || '';
    patchLine(side, key, patch);
    setLotItemHelpOpen(false);
    setLotHelp((s) => ({ ...s, open: false }));
    window.setTimeout(() => focusChain.focusAfterHelp(lineFocusKey(side, key, 'lot')), 0);
  };

  const applyHelp = (value, name) => {
    if (!help) return;
    if (help.where === 'header') {
      setHeader((h) => ({ ...h, [help.field]: value, ...(help.nameField ? { [help.nameField]: name || '' } : {}) }));
    } else {
      const side = help.where;
      const row = (side === 'issue' ? issue : received).find((r) => r.key === help.key);
      if (row) {
        const patch = { [help.field]: value };
        if (help.field === 'item_code') patch.item_name = name || '';
        if (help.field === 'sup_code') patch.sup_name = name || '';
        patchLine(side, row.key, patch);
        if (side === 'received' && help.field === 'item_code') void fillReceivedItem(row.key, value);
      }
    }
    setHelp(null);
  };

  const cell = (side, row, field, opts = {}) => {
    const focusKey = lineFocusKey(side, row.key, field);
    return (
      <input
        className={`form-input${opts.wide ? ' dharra-wide' : ''}`}
        value={row[field] ?? ''}
        disabled={!editable || busy}
        ref={(el) => focusChain.register(focusKey, el)}
        onChange={(e) => onLine(side, row, field, opts.upper ? e.target.value.toUpperCase() : e.target.value)}
        onBlur={(e) => {
          if (side !== 'received' || field !== 'item_code') return;
          const code = String(e.target.value || '').replace(/\D/g, '');
          if (!code) return;
          const known = items.some((it) => String(it.item_code ?? it.ITEM_CODE ?? '').replace(/\D/g, '') === code);
          if (known) void fillReceivedItem(row.key, code);
        }}
        onKeyDown={(e) => {
          if (e.key === 'F1' && (opts.help || opts.lot)) {
            e.preventDefault();
            if (opts.lot) void openLotHelp(side, row);
            else setHelp({ where: side, key: row.key, ...opts.help });
            return;
          }
          focusChain.onEnter(focusKey)(e);
        }}
      />
    );
  };

  const renderGrid = (side, rows, setRows, receivedSide) => (
    <div className={`dharra-grid-card${receivedSide ? ' dharra-grid-card--rec' : ''}`}>
      <h3>{receivedSide ? 'Received (TRN 101+)' : 'Issue (TRN 1–100)'}</h3>
      <div className="dharra-grid-wrap">
        <table className="dharra-grid">
          <thead>
            <tr>
              <th>S.No.</th>
              <th>Item</th>
              <th>Item Name</th>
              <th>Bard.Item</th>
              <th>Lot</th>
              <th>B/K/H</th>
              <th>God</th>
              <th>Sup.Cd.</th>
              <th>Sup.Name</th>
              {receivedSide ? <th>Qty.</th> : null}
              {receivedSide ? <th>Pkg.</th> : null}
              {receivedSide ? null : <th>B.No.</th>}
              {receivedSide ? null : <th>B.Qty.</th>}
              {receivedSide ? null : <th>B.Weight</th>}
              {receivedSide ? null : <th>Qty.</th>}
              <th>Weight</th>
              {receivedSide ? <th>Bik.No.</th> : null}
              <th>Rate</th>
              <th>Cost</th>
              <th>Detail</th>
              <th>Bard.Item1</th>
              <th>Qty.1</th>
              <th>Lab@</th>
              <th>Lab</th>
              <th>Stich@</th>
              <th>{receivedSide ? 'Amt' : 'Stich Chgs.'}</th>
              {receivedSide ? <th>Mfg.Date</th> : <th>Others</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={row.key}>
                <td>{row.trn_no || (receivedSide ? 101 + idx : idx + 1)}</td>
                <td>
                  <span className="dharra-form__inline">
                    {cell(side, row, 'item_code', { help: { field: 'item_code', kind: 'item' } })}
                    <button type="button" className="btn btn-xs" disabled={!editable} onClick={() => setHelp({ where: side, key: row.key, field: 'item_code', kind: 'item' })}>?</button>
                  </span>
                </td>
                <td>{row.item_name}</td>
                <td>{cell(side, row, 'bard_item_code', { help: { field: 'bard_item_code', kind: 'item' } })}</td>
                <td>
                  <span className="dharra-form__inline">
                    {cell(side, row, 'lot', { lot: true })}
                    <button type="button" className="btn btn-xs" tabIndex={-1} disabled={!editable} title="Lot help (F1)" onClick={() => void openLotHelp(side, row)}>?</button>
                  </span>
                </td>
                <td>
                  <select
                    className="form-input"
                    value={row.status || 'B'}
                    disabled={!editable}
                    ref={(el) => focusChain.register(lineFocusKey(side, row.key, 'status'), el)}
                    onChange={(e) => onLine(side, row, 'status', e.target.value)}
                    onKeyDown={focusChain.onEnter(lineFocusKey(side, row.key, 'status'))}
                  >
                    {BKH.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <span className="dharra-form__inline">
                    {cell(side, row, 'god_code', { upper: true, help: { field: 'god_code', kind: 'godown' } })}
                    <button type="button" className="btn btn-xs" disabled={!editable} onClick={() => setHelp({ where: side, key: row.key, field: 'god_code', kind: 'godown' })}>?</button>
                  </span>
                </td>
                <td>
                  <span className="dharra-form__inline">
                    {cell(side, row, 'sup_code', { upper: true, help: { field: 'sup_code', kind: 'account' } })}
                    <button type="button" className="btn btn-xs" disabled={!editable} onClick={() => setHelp({ where: side, key: row.key, field: 'sup_code', kind: 'account' })}>?</button>
                  </span>
                </td>
                <td>{row.sup_name}</td>
                {receivedSide ? <td>{cell(side, row, 'qnty')}</td> : null}
                {receivedSide ? <td>{cell(side, row, 'packing')}</td> : null}
                {receivedSide ? null : <td>{cell(side, row, 'b_no')}</td>}
                {receivedSide ? null : <td>{cell(side, row, 'b_qty')}</td>}
                {receivedSide ? null : <td>{cell(side, row, 'b_wgt')}</td>}
                {receivedSide ? null : <td>{cell(side, row, 'qnty')}</td>}
                <td>{cell(side, row, 'weight')}</td>
                {receivedSide ? <td>{cell(side, row, 'b_no')}</td> : null}
                <td>{cell(side, row, 'rate')}</td>
                <td>
                  <span className="dharra-form__inline">
                    {cell(side, row, 'cost_code', { upper: true, help: { field: 'cost_code', kind: 'cost' } })}
                    <button type="button" className="btn btn-xs" disabled={!editable} onClick={() => setHelp({ where: side, key: row.key, field: 'cost_code', kind: 'cost' })}>?</button>
                  </span>
                </td>
                <td>{cell(side, row, 'detail', { wide: true })}</td>
                <td>{cell(side, row, 'bard_item_code1')}</td>
                <td>{cell(side, row, 'bard_qnty1')}</td>
                <td>{cell(side, row, 'lab_rate')}</td>
                <td>{cell(side, row, 'lab_amt')}</td>
                <td>{cell(side, row, 'stich_rate')}</td>
                <td>{cell(side, row, 'stich_amt')}</td>
                {receivedSide ? (
                  <td>
                    <input
                      className="form-input"
                      type="date"
                      value={row.exp_date || ''}
                      disabled={!editable}
                      ref={(el) => focusChain.register(lineFocusKey(side, row.key, 'exp_date'), el)}
                      onChange={(e) => onLine(side, row, 'exp_date', e.target.value)}
                      onKeyDown={focusChain.onEnter(lineFocusKey(side, row.key, 'exp_date'))}
                    />
                  </td>
                ) : (
                  <td>{cell(side, row, 'oth_amt')}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-sm" disabled={!editable || busy} onClick={() => setRows((rows) => [...rows, blankLine(side)])}>
        Add line
      </button>
    </div>
  );

  return (
    <div className="dharra-form voucher-entry-form">
      <GfasToolbar className="pb-entry-toolbar pb-entry-toolbar--single">
        <GfasToolbarBtn label="New" onClick={startNew} disabled={busy || !perms.canAdd} />
        <GfasToolbarBtn label="Edit" onClick={() => (perms.canEdit ? setMode('edit') : setErr('You Can Not Edit'))} disabled={busy || mode !== 'view' || !header.r_no || !perms.canEdit} />
        <GfasToolbarBtn label="Delete" variant="danger" onClick={remove} disabled={busy || mode !== 'view' || !header.r_no || !perms.canDelete} />
        <GfasToolbarBtn icon="print" label="Print" onClick={() => setPrintTarget({ rDate: header.r_date, rNo: header.r_no })} disabled={busy || mode === 'new' || !header.r_no} />
        <GfasToolbarBtn label="Save" variant="primary" onClick={save} disabled={busy || !editable} />
        <GfasToolbarBtn icon="list" label="List" onClick={runList} disabled={busy} />
        <GfasToolbarBtn icon="voucher" label="Posting" onClick={() => setPostingOpen(true)} disabled={busy || mode === 'new' || !header.r_no} />
        <GfasToolbarBtn
          icon="checklist"
          label="Checklist"
          onClick={() => {
            if (typeof onOpenChecklist === 'function') {
              onOpenChecklist({
                sdt: header.r_date,
                edt: header.r_date,
                sno: header.r_no || '',
                eno: header.r_no || '',
              });
              return;
            }
            setListTab('lines');
            void runList();
          }}
          disabled={busy}
        />
        <GfasToolbarBtn icon="close" label="Close" onClick={onBack} />
      </GfasToolbar>

      {err ? <p className="dharra-msg dharra-msg--err">{err}</p> : null}
      {status ? <p className="dharra-msg">{status}</p> : null}

      <div className="dharra-form__head">
        <div className="dharra-form__field">
          <label>Vr.Date</label>
          <VoucherDmyDateInput
            valueYmd={header.r_date}
            disabled={!editable || busy}
            minYmd={fy.fyMinYmd}
            maxYmd={fy.fyMaxYmd}
            inputRef={(el) => focusChain.register('hdr-date', el)}
            onKeyDown={focusChain.onEnter('hdr-date')}
            onChangeYmd={(v) => {
              setHead('r_date', v);
              if (mode === 'new') void refreshNo(v);
            }}
          />
        </div>
        <div className="dharra-form__field">
          <label>Vr.No.</label>
          <input className="form-input" value={header.r_no} disabled={!editable || busy} ref={(el) => focusChain.register('hdr-no', el)} onKeyDown={focusChain.onEnter('hdr-no')} onChange={(e) => setHead('r_no', e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="dharra-form__field">
          <label>Ref.No.</label>
          <input className="form-input" value={header.ref_no} disabled={!editable || busy} ref={(el) => focusChain.register('hdr-ref', el)} onKeyDown={focusChain.onEnter('hdr-ref')} onChange={(e) => setHead('ref_no', e.target.value)} />
        </div>
        <div className="dharra-form__field">
          <label>Veh.No.</label>
          <input className="form-input" value={header.truck_no} disabled={!editable || busy} ref={(el) => focusChain.register('hdr-truck', el)} onKeyDown={focusChain.onEnter('hdr-truck')} onChange={(e) => setHead('truck_no', e.target.value)} />
        </div>
        <div className="dharra-form__field">
          <label>Labour Code</label>
          <span className="dharra-form__inline">
            <input
              className="form-input"
              value={header.labour_code}
              disabled={!editable || busy}
              ref={(el) => focusChain.register('hdr-labour', el)}
              onKeyDown={(e) => {
                if (e.key === 'F1') {
                  e.preventDefault();
                  setHelp({ where: 'header', field: 'labour_code', nameField: 'labour_name', kind: 'account' });
                  return;
                }
                focusChain.onEnter('hdr-labour')(e);
              }}
              onChange={(e) => setHead('labour_code', e.target.value.toUpperCase())}
            />
            <button type="button" className="btn btn-xs" tabIndex={-1} disabled={!editable} onClick={() => setHelp({ where: 'header', field: 'labour_code', nameField: 'labour_name', kind: 'account' })}>?</button>
          </span>
        </div>
        <div className="dharra-form__field">
          <label>Name</label>
          <span className="dharra-form__name">{header.labour_name || '—'}</span>
        </div>
        <div className="dharra-form__field">
          <label>Sticher Code</label>
          <span className="dharra-form__inline">
            <input
              className="form-input"
              value={header.sticher_code}
              disabled={!editable || busy}
              ref={(el) => focusChain.register('hdr-sticher', el)}
              onKeyDown={(e) => {
                if (e.key === 'F1') {
                  e.preventDefault();
                  setHelp({ where: 'header', field: 'sticher_code', nameField: 'sticher_name', kind: 'account' });
                  return;
                }
                focusChain.onEnter('hdr-sticher')(e);
              }}
              onChange={(e) => setHead('sticher_code', e.target.value.toUpperCase())}
            />
            <button type="button" className="btn btn-xs" tabIndex={-1} disabled={!editable} onClick={() => setHelp({ where: 'header', field: 'sticher_code', nameField: 'sticher_name', kind: 'account' })}>?</button>
          </span>
          <span className="dharra-form__name">{accountName(header.sticher_code) || header.sticher_name || '—'}</span>
        </div>
        <div className="dharra-form__field">
          <label>Fgt.</label>
          <input className="form-input" value={header.e_labour} disabled={!editable || busy} ref={(el) => focusChain.register('hdr-fgt', el)} onKeyDown={focusChain.onEnter('hdr-fgt')} onChange={(e) => setHead('e_labour', e.target.value)} />
        </div>
        <div className="dharra-form__field">
          <label>Fgt.dr.code</label>
          <span className="dharra-form__inline">
            <input
              className="form-input"
              value={header.l_d_code}
              disabled={!editable || busy}
              ref={(el) => focusChain.register('hdr-ldr', el)}
              onKeyDown={(e) => {
                if (e.key === 'F1') {
                  e.preventDefault();
                  setHelp({ where: 'header', field: 'l_d_code', nameField: 'l_d_name', kind: 'account' });
                  return;
                }
                focusChain.onEnter('hdr-ldr')(e);
              }}
              onChange={(e) => setHead('l_d_code', e.target.value.toUpperCase())}
            />
            <button type="button" className="btn btn-xs" tabIndex={-1} disabled={!editable} onClick={() => setHelp({ where: 'header', field: 'l_d_code', nameField: 'l_d_name', kind: 'account' })}>?</button>
          </span>
          <span className="dharra-form__name">{accountName(header.l_d_code) || header.l_d_name || '—'}</span>
        </div>
        <div className="dharra-form__field">
          <label>Cr.Code</label>
          <span className="dharra-form__inline">
            <input
              className="form-input"
              value={header.l_c_code}
              disabled={!editable || busy}
              ref={(el) => focusChain.register('hdr-lcr', el)}
              onKeyDown={(e) => {
                if (e.key === 'F1') {
                  e.preventDefault();
                  setHelp({ where: 'header', field: 'l_c_code', nameField: 'l_c_name', kind: 'account' });
                  return;
                }
                focusChain.onEnter('hdr-lcr')(e);
              }}
              onChange={(e) => setHead('l_c_code', e.target.value.toUpperCase())}
            />
            <button type="button" className="btn btn-xs" tabIndex={-1} disabled={!editable} onClick={() => setHelp({ where: 'header', field: 'l_c_code', nameField: 'l_c_name', kind: 'account' })}>?</button>
          </span>
          <span className="dharra-form__name">{accountName(header.l_c_code) || header.l_c_name || '—'}</span>
        </div>
        <div className="dharra-form__field dharra-form__field--wide">
          <label>Detail</label>
          <input className="form-input" value={header.remarks} disabled={!editable || busy} ref={(el) => focusChain.register('hdr-remarks', el)} onKeyDown={focusChain.onEnter('hdr-remarks')} onChange={(e) => setHead('remarks', e.target.value)} />
        </div>
        {mode === 'edit' ? (
          <div className="dharra-form__field dharra-form__field--wide">
            <label>Mod. Reason</label>
            <input className="form-input" value={header.mod_reason} ref={(el) => focusChain.register('hdr-reason', el)} onKeyDown={focusChain.onEnter('hdr-reason')} onChange={(e) => setHead('mod_reason', e.target.value)} />
          </div>
        ) : null}
      </div>

      {renderGrid('issue', issue, setIssue, false)}
      {renderGrid('received', received, setReceived, true)}

      <p className="dharra-totals">
        <span>Issue Qty {fmt(totals.iq, 0)}</span>
        <span>Wgt {fmt(totals.iw)}</span>
        <span>Amt {fmt(totals.ia, 2)}</span>
        <span>Lab {fmt(totals.il, 2)}</span>
        <span>Rec Qty {fmt(totals.rq, 0)}</span>
        <span>Wgt {fmt(totals.rw)}</span>
        <span>Amt {fmt(totals.ra, 2)}</span>
        <span>Lab {fmt(totals.rl, 2)}</span>
      </p>

      {listOpen ? (
        <div className="voucher-help-modal" role="dialog" aria-modal="true">
          <button type="button" className="voucher-help-modal__backdrop" aria-label="Close list" onClick={() => setListOpen(false)} />
          <div className="dharra-list voucher-help-modal__panel">
            <div className="dharra-form__head">
              <div className="dharra-form__field">
                <label>From</label>
                <VoucherDmyDateInput valueYmd={listFrom} onChangeYmd={setListFrom} />
              </div>
              <div className="dharra-form__field">
                <label>To</label>
                <VoucherDmyDateInput valueYmd={listTo} onChangeYmd={setListTo} />
              </div>
              <div className="dharra-form__field">
                <label>&nbsp;</label>
                <button type="button" className="btn btn-sm" onClick={runList} disabled={busy}>Show</button>
              </div>
              <div className="dharra-form__field">
                <label>&nbsp;</label>
                <button type="button" className="btn btn-sm" onClick={() => setListTab(listTab === 'vouchers' ? 'lines' : 'vouchers')}>
                  {listTab === 'vouchers' ? 'Line list' : 'Voucher list'}
                </button>
              </div>
            </div>
            <div className="dharra-list__body">
              {listTab === 'vouchers' ? (
                <table className="dharra-grid">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>No.</th>
                      <th>Labour</th>
                      <th>Ref</th>
                      <th>Vehicle</th>
                      <th>Issue Qty</th>
                      <th>Issue Wgt</th>
                      <th>Rec Qty</th>
                      <th>Rec Wgt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vouchers.map((v) => (
                      <tr
                        key={`${v.r_date}-${v.r_no}`}
                        className={picked?.r_date === v.r_date && String(picked?.r_no) === String(v.r_no) ? 'dharra-list__row--picked' : ''}
                        onClick={() => setPicked({ r_date: v.r_date, r_no: v.r_no })}
                        onDoubleClick={() => {
                          setListOpen(false);
                          void loadRecord(v.r_no, v.r_date);
                        }}
                      >
                        <td>{v.r_date_dmy}</td>
                        <td>{v.r_no}</td>
                        <td>{v.labour_name}</td>
                        <td>{v.ref_no}</td>
                        <td>{v.truck_no}</td>
                        <td>{fmt(v.issue_qty, 0)}</td>
                        <td>{fmt(v.issue_wgt)}</td>
                        <td>{fmt(v.rec_qty, 0)}</td>
                        <td>{fmt(v.rec_wgt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="dharra-grid">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>No.</th>
                      <th>Item</th>
                      <th>Name</th>
                      <th>Party</th>
                      <th>I.Qty</th>
                      <th>I.Wgt</th>
                      <th>R.Qty</th>
                      <th>R.Wgt</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((ln, i) => (
                      <tr
                        key={`${ln.r_date}-${ln.r_no}-${ln.trn_no}-${i}`}
                        className={picked?.r_date === ln.r_date && String(picked?.r_no) === String(ln.r_no) ? 'dharra-list__row--picked' : ''}
                        onClick={() => setPicked({ r_date: ln.r_date, r_no: ln.r_no })}
                        onDoubleClick={() => {
                          setListOpen(false);
                          void loadRecord(ln.r_no, ln.r_date);
                        }}
                      >
                        <td>{ln.r_date_dmy}</td>
                        <td>{ln.r_no}</td>
                        <td>{ln.item_code}</td>
                        <td>{ln.item_name}</td>
                        <td>{ln.sup_name}</td>
                        <td>{fmt(ln.i_qnty, 0)}</td>
                        <td>{fmt(ln.i_weight)}</td>
                        <td>{fmt(ln.r_qnty, 0)}</td>
                        <td>{fmt(ln.r_weight)}</td>
                        <td>{ln.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {err ? <p className="dharra-msg dharra-msg--err">{err}</p> : null}
            <div className="dharra-list__actions">
              <button type="button" className="btn btn-sm" onClick={openPicked} disabled={busy || !picked}>Open</button>
              <button type="button" className="btn btn-sm" onClick={() => void editPicked()} disabled={busy || !picked || !perms.canEdit}>Edit</button>
              <button type="button" className="btn btn-sm" onClick={() => void deletePicked()} disabled={busy || !picked || !perms.canDelete}>Delete</button>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setPrintTarget({ rDate: picked.r_date, rNo: picked.r_no })} disabled={busy || !picked}>Print</button>
              <button type="button" className="btn btn-sm" onClick={() => setListOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      ) : null}

      <DharraPrintMenu
        open={Boolean(printTarget)}
        apiBase={apiBase}
        formData={formData}
        userName={userName}
        compCode={compCode}
        compUid={compUid}
        accounts={accounts}
        rDate={printTarget?.rDate}
        rNo={printTarget?.rNo}
        onClose={() => setPrintTarget(null)}
      />

      <VoucherGridHelpModal
        open={lotHelp.open}
        title={lotHelp.allItems ? 'Lothlp — All stock (lot wise)' : 'Lothlp — Lot help (F1)'}
        hint={
          lotHelp.allItems
            ? 'All items with lot balance · search item or pick a lot · Refresh reloads'
            : lotHelp.item_code
              ? `Item ${lotHelp.item_code} · if no stock, Refresh shows all lots · Item search to change item`
              : 'Search an item or Refresh to load all lot-wise stock · Enter picks'
        }
        panelClassName="voucher-help-modal__panel--lothlp"
        searchPlaceholder="Search B_no, SCODE, item, lot, remarks…"
        columns={LOT_HELP_COLUMNS}
        rows={lotHelp.rows}
        loading={lotHelp.loading}
        error={lotHelp.error}
        toolbar={
          <div className="sb-lot-help-toolbar">
            <span>Item: <strong>{lotHelp.allItems ? 'All' : lotHelp.item_code || '—'}</strong></span>
            <button type="button" className="btn btn-secondary sb-lot-help-toolbar__btn" disabled={lotHelp.loading} onClick={() => setLotItemHelpOpen(true)}>
              Item search
            </button>
            <button
              type="button"
              className="btn btn-secondary sb-lot-help-toolbar__btn"
              disabled={lotHelp.loading}
              onClick={() => {
                const row = (lotHelp.side === 'received' ? received : issue).find((r) => r.key === lotHelp.key);
                if (row) void openLotHelp(lotHelp.side, row, { allItems: true });
              }}
            >
              {lotHelp.loading ? 'Refreshing…' : 'Refresh (all stock)'}
            </button>
          </div>
        }
        onSelect={applyLotPick}
        onClose={() => {
          if (lotItemHelpOpen) return;
          setLotHelp((s) => ({ ...s, open: false }));
          if (lotHelp.key) window.setTimeout(() => focusChain.focusKey(lineFocusKey(lotHelp.side, lotHelp.key, 'lot')), 0);
        }}
      />
      <VoucherItemHelpModal
        open={lotHelp.open && lotItemHelpOpen}
        title="Item search (for lot help)"
        items={items}
        unifiedSearch
        className="voucher-help-modal--nested"
        onSelect={(item) => {
          const code = String(item?.item_code ?? item?.ITEM_CODE ?? '').trim();
          const name = String(item?.item_name ?? item?.ITEM_NAME ?? '').trim();
          const row = (lotHelp.side === 'received' ? received : issue).find((r) => r.key === lotHelp.key);
          if (row) {
            patchLine(lotHelp.side, row.key, { item_code: code, item_name: name });
            setLotItemHelpOpen(false);
            void openLotHelp(lotHelp.side, { ...row, item_code: code, sup_code: row.sup_code }, { item_code: code, allItems: false });
          }
        }}
        onClose={() => setLotItemHelpOpen(false)}
      />
      <VoucherItemHelpModal
        open={help?.kind === 'item'}
        title="Item help (F1)"
        items={items}
        unifiedSearch
        onSelect={(item) => applyHelp(String(item?.item_code ?? ''), item?.item_name || '')}
        onClose={() => setHelp(null)}
      />
      <VoucherAccountHelpModal
        open={help?.kind === 'account'}
        title="Account help (F1)"
        accounts={accounts}
        onSelect={(code) => {
          const found = accounts.find((a) => String(a.CODE ?? a.code ?? '').trim() === String(code ?? '').trim());
          applyHelp(String(code ?? ''), found?.NAME || found?.name || '');
        }}
        onClose={() => setHelp(null)}
      />
      <PurchaseBillPostingModal
        open={postingOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        apiPath="/api/dharra/posting"
        ariaLabel="Dharra posting"
        billType="D"
        rDate={header.r_date}
        rNo={header.r_no}
        onClose={() => setPostingOpen(false)}
      />
      <VoucherGridHelpModal
        open={help?.kind === 'godown' || help?.kind === 'cost'}
        title={help?.kind === 'cost' ? 'Cost help' : 'Godown help'}
        columns={help?.kind === 'cost' ? COST_COLS : GOD_COLS}
        rows={help?.kind === 'cost' ? costs : godowns}
        onSelect={(row) => {
          if (help?.kind === 'cost') applyHelp(String(row.cost_code || ''), row.cost_name || '');
          else applyHelp(String(row.god_code || ''), row.god_name || '');
        }}
        onClose={() => setHelp(null)}
      />
    </div>
  );
}
