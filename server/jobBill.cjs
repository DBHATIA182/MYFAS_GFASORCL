/**
 * Job Work Sale Bill — VFP DO FORM JOBBILL WITH 'JB',G_BLNKDT,0
 * Table JOBWORK (TYPE='JB'). Ledger VR_TYPE='JB'.
 */

'use strict';

const JB_TYPE = 'JB';

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function normCode(v) {
  return String(v ?? '').trim().toUpperCase();
}

function normStatus(v) {
  const s = String(v ?? '').trim().toUpperCase().slice(0, 1);
  return s === 'K' || s === 'H' ? s : 'B';
}

function vfpStr(value, width, decimals) {
  const n = num(value);
  const text = decimals != null ? n.toFixed(decimals) : String(Math.trunc(n));
  return text.padStart(width, ' ').slice(-Math.max(width, text.length));
}

function createJobBill({ runQuery, parseDateOnly, withCompTransaction }) {
  function formatDateBind(raw) {
    if (typeof parseDateOnly === 'function') {
      const d = parseDateOnly(raw);
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
    }
    const s = String(raw || '').trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    const dmy = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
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
    const dmy = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
    if (dmy) return `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3]}`;
    return s;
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
    for (const row of rows || []) {
      const code = normCode(row.CODE ?? row.code);
      found.set(code, String(row.NAME ?? row.name ?? '').trim());
    }
    return found;
  }

  async function assertItems(comp_code, itemCodes, comp_uid, query) {
    const list = [...new Set(itemCodes.map((n) => Number(n) || 0).filter(Boolean))];
    const found = new Set();
    if (!list.length) return found;
    const binds = { comp_code: Number(comp_code) || 0 };
    const ph = list.map((code, i) => {
      binds[`i${i}`] = code;
      return `:i${i}`;
    });
    const sql = `SELECT ITEM_CODE FROM ITEMMAST
      WHERE COMP_CODE = :comp_code AND ITEM_CODE IN (${ph.join(', ')})`;
    const rows = query ? await query(sql, binds) : await runQuery(sql, binds, comp_uid);
    for (const row of rows || []) found.add(Number(row.ITEM_CODE ?? row.item_code) || 0);
    return found;
  }

  async function nextNo(comp_code, comp_uid, query) {
    const sql = `SELECT NVL(MAX(R_NO), 0) + 1 AS NEXT_NO
       FROM JOBWORK
      WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type`;
    const binds = { comp_code: Number(comp_code) || 0, type: JB_TYPE };
    const rows = query ? await query(sql, binds) : await runQuery(sql, binds, comp_uid);
    return Number(rows?.[0]?.NEXT_NO ?? rows?.[0]?.next_no ?? 1) || 1;
  }

  function mapHeader(row) {
    return {
      r_date: formatDateOut(row.R_DATE ?? row.r_date),
      r_no: Number(row.R_NO ?? row.r_no ?? 0) || 0,
      b_type: String(row.B_TYPE ?? row.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N',
      code: normCode(row.CODE ?? row.code),
      party_name: String(row.PARTY_NAME ?? row.party_name ?? '').trim(),
      party_add1: String(row.PARTY_ADD1 ?? row.party_add1 ?? '').trim(),
      party_add2: String(row.PARTY_ADD2 ?? row.party_add2 ?? '').trim(),
      party_city: String(row.PARTY_CITY ?? row.party_city ?? '').trim(),
      party_tin: String(row.PARTY_TIN ?? row.party_tin ?? '').trim(),
      cr_code: normCode(row.CR_CODE ?? row.cr_code),
      cr_name: String(row.CR_NAME ?? row.cr_name ?? '').trim(),
      form_no: String(row.FORM_NO ?? row.form_no ?? '').trim(),
      po_no: String(row.PO_NO ?? row.po_no ?? '').trim(),
      driver: String(row.DRIVER ?? row.driver ?? '').trim(),
      destn: String(row.DESTN ?? row.destn ?? '').trim(),
      veh_no: String(row.VEH_NO ?? row.veh_no ?? '').trim(),
      rem1: String(row.REM1 ?? row.rem1 ?? '').trim(),
      rem2: String(row.REM2 ?? row.rem2 ?? '').trim(),
      rem3: String(row.REM3 ?? row.rem3 ?? '').trim(),
      oth_cd_1: normCode(row.OTH_CD_1 ?? row.oth_cd_1),
      oth_name_1: String(row.OTH_NAME_1 ?? row.oth_name_1 ?? '').trim(),
      oth_exp_1: num(row.OTH_EXP_1 ?? row.oth_exp_1),
      oth_cd_2: normCode(row.OTH_CD_2 ?? row.oth_cd_2),
      oth_name_2: String(row.OTH_NAME_2 ?? row.oth_name_2 ?? '').trim(),
      oth_exp_2: num(row.OTH_EXP_2 ?? row.oth_exp_2),
      bill_amt: num(row.BILL_AMT ?? row.bill_amt),
      mod_reason: String(row.MOD_REASON ?? row.mod_reason ?? '').trim(),
    };
  }

  function mapLine(row, idx) {
    return {
      trn_no: Number(row.TRN_NO ?? row.trn_no ?? idx + 1) || idx + 1,
      item_code: Number(row.ITEM_CODE ?? row.item_code ?? 0) || 0,
      item_name: String(row.ITEM_NAME ?? row.item_name ?? '').trim(),
      qnty: num(row.QNTY ?? row.qnty),
      status: normStatus(row.STATUS ?? row.status),
      weight: num(row.WEIGHT ?? row.weight),
      rate: num(row.RATE ?? row.rate),
      amount: num(row.AMOUNT ?? row.amount),
      job_rate: num(row.JOB_RATE ?? row.job_rate),
      job_amt: num(row.JOB_AMT ?? row.job_amt),
    };
  }

  async function loadBill(comp_code, comp_uid, r_no, b_type, query) {
    const cc = Number(comp_code) || 0;
    const no = Number(r_no) || 0;
    const bt = String(b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    if (!no) throw httpError('Sr.No. is required.');
    const sql = `SELECT A.*,
            I.ITEM_NAME,
            P.NAME AS PARTY_NAME,
            P.ADD1 AS PARTY_ADD1,
            P.ADD2 AS PARTY_ADD2,
            P.CITY AS PARTY_CITY,
            P.TIN AS PARTY_TIN,
            C.NAME AS CR_NAME,
            D1.NAME AS OTH_NAME_1,
            D2.NAME AS OTH_NAME_2
       FROM JOBWORK A
       LEFT JOIN ITEMMAST I ON A.COMP_CODE = I.COMP_CODE AND A.ITEM_CODE = I.ITEM_CODE
       LEFT JOIN MASTER P ON A.COMP_CODE = P.COMP_CODE AND A.CODE = P.CODE
       LEFT JOIN MASTER C ON A.COMP_CODE = C.COMP_CODE AND A.CR_CODE = C.CODE
       LEFT JOIN MASTER D1 ON A.COMP_CODE = D1.COMP_CODE AND A.OTH_CD_1 = D1.CODE
       LEFT JOIN MASTER D2 ON A.COMP_CODE = D2.COMP_CODE AND A.OTH_CD_2 = D2.CODE
      WHERE A.COMP_CODE = :comp_code AND TRIM(A.TYPE) = :type
        AND A.R_NO = :r_no
        AND NVL(TRIM(A.B_TYPE), 'N') = :b_type
      ORDER BY A.TRN_NO`;
    const binds = { comp_code: cc, type: JB_TYPE, r_no: no, b_type: bt };
    const rows = query ? await query(sql, binds) : await runQuery(sql, binds, comp_uid);
    if (!rows?.length) throw httpError(`Job work bill ${no} not found.`, 404);
    return { ok: true, type: JB_TYPE, header: mapHeader(rows[0]), lines: rows.map(mapLine) };
  }

  async function listBills(comp_code, comp_uid) {
    const rows = await runQuery(
      `SELECT TRUNC(A.R_DATE) AS R_DATE, A.R_NO, NVL(TRIM(A.B_TYPE), 'N') AS B_TYPE,
              MAX(A.CODE) AS CODE, MAX(P.NAME) AS PARTY_NAME,
              MAX(NVL(A.BILL_AMT, 0)) AS BILL_AMT
         FROM JOBWORK A
         LEFT JOIN MASTER P ON A.COMP_CODE = P.COMP_CODE AND A.CODE = P.CODE
        WHERE A.COMP_CODE = :comp_code AND TRIM(A.TYPE) = :type
        GROUP BY TRUNC(A.R_DATE), A.R_NO, NVL(TRIM(A.B_TYPE), 'N')
        ORDER BY TRUNC(A.R_DATE) DESC, A.R_NO DESC`,
      { comp_code: Number(comp_code) || 0, type: JB_TYPE },
      comp_uid
    );
    return (rows || []).map((r) => ({
      r_date: formatDateOut(r.R_DATE ?? r.r_date),
      r_no: Number(r.R_NO ?? r.r_no ?? 0) || 0,
      b_type: String(r.B_TYPE ?? r.b_type ?? 'N').trim() || 'N',
      code: normCode(r.CODE ?? r.code),
      party_name: String(r.PARTY_NAME ?? r.party_name ?? '').trim(),
      bill_amt: num(r.BILL_AMT ?? r.bill_amt),
    }));
  }

  async function deleteBundle(q, cc, rNo, bType) {
    const binds = { comp_code: cc, type: JB_TYPE, r_no: rNo, b_type: bType };
    try {
      await q(
        `INSERT INTO HI_JOBWORK SELECT * FROM JOBWORK
          WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type AND R_NO = :r_no
            AND NVL(TRIM(B_TYPE), 'N') = :b_type`,
        binds
      );
    } catch (err) {
      if (!/ORA-00942|ORA-00904/i.test(String(err.message || ''))) throw err;
    }
    await q(
      `DELETE FROM JOBWORK
        WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type AND R_NO = :r_no
          AND NVL(TRIM(B_TYPE), 'N') = :b_type`,
      binds
    );
    await q(
      `DELETE FROM LEDGER
        WHERE COMP_CODE = :comp_code AND TRIM(VR_TYPE) = :type AND VR_NO = :r_no
          AND NVL(TRIM(TYPE), 'N') = :b_type`,
      binds
    );
  }

  async function saveBill(body, userName) {
    const cc = Number(body.comp_code) || 0;
    const cy = Number(body.comp_year) || 0;
    const comp_uid = body.comp_uid;
    const mode = String(body.mode || 'new').trim().toLowerCase();
    const rDate = formatDateBind(body.r_date ?? body.R_DATE);
    if (!rDate) throw httpError('Date is required.');
    const fyStart = formatDateBind(body.fy_s_date);
    const fyEnd = formatDateBind(body.fy_e_date);
    if (fyStart && rDate.getTime() < fyStart.getTime()) throw httpError('Date is before the financial year.');
    if (fyEnd && rDate.getTime() > fyEnd.getTime()) throw httpError('Date is after the financial year.');

    const party = normCode(body.code ?? body.CODE);
    const crCode = normCode(body.cr_code ?? body.CR_CODE);
    if (!party) throw httpError('Dr.Code (party) is required.');
    if (!crCode) throw httpError('Cr.Code is required.');

    const linesIn = Array.isArray(body.lines) ? body.lines : [];
    const lines = linesIn
      .map((ln, idx) => ({
        trn_no: Number(ln.trn_no) || idx + 1,
        item_code: Number(ln.item_code) || 0,
        status: normStatus(ln.status),
        qnty: num(ln.qnty),
        weight: num(ln.weight),
        rate: num(ln.rate),
        amount: num(ln.amount),
        job_rate: num(ln.job_rate),
        job_amt: num(ln.job_amt),
      }))
      .filter((ln) => ln.item_code);
    if (!lines.length) throw httpError('Enter at least one item line.');

    const oth1 = num(body.oth_exp_1);
    const oth2 = num(body.oth_exp_2);
    const othCd1 = normCode(body.oth_cd_1);
    const othCd2 = normCode(body.oth_cd_2);
    if ((oth1 || othCd1) && !othCd1) throw httpError('Others Dr. code is required.');
    if ((oth2 || othCd2) && !othCd2) throw httpError('Others Cr. code is required.');

    const jobAmt = Math.round(lines.reduce((s, ln) => s + ln.job_amt, 0) * 100) / 100;
    const billAmt = Math.round((jobAmt + oth1 + oth2) * 100) / 100;
    const totQ = lines.reduce((s, ln) => s + ln.qnty, 0);
    const totW = lines.reduce((s, ln) => s + ln.weight, 0);
    const bType = String(body.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    let rNo = Number(body.r_no) || 0;
    const origNo = Number(body.orig_r_no) || (mode === 'edit' ? rNo : 0);
    const origType = String(body.orig_b_type || (mode === 'edit' ? bType : '')).trim().toUpperCase().slice(0, 1);

    const header = {
      form_no: String(body.form_no ?? '').trim().slice(0, 50),
      po_no: String(body.po_no ?? '').trim().slice(0, 100),
      driver: String(body.driver ?? '').trim().slice(0, 50),
      destn: String(body.destn ?? '').trim().slice(0, 100),
      veh_no: String(body.veh_no ?? '').trim().slice(0, 50),
      rem1: String(body.rem1 ?? '').trim().slice(0, 100),
      rem2: String(body.rem2 ?? '').trim().slice(0, 100),
      rem3: String(body.rem3 ?? '').trim().slice(0, 100),
      mod_reason: String(body.mod_reason ?? '').trim().slice(0, 100),
    };
    const user = String(userName || body.user_name || 'WEB').trim().slice(0, 30);
    const now = new Date();
    const entTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

    return withCompTransaction(comp_uid, async (exec) => {
      const q = makeQuery(exec);
      if (mode === 'new' || !rNo) rNo = await nextNo(cc, comp_uid, q);
      const names = await assertCodes(cc, [party, crCode, othCd1, othCd2], comp_uid, q);
      if (!names.has(party)) throw httpError('Invalid Party Code.');
      if (!names.has(crCode)) throw httpError('Invalid Cr.Code.');
      if (othCd1 && !names.has(othCd1)) throw httpError('Invalid Others Dr. code.');
      if (othCd2 && !names.has(othCd2)) throw httpError('Invalid Others Cr. code.');
      const items = await assertItems(cc, lines.map((ln) => ln.item_code), comp_uid, q);
      for (const ln of lines) {
        if (!items.has(ln.item_code)) throw httpError(`Invalid Item Code ${ln.item_code}.`);
      }
      if (mode !== 'edit' || origNo !== rNo || origType !== bType) {
        const dup = await q(
          `SELECT COUNT(*) AS CNT FROM JOBWORK
            WHERE COMP_CODE = :comp_code AND TRIM(TYPE) = :type AND R_NO = :r_no
              AND NVL(TRIM(B_TYPE), 'N') = :b_type`,
          { comp_code: cc, type: JB_TYPE, r_no: rNo, b_type: bType }
        );
        if (Number(dup?.[0]?.CNT ?? dup?.[0]?.cnt ?? 0) > 0) throw httpError('Entry already exists.');
      }
      if (mode === 'edit' && origNo) await deleteBundle(q, cc, origNo, origType || bType);

      const ins = `INSERT INTO JOBWORK (
          COMP_CODE, COMP_YEAR, TYPE, R_DATE, R_NO, B_TYPE, CODE,
          USER_NAME, ENT_DATE, TRN_NO, ITEM_CODE, QNTY, STATUS, WEIGHT, RATE, AMOUNT,
          FORM_NO, PO_NO, DRIVER, DESTN, VEH_NO, REM1, REM2, REM3, JOB_RATE, JOB_AMT, CR_CODE,
          OTH_EXP_1, OTH_CD_1, OTH_EXP_2, OTH_CD_2, BILL_AMT, ENT_TIME, MOD_REASON
        ) VALUES (
          :comp_code, :comp_year, :type, :r_date, :r_no, :b_type, :code,
          :user_name, :ent_date, :trn_no, :item_code, :qnty, :status, :weight, :rate, :amount,
          :form_no, :po_no, :driver, :destn, :veh_no, :rem1, :rem2, :rem3, :job_rate, :job_amt, :cr_code,
          :oth_exp_1, :oth_cd_1, :oth_exp_2, :oth_cd_2, :bill_amt, :ent_time, :mod_reason
        )`;
      for (let idx = 0; idx < lines.length; idx += 1) {
        const ln = lines[idx];
        const first = idx === 0;
        await q(ins, {
          comp_code: cc,
          comp_year: cy,
          type: JB_TYPE,
          r_date: rDate,
          r_no: rNo,
          b_type: bType,
          code: party,
          user_name: user,
          ent_date: now,
          trn_no: ln.trn_no,
          item_code: ln.item_code,
          qnty: ln.qnty,
          status: ln.status,
          weight: ln.weight,
          rate: ln.rate,
          amount: ln.amount,
          form_no: header.form_no,
          po_no: header.po_no,
          driver: header.driver,
          destn: header.destn,
          veh_no: header.veh_no,
          rem1: header.rem1,
          rem2: header.rem2,
          rem3: header.rem3,
          job_rate: ln.job_rate,
          job_amt: ln.job_amt,
          cr_code: crCode,
          oth_exp_1: first ? oth1 : 0,
          oth_cd_1: first ? othCd1 : '',
          oth_exp_2: first ? oth2 : 0,
          oth_cd_2: first ? othCd2 : '',
          bill_amt: first ? billAmt : 0,
          ent_time: entTime,
          mod_reason: header.mod_reason,
        });
      }

      const baseDetail = `JOB WORK CHGS.Qt:${vfpStr(totQ, 6)} Wt:${vfpStr(totW, 10, 3)}`;
      const partyDetail = `${baseDetail} ${names.get(party) || ''}`.trim().slice(0, 200);
      const led = `INSERT INTO LEDGER (
          COMP_CODE, COMP_YEAR, VR_TYPE, VR_DATE, VR_NO, TYPE,
          CODE, DR_AMT, CR_AMT, DETAIL, DC_CODE, TRN_NO, USER_NAME, ENT_DATE, ENT_TIME
        ) VALUES (
          :comp_code, :comp_year, :vr_type, :vr_date, :vr_no, :b_type,
          :code, :dr_amt, :cr_amt, :detail, :dc_code, :trn_no, :user_name, :ent_date, :ent_time
        )`;
      const post = (trn, code, dr, cr, detail, dc) =>
        q(led, {
          comp_code: cc,
          comp_year: cy,
          vr_type: JB_TYPE,
          vr_date: rDate,
          vr_no: rNo,
          b_type: bType,
          code,
          dr_amt: dr,
          cr_amt: cr,
          detail: String(detail || '').slice(0, 200),
          dc_code: dc,
          trn_no: trn,
          user_name: user,
          ent_date: now,
          ent_time: entTime,
        });
      let trn = 1;
      await post(trn, party, billAmt, 0, baseDetail, crCode);
      trn += 1;
      await post(trn, crCode, 0, jobAmt, partyDetail, party);
      if (oth1) {
        trn += 1;
        await post(trn, othCd1, oth1 > 0 ? 0 : oth1, oth1 > 0 ? oth1 : 0, partyDetail, party);
      }
      if (oth2) {
        trn += 1;
        await post(trn, othCd2, oth2 > 0 ? 0 : oth2, oth2 > 0 ? oth2 : 0, partyDetail, party);
      }

      const loaded = await loadBill(cc, comp_uid, rNo, bType, q);
      return { ...loaded, message: `Job Work Sale Bill ${rNo} saved.`, bill_amt: billAmt };
    });
  }

  async function deleteBill(body) {
    const cc = Number(body.comp_code) || 0;
    const rNo = Number(body.r_no) || 0;
    const bType = String(body.b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    if (!rNo) throw httpError('Sr.No. is required.');
    await withCompTransaction(body.comp_uid, async (exec) => {
      const q = makeQuery(exec);
      const existing = await loadBill(cc, body.comp_uid, rNo, bType, q).catch(() => null);
      if (!existing) throw httpError('Job work bill not found.', 404);
      await deleteBundle(q, cc, rNo, bType);
    });
    return { ok: true, message: `Job Work Sale Bill ${rNo} deleted.` };
  }

  async function fetchPosting(comp_code, comp_uid, r_date, r_no, b_type) {
    const rDate = formatDateBind(r_date);
    const vrNo = Number(r_no) || 0;
    const bt = String(b_type ?? 'N').trim().toUpperCase().slice(0, 1) || 'N';
    if (!rDate || !vrNo) throw httpError('Date and Sr.No. are required.');
    const rows = await runQuery(
      `SELECT A.TRN_NO, TRIM(A.CODE) AS CODE, TRIM(M.NAME) AS AC_NAME,
              NVL(A.DR_AMT, 0) AS DR_AMT, NVL(A.CR_AMT, 0) AS CR_AMT,
              A.DETAIL, TRIM(A.DC_CODE) AS DC_CODE
         FROM LEDGER A
         LEFT JOIN MASTER M ON A.COMP_CODE = M.COMP_CODE AND A.CODE = M.CODE
        WHERE A.COMP_CODE = :comp_code AND TRIM(A.VR_TYPE) = :type
          AND A.VR_NO = :r_no AND NVL(TRIM(A.TYPE), 'N') = :b_type
          AND TRUNC(A.VR_DATE) = TRUNC(:r_date)
        ORDER BY NVL(A.TRN_NO, 0), A.CODE`,
      { comp_code: Number(comp_code) || 0, type: JB_TYPE, r_no: vrNo, b_type: bt, r_date: rDate },
      comp_uid
    );
    const ledger = (rows || []).map((r) => ({
      trn_no: Number(r.TRN_NO ?? r.trn_no ?? 0) || 0,
      code: normCode(r.CODE ?? r.code),
      ac_name: String(r.AC_NAME ?? r.ac_name ?? '').trim(),
      dr_amt: num(r.DR_AMT ?? r.dr_amt),
      cr_amt: num(r.CR_AMT ?? r.cr_amt),
      detail: String(r.DETAIL ?? r.detail ?? '').trim(),
      dc_code: normCode(r.DC_CODE ?? r.dc_code),
    }));
    const ledger_dr = ledger.reduce((s, r) => s + r.dr_amt, 0);
    const ledger_cr = ledger.reduce((s, r) => s + r.cr_amt, 0);
    return { ok: true, ledger, counts: { ledger: ledger.length }, totals: { ledger_dr, ledger_cr } };
  }

  async function checklist(comp_code, comp_uid, query) {
    const sdt = formatDateBind(query.sdt);
    const edt = formatDateBind(query.edt);
    if (!sdt || !edt) throw httpError('From date and to date are required.');
    const sbno = Number(query.sbno);
    const ebno = Number(query.ebno);
    const fromNo = Number.isFinite(sbno) && sbno > 0 ? sbno : 0;
    const toNo = Number.isFinite(ebno) && ebno > 0 ? ebno : 999999;
    const code = normCode(query.code);
    const item = Number(query.item_code) || 0;
    const binds = {
      comp_code: Number(comp_code) || 0,
      type: JB_TYPE,
      sdt,
      edt,
      sbno: fromNo,
      ebno: toNo,
    };
    let extra = '';
    if (code) {
      binds.code = code;
      extra += ' AND TRIM(A.CODE) = :code';
    }
    if (item) {
      binds.item_code = item;
      extra += ' AND A.ITEM_CODE = :item_code';
    }
    const rows = await runQuery(
      `SELECT TRUNC(A.R_DATE) AS R_DATE, A.R_NO, NVL(TRIM(A.B_TYPE), 'N') AS B_TYPE, A.TRN_NO,
              TRIM(A.CODE) AS CODE, TRIM(C.NAME) AS NAME,
              A.ITEM_CODE, B.ITEM_NAME,
              NVL(A.QNTY, 0) AS QNTY, NVL(A.STATUS, '') AS STATUS, NVL(A.WEIGHT, 0) AS WEIGHT,
              NVL(A.RATE, 0) AS RATE, NVL(A.AMOUNT, 0) AS AMOUNT,
              NVL(A.JOB_RATE, 0) AS JOB_RATE, NVL(A.JOB_AMT, 0) AS JOB_AMT,
              NVL(A.OTH_EXP_1, 0) + NVL(A.OTH_EXP_2, 0) AS OTH_EXP,
              NVL(A.BILL_AMT, 0) AS NET_AMT
         FROM JOBWORK A
         JOIN ITEMMAST B ON A.COMP_CODE = B.COMP_CODE AND A.ITEM_CODE = B.ITEM_CODE
         JOIN MASTER C ON A.COMP_CODE = C.COMP_CODE AND A.CODE = C.CODE
        WHERE A.COMP_CODE = :comp_code AND TRIM(A.TYPE) = :type
          AND TRUNC(A.R_DATE) BETWEEN TRUNC(:sdt) AND TRUNC(:edt)
          AND A.R_NO BETWEEN :sbno AND :ebno${extra}
        ORDER BY TRUNC(A.R_DATE), A.R_NO, NVL(TRIM(A.B_TYPE), 'N'), A.TRN_NO`,
      binds,
      comp_uid
    );
    const list = (rows || []).map((r) => ({
      r_date: formatDateOut(r.R_DATE ?? r.r_date),
      r_no: Number(r.R_NO ?? r.r_no ?? 0) || 0,
      b_type: String(r.B_TYPE ?? r.b_type ?? 'N').trim() || 'N',
      trn_no: Number(r.TRN_NO ?? r.trn_no ?? 0) || 0,
      code: normCode(r.CODE ?? r.code),
      name: String(r.NAME ?? r.name ?? '').trim(),
      item_code: Number(r.ITEM_CODE ?? r.item_code ?? 0) || 0,
      item_name: String(r.ITEM_NAME ?? r.item_name ?? '').trim(),
      qnty: num(r.QNTY ?? r.qnty),
      status: String(r.STATUS ?? r.status ?? '').trim(),
      weight: num(r.WEIGHT ?? r.weight),
      rate: num(r.RATE ?? r.rate),
      amount: num(r.AMOUNT ?? r.amount),
      job_rate: num(r.JOB_RATE ?? r.job_rate),
      job_amt: num(r.JOB_AMT ?? r.job_amt),
      oth_exp: num(r.OTH_EXP ?? r.oth_exp),
      net_amt: num(r.NET_AMT ?? r.net_amt),
    }));
    const totals = list.reduce((t, r) => ({
      qnty: t.qnty + r.qnty,
      weight: t.weight + r.weight,
      amount: t.amount + r.amount,
      job_amt: t.job_amt + r.job_amt,
      oth_exp: t.oth_exp + r.oth_exp,
      net_amt: t.net_amt + r.net_amt,
    }), { qnty: 0, weight: 0, amount: 0, job_amt: 0, oth_exp: 0, net_amt: 0 });
    return { ok: true, rows: list, totals };
  }

  function registerRoutes(app) {
    app.get('/api/job-bill/next-no', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        const r_no = await nextNo(comp_code, comp_uid);
        res.json({ ok: true, r_no, type: JB_TYPE });
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/job-bill/list', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        res.json(await listBills(comp_code, comp_uid));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/job-bill/checklist', async (req, res) => {
      try {
        const { comp_code, comp_uid } = req.query;
        if (!comp_code) return res.status(400).json({ error: 'comp_code is required' });
        res.json(await checklist(comp_code, comp_uid, req.query));
      } catch (err) {
        if ((err.status || 500) >= 500) console.error('job-bill checklist:', err.message);
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/job-bill/posting', async (req, res) => {
      try {
        const { comp_code, comp_uid, r_date, r_no, b_type } = req.query;
        res.json(await fetchPosting(comp_code, comp_uid, r_date, r_no, b_type));
      } catch (err) {
        if ((err.status || 500) >= 500) console.error('job-bill posting:', err.message);
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.get('/api/job-bill', async (req, res) => {
      try {
        const { comp_code, comp_uid, r_no, b_type } = req.query;
        res.json(await loadBill(comp_code, comp_uid, r_no, b_type));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.post('/api/job-bill', async (req, res) => {
      try {
        const body = req.body || {};
        const user = String(body.user_name || req.user?.name || '').trim();
        res.json(await saveBill(body, user));
      } catch (err) {
        if ((err.status || 500) >= 500) console.error('job-bill save:', err.message);
        res.status(err.status || 500).json({ error: err.message });
      }
    });

    app.delete('/api/job-bill', async (req, res) => {
      try {
        res.json(await deleteBill({ ...(req.query || {}), ...(req.body || {}) }));
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });
  }

  return { registerRoutes };
}

module.exports = { createJobBill };
