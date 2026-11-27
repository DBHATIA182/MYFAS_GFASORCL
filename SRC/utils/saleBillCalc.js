/** VFP sale_gst / SALEFORM_GST — line weight/amount, GST, footer expense totals. */

export function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function round2(v) {
  return Math.round(num(v) * 100) / 100;
}

export function round3(v) {
  return Math.round(num(v) * 1000) / 1000;
}

function asAmt(v) {
  const n = round2(v);
  return Number.isFinite(n) && n !== 0 ? String(n) : '';
}

function asWgt(v) {
  const n = round3(v);
  return Number.isFinite(n) && n !== 0 ? String(n) : '';
}

function isEmptyField(v) {
  return v == null || String(v).trim() === '';
}

export function isKiranaExp(ctx = {}) {
  return String(ctx.kirana_exp ?? ctx.G_KIRANA_EXP ?? 'N')
    .trim()
    .toUpperCase()
    .startsWith('Y');
}

export function calcNetWeight(gWeight, dWeight) {
  return Math.max(0, round3(num(gWeight) - num(dWeight)));
}

/**
 * VFP sale_gst AfterRowColChange packing formula (NCOLINDEX 13–15):
 *   G_WEIGHT / WEIGHT = ROUND(QNTY*PACKING, 3)
 *   then ÷100 when G_WGTKQ='Q', or when G_WGTKQ='X' and UNIT_TYPE='Q'
 */
export function computePackingWeights(qnty, packing, wgtKq, unitType) {
  const q = num(qnty);
  const pk = num(packing);
  if (q === 0 || pk === 0) return null;
  let w = round3(q * pk);
  const gk = String(wgtKq ?? '').trim().toUpperCase();
  const ut = String(unitType ?? '').trim().toUpperCase();
  if (gk === 'Q' || (gk === 'X' && ut === 'Q')) {
    w = round3(w / 100);
  }
  return { g_weight: w, weight: w };
}

/**
 * Legacy auto weight when packing is 0 — STATUS B/K/H factors.
 * Prefer computePackingWeights when packing ≠ 0.
 */
export function computeAutoWeight(qnty, status, packing, wgtKq, unitType) {
  const packed = computePackingWeights(qnty, packing, wgtKq, unitType);
  if (packed) return packed.weight;
  const q = num(qnty);
  if (q <= 0) return 0;
  const st = String(status ?? 'B').trim().toUpperCase().slice(0, 1) || 'B';
  if (st === 'B') return round3(q);
  if (st === 'K') return round3((q * 50) / 100);
  if (st === 'H') return round3((q * 30) / 100);
  return round3(q);
}

/** Line amount — VFP amountcal: CAL=2 → QNTY×RATE; else WEIGHT×RATE (÷100 unless G_WGTKQ='Q' or X+CAL=3). */
export function calcLineAmount(line, ctx = {}) {
  const rate = num(line.rate);
  if (!rate) return 0;
  const cal = Number(line.cal ?? line.CAL ?? 0);
  const saleCal = String(line.amt_cal ?? ctx.sale_cal ?? 'W').trim().toUpperCase();
  const byQty = cal === 2 || saleCal === 'Q';
  if (byQty) return round2(num(line.qnty) * rate);
  const weight = num(line.weight);
  const wgtKq = String(ctx.wgt_kq ?? ctx.G_WGTKQ ?? 'K').trim().toUpperCase();
  if (wgtKq === 'Q' || (wgtKq === 'X' && cal === 3)) return round2(weight * rate);
  return round2((weight * rate) / 100);
}

/**
 * VFP brokcal — BROKERAGE from BROK_PER / BROK_CAL (1=% of amount, 2=weight, 3=qty).
 */
export function calcLineBrokerage(line, ctx = {}) {
  const brokPer = num(line.brok_per);
  if (!brokPer) return 0;
  const brokCal = Number(line.brok_cal ?? line.BROK_CAL ?? 1) || 1;
  const amount = num(line.amount);
  const qnty = num(line.qnty);
  const weight = num(line.weight);
  const wgtKq = String(ctx.wgt_kq ?? ctx.G_WGTKQ ?? 'K').trim().toUpperCase();
  const cal = Number(line.cal ?? line.CAL ?? 1) || 1;
  if (brokCal === 3) return round2(qnty * brokPer);
  if (brokCal === 2) {
    if (wgtKq === 'Q' || (wgtKq === 'X' && cal === 3)) return round2(weight * brokPer);
    return round2((weight * brokPer) / 100);
  }
  return round2((amount * brokPer) / 100);
}

