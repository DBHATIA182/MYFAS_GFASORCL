import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import VoucherAccountHelpModal from './VoucherAccountHelpModal';
import MasterPartyCreateModal, { fetchMasterAccountRow } from './MasterPartyCreateModal';
import VoucherGridHelpModal from './VoucherGridHelpModal';
import VoucherItemHelpModal from './VoucherItemHelpModal';
import ModuleRightsPanel from './ModuleRightsPanel';
import SaleBillToolbar from './SaleBillToolbar';
import SaleBillPrintModal from './SaleBillPrintModal';
import PurchaseBillPostingModal from './PurchaseBillPostingModal';
import SaleBillTabContent, { SaleBillTabBar, SB_TAB, getSbTabList } from './SaleBillTabContent';
import { toInputDateString, toOracleDate, toOracleDateFromAny } from '../utils/dateFormat';
import { createEnterFocusChain } from '../utils/enterFocusChain';
import {
  defaultDocDateInFinYear,
  finYearDateErrorMessage,
  resolveSaleEntryFinYear,
} from '../utils/saleEntryFinYear';
import {
  num,
  recalcLine,
  applyVfpNegStockGuard,
  VFP_NEG_STOCK_COL_KEYS,
  sumSaleGrid,
  applyItemmastToLine,
  applyDaneAmtCal,
  applyPaplooCal,
  recalcExpenseSummary,
  getExpenseSummaryFocusKeys,
  getOthExpensesFocusKeys,
  getBillExpensesFocusKeys,
  validateSaleLedgerExpenseCodes,
} from '../utils/saleBillCalc';
import { getVisibleSaleGridColumns } from './SaleBillGridPanel';
import '../styles/voucherEntryForm.css';
import '../styles/gfasToolbar.css';
import '../styles/saleBillForm.css';

const GOD_HELP_COLUMNS = [
  { key: 'god_code', label: 'Code' },
  { key: 'god_name', label: 'Name' },
];
const COST_HELP_COLUMNS = [
  { key: 'cost_code', label: 'Code' },
  { key: 'cost_name', label: 'Name' },
];
const SO_HELP_COLUMNS = [
  { key: 'so_no', label: 'So.No' },
  { key: 'so_date', label: 'Date' },
  { key: 'item_code', label: 'Item' },
  { key: 'item_name', label: 'Name' },
  { key: 'b_qty', label: 'Bal.Qty' },
  { key: 'rate', label: 'Rate' },
];
const CH_HELP_COLUMNS = [
  { key: 'ch_no', label: 'Ch.No' },
  { key: 'ch_date', label: 'Date' },
  { key: 'item_code', label: 'Item' },
  { key: 'item_name', label: 'Name' },
  { key: 'b_qty', label: 'Bal.Qty' },
];
/** VFP Lothlp browse columns (sale_gst). */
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
  {
    key: 'b_wgt',
    label: 'Bwgt',
    align: 'right',
    format: (v) => (v == null || v === '' ? '' : Number(v).toFixed(3)),
  },
  { key: 'remarks', label: 'Remarks' },
  { key: 'rate', label: 'Rate', align: 'right' },
  { key: 'msup_name', label: 'Msup_name' },
];
const DANE_HELP_COLUMNS = [
  { key: 'dane', label: 'Dane' },
  { key: 'bags', label: 'Bags', align: 'right' },
  { key: 'katta', label: 'Katta', align: 'right' },
  { key: 'hkatta', label: 'HKatta', align: 'right' },
];
const BILL_LIST_COLUMNS = [
  { key: 'bill_no', label: 'Bill.No' },
  { key: 'bill_date', label: 'Date' },
  { key: 'code', label: 'Code' },
  { key: 'party_name', label: 'Party' },
  { key: 'bill_amt', label: 'Amount' },
];

const reqOpts = { withCredentials: true, timeout: 120000 };

