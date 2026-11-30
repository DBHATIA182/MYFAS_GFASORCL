/**
 * Sale Other Item — VFP DO FORM SALE_EXTRA WITH 'SX'.
 * Rows live on SALE (TYPE='SX'). Ledger VR_TYPE='SX'. Outstanding on BILLS.
 */

'use strict';

const SX_TYPE = 'SX';

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function round2(v) {
  return Math.round((num(v) + Number.EPSILON) * 100) / 100;
}

function normCode(v) {
  return String(v ?? '').trim().toUpperCase();
}

function createSaleExtra({ runQuery, parseDateOnly, withCompTransaction }) {
  function formatDateBind(raw) {
    if (typeof parseDateOnly === 'function') {
      const d = parseDateOnly(raw);
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
    }
    const s = String(raw || '').trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return null;
  }

  function formatDateOut(raw) {
    if (raw == null || raw === '') return '';
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
      const dd = String(raw.getDate()).padStart(2, '0');
      const mm = String(raw.getMonth() + 1).padStart(2, '0');
      return `${dd}-${mm}-${raw.getFullYear()}`;
    }
    const s = String(raw).trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (dmy) return `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3]}`;
    return s.slice(0, 10);
  }

  function makeQuery(exec) {
    return async (sql, binds = {}) => {
      const result = await exec(sql, binds);
      return result?.rows ?? result;
    };
  }

  function httpError(message, status = 400) {
    const err = new Error(message);
    err.status = status;
    return err;
  }

  function pick(row, key) {
    if (!row) return undefined;
    if (row[key] != null) return row[key];
    const lower = key.toLowerCase();
    if (row[lower] != null) return row[lower];
    return undefined;
  }

  async function assertCodes(comp_code, codes, comp_uid, query) {
    const list = [...new Set(codes.map(normCode).filter(Boolean))];
    const found = new Map();
    if (!list.length) return found;
    const binds = { comp_code: Number(comp_code) || 0 };
    const ph = list.map((code, i) => {
      binds[`c${i}`] = code;
      return `:c${i}`;
    });
    const sql = `SELECT TRIM(CODE) AS CODE, TRIM(NAME) AS NAME
       FROM MASTER
      WHERE COMP_CODE = :comp_code AND TRIM(CODE) IN (${ph.join(', ')})`;
    const rows = query ? await query(sql, binds) : await runQuery(sql, binds, comp_uid);
    (rows || []).forEach((r) => found.set(normCode(pick(r, 'CODE')), String(pick(r, 'NAME') || '').trim()));
    return found;
  }

  async function nextNo(comp_code, comp_uid, query) {
    const sql = `SELECT NVL(MAX(BILL_NO), 0) + 1 AS BILL_NO
       FROM SALE WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type`;
    const binds = { comp_code: Number(comp_code) || 0, type: SX_TYPE };
    const rows = query ? await query(sql, binds) : await runQuery(sql, binds, comp_uid);
    return Number(pick(rows?.[0], 'BILL_NO') ?? 1) || 1;
  }

  async function lookups(comp_code, comp_uid) {
    const cc = Number(comp_code) || 0;
    let flags = { cgst_code: '', sgst_code: '', igst_code: '', fgt_code: '', roff_code: '' };
    try {
      const rows = await runQuery(
        `SELECT NVL(CGST_CODE, ' ') AS CGST_CODE,
                NVL(SGST_CODE, ' ') AS SGST_CODE,
                NVL(IGST_CODE, ' ') AS IGST_CODE,
                NVL(FGTCD, NVL(FGT_CODE, ' ')) AS FGT_CODE,
                NVL(ROFF_CODE, ' ') AS ROFF_CODE
           FROM DEFVALUE WHERE COMP_CODE = :comp_code AND ROWNUM = 1`,
        { comp_code: cc },
        comp_uid
      );
      const r = rows?.[0] || {};
      flags = {
        cgst_code: normCode(pick(r, 'CGST_CODE')),
        sgst_code: normCode(pick(r, 'SGST_CODE')),
        igst_code: normCode(pick(r, 'IGST_CODE')),
        fgt_code: normCode(pick(r, 'FGT_CODE')),
        roff_code: normCode(pick(r, 'ROFF_CODE')),
      };
    } catch (err) {
      if (!/ORA-00904|ORA-00942/i.test(String(err.message || ''))) throw err;
    }

    let items = [];
    try {
      const rows = await runQuery(
        `SELECT I.ITEM_CODE, TRIM(I.ITEM_NAME) AS ITEM_NAME,
                TRIM(NVL(I.S_CODE, ' ')) AS S_CODE,
                NVL(I.TAX_PER, 0) AS TAX_PER,
                TRIM(NVL(I.HSN_CODE, ' ')) AS HSN_CODE,
                TRIM(NVL(M.NAME, ' ')) AS S_NAME
           FROM ITEMMAST I
           LEFT JOIN MASTER M ON I.COMP_CODE = M.COMP_CODE AND I.S_CODE = M.CODE
          WHERE I.COMP_CODE = :comp_code
          ORDER BY I.ITEM_NAME`,
        { comp_code: cc },
        comp_uid
      );
      items = (rows || []).map(mapItem);
    } catch (err) {
      if (!/ORA-00904/i.test(String(err.message || ''))) throw err;
      const rows = await runQuery(
        `SELECT I.ITEM_CODE, TRIM(I.ITEM_NAME) AS ITEM_NAME,
                TRIM(NVL(I.S_CODE, ' ')) AS S_CODE,
                NVL(I.TAX_PER, 0) AS TAX_PER,
                TRIM(NVL(M.NAME, ' ')) AS S_NAME
           FROM ITEMMAST I
           LEFT JOIN MASTER M ON I.COMP_CODE = M.COMP_CODE AND I.S_CODE = M.CODE
          WHERE I.COMP_CODE = :comp_code
          ORDER BY I.ITEM_NAME`,
        { comp_code: cc },
        comp_uid
      );
      items = (rows || []).map(mapItem);
    }
    return { ok: true, ...flags, items };
  }

  function mapItem(r) {
    return {
      item_code: Number(pick(r, 'ITEM_CODE') ?? 0) || 0,
      ITEM_CODE: Number(pick(r, 'ITEM_CODE') ?? 0) || 0,
      item_name: String(pick(r, 'ITEM_NAME') || '').trim(),
      ITEM_NAME: String(pick(r, 'ITEM_NAME') || '').trim(),
      s_code: normCode(pick(r, 'S_CODE')),
      s_name: String(pick(r, 'S_NAME') || '').trim(),
      tax_per: num(pick(r, 'TAX_PER')),
      hsn_code: String(pick(r, 'HSN_CODE') || '').trim(),
    };
  }

  async function partyInfo(comp_code, comp_uid, code) {
    const binds = { comp_code: Number(comp_code) || 0, code: normCode(code) };
    let rows;
    try {
      rows = await runQuery(
        `SELECT TRIM(NAME) AS NAME, NVL(ADD1, ' ') AS ADD1, NVL(ADD2, ' ') AS ADD2,
                NVL(ADD3, ' ') AS ADD3, NVL(CITY, ' ') AS CITY, NVL(GST_NO, ' ') AS GST_NO,
                NVL(L_C, 'L') AS L_C, NVL(STATE, ' ') AS STATE, NVL(STATE_CODE, ' ') AS STATE_CODE,
                NVL(PAN, ' ') AS PAN
           FROM MASTER
          WHERE COMP_CODE = :comp_code AND TRIM(CODE) = :code AND ROWNUM = 1`,
        binds,
        comp_uid
      );
    } catch (err) {
      if (!/ORA-00904/i.test(String(err.message || ''))) throw err;
      rows = await runQuery(
        `SELECT TRIM(NAME) AS NAME, NVL(CITY, ' ') AS CITY, NVL(GST_NO, ' ') AS GST_NO
           FROM MASTER
          WHERE COMP_CODE = :comp_code AND TRIM(CODE) = :code AND ROWNUM = 1`,
        binds,
        comp_uid
      );
    }
    const r = rows?.[0];
    if (!r) return { ok: true, found: false };
    return {
      ok: true,
      found: true,
      name: String(pick(r, 'NAME') || '').trim(),
      add1: String(pick(r, 'ADD1') || '').trim(),
      add2: String(pick(r, 'ADD2') || '').trim(),
      add3: String(pick(r, 'ADD3') || '').trim(),
      city: String(pick(r, 'CITY') || '').trim(),
      gst_no: String(pick(r, 'GST_NO') || '').trim(),
      l_c: String(pick(r, 'L_C') || 'L').trim().toUpperCase().slice(0, 1) || 'L',
      state: String(pick(r, 'STATE') || '').trim(),
      state_code: String(pick(r, 'STATE_CODE') || '').trim(),
      pan: String(pick(r, 'PAN') || '').trim(),
    };
  }

  function mapHeader(r) {
    return {
      bill_date: formatDateOut(pick(r, 'BILL_DATE')),
      bill_no: Number(pick(r, 'BILL_NO') ?? 0) || 0,
      b_type: String(pick(r, 'B_TYPE') || 'N').trim().toUpperCase().slice(0, 1) || 'N',
      days: num(pick(r, 'DAYS')),
      code: normCode(pick(r, 'CODE')),
      party_name: String(pick(r, 'PARTY_NAME') || '').trim(),
      city: String(pick(r, 'CITY') || '').trim(),
      gst_no: String(pick(r, 'GST_NO') || '').trim(),
      l_c: String(pick(r, 'L_C') || 'L').trim().toUpperCase().slice(0, 1) || 'L',
      add1: String(pick(r, 'ADD1') || '').trim(),
      add2: String(pick(r, 'ADD2') || '').trim(),
      add3: String(pick(r, 'ADD3') || '').trim(),
      state: String(pick(r, 'STATE') || '').trim(),
      delv_code: normCode(pick(r, 'DELV_CODE')),
      consignee_name: String(pick(r, 'CONSIGNEE_NAME') || '').trim(),
      consignee_add1: String(pick(r, 'CONSG_ADD1') || '').trim(),
      consignee_add2: String(pick(r, 'CONSG_ADD2') || '').trim(),
      consignee_add3: String(pick(r, 'CONSG_ADD3') || '').trim(),
      consignee_city: String(pick(r, 'CONSG_CITY') || '').trim(),
      consignee_state: String(pick(r, 'CONSG_STATE') || '').trim(),
      consignee_gst: String(pick(r, 'CONSG_GST') || '').trim(),
      bk_code: normCode(pick(r, 'BK_CODE')),
      broker_name: String(pick(r, 'BROKER_NAME') || '').trim(),
      gr_no: String(pick(r, 'GR_NO') || '').trim(),
      tpt: String(pick(r, 'TPT') || '').trim(),
      truck_no: String(pick(r, 'TRUCK_NO') || '').trim(),
      remarks: String(pick(r, 'REMARKS') || '').trim(),
      freight: num(pick(r, 'FREIGHT')),
      fgt_code: normCode(pick(r, 'FGT_CODE')),
      oth_exp1: num(pick(r, 'OTH_EXP1')),
      oth_cd1: normCode(pick(r, 'OTH_CD1')),
      cgst_code: normCode(pick(r, 'CGST_CODE')),
      sgst_code: normCode(pick(r, 'SGST_CODE')),
      igst_code: normCode(pick(r, 'IGST_CODE')),
      cgst_amt: num(pick(r, 'CGST_AMT')),
      sgst_amt: num(pick(r, 'SGST_AMT')),
      igst_amt: num(pick(r, 'IGST_AMT')),
      bill_amt: num(pick(r, 'BILL_AMT')),
      mod_reason: String(pick(r, 'MOD_REASON') || '').trim(),
      irn_no: String(pick(r, 'IRN_NO') || '').trim(),
      ack_no: String(pick(r, 'ACK_NO') || '').trim(),
      eway_no: String(pick(r, 'EWAY_NO') || '').trim(),
      eway_bill_date: String(pick(r, 'EWAY_BILL_DATE') || '').trim(),
      eway_valid_date: String(pick(r, 'EWAY_VALID_DATE') || '').trim(),
      signed_qr_code: String(pick(r, 'SIGNED_QR_CODE') || '').trim(),
    };
  }

  function mapLine(r) {
    return {
      trn_no: Number(pick(r, 'TRN_NO') ?? 0) || 0,
      item_code: Number(pick(r, 'ITEM_CODE') ?? 0) || 0,
      item_name: String(pick(r, 'ITEM_NAME') || '').trim(),
      hsn_code: String(pick(r, 'HSN_CODE') || '').trim(),
      s_code: normCode(pick(r, 'SUP_CODE')),
      s_name: String(pick(r, 'S_NAME') || '').trim(),
      qnty: num(pick(r, 'QNTY')),
      rate: num(pick(r, 'RATE')),
      amount: num(pick(r, 'AMOUNT')),
      dis_per: num(pick(r, 'DIS_PER')),
      dis_amt: num(pick(r, 'DIS_AMT')),
      cgst_per: num(pick(r, 'CGST_PER')),
      cgst_amt: num(pick(r, 'CGST_AMT')),
      sgst_per: num(pick(r, 'SGST_PER')),
      sgst_amt: num(pick(r, 'SGST_AMT')),
      igst_per: num(pick(r, 'IGST_PER')),
      igst_amt: num(pick(r, 'IGST_AMT')),
      taxable: num(pick(r, 'TAXABLE')),
    };
  }

  const LOAD_SQL = `SELECT A.BILL_DATE, A.BILL_NO, A.B_TYPE, A.DAYS, A.CODE,
      TRIM(P.NAME) AS PARTY_NAME, NVL(P.CITY, ' ') AS CITY, NVL(P.GST_NO, ' ') AS GST_NO,
      NVL(P.L_C, 'L') AS L_C, NVL(P.ADD1, ' ') AS ADD1, NVL(P.ADD2, ' ') AS ADD2,
      NVL(P.ADD3, ' ') AS ADD3, NVL(P.STATE, ' ') AS STATE,
      A.DELV_CODE, TRIM(D.NAME) AS CONSIGNEE_NAME,
      NVL(D.ADD1, ' ') AS CONSG_ADD1, NVL(D.ADD2, ' ') AS CONSG_ADD2, NVL(D.ADD3, ' ') AS CONSG_ADD3,
      NVL(D.CITY, ' ') AS CONSG_CITY, NVL(D.STATE, ' ') AS CONSG_STATE, NVL(D.GST_NO, ' ') AS CONSG_GST,
      A.BK_CODE, TRIM(K.NAME) AS BROKER_NAME,
      A.GR_NO, A.TPT, A.TRUCK_NO, A.REMARKS, A.FREIGHT, A.FGT_CODE,
      A.OTH_EXP1, A.OTH_CD1, A.CGST_CODE, A.SGST_CODE, A.IGST_CODE,
      A.CGST_AMT, A.SGST_AMT, A.IGST_AMT, A.BILL_AMT, A.MOD_REASON,
      A.IRN_NO, A.ACK_NO, A.EWAY_NO, A.EWAY_BILL_DATE, A.EWAY_VALID_DATE, A.SIGNED_QR_CODE,
      A.TRN_NO, A.ITEM_CODE, TRIM(I.ITEM_NAME) AS ITEM_NAME, NVL(I.HSN_CODE, ' ') AS HSN_CODE,
      A.SUP_CODE, TRIM(S.NAME) AS S_NAME, A.QNTY, A.RATE, A.AMOUNT,
      A.DIS_PER, A.DIS_AMT, A.CGST_PER, A.SGST_PER, A.IGST_PER, A.TAXABLE
    FROM SALE A
    LEFT JOIN MASTER P ON A.COMP_CODE = P.COMP_CODE AND A.CODE = P.CODE
    LEFT JOIN MASTER D ON A.COMP_CODE = D.COMP_CODE AND A.DELV_CODE = D.CODE
    LEFT JOIN MASTER K ON A.COMP_CODE = K.COMP_CODE AND A.BK_CODE = K.CODE
    LEFT JOIN MASTER S ON A.COMP_CODE = S.COMP_CODE AND A.SUP_CODE = S.CODE
    LEFT JOIN ITEMMAST I ON A.COMP_CODE = I.COMP_CODE AND A.ITEM_CODE = I.ITEM_CODE
   WHERE A.COMP_CODE = :comp_code AND TRIM(A.TYPE) = :type
     AND A.BILL_NO = :bill_no
     AND NVL(TRIM(A.B_TYPE), 'N') = :b_type
   ORDER BY A.TRN_NO`;

  async function loadBill(comp_code, comp_uid, bill_no, b_type, query) {
    const cc = Number(comp_code) || 0;
    const no = Number(bill_no) || 0;
    const bt = String(b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    if (!no) throw httpError('Bill No. is required.');
    const binds = { comp_code: cc, type: SX_TYPE, bill_no: no, b_type: bt };
    const run = (sql) => (query ? query(sql, binds) : runQuery(sql, binds, comp_uid));
    let rows;
    try {
      rows = await run(LOAD_SQL);
    } catch (err) {
      if (!/ORA-00904/i.test(String(err.message || ''))) throw err;
      rows = await run(LOAD_SQL.replace(/NVL\(I\.HSN_CODE, ' '\) AS HSN_CODE,/g, "' ' AS HSN_CODE,"));
    }
    if (!rows?.length) throw httpError(`Sale bill ${no} not found.`, 404);
    const header = mapHeader(rows[0]);
    const gst = rows.reduce(
      (s, r) => ({
        cgst: s.cgst + num(pick(r, 'CGST_AMT')),
        sgst: s.sgst + num(pick(r, 'SGST_AMT')),
        igst: s.igst + num(pick(r, 'IGST_AMT')),
        taxable: s.taxable + (num(pick(r, 'AMOUNT')) - num(pick(r, 'DIS_AMT'))),
      }),
      { cgst: 0, sgst: 0, igst: 0, taxable: 0 }
    );
    header.cgst_amt = round2(gst.cgst);
    header.sgst_amt = round2(gst.sgst);
    header.igst_amt = round2(gst.igst);
    header.taxable = round2(gst.taxable);
    return { ok: true, type: SX_TYPE, header, lines: rows.map(mapLine) };
  }

  async function listBills(comp_code, comp_uid) {
    const rows = await runQuery(
      `SELECT TRUNC(A.BILL_DATE) AS BILL_DATE, A.BILL_NO, NVL(TRIM(A.B_TYPE), 'N') AS B_TYPE,
              MAX(A.CODE) AS CODE, MAX(P.NAME) AS PARTY_NAME,
              MAX(NVL(A.BILL_AMT, 0)) AS BILL_AMT
         FROM SALE A
         LEFT JOIN MASTER P ON A.COMP_CODE = P.COMP_CODE AND A.CODE = P.CODE
        WHERE A.COMP_CODE = :comp_code AND TRIM(A.TYPE) = :type
        GROUP BY TRUNC(A.BILL_DATE), A.BILL_NO, NVL(TRIM(A.B_TYPE), 'N')
        ORDER BY TRUNC(A.BILL_DATE) DESC, A.BILL_NO DESC`,
      { comp_code: Number(comp_code) || 0, type: SX_TYPE },
      comp_uid
    );
    return (rows || []).map((r) => ({
      bill_date: formatDateOut(pick(r, 'BILL_DATE')),
      bill_no: Number(pick(r, 'BILL_NO') ?? 0) || 0,
      b_type: String(pick(r, 'B_TYPE') || 'N').trim() || 'N',
      code: normCode(pick(r, 'CODE')),
      party_name: String(pick(r, 'PARTY_NAME') || '').trim(),
      bill_amt: num(pick(r, 'BILL_AMT')),
    }));
  }

  async function deleteBundle(q, cc, billNo, bType) {
    const binds = { comp_code: cc, type: SX_TYPE, bill_no: billNo, b_type: bType };
    try {
      await q(
        `INSERT INTO HI_SALE SELECT * FROM SALE
          WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type AND BILL_NO = :bill_no
            AND NVL(TRIM(B_TYPE), 'N') = :b_type`,
        binds
      );
    } catch (err) {
      if (!/ORA-00942|ORA-00904/i.test(String(err.message || ''))) throw err;
    }
    await q(
      `DELETE FROM LEDGER
        WHERE COMP_CODE = :comp_code AND TRIM(VR_TYPE) = :type AND VR_NO = :bill_no
          AND NVL(TRIM(TYPE), 'N') = :b_type`,
      binds
    );
    try {
      await q(
        `DELETE FROM BILLS
          WHERE COMP_CODE = :comp_code AND TRIM(VR_TYPE) = :type AND VR_NO = :bill_no
            AND NVL(TRIM(TYPE), 'N') = :b_type`,
        binds
      );
    } catch (err) {
      if (!/ORA-00942|ORA-00904/i.test(String(err.message || ''))) throw err;
    }
    await q(
      `DELETE FROM SALE
        WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type AND BILL_NO = :bill_no
          AND NVL(TRIM(B_TYPE), 'N') = :b_type`,
      binds
    );
  }

  function prepareLines(rawLines) {
    const lines = [];
    (Array.isArray(rawLines) ? rawLines : []).forEach((ln, i) => {
      const item_code = Number(ln.item_code ?? ln.ITEM_CODE) || 0;
      if (!item_code) return;
      const qnty = num(ln.qnty);
      const rate = num(ln.rate);
      const amount = round2(qnty * rate);
      const dis_per = num(ln.dis_per);
      const dis_amt = dis_per ? round2((amount * dis_per) / 100) : round2(ln.dis_amt);
      const taxable = round2(amount - dis_amt);
      const cgst_per = num(ln.cgst_per);
      const sgst_per = num(ln.sgst_per);
      const igst_per = num(ln.igst_per);
      lines.push({
        trn_no: Number(ln.trn_no) || i + 1,
        item_code,
        s_code: normCode(ln.s_code),
        qnty,
        rate,
        amount,
        dis_per,
        dis_amt,
        taxable,
        cgst_per,
        cgst_amt: round2((taxable * cgst_per) / 100),
        sgst_per,
        sgst_amt: round2((taxable * sgst_per) / 100),
        igst_per,
        igst_amt: round2((taxable * igst_per) / 100),
      });
    });
    return lines;
  }

  async function saveBill(body, userName) {
    const cc = Number(body.comp_code) || 0;
    const cy = Number(body.comp_year) || 0;
    const comp_uid = body.comp_uid;
    const mode = String(body.mode || 'new').trim().toLowerCase();
    const billDate = formatDateBind(body.bill_date);
    if (!billDate) throw httpError('Date is required.');
    const fyStart = formatDateBind(body.fy_s_date);
    const fyEnd = formatDateBind(body.fy_e_date);
    if (fyStart && billDate.getTime() < fyStart.getTime()) throw httpError('Date is before the financial year.');
    if (fyEnd && billDate.getTime() > fyEnd.getTime()) throw httpError('Date is after the financial year.');

    const party = normCode(body.code);
    const consignee = normCode(body.delv_code);
    if (!party) throw httpError('Customer code is required.');
    if (!consignee) throw httpError('Consignee code is required.');

    const lines = prepareLines(body.lines);
    if (!lines.length) throw httpError('Enter at least one item.');
    if (lines.some((ln) => !ln.s_code)) throw httpError('Each item needs a sale account (S.Code).');

    const taxable = round2(lines.reduce((s, ln) => s + ln.taxable, 0));
    const cgst = round2(lines.reduce((s, ln) => s + ln.cgst_amt, 0));
    const sgst = round2(lines.reduce((s, ln) => s + ln.sgst_amt, 0));
    const igst = round2(lines.reduce((s, ln) => s + ln.igst_amt, 0));
    const freight = round2(body.freight);
    const roundoff = round2(body.oth_exp1);
    const net = round2(taxable + cgst + sgst + igst + freight + roundoff);
    if (!net) throw httpError('Bill amount should not be zero.');

    const cgstCode = normCode(body.cgst_code);
    const sgstCode = normCode(body.sgst_code);
    const igstCode = normCode(body.igst_code);
    const fgtCode = normCode(body.fgt_code);
    const lessCode = normCode(body.oth_cd1);
    const broker = normCode(body.bk_code);
    if (cgst && !cgstCode) throw httpError('CGST code is required.');
    if (sgst && !sgstCode) throw httpError('SGST code is required.');
    if (igst && !igstCode) throw httpError('IGST code is required.');
    if (freight && !fgtCode) throw httpError('Freight code is required.');
    if (roundoff && !lessCode) throw httpError('Round off code is required.');

    const bType = String(body.b_type || 'N').trim().toUpperCase().slice(0, 1) || 'N';
    let billNo = Number(body.bill_no) || 0;
    const origNo = Number(body.orig_bill_no) || 0;
    const origType = String(body.orig_b_type || bType).trim().toUpperCase().slice(0, 1) || 'N';

    return withCompTransaction(comp_uid, async (exec) => {
      const q = makeQuery(exec);
      if (mode === 'new' || !billNo) billNo = billNo || (await nextNo(cc, comp_uid, q));
      const numberChanged = mode !== 'edit' || billNo !== origNo || bType !== origType;
      if (numberChanged) {
        const dup = await q(
          `SELECT BILL_NO FROM SALE
            WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type
              AND BILL_NO = :bill_no AND NVL(TRIM(B_TYPE), 'N') = :b_type AND ROWNUM = 1`,
          { comp_code: cc, type: SX_TYPE, bill_no: billNo, b_type: bType }
        );
        if (dup?.length) throw httpError('Sale bill no. already exists.');
      }

      const names = await assertCodes(
        cc,
        [party, consignee, broker, cgstCode, sgstCode, igstCode, fgtCode, lessCode, ...lines.map((ln) => ln.s_code)],
        comp_uid,
        q
      );
      if (!names.has(party)) throw httpError('Invalid customer code.');
      if (!names.has(consignee)) throw httpError('Invalid consignee code.');
      if (broker && !broker.startsWith('B')) throw httpError('Broker code must start with B.');
    if (broker && !names.has(broker)) throw httpError('Invalid broker code.');
      if (cgst && !names.has(cgstCode)) throw httpError('Invalid CGST code.');
      if (sgst && !names.has(sgstCode)) throw httpError('Invalid SGST code.');
      if (igst && !names.has(igstCode)) throw httpError('Invalid IGST code.');
      if (freight && !names.has(fgtCode)) throw httpError('Invalid freight code.');
      if (roundoff && !names.has(lessCode)) throw httpError('Invalid round off code.');
      lines.forEach((ln) => {
        if (!names.has(ln.s_code)) throw httpError(`Invalid sale code ${ln.s_code}.`);
      });

      const itemBinds = { comp_code: cc };
      const itemPh = lines.map((ln, i) => {
        itemBinds[`i${i}`] = ln.item_code;
        return `:i${i}`;
      });
      const itemRows = await q(
        `SELECT ITEM_CODE FROM ITEMMAST
          WHERE COMP_CODE = :comp_code AND ITEM_CODE IN (${itemPh.join(', ')})`,
        itemBinds
      );
      const itemSet = new Set((itemRows || []).map((r) => Number(pick(r, 'ITEM_CODE')) || 0));
      lines.forEach((ln) => {
        if (!itemSet.has(ln.item_code)) throw httpError(`Invalid item code ${ln.item_code}.`);
      });

      if (mode === 'edit') {
        if (!origNo) throw httpError('Open a saved bill before editing.');
        await deleteBundle(q, cc, origNo, origType);
      }

      const now = new Date();
      const entTime = now.toTimeString().slice(0, 8);
      const user = String(userName || body.user_name || '').trim().slice(0, 30);
      const detail = `BILL NO.:${String(billNo).padStart(6, ' ')} DT.:${formatDateOut(billDate).replace(/-/g, '/')}`;
      const headerText = {
        gr_no: String(body.gr_no || '').trim().slice(0, 30),
        tpt: String(body.tpt || '').trim().slice(0, 40),
        truck_no: String(body.truck_no || '').trim().slice(0, 20),
        remarks: String(body.remarks || '').trim().slice(0, 100),
        mod_reason: String(body.mod_reason || '').trim().slice(0, 100),
        irn_no: String(body.irn_no || '').trim().slice(0, 150),
        ack_no: String(body.ack_no || '').trim().slice(0, 100),
        eway_no: String(body.eway_no || '').trim().slice(0, 50),
        eway_bill_date: String(body.eway_bill_date || '').trim().slice(0, 30),
        eway_valid_date: String(body.eway_valid_date || '').trim().slice(0, 30),
        signed_qr_code: String(body.signed_qr_code || '').trim().slice(0, 2000),
      };

      const ins = `INSERT INTO SALE (
          COMP_CODE, COMP_YEAR, TYPE, BILL_DATE, BILL_NO, B_TYPE, DAYS,
          CODE, DELV_CODE, SUP_CODE, GR_NO, TPT, TRUCK_NO, BILL_AMT,
          FREIGHT, FGT_CODE, USER_NAME, ENT_DATE, TRN_NO, ITEM_CODE, QNTY, RATE, AMOUNT,
          DIS_PER, DIS_AMT, SGST_PER, SGST_AMT, IGST_PER, IGST_AMT,
          CGST_PER, CGST_AMT, REMARKS, OTH_CD1, OTH_EXP1,
          SGST_CODE, CGST_CODE, IGST_CODE, TAXABLE, ENT_TIME, MOD_REASON,
          IRN_NO, ACK_NO, EWAY_NO, EWAY_BILL_DATE, EWAY_VALID_DATE, SIGNED_QR_CODE, BK_CODE
        ) VALUES (
          :comp_code, :comp_year, :type, :bill_date, :bill_no, :b_type, :days,
          :code, :delv_code, :sup_code, :gr_no, :tpt, :truck_no, :bill_amt,
          :freight, :fgt_code, :user_name, :ent_date, :trn_no, :item_code, :qnty, :rate, :amount,
          :dis_per, :dis_amt, :sgst_per, :sgst_amt, :igst_per, :igst_amt,
          :cgst_per, :cgst_amt, :remarks, :oth_cd1, :oth_exp1,
          :sgst_code, :cgst_code, :igst_code, :taxable, :ent_time, :mod_reason,
          :irn_no, :ack_no, :eway_no, :eway_bill_date, :eway_valid_date, :signed_qr_code, :bk_code
        )`;
      for (let idx = 0; idx < lines.length; idx += 1) {
        const ln = lines[idx];
        const first = idx === 0;
        await q(ins, {
          comp_code: cc,
          comp_year: cy,
          type: SX_TYPE,
          bill_date: billDate,
          bill_no: billNo,
          b_type: bType,
          days: num(body.days),
          code: party,
          delv_code: consignee,
          sup_code: ln.s_code,
          gr_no: headerText.gr_no,
          tpt: headerText.tpt,
          truck_no: headerText.truck_no,
          bill_amt: first ? net : 0,
          freight: first ? freight : 0,
          fgt_code: fgtCode,
          user_name: user,
          ent_date: now,
          trn_no: ln.trn_no,
          item_code: ln.item_code,
          qnty: ln.qnty,
          rate: ln.rate,
          amount: ln.amount,
          dis_per: ln.dis_per,
          dis_amt: ln.dis_amt,
          sgst_per: ln.sgst_per,
          sgst_amt: ln.sgst_amt,
          igst_per: ln.igst_per,
          igst_amt: ln.igst_amt,
          cgst_per: ln.cgst_per,
          cgst_amt: ln.cgst_amt,
          remarks: headerText.remarks,
          oth_cd1: lessCode,
          oth_exp1: first ? roundoff : 0,
          sgst_code: sgstCode,
          cgst_code: cgstCode,
          igst_code: igstCode,
          taxable: ln.taxable,
          ent_time: entTime,
          mod_reason: headerText.mod_reason,
          irn_no: headerText.irn_no,
          ack_no: headerText.ack_no,
          eway_no: headerText.eway_no,
          eway_bill_date: headerText.eway_bill_date,
          eway_valid_date: headerText.eway_valid_date,
          signed_qr_code: headerText.signed_qr_code,
          bk_code: broker,
        });
      }

      const led = `INSERT INTO LEDGER (
          COMP_CODE, COMP_YEAR, VR_TYPE, VR_DATE, VR_NO, TYPE,
          CODE, DR_AMT, CR_AMT, DETAIL, DC_CODE, TRN_NO, USER_NAME, ENT_DATE, V_DATE, ENT_TIME
        ) VALUES (
          :comp_code, :comp_year, :vr_type, :vr_date, :vr_no, :b_type,
          :code, :dr_amt, :cr_amt, :detail, :dc_code, :trn_no, :user_name, :ent_date, :v_date, :ent_time
        )`;
      const post = (trn, code, dr, cr, dc) =>
        q(led, {
          comp_code: cc,
          comp_year: cy,
          vr_type: SX_TYPE,
          vr_date: billDate,
          vr_no: billNo,
          b_type: bType,
          code,
          dr_amt: round2(dr),
          cr_amt: round2(cr),
          detail: detail.slice(0, 200),
          dc_code: dc,
          trn_no: trn,
          user_name: user,
          ent_date: now,
          v_date: billDate,
          ent_time: entTime,
        });

      const saleDc = lines[0].s_code;
      for (let i = 0; i < lines.length; i += 1) {
        const ln = lines[i];
        await post(ln.trn_no, ln.s_code, 0, ln.taxable, party);
      }
      await post(501, party, net, 0, saleDc);
      if (freight) await post(502, fgtCode, 0, freight, party);
      if (roundoff) await post(503, lessCode, 0, roundoff, party);
      if (sgst) await post(901, sgstCode, 0, sgst, party);
      if (igst) await post(902, igstCode, 0, igst, party);
      if (cgst) await post(903, cgstCode, 0, cgst, party);

      const billSql = `INSERT INTO BILLS (
          COMP_CODE, COMP_YEAR, VR_TYPE, VR_DATE, VR_NO, TYPE, CODE,
          BILL_DATE, BILL_NO, B_TYPE, DR_AMT, CR_AMT, DAYS, V_DATE, BK_CODE
        ) VALUES (
          :comp_code, :comp_year, :vr_type, :vr_date, :vr_no, :b_type, :code,
          :bill_date, :bill_no, :b_type2, :dr_amt, :cr_amt, :days, :v_date, :bk_code
        )`;
      const billBinds = {
        comp_code: cc,
        comp_year: cy,
        vr_type: SX_TYPE,
        vr_date: billDate,
        vr_no: billNo,
        b_type: bType,
        b_type2: bType,
        code: party,
        bill_date: billDate,
        bill_no: billNo,
        dr_amt: net,
        cr_amt: 0,
        days: num(body.days),
        v_date: billDate,
        bk_code: broker || null,
      };
      try {
        await q(billSql, billBinds);
      } catch (err) {
        if (!/ORA-00904|ORA-00942/i.test(String(err.message || ''))) throw err;
        await q(
          `INSERT INTO BILLS (
              COMP_CODE, COMP_YEAR, VR_TYPE, VR_DATE, VR_NO, TYPE, CODE, DR_AMT, CR_AMT
            ) VALUES (
              :comp_code, :comp_year, :vr_type, :vr_date, :vr_no, :b_type, :code, :dr_amt, :cr_amt
            )`,
          billBinds
        );
      }

      return { ok: true, bill_no: billNo, b_type: bType, bill_amt: net, message: `Sale bill ${billNo} saved.` };
    });
  }

  async function deleteBill(body) {
    const cc = Number(body.comp_code) || 0;
    const billNo = Number(body.bill_no) || 0;
    const bType = String(body.b_type || 'N').trim().toUpperCase().slice(0, 1) || 'N';
    if (!billNo) throw httpError('Bill No. is required.');
    await withCompTransaction(body.comp_uid, async (exec) => {
      const q = makeQuery(exec);
      const existing = await loadBill(cc, body.comp_uid, billNo, bType, q).catch(() => null);
      if (!existing) throw httpError('Sale bill not found.', 404);
      await deleteBundle(q, cc, billNo, bType);
    });
    return { ok: true, message: `Sale bill ${billNo} deleted.` };
  }

  async function fetchPosting(comp_code, comp_uid, bill_date, bill_no, b_type) {
    const billDate = formatDateBind(bill_date);
    const billNo = Number(bill_no) || 0;
    const bt = String(b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    if (!billDate || !billNo) throw httpError('Date and bill no. are required.');
    const rows = await runQuery(
      `SELECT A.TRN_NO, TRIM(A.CODE) AS CODE, TRIM(M.NAME) AS AC_NAME,
              NVL(A.DR_AMT, 0) AS DR_AMT, NVL(A.CR_AMT, 0) AS CR_AMT,
              A.DETAIL, TRIM(A.DC_CODE) AS DC_CODE
         FROM LEDGER A
         LEFT JOIN MASTER M ON A.COMP_CODE = M.COMP_CODE AND A.CODE = M.CODE
        WHERE A.COMP_CODE = :comp_code AND TRIM(A.VR_TYPE) = :type
          AND A.VR_NO = :bill_no AND NVL(TRIM(A.TYPE), 'N') = :b_type
          AND TRUNC(A.VR_DATE) = TRUNC(:bill_date)
        ORDER BY NVL(A.TRN_NO, 0), A.CODE`,
      { comp_code: Number(comp_code) || 0, type: SX_TYPE, bill_no: billNo, b_type: bt, bill_date: billDate },
      comp_uid
    );
    const ledger = (rows || []).map((r) => ({
      trn_no: Number(pick(r, 'TRN_NO') ?? 0) || 0,
      code: normCode(pick(r, 'CODE')),
      ac_name: String(pick(r, 'AC_NAME') || '').trim(),
      dr_amt: num(pick(r, 'DR_AMT')),
      cr_amt: num(pick(r, 'CR_AMT')),
      detail: String(pick(r, 'DETAIL') || '').trim(),
      dc_code: normCode(pick(r, 'DC_CODE')),
    }));
    return {
      ok: true,
      ledger,
      counts: { ledger: ledger.length },
      totals: {
        ledger_dr: round2(ledger.reduce((s, r) => s + r.dr_amt, 0)),
        ledger_cr: round2(ledger.reduce((s, r) => s + r.cr_amt, 0)),
      },
    };
  }

  async function companyState(comp_code, comp_uid) {
    try {
      const rows = await runQuery(
        `SELECT SUBSTR(NVL(GST_NO, ' '), 1, 2) AS STATE_CODE
           FROM COMPDET WHERE COMP_CODE = :comp_code AND ROWNUM = 1`,
        { comp_code: Number(comp_code) || 0 },
        comp_uid
      );
      return String(pick(rows?.[0], 'STATE_CODE') || '').trim();
    } catch {
      return '';
    }
  }

  async function checklist(comp_code, comp_uid, query) {
    const sdt = formatDateBind(query.sdt);
    const edt = formatDateBind(query.edt);
    if (!sdt || !edt) throw httpError('From date and to date are required.');
    const party = normCode(query.code);
    const saleCode = normCode(query.s_code);
    const item = Number(query.item_code) || 0;
    const mlc = String(query.mlc || '').trim().toUpperCase().slice(0, 1);
    const state = mlc === 'L' || mlc === 'C' ? await companyState(comp_code, comp_uid) : '';
    const rows = await runQuery(
      `SELECT A.BILL_DATE, A.BILL_NO, A.B_TYPE, A.CODE, TRIM(B.NAME) AS NAME,
              NVL(B.GST_NO, ' ') AS GST_NO, A.SUP_CODE, TRIM(C.NAME) AS S_NAME,
              A.TRN_NO, A.ITEM_CODE, TRIM(D.ITEM_NAME) AS ITEM_NAME,
              NVL(A.QNTY, 0) AS QNTY, NVL(A.RATE, 0) AS RATE, NVL(A.AMOUNT, 0) AS AMOUNT,
              NVL(A.DIS_AMT, 0) AS DIS_AMT,
              NVL(A.CGST_PER, 0) AS CGST_PER, NVL(A.CGST_AMT, 0) AS CGST_AMT,
              NVL(A.SGST_PER, 0) AS SGST_PER, NVL(A.SGST_AMT, 0) AS SGST_AMT,
              NVL(A.IGST_PER, 0) AS IGST_PER, NVL(A.IGST_AMT, 0) AS IGST_AMT,
              NVL(A.FREIGHT, 0) AS FREIGHT, NVL(A.OTH_EXP1, 0) AS OTH_EXP1,
              NVL(A.BILL_AMT, 0) AS BILL_AMT, NVL(A.TRUCK_NO, ' ') AS TRUCK_NO
         FROM SALE A, MASTER B, MASTER C, ITEMMAST D
        WHERE A.COMP_CODE = :comp_code AND TRIM(A.TYPE) = :type
          AND A.BILL_DATE BETWEEN :sdt AND :edt
          AND A.COMP_CODE = B.COMP_CODE AND A.CODE = B.CODE
          AND A.COMP_CODE = C.COMP_CODE AND A.SUP_CODE = C.CODE
          AND A.COMP_CODE = D.COMP_CODE AND A.ITEM_CODE = D.ITEM_CODE
          AND (:code IS NULL OR TRIM(:code) IS NULL OR TRIM(A.CODE) = TRIM(:code))
          AND (:s_code IS NULL OR TRIM(:s_code) IS NULL OR TRIM(A.SUP_CODE) = TRIM(:s_code))
          AND (:item_code IS NULL OR :item_code = 0 OR A.ITEM_CODE = :item_code)
          AND (
            :mlc IS NULL OR :mlc NOT IN ('L', 'C') OR :state IS NULL OR :state = ' '
            OR (:mlc = 'L' AND SUBSTR(NVL(B.GST_NO, '  '), 1, 2) = :state)
            OR (:mlc = 'C' AND SUBSTR(NVL(B.GST_NO, '  '), 1, 2) <> :state)
          )
        ORDER BY A.BILL_DATE, A.BILL_NO, A.B_TYPE, A.TRN_NO`,
      {
        comp_code: Number(comp_code) || 0,
        type: SX_TYPE,
        sdt,
        edt,
        code: party,
        s_code: saleCode,
        item_code: item,
        mlc: mlc === 'L' || mlc === 'C' ? mlc : ' ',
        state: state || ' ',
      },
      comp_uid
    );
    return {
      ok: true,
      rows: (rows || []).map((r) => ({
        bill_date: formatDateOut(pick(r, 'BILL_DATE')),
        bill_no: Number(pick(r, 'BILL_NO') ?? 0) || 0,
        b_type: String(pick(r, 'B_TYPE') || 'N').trim() || 'N',
        code: normCode(pick(r, 'CODE')),
        name: String(pick(r, 'NAME') || '').trim(),
        gst_no: String(pick(r, 'GST_NO') || '').trim(),
        s_code: normCode(pick(r, 'SUP_CODE')),
        s_name: String(pick(r, 'S_NAME') || '').trim(),
        trn_no: Number(pick(r, 'TRN_NO') ?? 0) || 0,
        item_code: Number(pick(r, 'ITEM_CODE') ?? 0) || 0,
        item_name: String(pick(r, 'ITEM_NAME') || '').trim(),
        qnty: num(pick(r, 'QNTY')),
        rate: num(pick(r, 'RATE')),
        amount: num(pick(r, 'AMOUNT')),
        dis_amt: num(pick(r, 'DIS_AMT')),
        cgst_per: num(pick(r, 'CGST_PER')),
        cgst_amt: num(pick(r, 'CGST_AMT')),
        sgst_per: num(pick(r, 'SGST_PER')),
        sgst_amt: num(pick(r, 'SGST_AMT')),
        igst_per: num(pick(r, 'IGST_PER')),
        igst_amt: num(pick(r, 'IGST_AMT')),
        freight: num(pick(r, 'FREIGHT')),
        oth_exp1: num(pick(r, 'OTH_EXP1')),
        bill_amt: num(pick(r, 'BILL_AMT')),
        truck_no: String(pick(r, 'TRUCK_NO') || '').trim(),
      })),
    };
  }

  function registerRoutes(app) {
    app.get('/api/sale-extra/lookups', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        res.json(await lookups(comp_code, comp_uid));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/sale-extra/party', async (req, res) => {
      try {
        const { comp_code, comp_uid, code } = req.query;
        if (!comp_code || !code) return res.status(400).json({ error: 'comp_code and code are required' });
        res.json(await partyInfo(comp_code, comp_uid, code));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/sale-extra/next-no', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        const bill_no = await nextNo(comp_code, comp_uid);
        res.json({ ok: true, bill_no, type: SX_TYPE });
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/sale-extra/list', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        res.json(await listBills(comp_code, comp_uid));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/sale-extra/checklist', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        res.json(await checklist(comp_code, comp_uid, req.query));
      } catch (err) {
        if ((err.status || 500) >= 500) console.error('sale-extra checklist:', err.message);
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/sale-extra/posting', async (req, res) => {
      try {
        const { comp_code, comp_uid, bill_date, bill_no, b_type } = req.query;
        res.json(await fetchPosting(comp_code, comp_uid, bill_date, bill_no, b_type));
      } catch (err) {
        if ((err.status || 500) >= 500) console.error('sale-extra posting:', err.message);
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/sale-extra', async (req, res) => {
      try {
        const { comp_code, comp_uid, bill_no, b_type } = req.query;
        res.json(await loadBill(comp_code, comp_uid, bill_no, b_type));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.post('/api/sale-extra', async (req, res) => {
      try {
        const body = req.body || {};
        const user = String(body.user_name || req.user?.name || '').trim();
        res.json(await saveBill(body, user));
      } catch (err) {
        if ((err.status || 500) >= 500) console.error('sale-extra save:', err.message);
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.delete('/api/sale-extra', async (req, res) => {
      try {
        res.json(await deleteBill({ ...(req.query || {}), ...(req.body || {}) }));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
  }

  return { registerRoutes };
}

module.exports = { createSaleExtra };