/**
 * VFP G_ARHAT_TYPE — 1 / 2 / 3 / 4 (default 1).
 */
export function resolveArhatType(ctx = {}) {
  const n = Number(ctx.arhat_type ?? ctx.G_ARHAT_TYPE ?? 1);
  if (n === 2 || n === 3 || n === 4) return n;
  return 1;
}

/**
 * VFP sale_gst line scan — accumulate M_COMM / M_BROK / DRBROK by G_ARHAT_TYPE.
 * Line COMMISSION is already net of BROKERAGE (commcal).
 * @returns {{ mComm: number, mBrok: number, drBrok: number, formBrok: number }}
 */
export function accumulateArhatCommBrok(lines = [], ctx = {}) {
  const arhat = resolveArhatType(ctx);
  let mComm = 0;
  let mBrok = 0;
  let drBrok = 0;
  let formBrok = 0;
  for (const ln of lines || []) {
    if (!String(ln.item_code ?? ln.ITEM_CODE ?? '').trim()) continue;
    const c = num(ln.commission ?? ln.COMMISSION);
    const b = num(ln.brokerage ?? ln.BROKERAGE);
    formBrok = round2(formBrok + b);
    if (arhat === 3) {
      // Trading (sale_gst / 12.10): commission on sale CRAMT — not M_COMM.
      // VFP DRBROK+= is commented out for 12.10; only M_BROK when comm=0.
      if (c === 0 && b) {
        mBrok = round2(mBrok + b);
      }
    } else if (arhat === 2) {
      if (c) mComm = round2(mComm + c + b);
      else mBrok = round2(mBrok + b);
    } else {
      // type 1 (and 4 fallback for comm/brok split)
      mComm = round2(mComm + c);
      mBrok = round2(mBrok + b);
      if (c === 0 && b) drBrok = round2(drBrok + b);
    }
  }
  return { mComm, mBrok, drBrok, formBrok, arhat };
}

/**
 * VFP brokcal/commcal — COMMISSION from COMM_PER / COMM_CAL, then minus BROKERAGE.
 */
export function calcLineCommission(line, ctx = {}, brokerage = null) {
  const commPer = num(line.comm_per);
  if (!commPer) return 0;
  const brok = brokerage == null ? calcLineBrokerage(line, ctx) : num(brokerage);
  const commCal = Number(line.comm_cal ?? line.COMM_CAL ?? 1) || 1;
  const amount = num(line.amount);
  const qnty = num(line.qnty);
  const weight = num(line.weight);
  let raw = 0;
  if (commCal === 3) raw = round2(qnty * commPer);
  else if (commCal === 2) raw = round2(weight * commPer);
  else raw = round2((amount * commPer) / 100);
  return round2(raw - brok);
}

/**
 * VFP daneamtcal — set DANE_WGT from DANE master (BAGS/KATTA/HKATTA) × qty or weight.
 * Only recalculates on new bill or when DANE_WGT is 0.
 */
export function applyDaneAmtCal(line, daneRow, ctx = {}, opts = {}) {
  const dane = String(line.dane ?? '')
    .trim()
    .toUpperCase()
    .slice(0, 1);
  if (!dane) {
    return { ...line, dane: '', dane_wgt: '', dane_amt: '' };
  }
  if (!daneRow) {
    return { ...line, dane: '', dane_wgt: '', dane_amt: '' };
  }
  const mode = String(opts.mode || ctx.mode || '').trim().toLowerCase();
  const existingWgt = num(line.dane_wgt);
  if (mode !== 'new' && existingWgt !== 0 && !opts.force) {
    return { ...line, dane };
  }

  const bags = num(daneRow.bags ?? daneRow.BAGS);
  const katta = num(daneRow.katta ?? daneRow.KATTA);
  const hkatta = num(daneRow.hkatta ?? daneRow.HKATTA);
  const wgtKq = String(ctx.wgt_kq ?? ctx.G_WGTKQ ?? 'K').trim().toUpperCase();
  const status = String(line.status ?? 'B').trim().toUpperCase().slice(0, 1) || 'B';
  const weight = num(line.weight);
  const qnty = num(line.qnty);
  let daneWgt = 0;

  if (dane === 'W' || dane === 'X' || dane === 'Y' || dane === 'Z') {
    daneWgt = wgtKq === 'Q' ? round3((bags / 1000) * weight) : round3((bags / 100) * weight);
  } else if (existingWgt === 0 || mode === 'new' || opts.force) {
    if (status === 'B') {
      daneWgt = wgtKq === 'Q' ? round3((qnty * bags) / 100) : round3(qnty * bags);
    } else if (status === 'K') {
      daneWgt = wgtKq === 'Q' ? round3((qnty * katta) / 100) : round3(qnty * katta);
    } else if (status === 'H') {
      daneWgt = wgtKq === 'Q' ? round3((qnty * hkatta) / 100) : round3(qnty * hkatta);
    }
  } else {
    daneWgt = existingWgt;
  }

  return {
    ...line,
    dane,
    dane_wgt: daneWgt ? String(daneWgt) : '',
  };
}