function fmtAmt(v) {
  return num(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtWgt(v) {
  return num(v).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

/** Try each API path in order — lets the frontend land ahead of a still-in-progress backend. */
async function getWithFallback(paths, params) {
  let lastErr;
  for (const url of paths) {
    try {
      return await axios.get(url, { params, ...reqOpts });
    } catch (err) {
      lastErr = err;
      if (err.response && err.response.status !== 404) throw err;
    }
  }
  throw lastErr;
}

function sameLineKey(a, b) {
  return a != null && b != null && String(a) === String(b);
}

function asLineText(v) {
  if (v == null || v === '') return '';
  return String(v).trim();
}

function emptyLine(key = 1, billDate = '') {
  return {
    key,
    trn_no: key,
    so_no: '',
    ch_no: '',
    item_code: '',
    item_name: '',
    lot: '',
    status: 'B',
    b_no: '',
    god_code: '',
    god_name: '',
    sup_code: '',
    sname: '',
    marka: '',
    qnty: '',
    packing: '',
    g_weight: '',
    d_weight: '',
    weight: '',
    weight_manual: false,
    b_qty: '',
    b_wgt: '',
    unit_type: '',
    s_rate: '',
    usd_rate: '',
    usd_amt: '',
    rate: '',
    amount: '',
    comm_per: '',
    brok_per: '',
    comm_cal: 1,
    brok_cal: 1,
    commission: '',
    brokerage: '',
    dane: '',
    dane_wgt: '',
    dane_amt: '',
    item_cat: '',
    paploo1: '',
    paploo2: '',
    paploo3: '',
    paploo4: '',
    paploo5: '',
    p_amt1: '',
    p_amt2: '',
    p_amt3: '',
    p_amt4: '',
    p_amt5: '',
    cal: 1,
    e_d: '',
    e_damt: '',
    s_exp1: '',
    s_exp2: '',
    s_exp3: '',
    dis_per: '',
    dis_amt: '',
    bard_per: '',
    bard_amt: '',
    lab_per: '',
    lab_amt: '',
    fgt_amt: '',
    ins_amt: '',
    oth_amt: '',
    m_arh_per: '',
    m_arh_amt: '',
    m_dharmada_per: '',
    m_dharmada_amt: '',
    cgst_per: '',
    cgst_amt: '',
    sgst_per: '',
    sgst_amt: '',
    igst_per: '',
    igst_amt: '',
    cost_code: '',
    // VFP default: SUP_DATE = bill_date
    sup_date: billDate || '',
    bard_item_code: '',
    bard_item_name: '',
  };
}

function emptyOthExpFields(ctx = {}) {
  const o = {};
  for (let i = 1; i <= 10; i += 1) {
    o[`oth_exp${i}`] = '';
    // VFP sale_gst init: OTH_CD1–5 = G_OTH_CD1–5; 6–10 blank
    o[`oth_cd${i}`] =
      i <= 5
        ? String(ctx[`G_OTH_CD${i}`] ?? ctx[`oth_cd${i}`] ?? '').trim().toUpperCase()
        : '';
  }
  return o;
}

function emptyFooter(ctx = {}) {
  const code = (...vals) => {
    for (const v of vals) {
      const s = String(v ?? '').trim().toUpperCase();
      if (s && s !== '0') return s;
    }
    return '';
  };
  return {
    labour: '',
    labour_code: code(ctx.G_LABCD, ctx.G_LAB_CODE, ctx.labour_code),
    freight: '',
    freight_code: code(ctx.G_FGTCD, ctx.G_FGT_CODE, ctx.freight_code),
    ins: '',
    ins_code: code(ctx.G_INS_CODE, ctx.ins_code),
    comm_per: '',
    comm_amt: '',
    comm_code: code(ctx.G_COMM_CODE, ctx.comm_code),
    brok_per: '',
    brok_amt: '',
    brok_code: code(ctx.G_DALALI_CODE, ctx.brok_code),
    arh_per: '',
    arh_amt: '',
    arh_code: code(ctx.G_ARH_CODE, ctx.arh_code),
    ...emptyOthExpFields(ctx),
    oth_exp: '',
    oth_code: code(ctx.G_OTH_CD1, ctx.oth_code),
    round_off: '',
    dis_code: code(ctx.dis_code),
    cgst_code: code(ctx.G_CGST_CODE, ctx.cgst_code),
    sgst_code: code(ctx.G_SGST_CODE, ctx.sgst_code),
    igst_code: code(ctx.G_IGST_CODE, ctx.igst_code),
    tds_on_amt: '',
    tds_on_manual: false,
    tds_per: '',
    tds_amt: '',
    tds_code: code(ctx.G_TDS_CODE, ctx.tds_code),
    rl_type: '',
    dane_code: '',
    p_code1: '',
    p_code2: '',
    p_code3: '',
    p_code5: '',
    p_amt1: '',
    p_amt2: '',
    p_amt3: '',
    p_amt5: '',
    tot_wgt: '',
    tot_fgt: '',
    adv_fgt: '',
    to_pay: '',
    e_lab_rate: '',
    e_lab_cal: '',
    e_lab_amt: '',
    l_d_code: '',
    l_c_code: '',
    l_dane: '',
    l_dane_code: '',
    l_dane_amt: '',
    l_dane_wgt: '',
    l_cd_per: '',
    l_cd_code: '',
    l_cd_amt: '',
    l_ch_per: '',
    l_ch_code: '',
    l_ch_amt: '',
    l_qc_per: '',
    l_qc_code: '',
    l_qc_amt: '',
    ld_per: '',
    ld_code: '',
    ld_amt: '',
    saleman: '',
    disp_from: '',
    irn_no: '',
    ack_no: '',
    eway_bill_no: '',
    eway_date: '',
    eway_valid: '',
    qr_code: '',
    eway_reason: '',
    eway_close: '',
  };
}

function emptyHeader(billDate = '', docType = 'SL') {
  const kind = String(docType).trim().toUpperCase();
  const isExport = kind === 'SE' || kind === 'ER';
  return {
    bill_date: billDate,
    bill_no: '',
    b_type: isExport ? 'E' : 'N',
    conv_rate: '',
    v_date: billDate,
    due: '',
    int_type: '',
    code: '',
    party_name: '',
    party_city: '',
    gst_no: '',
    pan: '',
    cur_bal: '',
    l_c: 'L',
    b_code: '',
    bk_name: '',
    delv_code: '',
    delv_name: '',
    gr_no: '',
    tpt: '',
    truck: '',
    form: '',
    remarks: '',
    sb_no: '',
    sb_date: '',
    sb_type: '',
  };
}

/**
 * OTH_EXP n visibility from SALEFORM_GST S_NO=0 rows.
 * HIDE_COL='Y' → hide; missing row → show (entry always available).
 */
function visibleOthExpFromCtx(ctx) {
  const rows = Array.isArray(ctx?.header_fields) ? ctx.header_fields : [];
  if (!rows.length) return null; // show all 1–10
  const hide = new Set();
  for (const r of rows) {
    const f = String(r.F_NAME ?? r.f_name ?? '').trim().toUpperCase();
    const m = /^OTH_EXP(\d{1,2})$/.exec(f);
    if (!m) continue;
    const n = Number(m[1]);
    if (n < 1 || n > 10) continue;
    if (String(r.HIDE_COL ?? r.hide_col ?? 'N').trim().toUpperCase() === 'Y') hide.add(n);
  }
  if (!hide.size) return null;
  return Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => !hide.has(n));
}

export default function SaleBillEntryForm({ apiBase, formData, userName, onBack, onOpenChecklist, saleDocType = 'SL' }) {
  const rawDocType = String(saleDocType).trim().toUpperCase();
  const docType = rawDocType === 'CN' || rawDocType === 'SE' || rawDocType === 'ER' ? rawDocType : 'SL';
  const isReturn = docType === 'CN';
  const isExportReturn = docType === 'ER';
  const asksAgainstBill = isReturn || isExportReturn;
  const isExport = docType === 'SE' || isExportReturn;
  const defaultBt = isExport ? 'E' : 'N';
  const docLabel = isExportReturn ? 'Export sale return' : isReturn ? 'Sale return' : isExport ? 'Export sale' : 'Sale bill';
  const docTitle = isExportReturn ? 'Export Sale Return' : isReturn ? 'Sale Return' : isExport ? 'Export Sale' : 'Sale Bill';
  const compCode = formData?.comp_code ?? formData?.COMP_CODE;
  const compUid = formData?.comp_uid ?? formData?.COMP_UID;
  const compYear = formData?.comp_year ?? formData?.COMP_YEAR ?? 0;

  const fy = useMemo(() => resolveSaleEntryFinYear(formData), [formData]);
  const fyMinYmd = fy.fyMinYmd;
  const fyMaxYmd = fy.fyMaxYmd;
  const defaultDocDate = useMemo(
    () => toInputDateString(defaultDocDateInFinYear(fyMinYmd, fyMaxYmd)),
    [fyMinYmd, fyMaxYmd]
  );

  const focusChain = useMemo(() => createEnterFocusChain(), []);

  const [mode, setMode] = useState('view');
  const [header, setHeader] = useState(() => emptyHeader(defaultDocDate, docType));
  const [footer, setFooter] = useState(() => emptyFooter());
  const [lines, setLines] = useState(() => [emptyLine(1, defaultDocDate), emptyLine(2, defaultDocDate)]);
  const [ctx, setCtx] = useState({ wgt_kq: 'W', sale_cal: 'W', grid_columns: [] });
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [parties, setParties] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [items, setItems] = useState([]);
  const [godowns, setGodowns] = useState([]);
  const [markas, setMarkas] = useState([]);
  const [daneTypes, setDaneTypes] = useState([]);
  const [sbPerms, setSbPerms] = useState(null);
  const [partyPerms, setPartyPerms] = useState(null);
  const [masterPartyEditRow, setMasterPartyEditRow] = useState(null);
  const [masterPartyEditTarget, setMasterPartyEditTarget] = useState('');
  const [permLoading, setPermLoading] = useState(true);
  const [permErr, setPermErr] = useState('');

  const [helpField, setHelpField] = useState(null);
  const [itemHelpLine, setItemHelpLine] = useState(null);
  const [supHelpLine, setSupHelpLine] = useState(null);
  const [godHelpLine, setGodHelpLine] = useState(null);
  const [costHelp, setCostHelp] = useState({ open: false, line: null, rows: [], loading: false, error: '' });
  const [markaHelpLine, setMarkaHelpLine] = useState(null);
  const [daneHelp, setDaneHelp] = useState({ open: false, line: null, rows: [], loading: false, error: '' });
  const [soHelp, setSoHelp] = useState({ open: false, line: null, rows: [], loading: false, error: '' });
  const [chHelp, setChHelp] = useState({ open: false, line: null, rows: [], loading: false, error: '' });
  const [lotHelp, setLotHelp] = useState({
    open: false,
    line: null,
    rows: [],
    loading: false,
    error: '',
    item_code: '',
    allItems: false,
  });
  const [lotItemHelpOpen, setLotItemHelpOpen] = useState(false);
  const lotHelpOptsRef = useRef({ line: null, item_code: '', allItems: false });
  const costHelpRowsRef = useRef([]);
  const [billListOpen, setBillListOpen] = useState(false);
  const [invAsk, setInvAsk] = useState({ open: false, rows: [], loading: false, error: '', picked: {} });
  const [billListRows, setBillListRows] = useState([]);
  const [billListLoading, setBillListLoading] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [postingOpen, setPostingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(SB_TAB.HEADER);
  const [uiLocked, setUiLocked] = useState(false);

  const lineKeyRef = useRef(3);
  const newBtnRef = useRef(null);
  const entryFocusDoneRef = useRef(false);
  const lastBillLookupRef = useRef('');
  const helpReturnFocusRef = useRef(null);
  const billDateBlurTaskRef = useRef(null);

  const apiParams = useMemo(
    () => ({ comp_code: compCode, comp_uid: compUid, user_name: userName }),
    [compCode, compUid, userName]
  );

  const editable = mode === 'new' || mode === 'edit';
  /** Lock only B.Type / Bill No after number is assigned — Bill Date must stay editable (VFP order). */
  const docNoLocked = uiLocked || mode === 'edit' || (mode === 'new' && !!String(header.bill_no ?? '').trim());
  const dateEditable = !busy && !uiLocked && mode !== 'edit';
  const sbTabs = useMemo(() => getSbTabList(), []);

  const visibleColumns = useMemo(() => {
    const cols = getVisibleSaleGridColumns(ctx?.grid_columns || [], { ctx });
    if (!isExport) return cols;
    const withoutUsd = cols.filter((c) => c.key !== 'usd_rate' && c.key !== 'usd_amt');
    const rateIdx = withoutUsd.findIndex((c) => c.key === 'rate');
    const at = rateIdx >= 0 ? rateIdx : withoutUsd.length;
    withoutUsd.splice(at, 0, { key: 'usd_rate', colName: 'USD_RATE', label: 'Usd Rate', sNo: 16.5 }, { key: 'usd_amt', colName: 'USD_AMT', label: 'Usd Amt', sNo: 16.6 });
    return withoutUsd;
  }, [ctx, isExport]);
  const visibleOthExp = useMemo(() => visibleOthExpFromCtx(ctx), [ctx]);

  useEffect(() => {
    if (!isExport || !editable) return;
    const conv = num(header.conv_rate);
    if (!conv) return;
    setLines((prev) => {
      let changed = false;
      const next = prev.map((ln) => {
        const usd = num(ln.usd_rate);
        if (!usd) return ln;
        if (mode !== 'new' && num(ln.rate)) return ln;
        const rate = String(Math.round(usd * conv * 100) / 100);
        if (String(ln.rate ?? '') === rate) return ln;
        changed = true;
        return recalcLine({ ...ln, rate }, { ...ctx, mode }, { mode, skipStockCheck: true });
      });
      return changed ? next : prev;
    });
  }, [ctx, editable, header.conv_rate, isExport, mode]);

  const totals = useMemo(
    () =>
      sumSaleGrid(lines, footer, {
        ...ctx,
        bk_code: header.b_code,
        b_code: header.b_code,
        brok_trf: ctx.brok_trf ?? ctx.G_BROK_TRF,
        self_dalal_code: ctx.self_dalal_code ?? ctx.G_SELF_DALAL_CODE,
        arhat_type: ctx.arhat_type ?? ctx.G_ARHAT_TYPE,
      }),
    [lines, footer, ctx, header.b_code]
  );

  const godownHelpRows = useMemo(
    () =>
      (godowns || []).map((g) => ({
        _id: String(g.GOD_CODE ?? g.god_code ?? ''),
        god_code: String(g.GOD_CODE ?? g.god_code ?? '').trim(),
        god_name: String(g.GOD_NAME ?? g.god_name ?? '').trim(),
      })),
    [godowns]
  );

  const focusOrder = useMemo(() => {
    const keys = ['hdr-btype', 'hdr-billno', 'hdr-billdt', 'hdr-vdate', 'hdr-due', 'hdr-int_type', 'hdr-code', 'hdr-bk', 'hdr-delv'];
    for (const ln of lines) {
      for (const col of visibleColumns) {
        if (col.key === 'item_name' || col.key === 'sname') continue;
        keys.push(`ln-${ln.key}-${col.key}`);
      }
    }
    keys.push(...getOthExpensesFocusKeys(visibleOthExp));
    keys.push(...getExpenseSummaryFocusKeys());
    keys.push(...getBillExpensesFocusKeys());
    return keys;
  }, [lines, visibleColumns, visibleOthExp]);

  useEffect(() => {
    focusChain.setOrder(focusOrder);
  }, [focusChain, focusOrder]);

  const restoreHelpFocus = useCallback(() => {
    const key = helpReturnFocusRef.current;
    helpReturnFocusRef.current = null;
    if (!key) return;
    if (key.startsWith('hdr-')) setActiveTab(SB_TAB.HEADER);
    else if (key.startsWith('ln-')) setActiveTab(SB_TAB.GRID1);
    else if (key.startsWith('oe-')) setActiveTab(SB_TAB.OTH_EXP);
    else if (key.startsWith('ft-')) setActiveTab(SB_TAB.EXPENSES);
    else if (key.startsWith('be-')) setActiveTab(SB_TAB.BILL_EXP);
    // After a help pick, cursor goes to the NEXT column — never back to the same field.
    window.setTimeout(() => {
      if (!focusChain.focusAfterHelp(key)) {
        window.setTimeout(() => focusChain.focusAfterHelp(key), 80);
      }
    }, 80);
  }, [focusChain]);

  const openHelp = useCallback((helpKey, focusKey = null) => {
    if (focusKey) helpReturnFocusRef.current = focusKey;
    setHelpField(helpKey);
  }, []);

  const closeAccountHelp = useCallback(() => {
    setHelpField(null);
    restoreHelpFocus();
  }, [restoreHelpFocus]);

  useEffect(() => {
    if (permLoading || permErr || entryFocusDoneRef.current || !sbPerms?.canOpen) return;
    entryFocusDoneRef.current = true;
    window.setTimeout(() => focusChain.focusKey('hdr-btype'), 80);
  }, [focusChain, permErr, permLoading, sbPerms?.canOpen]);

  const closeHelpModals = useCallback(() => {
    helpReturnFocusRef.current = null;
    setHelpField(null);
    setItemHelpLine(null);
    setSupHelpLine(null);
    setGodHelpLine(null);
    setCostHelp((s) => ({ ...s, open: false }));
    setMarkaHelpLine(null);
    setDaneHelp((s) => ({ ...s, open: false }));
    setSoHelp((s) => ({ ...s, open: false }));
    setChHelp((s) => ({ ...s, open: false }));
    setLotHelp((s) => ({ ...s, open: false }));
    setLotItemHelpOpen(false);
  }, []);

  const loadLookups = useCallback(async () => {
    if (!compCode) return;
    if (compUid == null || String(compUid).trim() === '' || !String(userName || '').trim()) {
      setPermLoading(false);
      setPermErr('comp_uid and user_name are required');
      setSbPerms(null);
      return;
    }
    setPermLoading(true);
    setPermErr('');
    costHelpRowsRef.current = [];
    try {
      const permRes = await getWithFallback(
        [
          `${apiBase}/api/sale-bill-entry/user-permissions`,
          `${apiBase}/api/sale-bill-user-permissions`,
        ],
        {
          comp_uid: compUid,
          user_name: userName,
        }
      );
      const perms = permRes.data || {};
      setSbPerms(perms);
      if (!perms.canOpen) {
        setPermErr('Access Denied');
        return;
      }
      const params = { comp_code: compCode, comp_uid: compUid };
      const [ctxRes, itemsRes, partyRes, brokerRes, godRes, lookupRes, daneRes, acRes, partyPermRes] = await Promise.all([
        getWithFallback([`${apiBase}/api/sale-bill-entry/context`], params),
        axios.get(`${apiBase}/api/salelist-items`, { params }),
        axios.get(`${apiBase}/api/salelist-parties`, { params }),
        axios.get(`${apiBase}/api/salelist-brokers`, { params }),
        axios.get(`${apiBase}/api/purchaselist-godowns`, { params }),
        axios.get(`${apiBase}/api/sale-bill-lookups`, { params }).catch(() => ({ data: null })),
        axios.get(`${apiBase}/api/sale-bill-entry/dane-help`, { params }).catch(() => ({ data: [] })),
        axios
          .get(`${apiBase}/api/master-accounts`, { params: { ...params, sort: 'name_city' } })
          .catch(() => axios.get(`${apiBase}/api/accounts`, { params }).catch(() => ({ data: [] }))),
        axios
          .get(`${apiBase}/api/master-party-user-permissions`, {
            params: { comp_uid: compUid, user_name: userName || '' },
            ...reqOpts,
          })
          .catch(() => ({ data: null })),
      ]);
      setPartyPerms(partyPermRes.data || null);
      const c = ctxRes.data || {};
      const wgtRaw = String(c.wgt_kq ?? c.G_WGTKQ ?? 'K').trim().toUpperCase().slice(0, 1) || 'K';
      const kiranaExp = String(c.kirana_exp ?? c.G_KIRANA_EXP ?? 'N')
        .trim()
        .toUpperCase()
        .startsWith('Y')
        ? 'Y'
        : 'N';
      setCtx({
        ...c,
        wgt_kq: ['K', 'Q', 'X', 'W'].includes(wgtRaw) ? wgtRaw : 'K',
        sale_cal: String(c.sale_cal ?? c.G_SALE_CAL ?? 'W').trim().toUpperCase() === 'Q' ? 'Q' : 'W',
        neg_stock: String(c.neg_stock ?? c.G_NEG_STOCK ?? 'N').trim().toUpperCase() === 'Y' ? 'Y' : 'N',
        neg_stock_qw: String(c.neg_stock_qw ?? c.G_NEG_STOCK_QW ?? 'Q').trim().toUpperCase() === 'W' ? 'W' : 'Q',
        dane_less_paploo:
          String(c.dane_less_paploo ?? c.G_DANE_LESS_PAPLOO ?? 'N').trim().toUpperCase() === 'Y' ? 'Y' : 'N',
        kirana_exp: kiranaExp,
        G_KIRANA_EXP: kiranaExp,
        grid_columns: Array.isArray(c.grid_columns) ? c.grid_columns : [],
        header_fields: Array.isArray(c.header_fields) ? c.header_fields : [],
      });
      setFooter(emptyFooter(c));
      const lookupItems = Array.isArray(lookupRes.data?.items) ? lookupRes.data.items : [];
      setItems(lookupItems.length ? lookupItems : itemsRes.data || []);
      setParties(
        (partyRes.data || []).filter((p) =>
          String(p.CODE ?? p.code ?? '')
            .trim()
            .toUpperCase()
            .startsWith('C')
        )
      );
      setAccounts(Array.isArray(acRes.data) ? acRes.data : acRes.data?.rows || []);
      setBrokers(brokerRes.data || []);
      setGodowns(godRes.data || []);
      const markaRows = Array.isArray(lookupRes.data?.markas) ? lookupRes.data.markas : [];
      setMarkas(
        markaRows
          .map((r) => ({ marka: String(r.MARKA ?? r.marka ?? '').trim() }))
          .filter((r) => r.marka)
      );
      const daneRows = Array.isArray(daneRes.data) ? daneRes.data : daneRes.data?.rows || [];
      setDaneTypes(daneRows);
    } catch (err) {
      setPermErr(err.response?.data?.error || err.message || 'Could not load sale bill.');
      setSbPerms(null);
    } finally {
      setPermLoading(false);
    }
  }, [apiBase, compCode, compUid, userName]);

  useEffect(() => {
    loadLookups().catch(() => {});
  }, [loadLookups]);

  const applyLoaded = useCallback(
    (data) => {
      const h = data?.header || {};
      const curBal = Number(h.cur_bal);
      const partyCode = h.code || '';
      const partyHit = (parties || []).find(
        (a) => String(a.CODE ?? a.code ?? '').trim() === String(partyCode).trim()
      );
      const lcRaw = String(h.l_c ?? h.L_C ?? partyHit?.L_C ?? partyHit?.l_c ?? 'L')
        .trim()
        .toUpperCase()
        .slice(0, 1) || 'L';
      setHeader({
        bill_date: toInputDateString(h.bill_date) || defaultDocDate,
        bill_no: h.bill_no ? String(h.bill_no) : '',
        b_type: String(h.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N',
        v_date: toInputDateString(h.v_date) || defaultDocDate,
        due: h.due != null && h.due !== '' ? String(h.due) : '',
        code: partyCode,
        party_name: h.party_name || '',
        party_city: h.party_city || '',
        gst_no: h.gst_no || '',
        pan: h.pan || '',
        l_c: lcRaw === 'C' || lcRaw === 'I' ? lcRaw : 'L',
        cur_bal: h.cur_bal != null && h.cur_bal !== ''
          ? (Number.isFinite(curBal) ? curBal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(h.cur_bal))
          : '',
        b_code: String(h.bk_code || h.b_code || '').trim(),
        bk_name: h.bk_name || '',
        sb_no: h.sb_no != null && Number(h.sb_no) !== 0 ? String(h.sb_no) : '',
        sb_date: toInputDateString(h.sb_date) || '',
        sb_type: String(h.sb_type || '').trim().toUpperCase().slice(0, 1),
        conv_rate: h.conv_rate != null && Number(h.conv_rate) !== 0 ? String(h.conv_rate) : '',
        delv_code: h.delv_code || '',
        delv_name: h.delv_name || '',
        gr_no: h.gr_no || '',
        tpt: h.tpt || '',
        truck: h.truck || '',
        form: h.form || '',
        remarks: h.remarks || '',
        int_type: h.int_type != null ? String(h.int_type).trim().toUpperCase().slice(0, 1) : '',
      });
      setFooter((f) => {
        const next = {
          ...f,
          labour: h.labour != null ? String(h.labour) : '',
          labour_code: h.labour_code || h.labcd || f.labour_code,
          freight: h.freight != null ? String(h.freight) : '',
          freight_code: h.freight_code || h.fgtcd || f.freight_code,
          ins: h.ins != null ? String(h.ins) : '',
          ins_code: h.ins_code || f.ins_code,
          comm_per: h.comm_per != null ? String(h.comm_per) : '',
          comm_amt: h.comm_amt != null ? String(h.comm_amt) : '',
          comm_code: h.comm_code || f.comm_code,
          brok_per: h.brok_per != null ? String(h.brok_per) : '',
          brok_amt: h.brok_amt != null ? String(h.brok_amt) : '',
          brok_code: h.brok_code || f.brok_code,
          arh_per: h.arh_per != null ? String(h.arh_per) : '',
          arh_amt: h.arh_amt != null ? String(h.arh_amt) : '',
          arh_code: h.arh_code || f.arh_code,
          oth_exp: h.oth_exp != null ? String(h.oth_exp) : '',
          oth_code: h.oth_code || h.add_code || f.oth_code,
          round_off: h.round_off != null ? String(h.round_off) : '',
          dis_code: h.dis_code || f.dis_code,
          cgst_code: h.cgst_code || f.cgst_code,
          sgst_code: h.sgst_code || f.sgst_code,
          igst_code: h.igst_code || f.igst_code,
          tds_on_amt: h.tds_on_amt != null ? String(h.tds_on_amt) : '',
          tds_on_manual: h.tds_on_amt != null && Number(h.tds_on_amt) !== 0,
          tds_per: h.tds_per != null ? String(h.tds_per) : '',
          tds_amt: h.tds_amt != null ? String(h.tds_amt) : '',
          tds_code: h.tds_code || f.tds_code,
        };
        for (let i = 1; i <= 10; i += 1) {
          const ev = h[`oth_exp${i}`] ?? h[`OTH_EXP${i}`];
          const cv = h[`oth_cd${i}`] ?? h[`OTH_CD${i}`];
          next[`oth_exp${i}`] = ev != null && ev !== '' ? String(ev) : '';
          next[`oth_cd${i}`] = cv != null && String(cv).trim() !== '' ? String(cv).trim() : f[`oth_cd${i}`] || '';
        }
        const copyStr = (key, ...alts) => {
          for (const k of [key, ...alts]) {
            const v = h[k];
            if (v != null && v !== '') {
              next[key] = String(v);
              return;
            }
          }
        };
        copyStr('dane_code', 'DANE_CODE');
        copyStr('p_code1', 'P_CODE1');
        copyStr('p_code2', 'P_CODE2');
        copyStr('p_code3', 'P_CODE3');
        copyStr('p_code5', 'P_CODE5');
        copyStr('p_amt1', 'P_AMT1', 'T_PAMT1');
        copyStr('p_amt2', 'P_AMT2', 'T_PAMT2');
        copyStr('p_amt3', 'P_AMT3', 'T_PAMT3');
        copyStr('p_amt5', 'P_AMT5', 'T_PAMT5');
        copyStr('tot_wgt', 'TOT_WGT');
        copyStr('tot_fgt', 'TOT_FGT');
        copyStr('adv_fgt', 'ADV_FGT');
        copyStr('to_pay', 'TO_PAY');
        copyStr('e_lab_rate', 'E_LAB_RATE');
        copyStr('e_lab_cal', 'E_LAB_CAL');
        copyStr('e_lab_amt', 'E_LAB_AMT');
        copyStr('l_d_code', 'L_D_CODE');
        copyStr('l_c_code', 'L_C_CODE');
        copyStr('l_dane', 'L_DANE');
        copyStr('l_dane_code', 'L_DANE_CODE');
        copyStr('l_dane_amt', 'L_DANE_AMT');
        copyStr('l_dane_wgt', 'L_DANE_WGT');
        copyStr('l_cd_per', 'L_CD_PER');
        copyStr('l_cd_code', 'L_CD_CODE');
        copyStr('l_cd_amt', 'L_CD_AMT');
        copyStr('l_ch_per', 'L_CH_PER');
        copyStr('l_ch_code', 'L_CH_CODE');
        copyStr('l_ch_amt', 'L_CH_AMT');
        copyStr('l_qc_per', 'L_QC_PER');
        copyStr('l_qc_code', 'L_QC_CODE');
        copyStr('l_qc_amt', 'L_QC_AMT');
        copyStr('ld_per', 'LD_PER');
        copyStr('ld_code', 'LD_CODE');
        copyStr('ld_amt', 'LD_AMT');
        copyStr('saleman', 'SALEMAN');
        copyStr('disp_from', 'DISP_FROM');
        copyStr('irn_no', 'IRN_NO');
        copyStr('ack_no', 'ACK_NO');
        copyStr('eway_bill_no', 'EWAY_BILL_NO');
        copyStr('eway_date', 'EWAY_DATE');
        copyStr('eway_valid', 'EWAY_VALID');
        copyStr('qr_code', 'QR_CODE');
        copyStr('eway_reason', 'EWAY_REASON', 'REASON');
        copyStr('eway_close', 'EWAY_CLOSE');
        copyStr('rl_type', 'RL_TYPE');
        return next;
      });
      const srcLines = Array.isArray(data?.lines) ? data.lines : [];
      const loaded = srcLines.map((ln, idx) => ({
        key: idx + 1,
        trn_no: ln.trn_no || idx + 1,
        so_no: ln.so_no ? String(ln.so_no) : '',
        ch_no: ln.ch_no ? String(ln.ch_no) : '',
        item_code: ln.item_code ? String(ln.item_code) : '',
        item_name: ln.item_name || '',
        lot: asLineText(ln.lot),
        status: ln.status || 'B',
        b_no: asLineText(ln.b_no),
        god_code: ln.god_code || '',
        god_name: ln.god_name || '',
        sup_code: ln.sup_code || ln.s_code || '',
        sname: ln.sname || '',
        marka: ln.marka || '',
        qnty: ln.qnty != null && ln.qnty !== '' ? String(ln.qnty) : '',
        packing: ln.packing != null && ln.packing !== '' ? String(ln.packing) : '',
        g_weight: ln.g_weight != null && ln.g_weight !== '' ? String(ln.g_weight) : '',
        d_weight: ln.d_weight != null && ln.d_weight !== '' ? String(ln.d_weight) : '',
        weight: ln.weight != null && ln.weight !== '' ? String(ln.weight) : '',
        weight_manual: true,
        s_rate: ln.s_rate != null && ln.s_rate !== '' ? String(ln.s_rate) : '',
        usd_rate: ln.usd_rate != null && ln.usd_rate !== '' && Number(ln.usd_rate) !== 0 ? String(ln.usd_rate) : '',
        usd_amt: ln.usd_amt != null && ln.usd_amt !== '' && Number(ln.usd_amt) !== 0 ? String(ln.usd_amt) : '',
        rate: ln.rate != null && ln.rate !== '' ? String(ln.rate) : '',
        amount: ln.amount != null && ln.amount !== '' ? String(ln.amount) : '',
        comm_per: ln.comm_per != null && ln.comm_per !== '' ? String(ln.comm_per) : '',
        brok_per: ln.brok_per != null && ln.brok_per !== '' ? String(ln.brok_per) : '',
        comm_cal: Number(ln.comm_cal ?? 1) || 1,
        brok_cal: Number(ln.brok_cal ?? 1) || 1,
        commission: ln.commission != null && ln.commission !== '' ? String(ln.commission) : '',
        brokerage: ln.brokerage != null && ln.brokerage !== '' ? String(ln.brokerage) : '',
        dane: ln.dane != null && ln.dane !== '' ? String(ln.dane) : '',
        dane_wgt: ln.dane_wgt != null && ln.dane_wgt !== '' ? String(ln.dane_wgt) : '',
        dane_amt: ln.dane_amt != null && ln.dane_amt !== '' ? String(ln.dane_amt) : '',
        paploo1: ln.paploo1 != null && ln.paploo1 !== '' ? String(ln.paploo1) : '',
        paploo2: ln.paploo2 != null && ln.paploo2 !== '' ? String(ln.paploo2) : '',
        paploo3: ln.paploo3 != null && ln.paploo3 !== '' ? String(ln.paploo3) : '',
        paploo4: ln.paploo4 != null && ln.paploo4 !== '' ? String(ln.paploo4) : '',
        paploo5: ln.paploo5 != null && ln.paploo5 !== '' ? String(ln.paploo5) : '',
        p_amt1: ln.p_amt1 != null && ln.p_amt1 !== '' ? String(ln.p_amt1) : '',
        p_amt2: ln.p_amt2 != null && ln.p_amt2 !== '' ? String(ln.p_amt2) : '',
        p_amt3: ln.p_amt3 != null && ln.p_amt3 !== '' ? String(ln.p_amt3) : '',
        p_amt4: ln.p_amt4 != null && ln.p_amt4 !== '' ? String(ln.p_amt4) : '',
        p_amt5: ln.p_amt5 != null && ln.p_amt5 !== '' ? String(ln.p_amt5) : '',
        cal: Number(ln.cal ?? 1) || 1,
        e_d: ln.e_d != null && ln.e_d !== '' ? String(ln.e_d) : '',
        e_damt: ln.e_damt != null && ln.e_damt !== '' ? String(ln.e_damt) : '',
        dis_per: ln.dis_per != null && ln.dis_per !== '' ? String(ln.dis_per) : '',
        dis_amt: ln.dis_amt != null && ln.dis_amt !== '' ? String(ln.dis_amt) : '',
        bard_per: ln.bard_per != null && ln.bard_per !== '' ? String(ln.bard_per) : '',
        bard_amt: ln.bard_amt != null && ln.bard_amt !== '' ? String(ln.bard_amt) : '',
        lab_per: ln.lab_per != null && ln.lab_per !== '' ? String(ln.lab_per) : '',
        lab_amt: ln.lab_amt != null && ln.lab_amt !== '' ? String(ln.lab_amt) : '',
        fgt_amt: ln.fgt_amt != null && ln.fgt_amt !== '' ? String(ln.fgt_amt) : '',
        ins_amt: ln.ins_amt != null && ln.ins_amt !== '' ? String(ln.ins_amt) : '',
        oth_amt: ln.oth_amt != null && ln.oth_amt !== '' ? String(ln.oth_amt) : '',
        m_arh_per: ln.m_arh_per != null && ln.m_arh_per !== '' ? String(ln.m_arh_per) : '',
        m_arh_amt: ln.m_arh_amt != null && ln.m_arh_amt !== '' ? String(ln.m_arh_amt) : '',
        m_dharmada_per: ln.m_dharmada_per != null && ln.m_dharmada_per !== '' ? String(ln.m_dharmada_per) : '',
        m_dharmada_amt: ln.m_dharmada_amt != null && ln.m_dharmada_amt !== '' ? String(ln.m_dharmada_amt) : '',
        cgst_per: ln.cgst_per != null && ln.cgst_per !== '' ? String(ln.cgst_per) : '',
        cgst_amt: ln.cgst_amt != null && ln.cgst_amt !== '' ? String(ln.cgst_amt) : '',
        sgst_per: ln.sgst_per != null && ln.sgst_per !== '' ? String(ln.sgst_per) : '',
        sgst_amt: ln.sgst_amt != null && ln.sgst_amt !== '' ? String(ln.sgst_amt) : '',
        igst_per: ln.igst_per != null && ln.igst_per !== '' ? String(ln.igst_per) : '',
        igst_amt: ln.igst_amt != null && ln.igst_amt !== '' ? String(ln.igst_amt) : '',
        cost_code: ln.cost_code || '',
        // Prefer saved SUP_DATE; else default to bill_date
        sup_date: toInputDateString(ln.sup_date) || toInputDateString(h.bill_date) || '',
        bard_item_code: ln.bard_item_code ? String(ln.bard_item_code) : '',
        bard_item_name: ln.bard_item_name || '',
      }));
      lineKeyRef.current = Math.max(3, loaded.length + 1);
      setLines(loaded.length ? loaded : [emptyLine(1, toInputDateString(h.bill_date) || defaultDocDate), emptyLine(2, toInputDateString(h.bill_date) || defaultDocDate)]);
      setMode('view');
      setUiLocked(true);
      const od = toOracleDateFromAny(h.bill_date);
      if (od && h.bill_no != null) {
        lastBillLookupRef.current = `${od}|${String(h.bill_no).trim()}`;
      }
    },
    [defaultDocDate, parties]
  );

  const tryLoadExistingBill = useCallback(
    async (noRaw, { quiet = false, advanceIfNew = false } = {}) => {
      let no = String(noRaw ?? header.bill_no ?? '').trim();
      const bType = String(header.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
      const oracleDt = toOracleDateFromAny(header.bill_date);
      if (!no) {
        try {
          const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry/next-no`], {
            ...apiParams,
            type: docType,
            b_type: bType,
          });
          no = String(data.next_no || '').trim();
          if (no) setHeader((h) => ({ ...h, bill_no: no, b_type: bType }));
        } catch {
          /* optional */
        }
      }
      if (!no) {
        if (!quiet) setStatus('Enter Bill No.');
        return false;
      }
      const lookupKey = `${bType}|${no}|${oracleDt || ''}`;
      if (lookupKey === lastBillLookupRef.current && uiLocked) return true;

      setBusy(true);
      if (!quiet) setStatus('');
      try {
        const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry`], {
          ...apiParams,
          type: docType,
          bill_no: no,
          b_type: bType,
          ...(oracleDt ? { bill_date: oracleDt } : {}),
        });
        lastBillLookupRef.current = lookupKey;
        applyLoaded(data);
        setStatus(`${docLabel} ${no} (${bType}) loaded — press Edit to modify or Delete to remove.`);
        return true;
      } catch (err) {
        lastBillLookupRef.current = lookupKey;
        if (err.response?.status === 404) {
          let billNo = no;
          if (!billNo) {
            try {
              const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry/next-no`], {
                ...apiParams,
                type: docType,
                b_type: bType,
              });
              billNo = String(data.next_no || '');
            } catch {
              /* optional */
            }
          }
          setMode('new');
          setUiLocked(false);
          setHeader((h) => {
            const bd = h.bill_date || defaultDocDate;
            setLines([emptyLine(1, bd), emptyLine(2, bd)]);
            return {
              ...emptyHeader(bd, docType),
              bill_date: bd,
              v_date: h.v_date || bd,
              bill_no: billNo,
              b_type: bType,
            };
          });
          setFooter(emptyFooter(ctx));
          lineKeyRef.current = 3;
          if (!quiet) {
            setStatus(
              billNo
                ? `New bill ${billNo} (B.Type ${bType}) — enter bill date / details.`
                : 'New bill — enter bill details.'
            );
          }
          if (advanceIfNew) {
            window.setTimeout(() => {
              if (!focusChain.focusKey('hdr-billdt')) focusChain.focusNext('hdr-billno');
            }, 50);
          }
          return false;
        }
        if (!quiet) setStatus(err.response?.data?.error || err.message || 'Load failed.');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [apiBase, apiParams, applyLoaded, ctx, defaultDocDate, focusChain, header.b_type, header.bill_date, header.bill_no, uiLocked]
  );

  const loadBill = useCallback(
    async (billNo, billDate, bType) => {
      if (!billNo) return;
      setBusy(true);
      setStatus('');
      try {
        const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry`], {
          ...apiParams,
          type: docType,
          bill_no: billNo,
          b_type: String(bType ?? header.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N',
          bill_date: toOracleDateFromAny(billDate || header.bill_date),
        });
        applyLoaded(data);
        setStatus(`${docLabel} ${billNo} loaded — press Edit to modify or Delete to remove.`);
      } catch (err) {
        setStatus(err.response?.data?.error || err.message || 'Load failed.');
      } finally {
        setBusy(false);
      }
    },
    [apiBase, apiParams, applyLoaded, header.b_type, header.bill_date]
  );

  const startNew = useCallback(() => {
    closeHelpModals();
    setMode('view');
    setUiLocked(false);
    setStatus('Enter B.Type — Bill No will show last+1 for that type.');
    lastBillLookupRef.current = '';
    setHeader(emptyHeader(defaultDocDate, docType));
    setFooter(emptyFooter(ctx));
    setLines([emptyLine(1, defaultDocDate), emptyLine(2, defaultDocDate)]);
    lineKeyRef.current = 3;
    setActiveTab(SB_TAB.HEADER);
    window.setTimeout(() => focusChain.focusKey('hdr-btype'), 50);
  }, [closeHelpModals, ctx, defaultDocDate, docType, focusChain]);

  const fetchNextNoForBType = useCallback(
    async (bType) => {
      const bt = String(bType ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
      try {
        const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry/next-no`], {
          ...apiParams,
          type: docType,
          b_type: bt,
        });
        return String(data.next_no ?? '');
      } catch {
        return null;
      }
    },
    [apiBase, apiParams]
  );

  const applyNextNoForBType = useCallback(
    async (bType) => {
      if (uiLocked || mode === 'edit' || busy) return null;
      const nextNo = await fetchNextNoForBType(bType);
      if (!nextNo) return null;
      setHeader((h) => ({
        ...h,
        b_type: String(bType ?? h.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N',
        bill_no: nextNo,
      }));
      return nextNo;
    },
    [busy, fetchNextNoForBType, mode, uiLocked]
  );

  const handleBTypeChange = useCallback((b_type) => {
    lastBillLookupRef.current = '';
    setUiLocked(false);
    setHeader((h) => ({ ...h, b_type, bill_no: '' }));
  }, []);

  const handleBTypeBlur = useCallback(async () => {
    if (uiLocked || mode === 'edit' || busy) return;
    const bt = String(header.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    const task = applyNextNoForBType(bt);
    billDateBlurTaskRef.current = task;
    return task;
  }, [applyNextNoForBType, busy, header.b_type, mode, uiLocked]);

  const handleBTypeKeyDown = useCallback(
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        const bt = String(header.b_type ?? defaultBt).trim().toUpperCase().slice(0, 1) || defaultBt;
        if (!String(header.b_type ?? '').trim()) {
          setHeader((h) => ({ ...h, b_type: defaultBt }));
        }
        await applyNextNoForBType(bt);
        window.setTimeout(() => {
          if (!focusChain.focusKey('hdr-billno')) {
            focusChain.focusNext('hdr-btype');
          }
        }, 30);
      })();
    },
    [applyNextNoForBType, defaultBt, focusChain, header.b_type]
  );

  const handleBillDateChange = useCallback((v) => {
    lastBillLookupRef.current = '';
    setHeader((h) => {
      const next = {
        ...h,
        bill_date: v,
        v_date: h.v_date && h.bill_date && h.v_date === h.bill_date ? v : h.v_date || v,
      };
      return next;
    });
    setLines((prev) => {
      // Sync SUP_DATE when blank or still equal to previous bill_date (captured via header closure)
      const prevBillDate = String(header.bill_date ?? '').trim();
      return prev.map((ln) => {
        const sd = String(ln.sup_date ?? '').trim();
        if (!sd || sd === prevBillDate) return { ...ln, sup_date: v };
        return ln;
      });
    });
  }, [header.bill_date]);

  const handleBillDateBlur = useCallback(() => {
    /* date no longer drives next-no — b_type does */
  }, []);

  const handleBillDateKeyDown = useCallback(
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      window.setTimeout(() => {
        if (editable) {
          if (!focusChain.focusKey('hdr-vdate')) focusChain.focusNext('hdr-billdt');
        } else {
          // Still in pre-load view: jump to party only after bill is opened as new/edit
          focusChain.focusNext('hdr-billdt');
        }
      }, 0);
    },
    [editable, focusChain]
  );

  const handleBillNoFocus = useCallback(() => {
    if (uiLocked || mode === 'edit' || busy) return;
    if (String(header.bill_no ?? '').trim()) return;
    const bt = String(header.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    const pending = billDateBlurTaskRef.current;
    if (pending) {
      void pending.then(() => {
        if (!String(header.bill_no ?? '').trim()) void applyNextNoForBType(bt);
      });
      return;
    }
    void applyNextNoForBType(bt);
  }, [applyNextNoForBType, busy, header.b_type, header.bill_no, mode, uiLocked]);

  const handleBillNoChange = useCallback((e) => {
    lastBillLookupRef.current = '';
    setUiLocked(false);
    setHeader((h) => ({ ...h, bill_no: e.target.value.replace(/\D/g, '') }));
  }, []);

  const handleBillNoBlur = useCallback(() => {
    const no = String(header.bill_no ?? '').trim();
    if (!no || uiLocked || busy) return;
    void tryLoadExistingBill(no, { quiet: true });
  }, [busy, header.bill_no, tryLoadExistingBill, uiLocked]);

  const handleBillNoKeyDown = useCallback(
    (e) => {
      if (e.key === 'F1' || e.keyCode === 112) {
        e.preventDefault();
        e.stopPropagation();
        void openBillList();
        return;
      }
      if (e.key !== 'Enter' || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        const loaded = await tryLoadExistingBill(header.bill_no, { quiet: true, advanceIfNew: true });
        if (loaded) {
          // Existing bill — stay; user presses Edit
          return;
        }
        // New bill: advanceIfNew focuses bill date
      })();
    },
    [header.bill_no, tryLoadExistingBill]
  );

  const advanceToGrid1 = useCallback(() => {
    setActiveTab(SB_TAB.GRID1);
    const firstKey = lines[0]?.key;
    const firstCol = visibleColumns[0]?.key;
    if (firstKey && firstCol) window.setTimeout(() => focusChain.focusKey(`ln-${firstKey}-${firstCol}`), 60);
  }, [focusChain, lines, visibleColumns]);

  const startEdit = useCallback(() => {
    if (!header.bill_no) {
      setStatus('Open a sale bill first.');
      return;
    }
    if (!sbPerms?.canEdit) {
      setStatus('Edit permission denied.');
      return;
    }
    setMode('edit');
    setStatus('');
  }, [header.bill_no, sbPerms?.canEdit]);

  const cancelEdit = useCallback(() => {
    closeHelpModals();
    if (header.bill_no) void loadBill(header.bill_no, header.bill_date);
    else {
      setMode('view');
      setHeader(emptyHeader(defaultDocDate, docType));
      setLines([emptyLine(1, defaultDocDate), emptyLine(2, defaultDocDate)]);
      setFooter(emptyFooter(ctx));
    }
    setStatus('Changes discarded.');
  }, [closeHelpModals, ctx, defaultDocDate, docType, header.bill_date, header.bill_no, loadBill]);

  const updateLine = useCallback(
    (key, patch) => {
      setLines((prev) =>
        prev.map((ln) => {
          if (!sameLineKey(ln.key, key)) return ln;
          const prevLine = ln;
          let next = { ...ln, ...patch };
          if (patch.item_code != null) {
            const ic = Number(patch.item_code) || 0;
            if (!ic) {
              next.item_name = '';
              next.unit_type = '';
            } else {
              const row = items.find((it) => Number(it.ITEM_CODE ?? it.item_code) === ic);
              next = applyItemmastToLine(next, row, {
                accounts,
                partyLc: header.l_c,
                mode,
              });
            }
            // New item/lot → balance unknown until Lothlp pick
            if (!Object.prototype.hasOwnProperty.call(patch, 'b_qty')) {
              next.b_qty = '';
              next.b_wgt = '';
            }
          }
          if (patch.lot != null && !Object.prototype.hasOwnProperty.call(patch, 'b_qty')) {
            next.b_qty = '';
            next.b_wgt = '';
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'weight')) {
            next.weight_manual = String(patch.weight ?? '').trim() !== '';
          }
          if ((isReturn || isExportReturn) && Object.prototype.hasOwnProperty.call(patch, 'item_code')) {
            next.sale_qnty = '';
          }
          if ((isReturn || isExportReturn) && num(next.sale_qnty) > 0 && num(next.qnty) > num(next.sale_qnty)) {
            next.qnty = String(next.sale_qnty);
            window.setTimeout(() => window.alert(`Qty cannot exceed sale qty ${next.sale_qnty}`), 0);
          }
          if (isExport) {
            const usdTouched =
              Object.prototype.hasOwnProperty.call(patch, 'usd_rate') ||
              Object.prototype.hasOwnProperty.call(patch, 'qnty') ||
              Object.prototype.hasOwnProperty.call(patch, 'weight') ||
              Object.prototype.hasOwnProperty.call(patch, 'cal');
            if (usdTouched) {
              const usdRate = num(next.usd_rate);
              const cal = Number(next.cal) || 1;
              const usdAmt =
                cal === 2
                  ? num(next.qnty) * usdRate
                  : cal === 3
                    ? (num(next.weight) * usdRate) / 1000
                    : num(next.weight) * usdRate;
              if (usdRate) next.usd_amt = String(Math.round(usdAmt * 10000) / 10000);
              const conv = num(header.conv_rate);
              if (
                Object.prototype.hasOwnProperty.call(patch, 'usd_rate') &&
                usdRate &&
                conv &&
                (mode === 'new' || !num(ln.rate))
              ) {
                next.rate = String(Math.round(usdRate * conv * 100) / 100);
              }
            }
          }
          const qntyTouched = Object.prototype.hasOwnProperty.call(patch, 'qnty');
          const packingTouched = Object.prototype.hasOwnProperty.call(patch, 'packing');
          const gWeightTouched = Object.prototype.hasOwnProperty.call(patch, 'g_weight');
          const weightTouched = Object.prototype.hasOwnProperty.call(patch, 'weight');
          const eDamtTouched = Object.prototype.hasOwnProperty.call(patch, 'e_damt');
          // Also re-apply packing when leaving g_weight/d_weight/weight after qty+pack set (VFP ncol 13–15)
          const applyPacking =
            qntyTouched ||
            packingTouched ||
            ((gWeightTouched || weightTouched || Object.prototype.hasOwnProperty.call(patch, 'd_weight')) &&
              num(next.packing) !== 0 &&
              num(next.qnty) !== 0);

          let packingWarned = false;
          let nextLine = recalcLine(next, { ...ctx, mode }, {
            prevLine,
            mode,
            qntyTouched,
            packingTouched,
            gWeightTouched,
            weightTouched,
            eDamtTouched,
            applyPacking,
            skipStockCheck: true,
            onPackingApplied: (m) => {
              if (m === 'edit' && !packingWarned) {
                packingWarned = true;
                window.setTimeout(() => window.alert('CHECK THE WEIGHT PROPERLY'), 0);
              }
            },
          });

          // Lot pick sets B_QTY/B_WGT — apply VFP MQ>MQ1 immediately (savebtn=new).
          if (!isReturn && !isExportReturn && (Object.prototype.hasOwnProperty.call(patch, 'b_qty') || Object.prototype.hasOwnProperty.call(patch, 'b_wgt'))) {
            const guarded = applyVfpNegStockGuard(nextLine, { ...ctx, mode }, { mode });
            if (guarded.exceeded) {
              window.setTimeout(() => window.alert('Qty.Exceeding Current Stock'), 0);
            }
            nextLine = guarded.line;
          }

          // VFP DANEAMTCAL — on dane pick/change, or when qty/weight/status changes with dane set
          const daneTouched = Object.prototype.hasOwnProperty.call(patch, 'dane');
          const daneCode = String(nextLine.dane ?? '')
            .trim()
            .toUpperCase()
            .slice(0, 1);
          if (daneTouched) {
            nextLine.dane = daneCode;
            if (!daneCode) {
              nextLine.dane_wgt = '';
              nextLine.dane_amt = '';
            } else {
              const dRow = daneTypes.find(
                (d) => String(d.dane ?? d.DANE ?? '').trim().toUpperCase() === daneCode
              );
              if (!dRow) {
                window.setTimeout(() => window.alert('!!!! INVALID DANE CATEGORY !!!'), 0);
                nextLine.dane = '';
                nextLine.dane_wgt = '';
                nextLine.dane_amt = '';
              } else {
                nextLine = applyDaneAmtCal(nextLine, dRow, { ...ctx, mode }, { mode, force: true });
                nextLine = recalcLine(nextLine, { ...ctx, mode }, { skipStockCheck: true });
              }
            }
          } else if (
            daneCode &&
            (qntyTouched || weightTouched || Object.prototype.hasOwnProperty.call(patch, 'status'))
          ) {
            const dRow = daneTypes.find(
              (d) => String(d.dane ?? d.DANE ?? '').trim().toUpperCase() === daneCode
            );
            if (dRow) {
              nextLine = applyDaneAmtCal(nextLine, dRow, { ...ctx, mode }, { mode, force: mode === 'new' });
              nextLine = applyPaplooCal(nextLine, ctx);
            }
          }
          return nextLine;
        })
      );
    },
    [accounts, ctx, daneTypes, header.conv_rate, header.l_c, isExport, isExportReturn, isReturn, items, mode]
  );

  const applyLotPick = useCallback(
    (row) => {
      const lineKey = lotHelpOptsRef.current.line ?? lotHelp.line;
      if (lineKey == null || !row) return;
      updateLine(lineKey, {
        item_code: String(row.item_code ?? ''),
        item_name: String(row.item_name ?? '').trim(),
        lot: asLineText(row.lot),
        status: String(row.status ?? 'B').trim() || 'B',
        b_no: asLineText(row.b_no),
        god_code: String(row.god_code ?? '').trim(),
        sup_code: String(row.sup_code ?? '').trim(),
        sname: String(row.sup_name ?? '').trim(),
        b_qty: row.b_qty != null && row.b_qty !== '' ? String(row.b_qty) : '',
        b_wgt: row.b_wgt != null && row.b_wgt !== '' ? String(row.b_wgt) : '',
        ...(num(row.mrp) ? { s_rate: String(row.mrp) } : {}),
        ...(String(row.cost_code || '').trim()
          ? { cost_code: String(row.cost_code).trim() }
          : {}),
        ...(toInputDateString(row.vr_date)
          ? { sup_date: toInputDateString(row.vr_date) }
          : header.bill_date
            ? { sup_date: header.bill_date }
            : {}),
      });
      setLotItemHelpOpen(false);
      setLotHelp((s) => ({ ...s, open: false }));
      restoreHelpFocus();
    },
    [header.bill_date, lotHelp.line, restoreHelpFocus, updateLine]
  );

  /** VFP AfterRowColChange NCOLINDEX 12–16 (+ qty): MQ>MQ1 on leave cell. */
  const checkLineStockOnBlur = useCallback(
    (lineKey, colKey) => {
      if (!VFP_NEG_STOCK_COL_KEYS.includes(colKey)) return;
      if (mode !== 'new') return;
      if (isReturn || isExportReturn) {
        if (colKey !== 'qnty') return;
        setLines((prev) =>
          prev.map((ln) => {
            if (!sameLineKey(ln.key, lineKey)) return ln;
            const cap = num(ln.sale_qnty);
            if (!(cap > 0) || num(ln.qnty) <= cap) return ln;
            window.setTimeout(() => window.alert(`Qty cannot exceed sale qty ${ln.sale_qnty}`), 0);
            return recalcLine({ ...ln, qnty: String(ln.sale_qnty) }, { ...ctx, mode }, {
              mode,
              skipStockCheck: true,
              qntyTouched: true,
            });
          })
        );
        return;
      }
      setLines((prev) =>
        prev.map((ln) => {
          if (!sameLineKey(ln.key, lineKey)) return ln;
          const guarded = applyVfpNegStockGuard(ln, { ...ctx, mode }, { mode });
          if (guarded.exceeded) {
            window.setTimeout(() => window.alert('Qty.Exceeding Current Stock'), 0);
          }
          return guarded.line;
        })
      );
    },
    [ctx, isExportReturn, isReturn, mode]
  );

  const applyExpenseRecalc = useCallback(
    (baseFooter) => recalcExpenseSummary(baseFooter, totals, ctx).footer,
    [ctx, totals]
  );

  const onFooter = useCallback(
    (field, value) => {
      setFooter((f) => {
        const patched = { ...f, [field]: value };
        if (field === 'tds_on_amt') patched.tds_on_manual = String(value ?? '').trim() !== '';
        return applyExpenseRecalc(patched);
      });
    },
    [applyExpenseRecalc]
  );

  useEffect(() => {
    setFooter((f) => {
      const next = applyExpenseRecalc(f);
      const watch = ['comm_amt', 'brok_amt', 'tds_on_amt', 'tds_amt'];
      if (watch.every((k) => String(next[k] ?? '') === String(f[k] ?? ''))) return f;
      return next;
    });
  }, [applyExpenseRecalc, totals.amount, totals.bill_amt, totals.commission, totals.brokerage, totals.p_amt1, totals.p_amt2, totals.p_amt3, totals.p_amt5]);

  const resolveParty = useCallback(
    (code) => {
      const hit = (parties || []).find((a) => String(a.CODE ?? a.code ?? '').trim() === code);
      if (!hit) return;
      const bal = Number(hit.CUR_BAL ?? hit.cur_bal ?? 0);
      const name = String(hit.NAME ?? hit.name ?? '').trim();
      const lc = String(hit.L_C ?? hit.l_c ?? 'L')
        .trim()
        .toUpperCase()
        .slice(0, 1) || 'L';
      setHeader((h) => ({
        ...h,
        code,
        party_name: name,
        party_city: String(hit.CITY ?? hit.city ?? '').trim(),
        gst_no: String(hit.GST_NO ?? hit.gst_no ?? '').trim(),
        pan: String(hit.PAN ?? hit.pan ?? '').trim(),
        // VFP THISFORM.L_C.VALUE = MASTER.L_C (Local / Central)
        l_c: lc === 'C' || lc === 'I' ? lc : 'L',
        cur_bal: Number.isFinite(bal) ? bal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
        // VFP default: Delv.Party = Party code
        delv_code: code,
        delv_name: name,
      }));
    },
    [parties]
  );

  const resolveBroker = useCallback(
    (code) => {
      const hit = (brokers || []).find((a) => String(a.CODE ?? a.code ?? '').trim() === code);
      setHeader((h) => ({ ...h, b_code: code, bk_name: hit ? String(hit.NAME ?? hit.name ?? '').trim() : '' }));
    },
    [brokers]
  );

  const resolveDelv = useCallback(
    (code) => {
      const hit = (parties || []).find((a) => String(a.CODE ?? a.code ?? '').trim() === code);
      setHeader((h) => ({ ...h, delv_code: code, delv_name: hit ? String(hit.NAME ?? hit.name ?? '').trim() : '' }));
    },
    [parties]
  );

  const tryOpenEditAccount = useCallback(
    async (target, accountCode) => {
      const pc = String(accountCode ?? '').trim();
      if (!pc) return;
      if (!partyPerms?.canOpen) {
        alert('Access Denied');
        return;
      }
      if (!partyPerms?.canEdit) {
        alert('You Can Not Edit');
        return;
      }
      try {
        const editRow = await fetchMasterAccountRow(apiBase, { compCode, compUid, code: pc });
        setMasterPartyEditRow(editRow);
        setMasterPartyEditTarget(target);
      } catch (e) {
        alert(e?.response?.data?.error || e.message || 'Could not open account');
      }
    },
    [apiBase, compCode, compUid, partyPerms]
  );

  const handleMasterPartyUpdated = useCallback(
    (row) => {
      const target = masterPartyEditTarget;
      setMasterPartyEditRow(null);
      setMasterPartyEditTarget('');
      const code = String(row.CODE ?? row.code ?? '').trim();
      const name = String(row.NAME ?? row.name ?? '').trim();
      const city = String(row.CITY ?? row.city ?? '').trim();
      const gst = String(row.GST_NO ?? row.gst_no ?? '').trim();
      const pan = String(row.PAN ?? row.pan ?? '').trim();
      const lc = String(row.L_C ?? row.l_c ?? 'L')
        .trim()
        .toUpperCase()
        .slice(0, 1) || 'L';
      const entry = {
        CODE: code,
        NAME: name,
        CITY: city,
        GST_NO: gst,
        PAN: pan,
        L_C: lc,
      };
      const upsert = (list) => {
        const idx = list.findIndex((a) => String(a.CODE ?? a.code ?? '').trim() === code);
        if (idx < 0) return [...list, entry];
        const next = [...list];
        next[idx] = { ...next[idx], ...entry };
        return next;
      };
      if (target === 'broker') {
        setBrokers((prev) => upsert(prev));
        setHeader((h) => (String(h.b_code ?? '').trim() === code ? { ...h, bk_name: name } : h));
        return;
      }
      setParties((prev) => upsert(prev));
      setHeader((h) => {
        const next = { ...h };
        if (String(h.code ?? '').trim() === code) {
          next.party_name = name;
          next.party_city = city;
          next.gst_no = gst;
          next.pan = pan;
          next.l_c = lc === 'C' || lc === 'I' ? lc : 'L';
        }
        if (String(h.delv_code ?? '').trim() === code || (!String(h.delv_code ?? '').trim() && String(h.code ?? '').trim() === code)) {
          next.delv_name = name;
        }
        return next;
      });
    },
    [masterPartyEditTarget]
  );

  const openSoHelp = useCallback(
    async (lineKey) => {
      helpReturnFocusRef.current = `ln-${lineKey}-so_no`;
      if (!header.code) {
        setStatus('Enter party first.');
        return;
      }
      setSoHelp({ open: true, line: lineKey, rows: [], loading: true, error: '' });
      try {
        const { data } = await getWithFallback(
          [`${apiBase}/api/sale-bill-entry/so-help`, `${apiBase}/api/sale-bill-pending-orders`],
          { ...apiParams, code: header.code, bk_code: header.b_code }
        );
        setSoHelp({ open: true, line: lineKey, rows: data || [], loading: false, error: '' });
      } catch (err) {
        setSoHelp({ open: true, line: lineKey, rows: [], loading: false, error: err.response?.data?.error || err.message || 'So help failed.' });
      }
    },
    [apiBase, apiParams, header.b_code, header.code]
  );

  const openChHelp = useCallback(
    async (lineKey) => {
      helpReturnFocusRef.current = `ln-${lineKey}-ch_no`;
      if (!header.code) {
        setStatus('Enter party first.');
        return;
      }
      setChHelp({ open: true, line: lineKey, rows: [], loading: true, error: '' });
      try {
        const { data } = await getWithFallback(
          [`${apiBase}/api/sale-bill-entry/ch-help`, `${apiBase}/api/sale-bill-pending-challans`],
          { ...apiParams, code: header.code, bk_code: header.b_code }
        );
        setChHelp({ open: true, line: lineKey, rows: data || [], loading: false, error: '' });
      } catch (err) {
        setChHelp({ open: true, line: lineKey, rows: [], loading: false, error: err.response?.data?.error || err.message || 'Ch help failed.' });
      }
    },
    [apiBase, apiParams, header.b_code, header.code]
  );

  const openLotHelp = useCallback(
    async (lineKey, opts = {}) => {
      helpReturnFocusRef.current = `ln-${lineKey}-lot`;
      const line = lines.find((l) => sameLineKey(l.key, lineKey));
      const allItems = opts.allItems === true;
      const itemCode = allItems ? '' : String(opts.item_code ?? line?.item_code ?? '').trim();
      lotHelpOptsRef.current = { line: lineKey, item_code: itemCode, allItems };
      setLotItemHelpOpen(false);
      setLotHelp({
        open: true,
        line: lineKey,
        rows: [],
        loading: true,
        error: '',
        item_code: itemCode,
        allItems,
      });
      try {
        const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry/lot-help`], {
          ...apiParams,
          ...(itemCode ? { item_code: itemCode } : {}),
          bill_date: toOracleDateFromAny(header.bill_date) || undefined,
          // VFP filters by line SUP_CODE when present (skip when browsing all stock)
          ...(!allItems && String(line?.sup_code || '').trim()
            ? { sup_code: String(line.sup_code).trim() }
            : {}),
        });
        const rows = Array.isArray(data) ? data : [];
        setLotHelp({
          open: true,
          line: lineKey,
          rows,
          loading: false,
          error: '',
          item_code: itemCode,
          allItems,
        });
      } catch (err) {
        setLotHelp({
          open: true,
          line: lineKey,
          rows: [],
          loading: false,
          error: err.response?.data?.error || err.message || 'Lot help not available.',
          item_code: itemCode,
          allItems,
        });
      }
    },
    [apiBase, apiParams, header.bill_date, lines]
  );

  const refreshLotHelpAll = useCallback(() => {
    const lineKey = lotHelpOptsRef.current.line ?? lotHelp.line;
    if (lineKey == null) return;
    void openLotHelp(lineKey, { allItems: true });
  }, [lotHelp.line, openLotHelp]);

  const openDaneHelp = useCallback(
    async (lineKey) => {
      helpReturnFocusRef.current = `ln-${lineKey}-dane`;
      setDaneHelp({ open: true, line: lineKey, rows: daneTypes, loading: !daneTypes.length, error: '' });
      if (daneTypes.length) return;
      try {
        const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry/dane-help`], apiParams);
        const rows = Array.isArray(data) ? data : data?.rows || [];
        setDaneTypes(rows);
        setDaneHelp({ open: true, line: lineKey, rows, loading: false, error: '' });
      } catch (err) {
        setDaneHelp({
          open: true,
          line: lineKey,
          rows: [],
          loading: false,
          error: err.response?.data?.error || err.message || 'Dane help not available.',
        });
      }
    },
    [apiBase, apiParams, daneTypes]
  );

  const openCostHelp = useCallback(
    async (lineKey) => {
      helpReturnFocusRef.current = `ln-${lineKey}-cost_code`;
      const cached = costHelpRowsRef.current;
      if (cached.length) {
        setCostHelp({ open: true, line: lineKey, rows: cached, loading: false, error: '' });
        return;
      }
      setCostHelp({ open: true, line: lineKey, rows: [], loading: true, error: '' });
      try {
        const { data } = await getWithFallback(
          [
            `${apiBase}/api/sale-bill-entry/cost-help`,
            `${apiBase}/api/voucher-entry/cost-help`,
            `${apiBase}/api/cost-mast-list`,
          ],
          apiParams
        );
        const list = Array.isArray(data) ? data : data?.rows || [];
        const rows = list
          .map((c, idx) => {
            const cost_code = String(c.COST_CODE ?? c.cost_code ?? '').trim();
            const cost_name = String(c.COST_NAME ?? c.cost_name ?? '').trim();
            return cost_code ? { _id: cost_code || String(idx), cost_code, cost_name } : null;
          })
          .filter(Boolean);
        costHelpRowsRef.current = rows;
        setCostHelp({ open: true, line: lineKey, rows, loading: false, error: '' });
      } catch (err) {
        setCostHelp({
          open: true,
          line: lineKey,
          rows: [],
          loading: false,
          error: err.response?.data?.error || err.message || 'Cost centre help not available.',
        });
      }
    },
    [apiBase, apiParams]
  );

  const openGridHelp = useCallback(
    (kind, lineKey) => {
      if (kind === 'so') {
        void openSoHelp(lineKey);
        return;
      }
      if (kind === 'ch') {
        void openChHelp(lineKey);
        return;
      }
      if (kind === 'lot') {
        void openLotHelp(lineKey);
        return;
      }
      if (kind === 'item') {
        helpReturnFocusRef.current = `ln-${lineKey}-item_code`;
        setItemHelpLine(lineKey);
        return;
      }
      if (kind === 'sup') {
        helpReturnFocusRef.current = `ln-${lineKey}-sup_code`;
        setSupHelpLine(lineKey);
        return;
      }
      if (kind === 'god') {
        helpReturnFocusRef.current = `ln-${lineKey}-god_code`;
        setGodHelpLine(lineKey);
        return;
      }
      if (kind === 'cost') {
        void openCostHelp(lineKey);
        return;
      }
      if (kind === 'marka') {
        helpReturnFocusRef.current = `ln-${lineKey}-marka`;
        setMarkaHelpLine(lineKey);
        return;
      }
      if (kind === 'dane') {
        void openDaneHelp(lineKey);
      }
    },
    [openChHelp, openCostHelp, openDaneHelp, openLotHelp, openSoHelp]
  );

  const handleGridF1 = useCallback(
    (e, kind, lineKey) => {
      if (e.key !== 'F1') return;
      e.preventDefault();
      if (kind === 'amt') {
        updateLine(lineKey, {});
        return;
      }
      openGridHelp(kind, lineKey);
    },
    [openGridHelp, updateLine]
  );

  const openExportInvoiceAsk = useCallback(
    async (partyCode, { billNo, bType } = {}) => {
      if (!asksAgainstBill || mode === 'view') return;
      const code = String(partyCode || header.code || '').trim();
      if (!code) {
        setStatus('Enter party first.');
        return;
      }
      setInvAsk({ open: true, rows: [], loading: true, error: '', picked: {} });
      const path = isExportReturn ? '/api/sale-bill-entry/export-invoices' : '/api/sale-bill-entry/sale-invoices';
      try {
        const { data } = await getWithFallback([`${apiBase}${path}`], {
          ...apiParams,
          code,
          ...(Number(billNo) > 0
            ? { bill_no: billNo, b_type: bType || header.sb_type || (isExportReturn ? 'E' : 'N') }
            : {}),
        });
        const rows = Array.isArray(data?.rows) ? data.rows : [];
        setInvAsk({
          open: true,
          rows,
          loading: false,
          error: rows.length ? '' : isExportReturn ? 'No export sale invoice for this party.' : 'No sale bill for this party.',
          picked: {},
        });
      } catch (err) {
        setInvAsk({
          open: true,
          rows: [],
          loading: false,
          error: err.response?.data?.error || err.message || 'Invoice list failed.',
          picked: {},
        });
      }
    },
    [apiBase, apiParams, asksAgainstBill, header.b_type, header.code, header.sb_type, isExportReturn, mode]
  );

  const applyExportInvoiceLines = useCallback(
    (chosen) => {
      if (!chosen.length) {
        setStatus('Mark Choose on the invoice lines to return.');
        return;
      }
      const last = chosen[chosen.length - 1];
      const conv = last.conv_rate != null && last.conv_rate !== '' ? String(last.conv_rate) : '';
      setHeader((h) => ({
        ...h,
        sb_no: String(last.bill_no || ''),
        sb_type: String(last.b_type || (isExportReturn ? 'E' : 'N')).slice(0, 1),
        sb_date: toInputDateString(last.bill_date) || h.sb_date,
        b_code: last.bk_code || h.b_code,
        bk_name: last.bk_name || h.bk_name,
        conv_rate: isExportReturn ? conv || h.conv_rate : h.conv_rate,
      }));
      const billDate = header.bill_date || defaultDocDate;
      const nextLines = chosen.map((row, i) => {
        let ln = {
          ...emptyLine(i + 1, toInputDateString(row.sup_date) || billDate),
          item_code: row.item_code ? String(row.item_code) : '',
          lot: row.lot != null ? String(row.lot) : '',
          status: String(row.status || 'B').trim().slice(0, 1) || 'B',
          b_no: row.b_no != null ? String(row.b_no) : '',
          god_code: row.god_code || '',
          sup_code: row.sup_code || '',
          sname: row.sup_name || '',
          marka: row.marka || '',
          qnty: row.qnty != null ? String(row.qnty) : '',
          packing: row.packing ? String(row.packing) : '',
          weight: row.weight != null ? String(row.weight) : '',
          weight_manual: true,
          usd_rate: row.usd_rate != null ? String(row.usd_rate) : '',
          usd_amt: row.usd_amt != null ? String(row.usd_amt) : '',
          sale_qnty: row.qnty != null ? String(row.qnty) : '',
          rate: row.rate != null ? String(row.rate) : '',
          amount: row.amount != null ? String(row.amount) : '',
          cost_code: row.cost_code || '',
          so_no: row.so_no ? String(row.so_no) : '',
          sup_date: toInputDateString(row.sup_date) || billDate,
        };
        const item = items.find((it) => Number(it.ITEM_CODE ?? it.item_code) === Number(row.item_code));
        ln = applyItemmastToLine(ln, item, { accounts, partyLc: header.l_c, mode });
        ln.qnty = row.qnty != null ? String(row.qnty) : ln.qnty;
        ln.weight = row.weight != null ? String(row.weight) : ln.weight;
        ln.weight_manual = true;
        ln.usd_rate = row.usd_rate != null ? String(row.usd_rate) : ln.usd_rate;
        ln.usd_amt = row.usd_amt != null ? String(row.usd_amt) : ln.usd_amt;
        ln.rate = row.rate != null ? String(row.rate) : ln.rate;
        ln.amount = row.amount != null ? String(row.amount) : ln.amount;
        ln.sup_code = row.sup_code || ln.sup_code;
        ln.sname = row.sup_name || ln.sname;
        return recalcLine(ln, { ...ctx, mode }, { mode, skipStockCheck: true, weightTouched: true });
      });
      lineKeyRef.current = nextLines.length + 1;
      setLines(nextLines);
      setInvAsk({ open: false, rows: [], loading: false, error: '', picked: {} });
      setActiveTab(SB_TAB.GRID1);
      setStatus(
        `${isExportReturn ? 'Export invoice' : 'Sale bill'} ${last.bill_no} — ${nextLines.length} line(s) marked for return.`
      );
    },
    [accounts, ctx, defaultDocDate, header.bill_date, header.l_c, isExportReturn, items, mode]
  );

  const openBillList = useCallback(async () => {
    setBillListOpen(true);
    setBillListLoading(true);
    try {
      const { data } = await getWithFallback([`${apiBase}/api/sale-bill-entry/list`], {
        ...apiParams,
        type: docType,
        b_type: String(header.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N',
      });
      setBillListRows(Array.isArray(data) ? data : data?.rows || []);
    } catch (err) {
      setBillListRows([]);
      setStatus(err.response?.data?.error || err.message || 'Bill list unavailable.');
    } finally {
      setBillListLoading(false);
    }
  }, [apiBase, apiParams, header.b_type]);

  const addLine = useCallback(() => {
    const key = lineKeyRef.current;
    lineKeyRef.current += 1;
    const bd = header.bill_date || defaultDocDate;
    setLines((prev) => [...prev, emptyLine(key, bd)]);
  }, [defaultDocDate, header.bill_date]);

  const saveBill = useCallback(async () => {
    const dateErr = finYearDateErrorMessage(header.bill_date, fyMinYmd, fyMaxYmd);
    if (dateErr) {
      setStatus(dateErr);
      return;
    }
    if (!header.code) {
      setStatus('Party code is required.');
      return;
    }
    const expCodeErr = validateSaleLedgerExpenseCodes({ footer, totals, header });
    if (expCodeErr) {
      setStatus(expCodeErr);
      window.alert(expCodeErr);
      setActiveTab(SB_TAB.EXPENSES);
      return;
    }
    closeHelpModals();
    setBusy(true);
    setStatus('');
    try {
      const payload = {
        ...apiParams,
        comp_year: compYear,
        mode: mode === 'new' ? 'add' : mode,
        type: docType,
        bill_date: toOracleDateFromAny(header.bill_date),
        bill_no: Number(header.bill_no) || 0,
        b_type: header.b_type,
        v_date: toOracleDateFromAny(header.v_date),
        due: num(header.due),
        code: header.code,
        b_code: header.b_code,
        bk_code: header.b_code,
        delv_code: header.delv_code,
        gr_no: header.gr_no,
        tpt: header.tpt,
        truck: header.truck,
        truck_no: header.truck,
        form: header.form,
        remarks: header.remarks,
        bill_amt: totals.bill_amt,
        fy_s_date: toOracleDate(fyMinYmd),
        fy_e_date: toOracleDate(fyMaxYmd),
        footer,
        header: {
          ...header,
          ...footer,
          labour: footer.labour,
          freight: footer.freight,
          ins: footer.ins,
          bill_amt: totals.bill_amt,
          tds_on_amt: footer.tds_on_amt,
          tds_per: footer.tds_per,
          tds_amt: footer.tds_amt,
          days: header.due,
          truck_no: header.truck,
          add_code: footer.oth_cd1 || footer.oth_code,
          oth_exp: totals.oth_exp_total,
        },
        lines: lines.map((ln) => ({ ...ln, trn_no: ln.trn_no || ln.key })),
      };
      const { data } = await axios.post(`${apiBase}/api/sale-bill-entry`, payload, reqOpts);
      if (Array.isArray(data?.lines)) {
        applyLoaded(data);
      } else if (data?.bill_no) {
        setHeader((h) => ({ ...h, bill_no: String(data.bill_no) }));
      }
      window.alert(data.message || `Saved. Bill No. ${data.bill_no || header.bill_no || ''}`);
      setMode('view');
      window.setTimeout(() => newBtnRef.current?.focus(), 80);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Save failed.';
      setStatus(msg);
      window.alert(msg);
    } finally {
      setBusy(false);
    }
  }, [apiBase, apiParams, applyLoaded, closeHelpModals, compYear, footer, fyMaxYmd, fyMinYmd, header, lines, mode, totals]);

  const deleteBill = useCallback(async () => {
    if (!header.bill_no) return;
    if (!sbPerms?.canDelete) {
      setStatus('Delete permission denied.');
      return;
    }
    if (!window.confirm(`Delete ${docTitle} No. ${header.bill_no}?`)) return;
    setBusy(true);
    try {
      const { data } = await axios.delete(`${apiBase}/api/sale-bill-entry`, {
        data: {
          ...apiParams,
          type: docType,
          bill_no: header.bill_no,
          b_type: header.b_type,
          bill_date: toOracleDateFromAny(header.bill_date),
        },
        ...reqOpts,
      });
      window.alert(data.message || 'Deleted.');
      setUiLocked(false);
      lastBillLookupRef.current = '';
      setHeader(emptyHeader(defaultDocDate, docType));
      setLines([emptyLine(1, defaultDocDate), emptyLine(2, defaultDocDate)]);
      setFooter(emptyFooter(ctx));
      setMode('view');
      setActiveTab(SB_TAB.HEADER);
      window.setTimeout(() => focusChain.focusKey('hdr-btype'), 80);
    } catch (err) {
      window.alert(err.response?.data?.error || err.message || 'Delete failed.');
    } finally {
      setBusy(false);
    }
  }, [apiBase, apiParams, ctx, defaultDocDate, docTitle, docType, focusChain, header.bill_date, header.bill_no, sbPerms?.canDelete]);

  const helpAccounts = useMemo(() => {
    if (helpField === 'party' || helpField === 'delv') return parties;
    if (helpField === 'broker') return brokers;
    // VFP F1_HELP('MASTER','NAME','CODE','CITY','','') — all accounts for Others / expenses
    return accounts;
  }, [accounts, brokers, helpField, parties]);

  const handleAccountHelpSelect = useCallback(
    (code) => {
      if (helpField === 'party') {
        resolveParty(code);
        if (asksAgainstBill && mode !== 'view') void openExportInvoiceAsk(code);
        return;
      }
      if (helpField === 'broker') {
        resolveBroker(code);
        return;
      }
      if (helpField === 'delv') {
        resolveDelv(code);
        return;
      }
      if (helpField?.startsWith('exp-')) {
        const field = helpField.replace(/^exp-/, '');
        if (field === 'form') setHeader((h) => ({ ...h, form: code }));
        else onFooter(field, code);
      }
    },
    [asksAgainstBill, helpField, mode, onFooter, openExportInvoiceAsk, resolveBroker, resolveDelv, resolveParty]
  );

  if (permLoading) {
    return <p className="voucher-entry-form__status">Loading sale bill…</p>;
  }
  if (permErr) {
    return (
      <div className="voucher-entry-form">
        <p className="voucher-entry-form__status voucher-entry-form__status--err">{permErr}</p>
        <button type="button" className="btn btn-sm" onClick={onBack}>
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="slide slide-113-sale-bill sale-bill-page sale-entry-desktop pb-layout--desktop">
      <div className="sale-entry-desktop__body voucher-entry-form purchase-bill-form sb-entry-form">
        <div className="purchase-bill-form__toolbar-row">
          <SaleBillToolbar
            busy={busy}
            mode={mode}
            sbPerms={sbPerms}
            hasBill={!!header.bill_no}
            editable={editable}
            newBtnRef={newBtnRef}
            onNew={startNew}
            onEdit={startEdit}
            onDelete={() => void deleteBill()}
            onSave={() => void saveBill()}
            onClose={mode === 'edit' ? cancelEdit : onBack}
            onList={() => void openBillList()}
            onPrint={() => setPrintOpen(true)}
            onPosting={() => setPostingOpen(true)}
            onChecklist={() => {
              if (typeof onOpenChecklist === 'function') onOpenChecklist();
              else setStatus(`${docLabel} checklist is not linked from this screen.`);
            }}
          />
          <ModuleRightsPanel variant="iconsOnly" perms={sbPerms} className="purchase-bill-form__perms" />
        </div>

        {status ? <p className="voucher-entry-form__status">{status}</p> : null}

        <p className="pb-expenses-footer__summary pb-summary-strip sb-summary-strip">
          <span><b>Qty</b> {fmtWgt(totals.qnty)}</span>
          <span><b>Wgt</b> {fmtWgt(totals.weight)}</span>
          <span><b>Amount</b> {fmtAmt(totals.amount)}</span>
          <span><b>Bill</b> {fmtAmt(totals.bill_amt)}</span>
          <span><b>Net</b> {fmtAmt(totals.net_payable)}</span>
        </p>

        <div className="purchase-bill-form__tabs-body">
          <SaleBillTabBar activeTab={activeTab} onChange={setActiveTab} tabs={sbTabs} />

          <SaleBillTabContent
            activeTab={activeTab}
            header={header}
            footer={footer}
            lines={lines}
            totals={totals}
            editable={editable}
            docNoLocked={docNoLocked}
            busy={busy}
            fyMinYmd={fyMinYmd}
            fyMaxYmd={fyMaxYmd}
            focusChain={focusChain}
            setHeader={setHeader}
            resolveParty={resolveParty}
            onPartyEntered={
              asksAgainstBill && mode !== 'view'
                ? (code) => {
                    resolveParty(code);
                    void openExportInvoiceAsk(code);
                  }
                : undefined
            }
            onAskInvoice={
              asksAgainstBill && mode !== 'view'
                ? () => {
                    const no = Number(header.sb_no) || 0;
                    void openExportInvoiceAsk(
                      header.code,
                      no > 0 ? { billNo: no, bType: header.sb_type || (isExportReturn ? 'E' : 'N') } : {}
                    );
                  }
                : undefined
            }
            resolveBroker={resolveBroker}
            resolveDelv={resolveDelv}
            onEditAccount={(target, code) => void tryOpenEditAccount(target, code)}
            openHelp={openHelp}
            onFooter={onFooter}
            onBillNoChange={handleBillNoChange}
            onBillNoKeyDown={handleBillNoKeyDown}
            onBillNoBlur={handleBillNoBlur}
            onBillDateChange={handleBillDateChange}
            onBillDateBlur={handleBillDateBlur}
            onBillDateKeyDown={handleBillDateKeyDown}
            onBillNoFocus={handleBillNoFocus}
            onBTypeChange={handleBTypeChange}
            onBTypeBlur={handleBTypeBlur}
            onBTypeKeyDown={handleBTypeKeyDown}
            onAdvanceToGrid1={advanceToGrid1}
            dateEditable={dateEditable}
            updateLine={updateLine}
            checkLineStockOnBlur={checkLineStockOnBlur}
            handleGridF1={handleGridF1}
            openGridHelp={openGridHelp}
            onAddLine={addLine}
            visibleColumns={visibleColumns}
            visibleOthExp={visibleOthExp}
            fmtAmt={fmtAmt}
            fmtWgt={fmtWgt}
            isReturn={isReturn}
            isExport={isExport}
            isExportReturn={isExportReturn}
          />
        </div>
      </div>

      <VoucherAccountHelpModal
        open={!!helpField}
        title={
          helpField === 'delv'
            ? 'Delivery party help (F1)'
            : helpField === 'party'
              ? 'Party help (F1)'
              : helpField === 'broker'
                ? 'Broker help (F1)'
                : 'Account help (F1)'
        }
        accounts={helpAccounts}
        onSelect={handleAccountHelpSelect}
        onClose={closeAccountHelp}
      />
      <VoucherGridHelpModal
        open={godHelpLine != null}
        title="Godown help"
        columns={GOD_HELP_COLUMNS}
        rows={godownHelpRows}
        onSelect={(row) => {
          if (godHelpLine == null) return;
          const code = String(row?.god_code ?? '').trim();
          const hit = godownHelpRows.find((g) => g.god_code === code);
          updateLine(godHelpLine, { god_code: code, god_name: hit?.god_name || '' });
          setGodHelpLine(null);
          restoreHelpFocus();
        }}
        onClose={() => {
          setGodHelpLine(null);
          restoreHelpFocus();
        }}
      />
      <VoucherGridHelpModal
        open={costHelp.open}
        title="Cost centre help (F1)"
        hint="Type to search · ↑↓ move · Enter pick · Esc close"
        columns={COST_HELP_COLUMNS}
        rows={costHelp.rows}
        loading={costHelp.loading}
        error={costHelp.error}
        searchPlaceholder="Search cost code or name…"
        onSelect={(row) => {
          if (costHelp.line == null) return;
          updateLine(costHelp.line, {
            cost_code: String(row?.cost_code ?? row?.COST_CODE ?? '')
              .trim()
              .toUpperCase(),
          });
          setCostHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
        onClose={() => {
          setCostHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
      />
      <VoucherGridHelpModal
        open={soHelp.open}
        title="So help (F1)"
        columns={SO_HELP_COLUMNS}
        rows={soHelp.rows}
        loading={soHelp.loading}
        error={soHelp.error}
        onSelect={(row) => {
          if (soHelp.line == null) return;
          updateLine(soHelp.line, {
            so_no: String(row.so_no ?? ''),
            item_code: String(row.item_code ?? ''),
            rate: row.rate != null ? String(row.rate) : '',
          });
          setSoHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
        onClose={() => {
          setSoHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
      />
      <VoucherGridHelpModal
        open={chHelp.open}
        title="Ch help (F1)"
        columns={CH_HELP_COLUMNS}
        rows={chHelp.rows}
        loading={chHelp.loading}
        error={chHelp.error}
        onSelect={(row) => {
          if (chHelp.line == null) return;
          updateLine(chHelp.line, {
            ch_no: String(row.ch_no ?? ''),
            item_code: String(row.item_code ?? ''),
          });
          setChHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
        onClose={() => {
          setChHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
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
            <span className="sb-lot-help-toolbar__item">
              Item:{' '}
              <strong>{lotHelp.allItems ? 'All' : lotHelp.item_code || '—'}</strong>
            </span>
            <button
              type="button"
              className="btn btn-secondary sb-lot-help-toolbar__btn"
              onClick={() => setLotItemHelpOpen(true)}
              disabled={Boolean(lotHelp.loading)}
              title="Search item, then show that item's lots"
            >
              ⌕ Item search
            </button>
            <button
              type="button"
              className="btn btn-secondary sb-lot-help-toolbar__btn"
              onClick={refreshLotHelpAll}
              disabled={Boolean(lotHelp.loading)}
              title="Reload all items with lot-wise stock so you can pick another lot"
            >
              {lotHelp.loading ? 'Refreshing…' : 'Refresh (all stock)'}
            </button>
            {!lotHelp.loading && !lotHelp.error && !(lotHelp.rows || []).length ? (
              <span className="sb-lot-help-toolbar__hint">
                {lotHelp.item_code
                  ? `No stock for item ${lotHelp.item_code}. Refresh for all lots, or search another item.`
                  : 'No lots found. Refresh to load all stock, or search an item.'}
              </span>
            ) : null}
            {!lotHelp.loading && lotHelp.allItems && (lotHelp.rows || []).length ? (
              <span className="sb-lot-help-toolbar__hint">
                Showing {(lotHelp.rows || []).length} lot(s) — all items
              </span>
            ) : null}
          </div>
        }
        onSelect={applyLotPick}
        onClose={() => {
          if (lotItemHelpOpen) return;
          setLotItemHelpOpen(false);
          setLotHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
      />
      <VoucherItemHelpModal
        open={lotHelp.open && lotItemHelpOpen}
        title="Item search (for lot help)"
        items={items}
        className="voucher-help-modal--nested"
        onSelect={(item) => {
          const lineKey = lotHelpOptsRef.current.line ?? lotHelp.line;
          if (lineKey == null) return;
          const code = String(item.ITEM_CODE ?? item.item_code ?? '').trim();
          updateLine(lineKey, {
            item_code: code,
            item_name: String(item.ITEM_NAME ?? item.item_name ?? item.NAME ?? item.name ?? '').trim(),
          });
          setLotItemHelpOpen(false);
          void openLotHelp(lineKey, { item_code: code, allItems: false });
        }}
        onClose={() => setLotItemHelpOpen(false)}
      />
      <VoucherItemHelpModal
        open={itemHelpLine != null}
        items={items}
        onSelect={(item) => {
          if (itemHelpLine == null) return;
          updateLine(itemHelpLine, { item_code: String(item.ITEM_CODE ?? item.item_code ?? '') });
          setItemHelpLine(null);
          restoreHelpFocus();
        }}
        onClose={() => {
          setItemHelpLine(null);
          restoreHelpFocus();
        }}
      />
      <VoucherGridHelpModal
        open={markaHelpLine != null}
        title="Marka help (F1)"
        columns={[{ key: 'marka', label: 'Marka' }]}
        rows={markas}
        searchPlaceholder="Search marka…"
        onSelect={(row) => {
          if (markaHelpLine == null) return;
          updateLine(markaHelpLine, {
            marka: String(row?.marka ?? row?.MARKA ?? '').trim(),
          });
          setMarkaHelpLine(null);
          restoreHelpFocus();
        }}
        onClose={() => {
          setMarkaHelpLine(null);
          restoreHelpFocus();
        }}
      />
      <VoucherGridHelpModal
        open={daneHelp.open}
        title="Dane Type"
        hint="Type to search · ↑↓ move · Enter pick · Esc close"
        columns={DANE_HELP_COLUMNS}
        rows={daneHelp.rows}
        loading={daneHelp.loading}
        error={daneHelp.error}
        searchPlaceholder="Search Dane / Bags / Katta…"
        onSelect={(row) => {
          if (daneHelp.line == null) return;
          // VFP danecal: REPLACE DANE WITH mtype → DANEAMTCAL
          updateLine(daneHelp.line, {
            dane: String(row?.dane ?? row?.DANE ?? '')
              .trim()
              .toUpperCase()
              .slice(0, 1),
          });
          setDaneHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
        onClose={() => {
          setDaneHelp((s) => ({ ...s, open: false }));
          restoreHelpFocus();
        }}
      />
      <VoucherAccountHelpModal
        open={supHelpLine != null}
        title="Sup code help (F1)"
        accounts={accounts}
        onSelect={(code) => {
          if (supHelpLine == null) return;
          const hit = accounts.find((a) => String(a.CODE ?? a.code ?? '').trim() === code);
          updateLine(supHelpLine, { sup_code: code, sname: hit ? String(hit.NAME ?? hit.name ?? '').trim() : '' });
          setSupHelpLine(null);
          restoreHelpFocus();
        }}
        onClose={() => {
          setSupHelpLine(null);
          restoreHelpFocus();
        }}
      />
      <VoucherGridHelpModal
        open={billListOpen}
        title={isExportReturn ? 'Export sale return list' : isReturn ? 'Sale return list' : isExport ? 'Export sale list' : 'Sale bill list'}
        columns={BILL_LIST_COLUMNS}
        rows={billListRows}
        loading={billListLoading}
        onSelect={(row) => {
          void loadBill(row.bill_no, row.bill_date, row.b_type);
          setBillListOpen(false);
        }}
        onClose={() => setBillListOpen(false)}
      />
      <PurchaseBillPostingModal
        open={postingOpen}
        apiBase={apiBase}
        apiParams={apiParams}
        apiPath="/api/sale-bill-entry/posting"
        ariaLabel={isExportReturn ? 'Export sale return posting' : isReturn ? 'Sale return posting' : isExport ? 'Export sale posting' : 'Sale bill posting'}
        billType={docType}
        rDate={header.bill_date}
        rNo={header.bill_no}
        onClose={() => setPostingOpen(false)}
      />
      {invAsk.open ? (
        <div className="voucher-help-modal" role="dialog" aria-modal="true" aria-label={isExportReturn ? 'Export invoice to return' : 'Sale bill to return'}>
          <button
            type="button"
            className="voucher-help-modal__backdrop"
            aria-label="Close"
            onClick={() => setInvAsk((s) => ({ ...s, open: false }))}
          />
          <div className="voucher-help-modal__panel voucher-help-modal__panel--lothlp" onMouseDown={(e) => e.stopPropagation()}>
            <header className="voucher-help-modal__head">
              <h3 className="voucher-help-modal__title">{isExportReturn ? 'Against which export invoice?' : 'Against which sale bill?'}</h3>
              <p className="voucher-help-modal__hint">Click a line to mark Choose = Y, then use the marked lines.</p>
              <button type="button" className="voucher-help-modal__close" onClick={() => setInvAsk((s) => ({ ...s, open: false }))} aria-label="Close">
                ×
              </button>
            </header>
            <div className="voucher-help-modal__body voucher-help-modal__body--account">
              {invAsk.loading ? <p className="voucher-help-modal__msg">{isExportReturn ? 'Loading export invoices…' : 'Loading sale bills…'}</p> : null}
              {!invAsk.loading && invAsk.error ? <p className="voucher-help-modal__msg voucher-help-modal__msg--err">{invAsk.error}</p> : null}
              {!invAsk.loading && !invAsk.error && invAsk.rows.length > 0 ? (
                <table className="voucher-help-modal__table voucher-help-modal__table--account">
                  <thead>
                    <tr>
                      <th>Choose</th>
                      <th>Bill No</th>
                      <th>Bill Date</th>
                      <th>Type</th>
                      <th>Broker</th>
                      <th>Item</th>
                      <th>Lot</th>
                      <th className="voucher-help-modal__num">Qty</th>
                      <th className="voucher-help-modal__num">Weight</th>
                      {isExportReturn ? <th className="voucher-help-modal__num">Usd Rate</th> : null}
                      {isExportReturn ? <th className="voucher-help-modal__num">Conv</th> : null}
                      <th className="voucher-help-modal__num">Rate</th>
                      <th className="voucher-help-modal__num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invAsk.rows.map((row) => {
                      const on = Boolean(invAsk.picked[row.id]);
                      return (
                        <tr
                          key={row.id}
                          className={`voucher-help-modal__row${on ? ' is-active' : ''}`}
                          onClick={() => setInvAsk((s) => ({ ...s, picked: { ...s.picked, [row.id]: !s.picked[row.id] } }))}
                        >
                          <td>{on ? 'Y' : ''}</td>
                          <td>{row.bill_no}</td>
                          <td>{row.bill_date}</td>
                          <td>{row.b_type}</td>
                          <td>{row.bk_code}</td>
                          <td>{row.item_code} {row.item_name}</td>
                          <td>{row.lot}</td>
                          <td className="voucher-help-modal__num">{row.qnty}</td>
                          <td className="voucher-help-modal__num">{row.weight}</td>
                          {isExportReturn ? <td className="voucher-help-modal__num">{fmtAmt(row.usd_rate)}</td> : null}
                          {isExportReturn ? <td className="voucher-help-modal__num">{fmtAmt(row.conv_rate)}</td> : null}
                          <td className="voucher-help-modal__num">{fmtAmt(row.rate)}</td>
                          <td className="voucher-help-modal__num">{fmtAmt(row.amount)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : null}
            </div>
            <footer className="voucher-help-modal__foot voucher-help-modal__foot--actions">
              <span>
                {isExportReturn
                  ? 'Marked lines are copied onto the return, with the export bill number, date, and type.'
                  : 'Marked lines are copied onto the return, with the sale bill number, date, and type.'}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={invAsk.loading}
                onClick={() => applyExportInvoiceLines(invAsk.rows.filter((row) => invAsk.picked[row.id]))}
              >
                Use selected
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      <SaleBillPrintModal
        open={printOpen}
        apiBase={apiBase}
        compCode={compCode}
        compUid={compUid}
        companyName={formData?.comp_name ?? formData?.COMP_NAME ?? ''}
        billParams={
          header.bill_no
            ? {
                type: docType,
                bType: header.b_type,
                billNo: header.bill_no,
                oracleDt: toOracleDateFromAny(header.bill_date),
                label: `${docTitle} ${header.bill_no}`,
              }
            : null
        }
        onClose={() => setPrintOpen(false)}
      />
      <MasterPartyCreateModal
        open={masterPartyEditRow != null}
        onClose={() => {
          setMasterPartyEditRow(null);
          setMasterPartyEditTarget('');
        }}
        apiBase={apiBase}
        compCode={compCode}
        compUid={compUid}
        compYear={Number(compYear) || 0}
        userName={userName}
        defaultSchedule={masterPartyEditRow?.SCHEDULE ?? masterPartyEditRow?.schedule}
        lockSchedule={false}
        editRow={masterPartyEditRow}
        onUpdated={handleMasterPartyUpdated}
      />
    </div>
  );
}
