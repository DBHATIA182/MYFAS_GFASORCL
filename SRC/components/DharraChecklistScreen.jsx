import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { GfasToolbar, GfasToolbarBtn } from './GfasToolbar';
import VoucherDmyDateInput from './VoucherDmyDateInput';
import VoucherGridHelpModal from './VoucherGridHelpModal';
import VoucherItemHelpModal from './VoucherItemHelpModal';
import { toDisplayDate, toOracleDateFromAny } from '../utils/dateFormat';
import { apiUrl } from '../utils/resolveApiBase';
import { defaultDocDateInFinYear, resolveSaleEntryFinYear } from '../utils/saleEntryFinYear';
import {
  downloadDharraChecklistExcel,
  exportDharraChecklistPdf,
  groupDharraLines,
  printDharraChecklist,
  shareDharraChecklistWhatsApp,
} from '../utils/dharraChecklistReport';
import '../styles/dharraForm.css';

const reqOpts = { withCredentials: true, timeout: 120000 };
const GOD_COLS = [
  { key: 'god_code', label: 'Code' },
  { key: 'god_name', label: 'Name' },
];
const COST_COLS = [
  { key: 'cost_code', label: 'Code' },
  { key: 'cost_name', label: 'Name' },
];

function num(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function fmt(v, digits) {
  const n = num(v);
  if (!n) return '';
  return n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtTotal(v, digits) {
  return num(v).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export default function DharraChecklistScreen({ apiBase, formData, userName, onBack }) {
  const compCode = formData?.comp_code ?? formData?.COMP_CODE ?? '';
  const compUid = formData?.comp_uid ?? formData?.COMP_UID;
  const fy = resolveSaleEntryFinYear(formData);
  const preset = formData?.dharraChecklist || {};
  const apiParams = useMemo(
    () => ({ comp_code: compCode, comp_uid: compUid, user_name: userName || '' }),
    [compCode, compUid, userName]
  );
  const [filters, setFilters] = useState(() => ({
    sdt: preset.sdt || fy.fyMinYmd || defaultDocDateInFinYear(fy.fyMinYmd, fy.fyMaxYmd) || '',
    edt: preset.edt || fy.fyMaxYmd || defaultDocDateInFinYear(fy.fyMinYmd, fy.fyMaxYmd) || '',
    sno: preset.sno || '',
    eno: preset.eno || '',
    item_code: '',
    item_name: '',
    god_code: '',
    god_name: '',
    cost_code: '',
    cost_name: '',
  }));
  const [items, setItems] = useState([]);
  const [godowns, setGodowns] = useState([]);
  const [costs, setCosts] = useState([]);
  const [help, setHelp] = useState(null);
  const [lines, setLines] = useState([]);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const report = useMemo(() => groupDharraLines(lines), [lines]);
  const period = `From ${toDisplayDate(filters.sdt) || '…'} To ${toDisplayDate(filters.edt) || '…'}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [itemRes, godRes, costRes] = await Promise.all([
          axios.get(apiUrl(apiBase, '/api/item-master-list'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
          axios.get(apiUrl(apiBase, '/api/godown-list'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
          axios.get(apiUrl(apiBase, '/api/cost-mast-list'), { params: { comp_code: compCode, comp_uid: compUid }, ...reqOpts }).catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        const itemRows = Array.isArray(itemRes.data) ? itemRes.data : itemRes.data?.items || [];
        setItems(itemRows.map((r) => ({ item_code: r.item_code ?? r.ITEM_CODE, item_name: r.item_name ?? r.ITEM_NAME ?? '' })));
        const godRows = Array.isArray(godRes.data) ? godRes.data : godRes.data?.rows || [];
        setGodowns(godRows.map((g) => ({ god_code: g.god_code ?? g.GOD_CODE ?? '', god_name: g.god_name ?? g.GOD_NAME ?? '' })));
        const costRows = Array.isArray(costRes.data) ? costRes.data : costRes.data?.rows || [];
        setCosts(costRows.map((c) => ({ cost_code: c.cost_code ?? c.COST_CODE ?? '', cost_name: c.cost_name ?? c.COST_NAME ?? c.NAME ?? '' })));
      } catch (_) {
        /* help lists are optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, compCode, compUid]);

  const setField = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  const showReport = async () => {
    if (!filters.sdt || !filters.edt) {
      setErr('Starting date and ending date are required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const { data } = await axios.get(apiUrl(apiBase, '/api/dharra/list'), {
        params: {
          ...apiParams,
          from: toOracleDateFromAny(filters.sdt) || filters.sdt,
          to: toOracleDateFromAny(filters.edt) || filters.edt,
          sno: filters.sno || 0,
          eno: filters.eno || 999999,
          item_code: filters.item_code || '',
          god_code: filters.god_code || '',
          cost_code: filters.cost_code || '',
        },
        ...reqOpts,
      });
      setLines(data.lines || []);
      setShown(true);
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Checklist failed.');
    } finally {
      setBusy(false);
    }
  };

  const exportCtx = {
    apiBase,
    lines,
    filters,
    formData,
    userName,
    compCode,
    compUid,
  };

  const runExport = async (fn) => {
    if (!lines.length) {
      setErr('Show the checklist before printing or exporting.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      setErr(e?.message || 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const grand = report.totals;

  return (
    <div className="dharra-form dharra-checklist">
      <GfasToolbar>
        <GfasToolbarBtn icon="list" label="Show" onClick={() => void showReport()} disabled={busy} />
        <GfasToolbarBtn icon="print" label="Print" onClick={() => void runExport(() => printDharraChecklist(apiBase, exportCtx))} disabled={busy || !lines.length} />
        <GfasToolbarBtn icon="pdf" label="PDF" onClick={() => void runExport(() => exportDharraChecklistPdf(apiBase, exportCtx))} disabled={busy || !lines.length} />
        <GfasToolbarBtn icon="excel" label="Excel" onClick={() => void runExport(async () => downloadDharraChecklistExcel(lines, filters, formData))} disabled={busy || !lines.length} />
        <GfasToolbarBtn icon="whatsapp" label="WhatsApp" onClick={() => void runExport(() => shareDharraChecklistWhatsApp(apiBase, exportCtx))} disabled={busy || !lines.length} />
        <GfasToolbarBtn icon="back" label="Back" onClick={onBack} />
      </GfasToolbar>

      {err ? <p className="dharra-msg dharra-msg--err">{err}</p> : null}

      <div className="dharra-form__head">
        <div className="dharra-form__field">
          <label>Starting date</label>
          <VoucherDmyDateInput valueYmd={filters.sdt} onChangeYmd={(v) => setField('sdt', v)} minYmd={fy.fyMinYmd} maxYmd={fy.fyMaxYmd} />
        </div>
        <div className="dharra-form__field">
          <label>Ending date</label>
          <VoucherDmyDateInput valueYmd={filters.edt} onChangeYmd={(v) => setField('edt', v)} minYmd={fy.fyMinYmd} maxYmd={fy.fyMaxYmd} />
        </div>
        <div className="dharra-form__field">
          <label>Starting Vr.No.</label>
          <input className="form-input" value={filters.sno} onChange={(e) => setField('sno', e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="dharra-form__field">
          <label>Ending Vr.No.</label>
          <input className="form-input" value={filters.eno} onChange={(e) => setField('eno', e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="dharra-form__field">
          <label>Specific item</label>
          <span className="dharra-form__inline">
            <input className="form-input" value={filters.item_code} onChange={(e) => setField('item_code', e.target.value.replace(/\D/g, ''))} />
            <button type="button" className="btn btn-xs" onClick={() => setHelp('item')}>?</button>
          </span>
          <span className="dharra-form__name">{filters.item_name || 'All items'}</span>
        </div>
        <div className="dharra-form__field">
          <label>Specific godown</label>
          <span className="dharra-form__inline">
            <input className="form-input" value={filters.god_code} onChange={(e) => setField('god_code', e.target.value.toUpperCase())} />
            <button type="button" className="btn btn-xs" onClick={() => setHelp('godown')}>?</button>
          </span>
          <span className="dharra-form__name">{filters.god_name || 'All godowns'}</span>
        </div>
        <div className="dharra-form__field">
          <label>Specific cost code</label>
          <span className="dharra-form__inline">
            <input className="form-input" value={filters.cost_code} onChange={(e) => setField('cost_code', e.target.value.toUpperCase())} />
            <button type="button" className="btn btn-xs" onClick={() => setHelp('cost')}>?</button>
          </span>
          <span className="dharra-form__name">{filters.cost_name || 'All cost codes'}</span>
        </div>
      </div>

      {shown ? (
        <div className="dharra-checklist__sheet">
          <header className="dharra-checklist__head">
            <strong>{formData?.comp_name || formData?.COMP_NAME || 'Dharra Records'}</strong>
            <span>DHARRA RECORDS {period}</span>
          </header>
          <div className="dharra-grid-card__scroll">
            <table className="dharra-lines dharra-checklist__table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Lot</th>
                  <th>B.No.</th>
                  <th>Sup Cd</th>
                  <th>Item Name</th>
                  <th>Cost</th>
                  <th>God</th>
                  <th className="num">I.Qty</th>
                  <th className="num">I.Weight</th>
                  <th className="num">R.Qty</th>
                  <th className="num">R.Weight</th>
                  <th className="num">Rate</th>
                  <th className="num">I.Amount</th>
                  <th className="num">R.Amount</th>
                  <th>Truck No.</th>
                  <th>Particulars</th>
                  <th className="num">I.Lab</th>
                  <th className="num">Freight</th>
                  <th className="num">R.Lab</th>
                  <th className="num">Wgt Diff</th>
                </tr>
              </thead>
              <tbody>
                {report.groups.length ? report.groups.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="dharra-checklist__vr">
                      <td colSpan={20}>{group.r_date_dmy} &nbsp; {group.r_no}</td>
                    </tr>
                    {group.lines.map((line, i) => (
                      <tr key={`${group.key}-${line.trn_no}-${i}`}>
                        <td className="num">{line.item_code || ''}</td>
                        <td className="num">{line.lot || ''}</td>
                        <td>{`${line.status || ''} ${line.b_no || ''}`.trim()}</td>
                        <td>{line.sup_code}</td>
                        <td>{line.item_name}</td>
                        <td>{line.cost_code}</td>
                        <td>{line.god_code}</td>
                        <td className="num">{fmt(line.i_qnty, 3)}</td>
                        <td className="num">{fmt(line.i_weight, 3)}</td>
                        <td className="num">{fmt(line.r_qnty, 3)}</td>
                        <td className="num">{fmt(line.r_weight, 3)}</td>
                        <td className="num">{fmt(line.rate, 2)}</td>
                        <td className="num">{fmt(line.i_amount, 2)}</td>
                        <td className="num">{fmt(line.r_amount, 2)}</td>
                        <td>{line.truck_no}</td>
                        <td>{line.detail}</td>
                        <td className="num">{fmt(line.i_lab_amt, 2)}</td>
                        <td className="num">{i === 0 ? fmt(group.totals.freight, 2) : ''}</td>
                        <td className="num">{fmt(line.r_lab_amt, 2)}</td>
                        <td />
                      </tr>
                    ))}
                    <tr className="dharra-checklist__total">
                      <td colSpan={7}>TOTAL</td>
                      <td className="num">{fmtTotal(group.totals.i_qnty, 3)}</td>
                      <td className="num">{fmtTotal(group.totals.i_weight, 3)}</td>
                      <td className="num">{fmtTotal(group.totals.r_qnty, 3)}</td>
                      <td className="num">{fmtTotal(group.totals.r_weight, 3)}</td>
                      <td />
                      <td className="num">{fmtTotal(group.totals.i_amount, 2)}</td>
                      <td className="num">{fmtTotal(group.totals.r_amount, 2)}</td>
                      <td colSpan={2} />
                      <td className="num">{fmtTotal(group.totals.i_lab_amt, 2)}</td>
                      <td className="num">{fmtTotal(group.totals.freight, 2)}</td>
                      <td className="num">{fmtTotal(group.totals.r_lab_amt, 2)}</td>
                      <td className="num">{fmtTotal(group.totals.wgt_diff, 3)}</td>
                    </tr>
                  </React.Fragment>
                )) : (
                  <tr><td colSpan={20}>No dharra records for this selection.</td></tr>
                )}
              </tbody>
              {report.groups.length ? (
                <tfoot>
                  <tr className="dharra-checklist__grand">
                    <td colSpan={7}>GRAND TOTAL</td>
                    <td className="num">{fmtTotal(grand.i_qnty, 3)}</td>
                    <td className="num">{fmtTotal(grand.i_weight, 3)}</td>
                    <td className="num">{fmtTotal(grand.r_qnty, 3)}</td>
                    <td className="num">{fmtTotal(grand.r_weight, 3)}</td>
                    <td />
                    <td className="num">{fmtTotal(grand.i_amount, 2)}</td>
                    <td className="num">{fmtTotal(grand.r_amount, 2)}</td>
                    <td colSpan={2} />
                    <td className="num">{fmtTotal(grand.i_lab_amt, 2)}</td>
                    <td className="num">{fmtTotal(grand.freight, 2)}</td>
                    <td className="num">{fmtTotal(grand.r_lab_amt, 2)}</td>
                    <td className="num">{fmtTotal(grand.wgt_diff, 3)}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </div>
      ) : null}

      <VoucherItemHelpModal
        open={help === 'item'}
        title="Item help"
        items={items}
        unifiedSearch
        onSelect={(item) => {
          setFilters((prev) => ({
            ...prev,
            item_code: String(item?.item_code ?? ''),
            item_name: item?.item_name || '',
          }));
          setHelp(null);
        }}
        onClose={() => setHelp(null)}
      />
      <VoucherGridHelpModal
        open={help === 'godown' || help === 'cost'}
        title={help === 'cost' ? 'Cost help' : 'Godown help'}
        columns={help === 'cost' ? COST_COLS : GOD_COLS}
        rows={help === 'cost' ? costs : godowns}
        onSelect={(row) => {
          if (help === 'cost') {
            setFilters((prev) => ({ ...prev, cost_code: String(row.cost_code || ''), cost_name: row.cost_name || '' }));
          } else {
            setFilters((prev) => ({ ...prev, god_code: String(row.god_code || ''), god_name: row.god_name || '' }));
          }
          setHelp(null);
        }}
        onClose={() => setHelp(null)}
      />
    </div>
  );
}