/**
 * VFP AfterRowColChange NCOLINDEX 35 (E/D → E.DAmt):
 *   XE_DAMT = ROUND(QNTY * E_D, 2)
 *   REPLACE E_DAMT WITH XE_DAMT
 */
export function applyEdAmtCal(line) {
  const xeDamt = round2(num(line.qnty) * num(line.e_d));
  return {
    ...line,
    e_damt: xeDamt ? asAmt(xeDamt) : '',
  };
}

/**
 * VFP PROCEDURE paploo — P_AMT1/2/5/3 from PAPLOO1/2/5/3, plus DANE_AMT.
 * G_WGTKQ='X': CAL=3 → weight×rate style (no ÷100); CAL=2 → qty; else weight÷100.
 * Else (legacy): G_WGTKQ='Q' → no ÷100; else CAL=2 qty / weight÷100.
 */
export function applyPaplooCal(line, ctx = {}) {
  const wgtKq = String(ctx.wgt_kq ?? ctx.G_WGTKQ ?? 'K').trim().toUpperCase();
  const cal = Number(line.cal ?? line.CAL ?? 1) || 1;
  const weight = num(line.weight);
  const qnty = num(line.qnty);
  const rate = num(line.rate);
  const p1 = num(line.paploo1);
  const p2 = num(line.paploo2);
  const p3 = num(line.paploo3);
  const p4 = num(line.paploo4);
  const p5 = num(line.paploo5);
  const daneWgt = num(line.dane_wgt);
  const daneLess =
    String(ctx.dane_less_paploo ?? ctx.G_DANE_LESS_PAPLOO ?? 'N')
      .trim()
      .toUpperCase() === 'Y';

  const direct = wgtKq === 'X' ? cal === 3 : wgtKq === 'Q';
  const byQty = !direct && cal === 2;

  let xp1;
  let xp2;
  let xp5;
  let xp3;
  if (direct) {
    xp1 = round2(weight * p1);
    xp2 = round2(weight * p2);
    xp5 = round2(weight * p5);
    xp3 = round2(p3 * (rate - (p1 + p2 + p5)));
  } else {
    xp1 = byQty ? round2(qnty * p1) : round2((weight * p1) / 100);
    xp2 = byQty ? round2(qnty * p2) : round2((weight * p2) / 100);
    xp5 = byQty ? round2(qnty * p5) : round2((weight * p5) / 100);
    xp3 = round2((p3 * (rate - (p1 + p2 + p5))) / 100);
  }

  const daneDirect = wgtKq === 'X' ? cal === 3 : wgtKq === 'Q';
  let daneAmt = 0;
  if (daneWgt) {
    if (daneLess) {
      const netRate = rate - (p1 + p2 + p5 + p4);
      daneAmt = daneDirect ? round2(daneWgt * netRate) : round2((daneWgt * netRate) / 100);
    } else {
      daneAmt = daneDirect ? round2(daneWgt * rate) : round2((daneWgt * rate) / 100);
    }
  }

  return {
    ...line,
    p_amt1: xp1 ? asAmt(xp1) : '',
    p_amt2: xp2 ? asAmt(xp2) : '',
    p_amt3: xp3 ? asAmt(xp3) : '',
    p_amt5: xp5 ? asAmt(xp5) : '',
    dane_amt: daneAmt ? asAmt(daneAmt) : '',
  };
}

/**
 * VFP sale_gst AfterRowColChange:
 *   IF NCOLINDEX>11 AND NCOLINDEX<17   && packing(12) .. s_rate(16)
 *   MQ/MQ1 from G_NEG_STOCK_QW ('Q'→QNTY/B_QTY else WEIGHT/B_WGT)
 *   IF MQ>MQ1 AND savebtn='new' AND G_NEG_STOCK='N'
 * Qty (sNo 11) is also checked on blur because packing/weight settle there.
 */
export const VFP_NEG_STOCK_COL_KEYS = ['qnty', 'packing', 'g_weight', 'd_weight', 'weight', 's_rate'];

