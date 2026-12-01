/**
 * Dharra Records — VFP DO FORM dharra WITH 'D' and DO FORM dharrachk.
 * Lines live in PRODUCT (TYPE D). TRN_NO < 101 is issue, TRN_NO >= 101 is received.
 */

'use strict';

const os = require('os');

const DHARRA_TYPE = 'D';

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function txt(v, max) {
  const s = String(v ?? '').trim();
  return max ? s.slice(0, max) : s;
}

function upper(v, max) {
  return txt(v, max).toUpperCase();
}

function ymd(raw, parseDateOnly) {
  const dt = parseDateOnly(raw);
  if (!dt) return '';
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${dt.getFullYear()}-${m}-${d}`;
}

function dmy(raw, parseDateOnly) {
  const s = ymd(raw, parseDateOnly);
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${d}-${m}-${y}`;
}

function pick(row, ...keys) {
  for (const k of keys) {
    if (row && row[k] != null && row[k] !== '') return row[k];
  }
  return '';
}

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function createDharra({ runQuery, parseDateOnly, withCompTransaction, runHubQuery }) {
  const queryHub = typeof runHubQuery === 'function' ? runHubQuery : runQuery;

  async function fetchF13(user_name) {
    const u = String(user_name || '').trim().toUpperCase();
    if (!u) return { f13: '', source: 'empty_user' };
    const tables = ['GRAINFAS.USERS', 'USERS'];
    let blank = null;
    for (const table of tables) {
      try {
        const rows = await queryHub(
          `SELECT F13 FROM ${table} WHERE UPPER(TRIM(USER_NAME)) = :u AND ROWNUM = 1`,
          { u },
          { suppressDbErrorLog: true }
        );
        if (!rows?.length) continue;
        const raw = rows[0].F13 ?? rows[0].f13;
        const f13 = raw != null ? String(raw).trim() : '';
        if (f13) return { f13, source: table };
        if (!blank) blank = { f13: '', source: table };
      } catch (_) {
        /* next USERS table */
      }
    }
    return blank || { f13: '', source: 'none' };
  }

  function permsFromF13(f13, source) {
    if (source === 'none' || source === 'empty_user') {
      return { canOpen: true, canAdd: true, canEdit: true, canDelete: true, flags: 'f13' };
    }
    const padded = String(f13 ?? '').padEnd(4, '0').slice(0, 4);
    const bit = (i) => padded.charAt(i) === '1';
    return { canOpen: bit(0), canAdd: bit(1), canEdit: bit(2), canDelete: bit(3), flags: 'f13' };
  }

  async function permissions(user_name) {
    const { f13, source } = await fetchF13(user_name);
    return { f13, source, ...permsFromF13(f13, source) };
  }

  async function assertPerm(user_name, kind) {
    const perms = await permissions(user_name);
    if (!perms.canOpen) throw httpError('Access Denied', 403);
    if (kind === 'add' && !perms.canAdd) throw httpError('You Can Not Add', 403);
    if (kind === 'edit' && !perms.canEdit) throw httpError('You Can Not Edit', 403);
    if (kind === 'delete' && !perms.canDelete) throw httpError('You Can Not Delete', 403);
    return perms;
  }

  async function context(comp_code, comp_uid) {
    const attempts = [
      `SELECT NVL(LABCD, ' ') AS LABCD, NVL(BARD_STOCK, ' ') AS BARD_STOCK, NVL(WGT_K_Q, 'K') AS WGT_K_Q
       FROM DEFVALUE WHERE COMP_CODE = :comp_code AND ROWNUM = 1`,
      `SELECT NVL(LABCD, ' ') AS LABCD, NVL(WGT_K_Q, 'K') AS WGT_K_Q
       FROM DEFVALUE WHERE COMP_CODE = :comp_code AND ROWNUM = 1`,
      `SELECT NVL(LAB_CODE, ' ') AS LABCD FROM DEFVALUE WHERE COMP_CODE = :comp_code AND ROWNUM = 1`,
    ];
    for (const sql of attempts) {
      try {
        const rows = await runQuery(sql, { comp_code }, comp_uid, { suppressDbErrorLog: true });
        const r = rows?.[0] || {};
        const gk = upper(pick(r, 'WGT_K_Q', 'wgt_k_q')).charAt(0);
        return {
          lab_code: upper(pick(r, 'LABCD', 'labcd')),
          bard_stock: upper(pick(r, 'BARD_STOCK', 'bard_stock')) === 'Y' ? 'Y' : 'N',
          wgt_k_q: gk === 'K' || gk === 'Q' || gk === 'X' || gk === 'W' ? gk : 'K',
        };
      } catch (_) {
        /* next column set */
      }
    }
    return { lab_code: '', bard_stock: 'N', wgt_k_q: 'K' };
  }

  function mapLine(row) {
    const trn = num(pick(row, 'TRN_NO', 'trn_no'));
    return {
      trn_no: trn,
      item_code: num(pick(row, 'ITEM_CODE', 'item_code')) || '',
      item_name: txt(pick(row, 'ITEM_NAME', 'item_name')),
      bard_item_code: num(pick(row, 'BARD_ITEM_CODE', 'bard_item_code')) || '',
      lot: num(pick(row, 'LOT', 'lot')) || '',
      status: upper(pick(row, 'STATUS', 'status'), 1) || 'B',
      god_code: upper(pick(row, 'GOD_CODE', 'god_code'), 6),
      sup_code: upper(pick(row, 'SUP_CODE', 'sup_code'), 6),
      sup_name: txt(pick(row, 'SUP_NAME', 'sup_name', 'NAME', 'name')),
      b_no: num(pick(row, 'B_NO', 'b_no')) || '',
      b_qty: num(pick(row, 'B_QTY', 'b_qty')) || '',
      b_wgt: num(pick(row, 'B_WGT', 'b_wgt')) || '',
      qnty: num(pick(row, 'QNTY', 'qnty')) || '',
      packing: num(pick(row, 'PACKING', 'packing')) || '',
      weight: num(pick(row, 'WEIGHT', 'weight')) || '',
      rate: num(pick(row, 'RATE', 'rate')) || '',
      amount: num(pick(row, 'AMOUNT', 'amount')) || '',
      cost_code: upper(pick(row, 'COST_CODE', 'cost_code'), 6),
      detail: txt(pick(row, 'DETAIL', 'detail'), 50),
      bard_item_code1: num(pick(row, 'BARD_ITEM_CODE1', 'bard_item_code1')) || '',
      bard_qnty1: num(pick(row, 'BARD_QNTY1', 'bard_qnty1')) || '',
      lab_rate: num(pick(row, 'LAB_RATE', 'lab_rate')) || '',
      lab_amt: num(pick(row, 'LAB_AMT', 'lab_amt')) || '',
      stich_rate: num(pick(row, 'STICH_RATE', 'stich_rate')) || '',
      stich_amt: num(pick(row, 'STICH_AMT', 'stich_amt')) || '',
      oth_amt: num(pick(row, 'OTH_AMT', 'oth_amt')) || '',
      exp_date: ymd(pick(row, 'EXP_DATE', 'exp_date'), parseDateOnly),
    };
  }

  function mapHeader(row, rDate, rNo) {
    return {
      r_date: ymd(pick(row, 'R_DATE', 'r_date') || rDate, parseDateOnly),
      r_no: num(pick(row, 'R_NO', 'r_no') || rNo),
      ref_no: txt(pick(row, 'REF_NO', 'ref_no'), 6),
      labour_code: upper(pick(row, 'CODE', 'code'), 6),
      labour_name: txt(pick(row, 'LAB_NAME', 'lab_name')),
      sticher_code: upper(pick(row, 'STICHER_CODE', 'sticher_code'), 6),
      e_lab_rate: num(pick(row, 'E_LAB_RATE', 'e_lab_rate')),
      e_labour: num(pick(row, 'E_LABOUR', 'e_labour')),
      e_lab_cal: upper(pick(row, 'E_LAB_CAL', 'e_lab_cal'), 1),
      l_d_code: upper(pick(row, 'L_D_CODE', 'l_d_code'), 6),
      l_c_code: upper(pick(row, 'L_C_CODE', 'l_c_code'), 6),
      truck_no: txt(pick(row, 'TRUCK_NO', 'truck_no'), 15),
      remarks: txt(pick(row, 'REMARKS', 'remarks'), 100),
    };
  }

  async function loadVoucher(comp_code, comp_uid, rDate, rNo) {
    const dt = parseDateOnly(rDate);
    if (!dt || !num(rNo)) throw httpError('Date and Dharra No. are required', 400);
    const rows = await runQuery(
      `SELECT A.*, B.NAME AS SUP_NAME, C.ITEM_NAME, D.NAME AS LAB_NAME
       FROM PRODUCT A
       LEFT JOIN MASTER B ON A.COMP_CODE = B.COMP_CODE AND TRIM(A.SUP_CODE) = TRIM(B.CODE)
       LEFT JOIN ITEMMAST C ON A.COMP_CODE = C.COMP_CODE AND A.ITEM_CODE = C.ITEM_CODE
       LEFT JOIN MASTER D ON A.COMP_CODE = D.COMP_CODE AND TRIM(A.CODE) = TRIM(D.CODE)
       WHERE A.COMP_CODE = :comp_code AND A.TYPE = :rtype AND A.R_DATE = :r_date AND A.R_NO = :r_no
       ORDER BY A.TRN_NO`,
      { comp_code, rtype: DHARRA_TYPE, r_date: dt, r_no: num(rNo) },
      comp_uid
    );
    if (!rows?.length) throw httpError('Dharra record not found', 404);
    const issue = [];
    const received = [];
    for (const row of rows) {
      const line = mapLine(row);
      if (line.trn_no >= 101) received.push(line);
      else issue.push(line);
    }
    return { header: mapHeader(rows[0], dt, rNo), issue, received };
  }

  async function nextBno(comp_code, comp_uid) {
    const rows = await runQuery(
      `SELECT NVL(MAX(NVL(B_NO, 0)), 0) + 1 AS NEXT_BNO
       FROM LOTSTOCK
       WHERE COMP_CODE = :comp_code`,
      { comp_code },
      comp_uid
    );
    return num(pick(rows?.[0], 'NEXT_BNO', 'next_bno')) || 1;
  }

  async function itemDefaults(comp_code, comp_uid, itemCode) {
    const item = num(itemCode);
    if (!item) throw httpError('Item code is required', 400);
    const lotRows = await runQuery(
      `SELECT NVL(MAX(LOT), 0) AS MX FROM (
         SELECT NVL(LOT, 0) AS LOT FROM PRODUCT WHERE COMP_CODE = :comp_code AND ITEM_CODE = :item_code
         UNION ALL
         SELECT NVL(LOT, 0) AS LOT FROM LOTSTOCK WHERE COMP_CODE = :comp_code AND ITEM_CODE = :item_code
       )`,
      { comp_code, item_code: item },
      comp_uid
    );
    let itemRows = [];
    try {
      itemRows = await runQuery(
        `SELECT I.ITEM_NAME, TRIM(TO_CHAR(I.S_CODE)) AS S_CODE, M.NAME AS S_NAME
         FROM ITEMMAST I
         LEFT JOIN MASTER M ON I.COMP_CODE = M.COMP_CODE AND TRIM(TO_CHAR(I.S_CODE)) = TRIM(M.CODE)
         WHERE I.COMP_CODE = :comp_code AND I.ITEM_CODE = :item_code AND ROWNUM = 1`,
        { comp_code, item_code: item },
        comp_uid
      );
    } catch (_) {
      itemRows = await runQuery(
        `SELECT ITEM_NAME FROM ITEMMAST WHERE COMP_CODE = :comp_code AND ITEM_CODE = :item_code AND ROWNUM = 1`,
        { comp_code, item_code: item },
        comp_uid
      );
    }
    const r = itemRows?.[0] || {};
    const b_no = await nextBno(comp_code, comp_uid);
    return {
      item_code: item,
      item_name: txt(pick(r, 'ITEM_NAME', 'item_name')),
      lot: num(pick(lotRows?.[0], 'MX', 'mx')) + 1,
      s_code: upper(pick(r, 'S_CODE', 's_code'), 6),
      s_name: txt(pick(r, 'S_NAME', 's_name')),
      b_no,
    };
  }

  async function fetchPosting(comp_code, comp_uid, rDate, rNo) {
    const dt = parseDateOnly(rDate);
    const no = num(rNo);
    if (!dt || !no) throw httpError('Date and Dharra No. are required', 400);
    const binds = { comp_code, r_date: dt, r_no: no, dtype: DHARRA_TYPE };
    const mapLedger = (rows) =>
      (rows || []).map((r) => ({
        trn_no: num(pick(r, 'TRN_NO', 'trn_no')),
        code: upper(pick(r, 'CODE', 'code'), 10),
        ac_name: txt(pick(r, 'AC_NAME', 'ac_name')),
        dr_amt: num(pick(r, 'DR_AMT', 'dr_amt')),
        cr_amt: num(pick(r, 'CR_AMT', 'cr_amt')),
        detail: txt(pick(r, 'DETAIL', 'detail')),
        dc_code: upper(pick(r, 'DC_CODE', 'dc_code'), 10),
        item_code: 0,
        qnty: 0,
        weight: 0,
        rate: 0,
        e_type: upper(pick(r, 'VR_TYPE', 'vr_type'), 4),
      }));
    let ledger = [];
    try {
      const rows = await runQuery(
        `SELECT A.TRN_NO, A.VR_TYPE, A.CODE, M.NAME AS AC_NAME, A.DR_AMT, A.CR_AMT, A.DETAIL, A.DC_CODE
         FROM LEDGER A
         LEFT JOIN MASTER M ON A.COMP_CODE = M.COMP_CODE AND TRIM(A.CODE) = TRIM(M.CODE)
         WHERE A.COMP_CODE = :comp_code AND A.TYPE = :dtype AND A.VR_DATE = :r_date AND A.VR_NO = :r_no
           AND A.VR_TYPE IN ('PI', 'PR')
         ORDER BY A.VR_TYPE, A.TRN_NO`,
        binds,
        comp_uid
      );
      ledger = mapLedger(rows);
    } catch (err) {
      if (!/ORA-00904|ORA-00942/i.test(String(err.message))) throw err;
    }
    let lotstock = [];
    try {
      const rows = await runQuery(
        `SELECT A.E_TYPE, A.VR_TYPE, A.ITEM_CODE, I.ITEM_NAME, A.STATUS, A.QNTY, A.WEIGHT, A.RATE, A.AMOUNT,
                A.LOT, A.B_NO, A.GOD_CODE, A.SUP_CODE, A.COST_CODE, A.REMARKS
         FROM LOTSTOCK A
         LEFT JOIN ITEMMAST I ON A.COMP_CODE = I.COMP_CODE AND A.ITEM_CODE = I.ITEM_CODE
         WHERE A.COMP_CODE = :comp_code AND A.TYPE = :dtype AND A.VR_DATE = :r_date AND A.VR_NO = :r_no
         ORDER BY A.VR_TYPE, A.ITEM_CODE, A.LOT`,
        binds,
        comp_uid
      );
      lotstock = (rows || []).map((r) => ({
        e_type: upper(pick(r, 'E_TYPE', 'e_type'), 2),
        item_code: num(pick(r, 'ITEM_CODE', 'item_code')),
        item_name: txt(pick(r, 'ITEM_NAME', 'item_name')),
        status: upper(pick(r, 'STATUS', 'status'), 1),
        qnty: num(pick(r, 'QNTY', 'qnty')),
        weight: num(pick(r, 'WEIGHT', 'weight')),
        rate: num(pick(r, 'RATE', 'rate')),
        amount: num(pick(r, 'AMOUNT', 'amount')),
        lot: num(pick(r, 'LOT', 'lot')),
        b_no: num(pick(r, 'B_NO', 'b_no')),
        god_code: upper(pick(r, 'GOD_CODE', 'god_code'), 6),
        sup_code: upper(pick(r, 'SUP_CODE', 'sup_code'), 6),
        cost_code: upper(pick(r, 'COST_CODE', 'cost_code'), 6),
        remarks: txt(pick(r, 'REMARKS', 'remarks')),
      }));
    } catch (err) {
      if (!/ORA-00904|ORA-00942/i.test(String(err.message))) throw err;
      try {
        const rows = await runQuery(
          `SELECT A.E_TYPE, A.VR_TYPE, A.ITEM_CODE, I.ITEM_NAME, A.STATUS, A.QNTY, A.WEIGHT, A.RATE, A.AMOUNT,
                  A.LOT, A.B_NO, A.GOD_CODE, A.SUP_CODE
           FROM LOTSTOCK A
           LEFT JOIN ITEMMAST I ON A.COMP_CODE = I.COMP_CODE AND A.ITEM_CODE = I.ITEM_CODE
           WHERE A.COMP_CODE = :comp_code AND A.TYPE = :dtype AND A.VR_DATE = :r_date AND A.VR_NO = :r_no
           ORDER BY A.VR_TYPE, A.ITEM_CODE, A.LOT`,
          binds,
          comp_uid
        );
        lotstock = (rows || []).map((r) => ({
          e_type: upper(pick(r, 'E_TYPE', 'e_type'), 2),
          item_code: num(pick(r, 'ITEM_CODE', 'item_code')),
          item_name: txt(pick(r, 'ITEM_NAME', 'item_name')),
          status: upper(pick(r, 'STATUS', 'status'), 1),
          qnty: num(pick(r, 'QNTY', 'qnty')),
          weight: num(pick(r, 'WEIGHT', 'weight')),
          rate: num(pick(r, 'RATE', 'rate')),
          amount: num(pick(r, 'AMOUNT', 'amount')),
          lot: num(pick(r, 'LOT', 'lot')),
          b_no: num(pick(r, 'B_NO', 'b_no')),
          god_code: upper(pick(r, 'GOD_CODE', 'god_code'), 6),
          sup_code: upper(pick(r, 'SUP_CODE', 'sup_code'), 6),
          cost_code: '',
          remarks: '',
        }));
      } catch (err2) {
        if (!/ORA-00904|ORA-00942/i.test(String(err2.message))) throw err2;
      }
    }
    let bills = [];
    try {
      const rows = await runQuery(
        `SELECT A.TRN_NO, A.CODE, M.NAME AS AC_NAME, A.BILL_NO, A.DR_AMT, A.CR_AMT, A.DETAIL, A.BK_CODE, A.TRUCK_NO
         FROM BILLS A
         LEFT JOIN MASTER M ON A.COMP_CODE = M.COMP_CODE AND TRIM(A.CODE) = TRIM(M.CODE)
         WHERE A.COMP_CODE = :comp_code AND A.VR_TYPE = 'PR' AND A.VR_DATE = :r_date AND A.VR_NO = :r_no
         ORDER BY A.TRN_NO`,
        { comp_code, r_date: dt, r_no: no },
        comp_uid
      );
      bills = (rows || []).map((r) => ({
        trn_no: num(pick(r, 'TRN_NO', 'trn_no')),
        code: upper(pick(r, 'CODE', 'code'), 10),
        ac_name: txt(pick(r, 'AC_NAME', 'ac_name')),
        bill_no: txt(pick(r, 'BILL_NO', 'bill_no')),
        dr_amt: num(pick(r, 'DR_AMT', 'dr_amt')),
        cr_amt: num(pick(r, 'CR_AMT', 'cr_amt')),
        detail: txt(pick(r, 'DETAIL', 'detail')),
        bk_code: upper(pick(r, 'BK_CODE', 'bk_code'), 10),
        truck_no: txt(pick(r, 'TRUCK_NO', 'truck_no')),
      }));
    } catch (err) {
      if (!/ORA-00904|ORA-00942/i.test(String(err.message))) throw err;
    }
    const sum = (rows, key) => Math.round(rows.reduce((s, r) => s + num(r[key]), 0) * 100) / 100;
    return {
      ok: true,
      type: DHARRA_TYPE,
      r_no: no,
      stock_table: 'LOTSTOCK',
      counts: { ledger: ledger.length, lotstock: lotstock.length, bardstock: 0, bills: bills.length },
      totals: { ledger_dr: sum(ledger, 'dr_amt'), ledger_cr: sum(ledger, 'cr_amt'), bills_dr: sum(bills, 'dr_amt'), bills_cr: sum(bills, 'cr_amt') },
      ledger,
      lotstock,
      bardstock: [],
      bills,
    };
  }

  async function nextNo(comp_code, comp_uid, rDate) {
    const dt = parseDateOnly(rDate);
    if (!dt) throw httpError('Date is required', 400);
    const rows = await runQuery(
      `SELECT NVL(MAX(R_NO), 0) + 1 AS R_NO
       FROM PRODUCT WHERE COMP_CODE = :comp_code AND TYPE = :rtype AND R_DATE = :r_date`,
      { comp_code, rtype: DHARRA_TYPE, r_date: dt },
      comp_uid
    );
    return num(rows?.[0]?.R_NO ?? rows?.[0]?.r_no) || 1;
  }

  async function listRecords(comp_code, comp_uid, q) {
    const from = parseDateOnly(q.from || q.sdt);
    const to = parseDateOnly(q.to || q.edt);
    if (!from || !to) throw httpError('From date and to date are required', 400);
    const sno = num(q.sno) || 0;
    const eno = num(q.eno) || 999999;
    const listSql = (freightExpr) =>
      `SELECT A.R_DATE, A.R_NO, A.TRN_NO, A.REF_NO, A.TRUCK_NO, A.REMARKS, A.GOD_CODE, A.COST_CODE,
              A.ITEM_CODE, C.ITEM_NAME, A.LOT, A.STATUS, A.B_NO, A.SUP_CODE, B.NAME AS SUP_NAME,
              A.QNTY, A.WEIGHT, A.RATE, A.AMOUNT, A.LAB_RATE, A.LAB_AMT, ${freightExpr} AS FGT_AMT,
              A.CODE, D.NAME AS LAB_NAME, A.DETAIL
       FROM PRODUCT A
       LEFT JOIN MASTER B ON A.COMP_CODE = B.COMP_CODE AND TRIM(A.SUP_CODE) = TRIM(B.CODE)
       LEFT JOIN ITEMMAST C ON A.COMP_CODE = C.COMP_CODE AND A.ITEM_CODE = C.ITEM_CODE
       LEFT JOIN MASTER D ON A.COMP_CODE = D.COMP_CODE AND TRIM(A.CODE) = TRIM(D.CODE)
       WHERE A.COMP_CODE = :comp_code AND A.TYPE = :rtype
         AND A.R_DATE BETWEEN :d1 AND :d2 AND A.R_NO BETWEEN :sno AND :eno
       ORDER BY A.R_DATE, A.R_NO, A.TRN_NO`;
    const listBinds = { comp_code, rtype: DHARRA_TYPE, d1: from, d2: to, sno, eno };
    let rows;
    try {
      rows = await runQuery(listSql('NVL(A.E_LABOUR, 0)'), listBinds, comp_uid);
    } catch (err) {
      if (!/ORA-00904/i.test(String(err.message))) throw err;
      rows = await runQuery(listSql('0'), listBinds, comp_uid);
    }
    const item = num(q.item_code);
    const god = upper(q.god_code);
    const cost = upper(q.cost_code);
    const ref = txt(q.ref_no);
    const lines = (rows || [])
      .filter((r) => !item || num(pick(r, 'ITEM_CODE', 'item_code')) === item)
      .filter((r) => !god || upper(pick(r, 'GOD_CODE', 'god_code')) === god)
      .filter((r) => !cost || upper(pick(r, 'COST_CODE', 'cost_code')) === cost)
      .filter((r) => !ref || txt(pick(r, 'REF_NO', 'ref_no')) === ref)
      .map((r) => {
        const trn = num(pick(r, 'TRN_NO', 'trn_no'));
        const issue = trn < 101;
        return {
          r_date: ymd(pick(r, 'R_DATE', 'r_date'), parseDateOnly),
          r_date_dmy: dmy(pick(r, 'R_DATE', 'r_date'), parseDateOnly),
          r_no: num(pick(r, 'R_NO', 'r_no')),
          trn_no: trn,
          ref_no: txt(pick(r, 'REF_NO', 'ref_no')),
          truck_no: txt(pick(r, 'TRUCK_NO', 'truck_no')),
          remarks: txt(pick(r, 'REMARKS', 'remarks')),
          labour_name: txt(pick(r, 'LAB_NAME', 'lab_name')),
          item_code: num(pick(r, 'ITEM_CODE', 'item_code')),
          item_name: txt(pick(r, 'ITEM_NAME', 'item_name')),
          sup_code: upper(pick(r, 'SUP_CODE', 'sup_code')),
          sup_name: txt(pick(r, 'SUP_NAME', 'sup_name')),
          god_code: upper(pick(r, 'GOD_CODE', 'god_code')),
          cost_code: upper(pick(r, 'COST_CODE', 'cost_code')),
          lot: num(pick(r, 'LOT', 'lot')),
          status: upper(pick(r, 'STATUS', 'status'), 1),
          b_no: num(pick(r, 'B_NO', 'b_no')),
          i_qnty: issue ? num(pick(r, 'QNTY', 'qnty')) : 0,
          i_weight: issue ? num(pick(r, 'WEIGHT', 'weight')) : 0,
          r_qnty: issue ? 0 : num(pick(r, 'QNTY', 'qnty')),
          r_weight: issue ? 0 : num(pick(r, 'WEIGHT', 'weight')),
          rate: num(pick(r, 'RATE', 'rate')),
          i_amount: issue ? num(pick(r, 'AMOUNT', 'amount')) : 0,
          r_amount: issue ? 0 : num(pick(r, 'AMOUNT', 'amount')),
          i_lab_amt: issue ? num(pick(r, 'LAB_AMT', 'lab_amt')) : 0,
          r_lab_amt: issue ? 0 : num(pick(r, 'LAB_AMT', 'lab_amt')),
          fgt_amt: num(pick(r, 'FGT_AMT', 'fgt_amt')),
          detail: txt(pick(r, 'DETAIL', 'detail')),
        };
      });
    const vouchers = [];
    const byKey = new Map();
    for (const line of lines) {
      const key = `${line.r_date}|${line.r_no}`;
      let v = byKey.get(key);
      if (!v) {
        v = {
          r_date: line.r_date,
          r_date_dmy: line.r_date_dmy,
          r_no: line.r_no,
          ref_no: line.ref_no,
          truck_no: line.truck_no,
          labour_name: line.labour_name,
          remarks: line.remarks,
          issue_qty: 0,
          issue_wgt: 0,
          rec_qty: 0,
          rec_wgt: 0,
        };
        byKey.set(key, v);
        vouchers.push(v);
      }
      v.issue_qty += line.i_qnty;
      v.issue_wgt += line.i_weight;
      v.rec_qty += line.r_qnty;
      v.rec_wgt += line.r_weight;
    }
    return { vouchers, lines };
  }

  async function columnSet(exec, table) {
    const { rows } = await exec(
      `SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME = :t`,
      { t: table }
    );
    return new Set((rows || []).map((r) => String(r.COLUMN_NAME || r.column_name || '').toUpperCase()));
  }

  async function insertExisting(exec, table, cols, data) {
    const use = Object.keys(data).filter((c) => cols.has(c) && data[c] !== undefined);
    if (!use.length) return;
    const binds = {};
    for (const c of use) binds[c.toLowerCase()] = data[c];
    const sql = `INSERT INTO ${table} (${use.join(', ')}) VALUES (${use.map((c) => `:${c.toLowerCase()}`).join(', ')})`;
    await exec(sql, binds);
  }

  async function bestEffort(exec, sql, binds) {
    try {
      await exec(sql, binds);
    } catch (_) {
      /* history tables differ by company */
    }
  }

  function cleanLines(rows, startAt) {
    const out = [];
    let n = startAt;
    for (const raw of rows || []) {
      const item = num(raw.item_code);
      if (!item) continue;
      let trn = num(raw.trn_no);
      if (startAt < 101) {
        if (trn < 1 || trn > 100) trn = n;
      } else if (trn < 101) trn = n;
      out.push({ ...raw, item_code: item, trn_no: trn });
      n += 1;
    }
    return out;
  }

  function productRow(base, line, received) {
    const row = {
      COMP_CODE: base.comp_code,
      COMP_YEAR: base.comp_year,
      TYPE: DHARRA_TYPE,
      R_DATE: base.r_date,
      R_NO: base.r_no,
      TRN_NO: line.trn_no,
      ITEM_CODE: num(line.item_code),
      LOT: num(line.lot),
      STATUS: upper(line.status, 1) || 'B',
      GOD_CODE: upper(line.god_code, 6),
      SUP_CODE: upper(line.sup_code, 6),
      QNTY: num(line.qnty),
      WEIGHT: num(line.weight),
      B_NO: num(line.b_no),
      REF_NO: base.ref_no,
      DETAIL: txt(line.detail, 50),
      RATE: num(line.rate),
      AMOUNT: num(line.amount),
      COST_CODE: upper(line.cost_code, 6),
      LAB_RATE: num(line.lab_rate),
      LAB_AMT: num(line.lab_amt),
      CODE: base.labour_code,
      BARD_ITEM_CODE: num(line.bard_item_code),
      BARD_ITEM_CODE1: num(line.bard_item_code1),
      BARD_QNTY1: num(line.bard_qnty1),
      STICH_RATE: num(line.stich_rate),
      STICH_AMT: num(line.stich_amt),
      E_LAB_RATE: base.e_lab_rate,
      E_LABOUR: base.e_labour,
      E_LAB_CAL: base.e_lab_cal,
      L_D_CODE: base.l_d_code,
      L_C_CODE: base.l_c_code,
      TRUCK_NO: base.truck_no,
      REMARKS: base.remarks,
      USER_NAME: base.user_name,
      ENT_DATE: base.today,
      ENT_TIME: base.time,
      MOD_REASON: base.mod_reason,
      COMPUTER_NAME: base.computer,
    };
    if (!received) row.OTH_AMT = num(line.oth_amt);
    if (!received) row.STICHER_CODE = base.sticher_code;
    if (received) {
      row.EXP_DATE = parseDateOnly(line.exp_date);
      row.PACKING = num(line.packing);
    }
    return row;
  }

  async function removeVoucher(exec, comp_code, rDate, rNo) {
    const binds = { comp_code, rtype: DHARRA_TYPE, r_date: rDate, r_no: rNo, pi: 'PI', pr: 'PR' };
    await bestEffort(
      exec,
      `INSERT INTO HI_PRODUCT SELECT * FROM PRODUCT
       WHERE COMP_CODE = :comp_code AND TYPE = :rtype AND R_DATE = :r_date AND R_NO = :r_no`,
      binds
    );
    await exec(
      `DELETE FROM LEDGER WHERE COMP_CODE = :comp_code AND VR_TYPE = :pi AND VR_DATE = :r_date AND VR_NO = :r_no AND TYPE = :rtype`,
      binds
    );
    await exec(
      `DELETE FROM LEDGER WHERE COMP_CODE = :comp_code AND VR_TYPE = :pr AND VR_DATE = :r_date AND VR_NO = :r_no AND TYPE = :rtype`,
      binds
    );
    await exec(
      `DELETE FROM LOTSTOCK WHERE COMP_CODE = :comp_code AND TYPE = :rtype AND VR_DATE = :r_date AND VR_NO = :r_no`,
      binds
    );
    await bestEffort(
      exec,
      `DELETE FROM BARDSTOCK WHERE COMP_CODE = :comp_code AND TYPE = :rtype AND VR_DATE = :r_date AND VR_NO = :r_no`,
      binds
    );
    await bestEffort(
      exec,
      `DELETE FROM BILLS WHERE COMP_CODE = :comp_code AND VR_TYPE = :pr AND VR_DATE = :r_date AND VR_NO = :r_no AND INT_TYPE = 'F'`,
      binds
    );
    await exec(
      `DELETE FROM PRODUCT WHERE COMP_CODE = :comp_code AND TYPE = :rtype AND R_DATE = :r_date AND R_NO = :r_no`,
      binds
    );
  }

  async function postPair(exec, cols, base, vrType, trn, code, other, amount, detail, costCode) {
    if (!amount || !code || !other) return;
    const common = {
      COMP_CODE: base.comp_code,
      COMP_YEAR: base.comp_year,
      VR_TYPE: vrType,
      VR_DATE: base.r_date,
      VR_NO: base.r_no,
      TYPE: DHARRA_TYPE,
      DETAIL: txt(detail, 50),
      USER_NAME: base.user_name,
      ENT_DATE: base.today,
      ENT_TIME: base.time,
      COMPUTER_NAME: base.computer,
    };
    await insertExisting(exec, 'LEDGER', cols, {
      ...common,
      CODE: code,
      DR_AMT: 0,
      CR_AMT: amount,
      DC_CODE: other || null,
      TRN_NO: trn,
    });
    await insertExisting(exec, 'LEDGER', cols, {
      ...common,
      CODE: other || code,
      DR_AMT: amount,
      CR_AMT: 0,
      DC_CODE: code,
      TRN_NO: trn + 1,
      COST_CODE: costCode || null,
    });
  }

  async function saveVoucher(body) {
    const comp_code = txt(body.comp_code);
    const comp_uid = body.comp_uid;
    const user_name = txt(body.user_name, 30);
    const mode = txt(body.mode).toLowerCase() === 'edit' ? 'edit' : 'new';
    await assertPerm(user_name, mode === 'edit' ? 'edit' : 'add');
    const header = body.header || {};
    const rDate = parseDateOnly(header.r_date);
    const rNo = num(header.r_no);
    if (!comp_code || !rDate || !rNo) throw httpError('Company, date and Dharra No. are required', 400);
    const fyMin = ymd(body.fy_min, parseDateOnly);
    const fyMax = ymd(body.fy_max, parseDateOnly);
    const rYmd = ymd(rDate, parseDateOnly);
    if ((fyMin && rYmd < fyMin) || (fyMax && rYmd > fyMax)) throw httpError('Invalid Date Range', 400);
    if (mode === 'edit' && !txt(header.mod_reason)) throw httpError('Enter Valid Reason for Modification', 400);
    const issue = cleanLines(body.issue, 1);
    const received = cleanLines(body.received, 101);
    if (!issue.length && !received.length) throw httpError('Enter at least one item line', 400);
    const ctx = await context(comp_code, comp_uid);
    const origDate = parseDateOnly(body.orig_r_date) || rDate;
    const origNo = num(body.orig_r_no) || rNo;
    const sameKey = mode === 'edit' && ymd(origDate, parseDateOnly) === rYmd && origNo === rNo;
    if (!sameKey) {
      const exist = await runQuery(
        `SELECT R_NO FROM PRODUCT WHERE COMP_CODE = :comp_code AND TYPE = :rtype AND R_DATE = :r_date AND R_NO = :r_no AND ROWNUM = 1`,
        { comp_code, rtype: DHARRA_TYPE, r_date: rDate, r_no: rNo },
        comp_uid
      );
      if (exist?.length) throw httpError('Dharra No. Already Exist', 409);
    }
    const now = new Date();
    const base = {
      comp_code,
      comp_year: txt(body.comp_year),
      r_date: rDate,
      r_no: rNo,
      ref_no: txt(header.ref_no, 6),
      labour_code: upper(header.labour_code, 6),
      sticher_code: upper(header.sticher_code, 6),
      e_lab_rate: num(header.e_lab_rate),
      e_labour: num(header.e_labour),
      e_lab_cal: upper(header.e_lab_cal, 1),
      l_d_code: upper(header.l_d_code, 6),
      l_c_code: upper(header.l_c_code, 6),
      truck_no: txt(header.truck_no, 15),
      remarks: txt(header.remarks, 100),
      mod_reason: txt(header.mod_reason, 100),
      user_name,
      today: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
      time: now.toTimeString().slice(0, 8),
      computer: txt(`${os.hostname()}`, 40),
    };
    const costCode =
      upper(received.find((l) => upper(l.cost_code))?.cost_code, 6) ||
      upper(issue.find((l) => upper(l.cost_code))?.cost_code, 6);
    const issueQty = issue.reduce((s, l) => s + num(l.qnty), 0);
    const recQty = received.reduce((s, l) => s + num(l.qnty), 0);
    const recWgt = received.reduce((s, l) => s + num(l.weight), 0);
    const issueLab = issue.reduce((s, l) => s + num(l.lab_amt), 0);
    const recLab = received.reduce((s, l) => s + num(l.lab_amt), 0);
    const issueStich = issue.reduce((s, l) => s + num(l.stich_amt), 0);
    const recStich = received.reduce((s, l) => s + num(l.stich_amt), 0);
    const firstGod = upper(issue[0]?.god_code, 6);
    const lastGod = upper(received[0]?.god_code, 6);

    await withCompTransaction(comp_uid, async (exec) => {
      const productCols = await columnSet(exec, 'PRODUCT');
      const lotCols = await columnSet(exec, 'LOTSTOCK');
      const ledCols = await columnSet(exec, 'LEDGER');
      let bardCols = new Set();
      try {
        bardCols = await columnSet(exec, 'BARDSTOCK');
      } catch (_) {
        bardCols = new Set();
      }
      let billCols = new Set();
      try {
        billCols = await columnSet(exec, 'BILLS');
      } catch (_) {
        billCols = new Set();
      }
      if (mode === 'edit') await removeVoucher(exec, comp_code, origDate, origNo);
      const writeSide = async (lines, receivedSide, vrType, eType) => {
        for (const line of lines) {
          await insertExisting(exec, 'PRODUCT', productCols, productRow(base, line, receivedSide));
          const lotAmt = num(line.amount) + num(line.lab_amt) + num(line.stich_amt) + (receivedSide ? 0 : num(line.oth_amt));
          await insertExisting(exec, 'LOTSTOCK', lotCols, {
            COMP_CODE: base.comp_code,
            COMP_YEAR: base.comp_year,
            VR_TYPE: vrType,
            TYPE: DHARRA_TYPE,
            VR_DATE: base.r_date,
            VR_NO: base.r_no,
            E_TYPE: eType,
            SUP_CODE: upper(line.sup_code, 6),
            ITEM_CODE: num(line.item_code),
            STATUS: upper(line.status, 1) || 'B',
            QNTY: num(line.qnty),
            WEIGHT: num(line.weight),
            LOT: num(line.lot),
            B_NO: num(line.b_no),
            GOD_CODE: upper(line.god_code, 6),
            SUP_DATE: base.r_date,
            REMARKS: txt(line.detail, 50),
            EXP_DATE: receivedSide ? parseDateOnly(line.exp_date) : null,
            RATE: num(line.rate),
            AMOUNT: lotAmt,
            COST_CODE: upper(line.cost_code, 6),
            G_WEIGHT: num(line.weight),
            A_WEIGHT: num(line.weight),
            USER_NAME: base.user_name,
            ENT_DATE: base.today,
            ENT_TIME: base.time,
            COMPUTER_NAME: base.computer,
          });
          if (ctx.bard_stock === 'Y' && bardCols.size) {
            if (num(line.bard_item_code)) {
              await insertExisting(exec, 'BARDSTOCK', bardCols, {
                COMP_CODE: base.comp_code,
                COMP_YEAR: base.comp_year,
                VR_TYPE: vrType,
                TYPE: DHARRA_TYPE,
                VR_DATE: base.r_date,
                VR_NO: base.r_no,
                E_TYPE: 'S',
                SUP_CODE: upper(line.sup_code, 6),
                ITEM_CODE: num(line.bard_item_code),
                STATUS: upper(line.status, 1) || 'B',
                QNTY: num(line.qnty),
                WEIGHT: num(line.weight),
                LOT: num(line.lot),
                B_NO: num(line.b_no),
                GOD_CODE: upper(line.god_code, 6),
                SUP_DATE: base.r_date,
                REMARKS: txt(line.detail, 50),
                RATE: num(line.rate),
                AMOUNT: lotAmt,
                COST_CODE: upper(line.cost_code, 6),
              });
            }
            if (num(line.bard_qnty1) && num(line.bard_item_code1)) {
              const bq = num(line.bard_qnty1);
              await insertExisting(exec, 'BARDSTOCK', bardCols, {
                COMP_CODE: base.comp_code,
                COMP_YEAR: base.comp_year,
                VR_TYPE: vrType,
                TYPE: DHARRA_TYPE,
                VR_DATE: base.r_date,
                VR_NO: base.r_no,
                E_TYPE: bq < 0 ? 'R' : 'S',
                SUP_CODE: upper(line.sup_code, 6),
                ITEM_CODE: num(line.bard_item_code1),
                STATUS: upper(line.status, 1) || 'B',
                QNTY: Math.abs(bq),
                WEIGHT: num(line.weight),
                LOT: num(line.lot),
                B_NO: num(line.b_no),
                GOD_CODE: upper(line.god_code, 6),
                SUP_DATE: base.r_date,
                REMARKS: txt(line.detail, 50),
                RATE: num(line.rate),
                AMOUNT: lotAmt,
                COST_CODE: upper(line.cost_code, 6),
              });
            }
          }
        }
      };
      await writeSide(issue, false, 'I', 'S');
      await writeSide(received, true, 'R', 'R');
      const lab = ctx.lab_code;
      if (issueLab && base.labour_code) {
        await postPair(exec, ledCols, base, 'PI', 1, base.labour_code, lab, issueLab, `${issueQty} ISSUE`, costCode);
      }
      if (recLab && base.labour_code) {
        await postPair(exec, ledCols, base, 'PR', 3, base.labour_code, lab, recLab, `${recQty} PRODUCTION`, costCode);
      }
      if (issueStich && base.sticher_code) {
        await postPair(exec, ledCols, base, 'PI', 5, base.sticher_code, lab, issueStich, `${issueQty} ISSUE`, costCode);
      }
      if (recStich && base.sticher_code) {
        await postPair(exec, ledCols, base, 'PR', 7, base.sticher_code, lab, recStich, `${recQty} PRODUCTION`, costCode);
      }
      if (base.e_labour && base.l_d_code && base.l_c_code && billCols.size) {
        const detail = `${recQty} ${recWgt.toFixed(3)} ${firstGod} TO ${lastGod}`;
        await postPair(exec, ledCols, base, 'PR', 501, base.l_c_code, base.l_d_code, base.e_labour, detail, costCode);
        await insertExisting(exec, 'BILLS', billCols, {
          COMP_CODE: base.comp_code,
          COMP_YEAR: base.comp_year,
          VR_TYPE: 'PR',
          VR_DATE: base.r_date,
          VR_NO: base.r_no,
          CODE: base.l_c_code,
          DR_AMT: 0,
          CR_AMT: base.e_labour,
          BILL_DATE: base.r_date,
          BILL_NO: base.r_no,
          B_TYPE: 'N',
          V_DATE: base.r_date,
          DETAIL: txt(`Wgt:${recWgt.toFixed(3)} Q ${recQty}`, 50),
          TRN_NO: 2,
          TRUCK_NO: base.truck_no,
          BK_CODE: base.l_d_code,
          INT_TYPE: 'F',
        });
      }
    });
    return { ok: true, r_no: rNo, r_date: rYmd };
  }

  async function deleteVoucher(body) {
    const comp_code = txt(body.comp_code);
    const comp_uid = body.comp_uid;
    await assertPerm(txt(body.user_name), 'delete');
    const rDate = parseDateOnly(body.r_date);
    const rNo = num(body.r_no);
    if (!comp_code || !rDate || !rNo) throw httpError('Date and Dharra No. are required', 400);
    if (!txt(body.mod_reason)) throw httpError('Enter Valid Reason for Deletion', 400);
    await withCompTransaction(comp_uid, async (exec) => {
      await removeVoucher(exec, comp_code, rDate, rNo);
    });
    return { ok: true };
  }

  function registerRoutes(app) {
    app.get('/api/dharra/user-permissions', async (req, res) => {
      try {
        const perms = await permissions(req.query.user_name);
        res.json(perms);
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra/context', async (req, res) => {
      try {
        if (!req.query.comp_code) return res.status(400).json({ error: 'comp_code is required' });
        res.json(await context(req.query.comp_code, req.query.comp_uid));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra/next-bno', async (req, res) => {
      try {
        const b_no = await nextBno(req.query.comp_code, req.query.comp_uid);
        res.json({ b_no });
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra/item-defaults', async (req, res) => {
      try {
        res.json(await itemDefaults(req.query.comp_code, req.query.comp_uid, req.query.item_code));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra/posting', async (req, res) => {
      try {
        res.json(await fetchPosting(req.query.comp_code, req.query.comp_uid, req.query.r_date, req.query.r_no));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra/next-no', async (req, res) => {
      try {
        const r_no = await nextNo(req.query.comp_code, req.query.comp_uid, req.query.r_date);
        res.json({ r_no });
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra/list', async (req, res) => {
      try {
        res.json(await listRecords(req.query.comp_code, req.query.comp_uid, req.query));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.get('/api/dharra', async (req, res) => {
      try {
        res.json(await loadVoucher(req.query.comp_code, req.query.comp_uid, req.query.r_date, req.query.r_no));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.post('/api/dharra/save', async (req, res) => {
      try {
        res.json(await saveVoucher(req.body || {}));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
    app.post('/api/dharra/delete', async (req, res) => {
      try {
        res.json(await deleteVoucher(req.body || {}));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
  }

  return { registerRoutes };
}

module.exports = { createDharra };