/** VFP stock guard — new bill + G_NEG_STOCK='N': qty/weight may not exceed lot balance. */
export function exceedsLotStock(line, ctx = {}) {
  const neg = String(ctx.neg_stock ?? ctx.G_NEG_STOCK ?? 'N').trim().toUpperCase();
  if (neg === 'Y') return false;
  const hasLot = String(line.lot ?? '').trim() !== '';
  const hasBal = !isEmptyField(line.b_qty) || !isEmptyField(line.b_wgt);
  // No Lothlp pick yet — VFP B_QTY/B_WGT stay 0; skip until a lot/balance is known.
  if (!hasLot && !hasBal) return false;
  const qw = String(ctx.neg_stock_qw ?? ctx.G_NEG_STOCK_QW ?? 'Q').trim().toUpperCase();
  if (qw === 'Q') {
    return num(line.qnty) > num(line.b_qty);
  }
  return num(line.weight) > num(line.b_wgt);
}

/**
 * VFP: MESSAGEBOX('Qty.Exceeding Current Stock'); REPLACE qnty WITH 0, weight WITH 0
 * Then recalc amount/GST from the zeroed qty/weight.
 */
export function applyVfpNegStockGuard(line, ctx = {}, opts = {}) {
  const mode = String(opts.mode || ctx.mode || '').trim().toLowerCase();
  if (mode !== 'new') return { line, exceeded: false };
  if (!exceedsLotStock(line, ctx)) return { line, exceeded: false };
  const cleared = { ...line, qnty: '', weight: '' };
  const next = recalcLine(cleared, { ...ctx, mode }, {
    ...opts,
    mode,
    skipStockCheck: true,
    qntyTouched: true,
    weightTouched: true,
  });
  return { line: next, exceeded: true };
}

/**
 * Line recalc:
 * 1. WEIGHT — packing×qty (VFP) sets both G_WEIGHT and WEIGHT; else net / auto.
 * 2. AMOUNT = RATE × (Weight or Qty per amt_cal).
 * 3. DIS_AMT / GST from amount.
 */
export function recalcLine(line, ctx = {}, opts = {}) {
  let next = { ...line };
  const mode = String(opts.mode || ctx.mode || '').trim().toLowerCase();

  // VFP: (new && packing≠0 && qnty≠0) OR (edit && packing≠0 && packing/qnty changed)
  const pk = num(next.packing);
  const qn = num(next.qnty);
  const packingChanged =
    opts.prevLine != null && num(opts.prevLine.packing) !== pk;
  const qntyChanged = opts.prevLine != null && num(opts.prevLine.qnty) !== qn;
  const shouldApplyPacking =
    pk !== 0 &&
    qn !== 0 &&
    (mode !== 'edit'
      ? Boolean(opts.packingTouched || opts.qntyTouched || opts.applyPacking)
      : packingChanged || qntyChanged);

  if (shouldApplyPacking && !opts.weightTouched && !opts.gWeightTouched) {
    const packed = computePackingWeights(qn, pk, ctx.wgt_kq ?? ctx.G_WGTKQ, next.unit_type);
    if (packed) {
      next.g_weight = asWgt(packed.g_weight);
      next.weight = asWgt(packed.weight);
      next.weight_manual = false;
      if (opts.onPackingApplied) opts.onPackingApplied(mode);
    }
  }

  const gWeight = num(next.g_weight);
  const dWeight = num(next.d_weight);
  let weight = num(next.weight);
  if (gWeight || dWeight) {
    // After packing sets both equal; D_WEIGHT nets when present (VFP ncol 15)
    if (dWeight) weight = calcNetWeight(gWeight || weight, dWeight);
    else if (!next.weight_manual && !opts.weightTouched) weight = gWeight || weight;
  } else if (!next.weight_manual && !opts.weightTouched) {
    const auto = computeAutoWeight(next.qnty, next.status, next.packing, ctx.wgt_kq, next.unit_type);
    if (auto) weight = auto;
  }

  const amount = calcLineAmount({ ...next, weight }, ctx);
  const disPer = num(next.dis_per);
  const disAmt = disPer ? round2((amount * disPer) / 100) : num(next.dis_amt);

  const qnty = num(next.qnty);
  const bardPer = num(next.bard_per);
  const labPer = num(next.lab_per);
  const arhPer = num(next.m_arh_per);
  const dharPer = num(next.m_dharmada_per);
  const bardAmt = bardPer ? round2(qnty * bardPer) : num(next.bard_amt);
  const labAmt = labPer ? round2(qnty * labPer) : num(next.lab_amt);
  const fgtAmt = num(next.fgt_amt);
  const insAmt = num(next.ins_amt);
  const othAmt = num(next.oth_amt);
  const arhAmt = arhPer ? round2((amount * arhPer) / 100) : num(next.m_arh_amt);
  const dharAmt = dharPer ? round2((amount * dharPer) / 100) : num(next.m_dharmada_amt);

  // VFP gstcal: MAMT=(AMOUNT+BARD_AMT+LAB_AMT+FGT_AMT+INS_AMT+OTH_AMT+M_ARH_AMT+M_DHARMADA_AMT)-DIS_AMT
  // TAXAMT=ROUND(MAMT*TAXPER/100,2) for CGST / SGST / IGST
  const taxable = round2(amount + bardAmt + labAmt + fgtAmt + insAmt + othAmt + arhAmt + dharAmt - disAmt);
  const cgstPer = num(next.cgst_per);
  const sgstPer = num(next.sgst_per);
  const igstPer = num(next.igst_per);
  const cgstAmt = round2((taxable * cgstPer) / 100);
  const sgstAmt = round2((taxable * sgstPer) / 100);
  const igstAmt = round2((taxable * igstPer) / 100);

  const lineForComm = { ...next, weight, amount };
  const brokerage = calcLineBrokerage(lineForComm, ctx);
  const commission = calcLineCommission(lineForComm, ctx, brokerage);

  next = {
    ...next,
    weight: weight ? asWgt(weight) : '',
    amount: amount ? asAmt(amount) : '',
    dis_amt: disPer || disAmt ? asAmt(disAmt) : '',
    bard_amt: bardPer || bardAmt ? asAmt(bardAmt) : '',
    lab_amt: labPer || labAmt ? asAmt(labAmt) : '',
    m_arh_amt: arhPer || arhAmt ? asAmt(arhAmt) : '',
    m_dharmada_amt: dharPer || dharAmt ? asAmt(dharAmt) : '',
    taxable: taxable ? asAmt(taxable) : '',
    cgst_amt: cgstPer || cgstAmt ? asAmt(cgstAmt) : '',
    sgst_amt: sgstPer || sgstAmt ? asAmt(sgstAmt) : '',
    igst_amt: igstPer || igstAmt ? asAmt(igstAmt) : '',
    brokerage: brokerage ? asAmt(brokerage) : '',
    commission: commission ? asAmt(commission) : '',
  };

  // Stock check is VFP AfterRowColChange (cols 12–16 / qty blur) — see applyVfpNegStockGuard.
  if (opts.runStockCheck && mode === 'new' && exceedsLotStock(next, ctx) && !opts.skipStockCheck) {
    if (opts.onStockExceed) opts.onStockExceed();
    next = {
      ...next,
      qnty: '',
      weight: '',
    };
    return recalcLine(next, ctx, { ...opts, skipStockCheck: true, runStockCheck: false, qntyTouched: true, weightTouched: true });
  }

  // VFP paploo — P_AMT1/2/3/5 + DANE_AMT from paploo rates
  if (!opts.skipPaploo) {
    next = applyPaplooCal(next, ctx);
  }

  // VFP ncol 35 — E_DAMT = ROUND(QNTY * E_D, 2)
  // Recalc when qty/E_D drive it; don't clobber a direct E.DAmt edit.
  if (!opts.skipEdAmt && !opts.eDamtTouched) {
    next = applyEdAmtCal(next);
  }

  return next;
}

/** Sum OTH_EXP1…OTH_EXP10 (and legacy single oth_exp if set). */
export function sumOthExpTotal(footer = {}) {
  const f = footer || {};
  let total = 0;
  for (let i = 1; i <= 10; i += 1) {
    total += num(f[`oth_exp${i}`]);
  }
  // Legacy single OTH_EXP column — only if 1–10 are all blank
  if (!total) total = num(f.oth_exp);
  return round2(total);
}

/** Sum grid + footer expenses → BILL_AMT / NET_PAYABLE (mirrors VFP sale_gst sumvalue). */
export function sumSaleGrid(lines, footer = {}, ctx = {}) {
  const sums = {
    qnty: 0,
    weight: 0,
    g_weight: 0,
    amount: 0,
    dis_amt: 0,
    cgst_amt: 0,
    sgst_amt: 0,
    igst_amt: 0,
    dane_wgt: 0,
    bard_amt: 0,
    lab_amt: 0,
    fgt_amt: 0,
    ins_amt: 0,
    oth_amt: 0,
    m_arh_amt: 0,
    m_dharmada_amt: 0,
    commission: 0,
    brokerage: 0,
    p_amt1: 0,
    p_amt2: 0,
    p_amt3: 0,
    p_amt4: 0,
    p_amt5: 0,
    dane_amt: 0,
  };
  for (const ln of lines || []) {
    if (!String(ln.item_code ?? '').trim()) continue;
    sums.qnty += num(ln.qnty);
    sums.weight += num(ln.weight);
    sums.g_weight += num(ln.g_weight);
    sums.amount += num(ln.amount);
    sums.dis_amt += num(ln.dis_amt);
    sums.cgst_amt += num(ln.cgst_amt);
    sums.sgst_amt += num(ln.sgst_amt);
    sums.igst_amt += num(ln.igst_amt);
    sums.dane_wgt += num(ln.dane_wgt);
    sums.bard_amt += num(ln.bard_amt);
    sums.lab_amt += num(ln.lab_amt);
    sums.fgt_amt += num(ln.fgt_amt);
    sums.ins_amt += num(ln.ins_amt);
    sums.oth_amt += num(ln.oth_amt);
    sums.m_arh_amt += num(ln.m_arh_amt);
    sums.m_dharmada_amt += num(ln.m_dharmada_amt);
    sums.commission += num(ln.commission ?? ln.COMMISSION);
    sums.brokerage += num(ln.brokerage ?? ln.BROKERAGE);
    sums.p_amt1 += num(ln.p_amt1);
    sums.p_amt2 += num(ln.p_amt2);
    sums.p_amt3 += num(ln.p_amt3);
    sums.p_amt4 += num(ln.p_amt4);
    sums.p_amt5 += num(ln.p_amt5);
    sums.dane_amt += num(ln.dane_amt);
  }

  const f = footer || {};
  const labour = num(f.labour);
  const freight = num(f.freight);
  const ins = num(f.ins);
  const commAmt = round2(sums.commission);
  const brokAmt = round2(sums.brokerage);
  const arhAmt = num(f.arh_amt);
  const othExpTotal = sumOthExpTotal(f);
  const roundOff = num(f.round_off);
  const lessAmt =
    num(f.l_dane_amt) + num(f.l_cd_amt) + num(f.l_ch_amt) + num(f.l_qc_amt) + num(f.ld_amt);

  // VFP G_ARHAT_TYPE bill:
  //  1/2: BILL = net + commission + brokerage (+ charges)
  //  3:   commission is credited on sale CRAMT; still charged on bill (party pays)
  // Self-dalal: subtract MBROK from bill (VFP sumvalue).
  const arhat = resolveArhatType(ctx);
  const selfDalal = String(ctx.self_dalal_code ?? ctx.G_SELF_DALAL_CODE ?? '')
    .trim()
    .toUpperCase();
  const bk = String(ctx.bk_code ?? ctx.b_code ?? '')
    .trim()
    .toUpperCase();
  const brokInBill = selfDalal && bk && bk === selfDalal ? 0 : brokAmt;
  // Type 3 still adds grid commission to bill (party); posting puts it on supplier CRAMT.
  const commInBill = commAmt;

  const kiranaAdds =
    sums.bard_amt +
    sums.lab_amt +
    sums.fgt_amt +
    sums.ins_amt +
    sums.oth_amt +
    sums.m_arh_amt +
    sums.m_dharmada_amt;
  const netAmount = round2(
    sums.amount - sums.dis_amt + kiranaAdds + sums.cgst_amt + sums.sgst_amt + sums.igst_amt
  );
  const billAmt = round2(
    netAmount + labour + freight + ins + commInBill + brokInBill + arhAmt + othExpTotal + roundOff + num(f.e_lab_amt) - lessAmt
  );
  const netPayable = round2(billAmt - num(f.tds_amt));

  return {
    ...sums,
    commission: commAmt,
    brokerage: brokAmt,
    arhat_type: arhat,
    oth_exp_total: othExpTotal,
    net_amount: netAmount,
    bill_amt: billAmt,
    net_payable: netPayable,
  };
}

/**
 * Expenses Summary auto-calcs — Commission / Brokerage from Grid1 line totals; Arhat % of merchandise; Tds on bill.
 * @returns {{ footer: object }}
 */
export function recalcExpenseSummary(footer, totals = {}, _ctx = {}) {
  const next = { ...(footer || {}) };
  const mamt = num(totals.amount);

  // VFP: MCOMM / MBROK are sums of line COMMISSION / BROKERAGE (from Grid1 Comm%/Brok%)
  next.comm_amt = totals.commission ? asAmt(totals.commission) : '';
  next.brok_amt = totals.brokerage ? asAmt(totals.brokerage) : '';
  // VFP T_PAMT1..5 / T_DANEAMT from grid
  next.p_amt1 = totals.p_amt1 ? asAmt(totals.p_amt1) : '';
  next.p_amt2 = totals.p_amt2 ? asAmt(totals.p_amt2) : '';
  next.p_amt3 = totals.p_amt3 ? asAmt(totals.p_amt3) : '';
  next.p_amt5 = totals.p_amt5 ? asAmt(totals.p_amt5) : '';

  const arhPer = num(next.arh_per);
  if (arhPer) next.arh_amt = asAmt(round2((mamt * arhPer) / 100));

  if (!next.tds_on_manual) {
    next.tds_on_amt = totals.bill_amt ? asAmt(totals.bill_amt) : '';
  }
  const tdsBase = num(next.tds_on_amt);
  const tdsPer = num(next.tds_per);
  const tdsAmt = round2((tdsBase * tdsPer) / 100);
  next.tds_amt = tdsPer || tdsAmt ? asAmt(tdsAmt) : '';

  return { footer: next };
}

/** Focus-chain keys for Other Expenses tab (OTH_EXP1–10). */
export function getOthExpensesFocusKeys(visibleOthExp = null) {
  const keys = [];
  for (let i = 1; i <= 10; i += 1) {
    if (Array.isArray(visibleOthExp) && !visibleOthExp.includes(i)) continue;
    keys.push(`oe-oth_cd${i}`, `oe-oth_exp${i}`);
  }
  return keys;
}

/** Focus-chain keys for Expenses Summary tab (top → bottom). */
export function getExpenseSummaryFocusKeys() {
  return [
    'ft-dis_code',
    'ft-cgst_code',
    'ft-sgst_code',
    'ft-igst_code',
    'ft-comm_code',
    'ft-brok_code',
    'ft-arh_per',
    'ft-arh_code',
    'ft-arh_amt',
    'ft-labour_code',
    'ft-labour',
    'ft-freight_code',
    'ft-freight',
    'ft-ins_code',
    'ft-ins',
    'ft-round_off',
    'ft-tds_on_amt',
    'ft-tds_per',
    'ft-tds_code',
    'ft-tds_amt',
  ];
}

/** Focus-chain keys for Bill Expenses tab (VFP left/middle/eway strip). */
export function getBillExpensesFocusKeys() {
  return [
    'be-dane_code',
    'be-p_code1',
    'be-p_amt1',
    'be-p_code2',
    'be-p_amt2',
    'be-p_code3',
    'be-p_amt3',
    'be-p_code5',
    'be-p_amt5',
    'be-gr_no',
    'be-form',
    'be-tpt',
    'be-truck',
    'be-rl_type',
    'be-remarks',
    'be-tot_wgt',
    'be-tot_fgt',
    'be-adv_fgt',
    'be-to_pay',
    'be-e_lab_rate',
    'be-e_lab_cal',
    'be-e_lab_amt',
    'be-l_d_code',
    'be-l_c_code',
    'be-l_dane',
    'be-l_dane_code',
    'be-l_dane_amt',
    'be-l_dane_wgt',
    'be-l_cd_per',
    'be-l_cd_code',
    'be-l_cd_amt',
    'be-l_ch_per',
    'be-l_ch_code',
    'be-l_ch_amt',
    'be-l_qc_per',
    'be-l_qc_code',
    'be-l_qc_amt',
    'be-ld_per',
    'be-ld_code',
    'be-ld_amt',
    'be-saleman',
    'be-disp_from',
    'be-irn_no',
    'be-ack_no',
    'be-eway_bill_no',
    'be-eway_date',
    'be-eway_valid',
    'be-qr_code',
    'be-eway_reason',
    'be-eway_close',
  ];
}

export function accountDisplayName(list, code) {
  const c = String(code ?? '').trim();
  if (!c) return '';
  const hit = (list || []).find((a) => String(a.CODE ?? a.code ?? '').trim() === c);
  return hit ? String(hit.NAME ?? hit.name ?? '').trim() : '';
}

/** Fill from ITEMMAST on item pick (VFP sale_gst AfterRowColChange ncol 5). */
export function applyItemmastToLine(line, itemRow, { accounts = [], partyLc = 'L', mode = '' } = {}) {
  if (!itemRow) return line;
  const next = { ...line };
  const isNew = String(mode || '').trim().toLowerCase() === 'new';
  next.item_name = String(itemRow.ITEM_NAME ?? itemRow.item_name ?? next.item_name ?? '').trim();

  const packing = num(itemRow.PACKING ?? itemRow.packing ?? itemRow.UNIT_WGT ?? itemRow.unit_wgt);
  if (packing && !num(next.packing)) {
    next.packing = String(packing);
  }
  if (!String(next.unit_type ?? '').trim()) {
    next.unit_type = String(itemRow.UNIT_TYPE ?? itemRow.unit_type ?? '').trim().toUpperCase();
  }

  // VFP: IF M_SRATE<>0 REPLACE S_RATE (new bill)
  const sRate = num(itemRow.S_RATE ?? itemRow.s_rate ?? itemRow.SALE_RATE ?? itemRow.sale_rate);
  if (sRate && (isNew || !num(next.s_rate))) {
    next.s_rate = String(sRate);
  }

  // VFP: IF TAXPER<>0 AND all GST % blank → L: CGST/SGST = TAXPER/2; else IGST = TAXPER
  const taxPer = num(itemRow.TAX_PER ?? itemRow.tax_per);
  if (
    taxPer &&
    !num(next.cgst_per) &&
    !num(next.sgst_per) &&
    !num(next.igst_per)
  ) {
    const lc = String(partyLc ?? 'L').trim().toUpperCase().slice(0, 1) || 'L';
    if (lc === 'L') {
      const half = round2(taxPer / 2);
      next.cgst_per = half ? String(half) : '';
      next.sgst_per = half ? String(half) : '';
      next.igst_per = '';
    } else {
      next.igst_per = String(taxPer);
      next.cgst_per = '';
      next.sgst_per = '';
    }
  }

  if (isNew) {
    const comm = num(itemRow.COMMISSION ?? itemRow.commission);
    const brok = num(itemRow.BROKERAGE ?? itemRow.brokerage);
    if (comm) next.comm_per = String(comm);
    if (brok) next.brok_per = String(brok);
    const amtCal = String(itemRow.AMT_CAL ?? itemRow.amt_cal ?? '').trim().toUpperCase().slice(0, 1);
    if (amtCal === 'W') next.cal = 1;
    else if (amtCal === 'Q') next.cal = 2;
  }

  const sCode = String(itemRow.S_CODE ?? itemRow.s_code ?? '').trim().toUpperCase();
  if (!String(next.sup_code ?? '').trim() && sCode) {
    next.sup_code = sCode;
    next.sname = accountDisplayName(accounts, sCode);
  }
  return next;
}

/** Any footer amount that must post to a ledger requires an A/c code. */
export function validateSaleLedgerExpenseCodes({ footer = {}, totals = {}, header = {} } = {}) {
  const f = footer || {};
  const need = (amt, code, label) => {
    if (!num(amt)) return '';
    if (String(code ?? '').trim()) return '';
    return `${label} has amount but A/c code is blank.`;
  };
  const t = totals || {};
  const checks = [
    [f.labour, f.labour_code, 'Labour'],
    [f.freight, f.freight_code, 'Freight'],
    [f.ins, f.ins_code, 'Insurance'],
    [f.comm_amt, f.comm_code, 'Commission'],
    [f.arh_amt, f.arh_code, 'Arhatiya'],
    [f.tds_amt, f.tds_code, 'TDS'],
    [t.dis_amt, f.dis_code, 'Discount'],
    [t.cgst_amt, f.cgst_code, 'CGST'],
    [t.sgst_amt, f.sgst_code, 'SGST'],
    [t.igst_amt, f.igst_code, 'IGST'],
  ];
  for (const [amt, code, label] of checks) {
    const err = need(amt, code, label);
    if (err) return err;
  }
  // Brokerage: Cr → bill broker (header b_code); Dr transfer → DALALI (footer brok_code) when BROK_TRF.
  if (num(f.brok_amt) || num(t.brokerage)) {
    if (!String(header.b_code ?? header.bk_code ?? '').trim()) {
      return 'Brokerage has amount but Broker (B.Code) is blank.';
    }
    if (!String(f.brok_code ?? '').trim()) {
      return 'Brokerage has amount but Dalali A/c code is blank.';
    }
  }
  const paplooChecks = [
    [f.p_amt1 ?? t.p_amt1, f.p_code1, 'Paploo 1'],
    [f.p_amt2 ?? t.p_amt2, f.p_code2, 'Paploo 2'],
    [f.p_amt3 ?? t.p_amt3, f.p_code3, 'Paploo 3'],
    [f.p_amt5 ?? t.p_amt5, f.p_code5, 'Paploo 5'],
  ];
  for (const [amt, code, label] of paplooChecks) {
    const err = need(amt, code, label);
    if (err) return err;
  }
  for (let i = 1; i <= 10; i += 1) {
    const err = need(f[`oth_exp${i}`], f[`oth_cd${i}`], `Other Expense ${i}`);
    if (err) return err;
  }
  return '';
}
