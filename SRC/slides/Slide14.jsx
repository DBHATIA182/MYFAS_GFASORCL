import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { downloadExcelRows } from '../utils/excelExport';
import { generatePDF, sharePdfWithWhatsApp, buildReportHtml } from '../utils/pdfgenerator';
import { printHtmlDocument } from '../utils/openPrintPreviewWindow';
import { formatLedgerDateDisplay, toDisplayDate, toInputDateString, toOracleDate } from '../utils/dateFormat';
import ReportTable from '../components/ReportTable';
import ReportToolbarActions from '../components/ReportToolbarActions';
import FasReportHeader from '../components/FasReportHeader';
import TrialBalanceSessionCard from '../components/TrialBalanceSessionCard';
import ReportHelpButton from '../components/ReportHelpButton';
import '../styles/voucherChecklistScreen.css';

function fmtAmt(v) {
  const n = parseFloat(v);
  if (!Number.isFinite(n) || n === 0) return '-';
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function rowVal(row, key) {
  return row?.[key] ?? row?.[String(key).toLowerCase()] ?? '';
}

const VOUCHER_LIST_PDF_COLUMNS = [
  { key: 'VR_TYPE', label: 'Vr Type' },
  { key: 'VR_DATE', label: 'Vr Date', type: 'date' },
  { key: 'VR_NO', label: 'Vr No' },
  { key: 'TYPE', label: 'Type' },
  { key: 'TRN_NO', label: 'Trn' },
  { key: 'V_DATE', label: 'V Date', type: 'date' },
  { key: 'CODE', label: 'Code' },
  { key: 'NAME', label: 'Name' },
  { key: 'CITY', label: 'City' },
  { key: 'BILL_DATE', label: 'Bill Date', type: 'date' },
  { key: 'BILL_NO', label: 'Bill No' },
  { key: 'B_TYPE', label: 'B Type' },
  { key: 'DETAIL', label: 'Detail' },
  { key: 'DR_AMT', label: 'Dr Amt', type: 'num' },
  { key: 'CR_AMT', label: 'Cr Amt', type: 'num' },
  { key: 'CD_AMT', label: 'Cd Amt', type: 'num' },
  { key: 'DC_CODE', label: 'DC Code' },
];

const VOUCHER_DETAIL_PDF_COLUMNS = [
  { key: 'CODE', label: 'Account' },
  { key: 'NAME', label: 'Name' },
  { key: 'CITY', label: 'City' },
  { key: 'TYPE', label: 'Type' },
  { key: 'DETAIL', label: 'Detail' },
  { key: 'DC_CODE', label: 'DC' },
  { key: 'DR_AMT', label: 'Dr Amt', type: 'num' },
  { key: 'CR_AMT', label: 'Cr Amt', type: 'num' },
];

function mapVoucherListPdfRows(rows, totals) {
  const mapped = (rows || []).map((r) => ({
    VR_TYPE: rowVal(r, 'VR_TYPE'),
    VR_DATE: rowVal(r, 'VR_DATE'),
    VR_NO: rowVal(r, 'VR_NO'),
    TYPE: rowVal(r, 'TYPE'),
    TRN_NO: rowVal(r, 'TRN_NO'),
    V_DATE: rowVal(r, 'V_DATE'),
    CODE: rowVal(r, 'CODE'),
    NAME: rowVal(r, 'NAME'),
    CITY: rowVal(r, 'CITY'),
    BILL_DATE: rowVal(r, 'BILL_DATE'),
    BILL_NO: rowVal(r, 'BILL_NO'),
    B_TYPE: rowVal(r, 'B_TYPE'),
    DETAIL: rowVal(r, 'DETAIL'),
    DR_AMT: Number(rowVal(r, 'DR_AMT')) || 0,
    CR_AMT: Number(rowVal(r, 'CR_AMT')) || 0,
    CD_AMT: Number(rowVal(r, 'CD_AMT')) || 0,
    DC_CODE: rowVal(r, 'DC_CODE'),
  }));
  mapped.push({
    VR_TYPE: '',
    VR_DATE: '',
    VR_NO: '',
    TYPE: '',
    TRN_NO: '',
    V_DATE: '',
    CODE: '',
    NAME: 'GRAND TOTAL',
    CITY: '',
    BILL_DATE: '',
    BILL_NO: '',
    B_TYPE: '',
    DETAIL: '',
    DR_AMT: totals?.dr || 0,
    CR_AMT: totals?.cr || 0,
    CD_AMT: '',
    DC_CODE: '',
    _isGrandTotal: true,
  });
  return mapped;
}

function mapVoucherDetailPdfRows(rows) {
  let dr = 0;
  let cr = 0;
  const mapped = (rows || []).map((r) => {
    const lineDr = Number(rowVal(r, 'DR_AMT')) || 0;
    const lineCr = Number(rowVal(r, 'CR_AMT')) || 0;
    dr += lineDr;
    cr += lineCr;
    const dcCode = String(rowVal(r, 'DC_CODE') || '').trim();
    const dcName = String(rowVal(r, 'DC_NAME') || '').trim();
    return {
      CODE: rowVal(r, 'CODE'),
      NAME: rowVal(r, 'NAME'),
      CITY: rowVal(r, 'CITY'),
      TYPE: rowVal(r, 'TYPE'),
      DETAIL: rowVal(r, 'DETAIL'),
      DC_CODE: dcCode && dcName ? `${dcCode} — ${dcName}` : dcCode || dcName,
      DR_AMT: lineDr,
      CR_AMT: lineCr,
    };
  });
  mapped.push({
    CODE: '',
    NAME: 'GRAND TOTAL',
    CITY: '',
    TYPE: '',
    DETAIL: '',
    DC_CODE: '',
    DR_AMT: dr,
    CR_AMT: cr,
    _isGrandTotal: true,
  });
  return mapped;
}

function wrapVoucherListPrintHtml(innerHtml, title) {
  const safeTitle = String(title || 'Voucher Checklist').replace(/</g, '&lt;');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safeTitle}</title>
    <style>@page { size: A4 landscape; margin: 8mm; } body { margin: 0; }</style>
    </head><body>${innerHtml}</body></html>`;
}

function preferMobilePrintWindow() {
  if (typeof document !== 'undefined' && document.querySelector('.app--mobile')) return true;
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches) return true;
  return false;
}

function voucherChecklistTitle(vrTypeFilter) {
  const vt = String(vrTypeFilter ?? '').trim().toUpperCase();
  if (vt === 'CV') return 'Cash Voucher Checklist';
  if (vt === 'BV') return 'Bank Voucher Checklist';
  if (vt === 'JV') return 'Journal Voucher Checklist';
  return 'Voucher Checklist';
}

function VoucherChecklistShell({ className = '', header, footer = null, children, report = false }) {
  const isForm = className.includes('fas-tb-host--form');
  return (
    <div
      className={`slide slide-14 voucher-checklist-screen fas-tb-host${report ? ' voucher-checklist-screen--report' : ''}${className ? ` ${className}` : ''}`}
    >
      <div className={`fas-flow fas-tb-flow${isForm ? ' fas-tb-flow--form-app' : ''}`}>
        <div className="fas-ledger-sticky-top">{header}</div>
        <div className={`fas-flow-body fas-tb-body${isForm ? ' fas-tb-body--form-scroll' : ''}`}>{children}</div>
        {isForm && footer ? <div className="fas-tb-form-footer-bar">{footer}</div> : null}
      </div>
    </div>
  );
}

function useDesktopView() {
  const [isDesktopView, setIsDesktopView] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 769px)').matches : true
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 769px)');
    const onChange = () => setIsDesktopView(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isDesktopView;
}

export default function Slide14({ apiBase, formData, onPrev, onReset }) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [vrType, setVrType] = useState('');
  const [partyCode, setPartyCode] = useState('');
  const [cashBankCode, setCashBankCode] = useState('');
  const [drcrFlag, setDrcrFlag] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [rows, setRows] = useState([]);
  const [showReport, setShowReport] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [voucherRows, setVoucherRows] = useState(null);
  const [voucherTitle, setVoucherTitle] = useState('');
  const topScrollRef = useRef(null);
  const topInnerRef = useRef(null);
  const gridScrollRef = useRef(null);

  const compCode = formData.comp_code ?? formData.COMP_CODE;
  const compUid = formData.comp_uid ?? formData.COMP_UID;
  const compName = formData.comp_name ?? formData.COMP_NAME ?? '';
  const compYear = formData.comp_year ?? formData.COMP_YEAR ?? '';
  const screenTitle = useMemo(() => voucherChecklistTitle(vrType), [vrType]);
  const isDesktopView = useDesktopView();

  useEffect(() => {
    const s = toInputDateString(formData.comp_s_dt ?? formData.COMP_S_DT);
    const e = toInputDateString(new Date());
    if (s) setStartDate(s);
    if (e) setEndDate(e);
    const presetVr = String(formData.voucherVrType ?? '').trim().toUpperCase();
    if (presetVr) setVrType(presetVr);
  }, [formData.comp_s_dt, formData.comp_e_dt, formData.COMP_S_DT, formData.COMP_E_DT, formData.voucherVrType]);

  useEffect(() => {
    if (!compCode || !compUid) return;
    (async () => {
      try {
        const { data } = await axios.get(`${apiBase}/api/accounts`, {
          params: { comp_code: compCode, comp_uid: compUid },
          withCredentials: true,
        });
        setAccounts(Array.isArray(data) ? data : []);
      } catch {
        setAccounts([]);
      }
    })();
  }, [apiBase, compCode, compUid]);

  const totals = useMemo(() => {
    let dr = 0;
    let cr = 0;
    for (const r of rows) {
      dr += parseFloat(r.DR_AMT ?? r.dr_amt ?? 0) || 0;
      cr += parseFloat(r.CR_AMT ?? r.cr_amt ?? 0) || 0;
    }
    return { dr, cr };
  }, [rows]);

  useEffect(() => {
    if (!showReport || voucherRows != null) return;
    const top = topScrollRef.current;
    const topInner = topInnerRef.current;
    const grid = gridScrollRef.current;
    if (!top || !topInner || !grid) return;
    let syncingFromTop = false;
    let syncingFromGrid = false;
    const syncWidths = () => {
      topInner.style.width = `${grid.scrollWidth}px`;
      top.style.display = grid.scrollWidth > grid.clientWidth ? 'block' : 'none';
    };
    const onTopScroll = () => {
      if (syncingFromGrid) return;
      syncingFromTop = true;
      grid.scrollLeft = top.scrollLeft;
      syncingFromTop = false;
    };
    const onGridScroll = () => {
      if (syncingFromTop) return;
      syncingFromGrid = true;
      top.scrollLeft = grid.scrollLeft;
      syncingFromGrid = false;
    };
    syncWidths();
    top.addEventListener('scroll', onTopScroll, { passive: true });
    grid.addEventListener('scroll', onGridScroll, { passive: true });
    window.addEventListener('resize', syncWidths);
    return () => {
      top.removeEventListener('scroll', onTopScroll);
      grid.removeEventListener('scroll', onGridScroll);
      window.removeEventListener('resize', syncWidths);
    };
  }, [showReport, voucherRows, rows]);

  const runVoucherDetail = async (row) => {
    const vrType = row.VR_TYPE ?? row.vr_type;
    const vrNo = row.VR_NO ?? row.vr_no;
    const vrDate = row.VR_DATE ?? row.vr_date;
    const n = Number(vrNo);
    const ymd = toInputDateString(vrDate);
    if (!vrType || !Number.isFinite(n) || n <= 0 || !ymd) {
      alert('Cannot open voucher: missing vr_type, vr_no or vr_date.');
      return;
    }
    setLoading(true);
    try {
      const response = await axios.get(`${apiBase}/api/ledger-voucher`, {
        params: {
          comp_code: compCode,
          comp_uid: compUid,
          vr_type: String(vrType).trim(),
          vr_date: toOracleDate(ymd),
          vr_no: n,
        },
        withCredentials: true,
        timeout: 60000,
      });
      const detailRows = Array.isArray(response.data) ? response.data : [];
      if (detailRows.length === 0) {
        alert('No voucher lines found for this voucher.');
        return;
      }
      setVoucherRows(detailRows);
      setVoucherTitle(`${String(vrType).trim()} ${n} · ${toDisplayDate(ymd)}`);
    } catch (err) {
      alert('Error: ' + (err.response?.data?.error || err.message || 'Voucher load failed'));
    } finally {
      setLoading(false);
    }
  };

  const listPdfRows = useMemo(() => mapVoucherListPdfRows(rows, totals), [rows, totals]);
  const listPdfMeta = useMemo(
    () => ({
      companyName: compName,
      reportTitle: screenTitle,
      kicker: 'VOUCHER LIST',
      footNote: 'Computer-generated voucher list.',
      year: compYear,
      period: `${toDisplayDate(startDate)} – ${toDisplayDate(endDate)} · Type ${vrType || 'All'}`,
      columns: VOUCHER_LIST_PDF_COLUMNS,
      pdfLandscape: true,
    }),
    [compName, screenTitle, compYear, startDate, endDate, vrType]
  );

  const exportListPdf = () => {
    if (!rows.length) {
      alert('No rows to export.');
      return;
    }
    generatePDF('voucher-list', listPdfRows, listPdfMeta).catch((err) => alert(err?.message || String(err)));
  };

  const exportListWhatsApp = () => {
    if (!rows.length) {
      alert('No rows to export.');
      return;
    }
    const shareText = `${screenTitle} — ${compName}\n${toDisplayDate(startDate)} – ${toDisplayDate(endDate)}\nRows: ${rows.length}`;
    sharePdfWithWhatsApp('voucher-list', listPdfRows, listPdfMeta, shareText).catch((err) =>
      alert(err?.message || String(err))
    );
  };

  const exportListPrint = () => {
    if (!rows.length) {
      alert('No rows to print.');
      return;
    }
    const html = wrapVoucherListPrintHtml(buildReportHtml('voucher-list', listPdfRows, listPdfMeta), screenTitle);
    printHtmlDocument(html, { title: screenTitle, preferNewWindow: preferMobilePrintWindow() });
  };

  const detailPdfRows = useMemo(
    () => (voucherRows ? mapVoucherDetailPdfRows(voucherRows) : []),
    [voucherRows]
  );
  const detailPdfMeta = useMemo(
    () => ({
      companyName: compName,
      reportTitle: voucherTitle || 'Voucher entries',
      kicker: 'VOUCHER ENTRIES',
      footNote: 'Computer-generated voucher entries.',
      year: compYear,
      period: voucherTitle || '',
      columns: VOUCHER_DETAIL_PDF_COLUMNS,
      pdfLandscape: true,
    }),
    [compName, voucherTitle, compYear]
  );

  const exportDetailPdf = () => {
    if (!voucherRows?.length) {
      alert('No rows to export.');
      return;
    }
    generatePDF('voucher-list', detailPdfRows, detailPdfMeta).catch((err) => alert(err?.message || String(err)));
  };

  const exportDetailWhatsApp = () => {
    if (!voucherRows?.length) {
      alert('No rows to export.');
      return;
    }
    sharePdfWithWhatsApp(
      'voucher-list',
      detailPdfRows,
      detailPdfMeta,
      `${voucherTitle || 'Voucher entries'} — ${compName}`
    ).catch((err) => alert(err?.message || String(err)));
  };

  const exportDetailPrint = () => {
    if (!voucherRows?.length) {
      alert('No rows to print.');
      return;
    }
    const html = wrapVoucherListPrintHtml(
      buildReportHtml('voucher-list', detailPdfRows, detailPdfMeta),
      voucherTitle || 'Voucher entries'
    );
    printHtmlDocument(html, { title: voucherTitle || 'Voucher entries', preferNewWindow: preferMobilePrintWindow() });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const sDate = toOracleDate(startDate);
    const eDate = toOracleDate(endDate);
    if (!sDate || !eDate) {
      alert('Please choose start and end date.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.get(`${apiBase}/api/voucher-list`, {
        params: {
          comp_code: compCode,
          comp_uid: compUid,
          vr_type: vrType,
          s_date: sDate,
          e_date: eDate,
          code: cashBankCode.trim().toUpperCase(),
          dc_code: partyCode.trim().toUpperCase(),
          drcr_flag: drcrFlag,
        },
        withCredentials: true,
        timeout: 120000,
      });
      setRows(Array.isArray(data) ? data : []);
      setShowReport(true);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load voucher list');
    } finally {
      setLoading(false);
    }
  };

  if (showReport) {
    if (voucherRows != null) {
      return (
        <VoucherChecklistShell
          report
          header={
            <FasReportHeader
              title="Voucher entries"
              onBack={() => setVoucherRows(null)}
              backLabel="Back"
              rightSlot={
                <ReportToolbarActions
                  reportId="voucher-list"
                  helpProps={{ includeSalesEntry: false, includeStockLot: true, appName: 'GFASORCL Accounting' }}
                  showPrint
                  onPrint={exportDetailPrint}
                  onPdf={exportDetailPdf}
                  onWhatsApp={exportDetailWhatsApp}
                  onExcel={() => {
                    try {
                      const tag = String(voucherTitle || 'voucher').replace(/\s+/g, '_');
                      downloadExcelRows(voucherRows, 'Voucher', `${compName || 'Company'}_${tag}`);
                    } catch (e) {
                      alert(String(e?.message || e));
                    }
                  }}
                />
              }
            />
          }
        >
          <p className="ledger-report-voucher-ref">
            Voucher: <strong>{voucherTitle}</strong>
          </p>
          <div className="report-display">
            <ReportTable data={voucherRows} type="ledger-voucher" />
          </div>
        </VoucherChecklistShell>
      );
    }

    return (
      <VoucherChecklistShell
        report
        header={
          <FasReportHeader
            title={screenTitle}
            onBack={() => setShowReport(false)}
            rightSlot={
              <ReportToolbarActions
                reportId="voucher-list"
                helpProps={{ includeSalesEntry: false, includeStockLot: true, appName: 'GFASORCL Accounting' }}
                showPrint
                onPrint={exportListPrint}
                onPdf={exportListPdf}
                onWhatsApp={exportListWhatsApp}
                onExcel={() => {
                  try {
                    downloadExcelRows(rows, 'VoucherList', `${compName}_VoucherList_${vrType || 'ALL'}`);
                  } catch (e) {
                    alert(String(e?.message || e));
                  }
                }}
              />
            }
          />
        }
      >

        <div className="report-info">
          <p>
            <strong>{compName}</strong> | FY {compYear}
            <br />
            {toDisplayDate(startDate)} - {toDisplayDate(endDate)} · Voucher type: {vrType || 'All'} · Party:{' '}
            {partyCode || 'All'} · Cash/Bank code: {cashBankCode || 'All'} · Entries: {drcrFlag || 'Both'}
          </p>
        </div>

        <div className="sale-list-scroll-sync sale-list-scroll-sync--top" ref={topScrollRef} aria-hidden="true">
          <div className="sale-list-scroll-sync-inner" ref={topInnerRef} />
        </div>
        <div className="table-responsive table-responsive--voucher-list" ref={gridScrollRef}>
          <table className="report-table report-table--voucher-list">
            <thead>
              <tr>
                <th>Vr Type</th>
                <th>Vr Date</th>
                <th>Vr No</th>
                <th>Type</th>
                <th>Trn</th>
                <th>V Date</th>
                <th>Code</th>
                <th>Name</th>
                <th>City</th>
                <th>Bill Date</th>
                <th>Bill No</th>
                <th>B Type</th>
                <th>Detail</th>
                <th className="text-right">Dr Amt</th>
                <th className="text-right">Cr Amt</th>
                <th className="text-right">Cd Amt</th>
                <th>DC Code</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr
                  key={idx}
                  className="sale-list-row-clickable"
                  onClick={() => runVoucherDetail(r)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      runVoucherDetail(r);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  title="Open voucher entries"
                >
                  <td>{r.VR_TYPE ?? r.vr_type ?? '—'}</td>
                  <td>{formatLedgerDateDisplay(r.VR_DATE ?? r.vr_date)}</td>
                  <td>{r.VR_NO ?? r.vr_no ?? '—'}</td>
                  <td>{r.TYPE ?? r.type ?? '—'}</td>
                  <td>{r.TRN_NO ?? r.trn_no ?? '—'}</td>
                  <td>{formatLedgerDateDisplay(r.V_DATE ?? r.v_date)}</td>
                  <td>{r.CODE ?? r.code ?? '—'}</td>
                  <td>{r.NAME ?? r.name ?? '—'}</td>
                  <td>{r.CITY ?? r.city ?? '—'}</td>
                  <td>{formatLedgerDateDisplay(r.BILL_DATE ?? r.bill_date)}</td>
                  <td>{r.BILL_NO ?? r.bill_no ?? '—'}</td>
                  <td>{r.B_TYPE ?? r.b_type ?? '—'}</td>
                  <td>{r.DETAIL ?? r.detail ?? '—'}</td>
                  <td className="text-right">{fmtAmt(r.DR_AMT ?? r.dr_amt)}</td>
                  <td className="text-right">{fmtAmt(r.CR_AMT ?? r.cr_amt)}</td>
                  <td className="text-right">{fmtAmt(r.CD_AMT ?? r.cd_amt)}</td>
                  <td>{r.DC_CODE ?? r.dc_code ?? '—'}</td>
                </tr>
              ))}
              <tr className="bill-ledger-grand-total">
                <td colSpan={13}>
                  <strong>GRAND TOTAL</strong>
                </td>
                <td className="text-right">
                  <strong>{fmtAmt(totals.dr)}</strong>
                </td>
                <td className="text-right">
                  <strong>{fmtAmt(totals.cr)}</strong>
                </td>
                <td className="text-right">
                  <strong>—</strong>
                </td>
                <td>—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </VoucherChecklistShell>
    );
  }

  const runHeaderSlot = isDesktopView ? (
    <ReportHelpButton
      reportId="voucher-list"
      includeSalesEntry={false}
      includeStockLot={true}
      appName="GFASORCL Accounting"
    />
  ) : (
    <button type="submit" form="voucher-checklist-form" className="fas-report-header__run" disabled={loading}>
      {loading ? 'Loading…' : '▶ Run'}
    </button>
  );

  return (
    <VoucherChecklistShell
      className="fas-tb-host--form"
      footer={
        isDesktopView ? (
          <button type="submit" form="voucher-checklist-form" className="fas-btn fas-btn-primary fas-tb-run-bottom" disabled={loading}>
            {loading ? 'Loading…' : '▶ Run Report'}
          </button>
        ) : null
      }
      header={<FasReportHeader title={screenTitle} onBack={onPrev} rightSlot={runHeaderSlot} />}
    >
      <form id="voucher-checklist-form" className="fas-tb-form-shell voucher-checklist-form" onSubmit={handleSubmit}>
        <TrialBalanceSessionCard compact formData={formData} helpReportId="voucher-list" />

        <div className="fas-tb-form__date-grid">
          <div className="fas-field-group">
            <div className="fas-field-label">Starting date</div>
            <div className="fas-field-input fas-tb-date-field">
              <span className="fas-field-icon" aria-hidden="true">
                📅
              </span>
              <input
                id="vcl-start"
                type="date"
                lang="en-GB"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="fas-field-group">
            <div className="fas-field-label">Ending date</div>
            <div className="fas-field-input fas-tb-date-field">
              <span className="fas-field-icon" aria-hidden="true">
                📅
              </span>
              <input
                id="vcl-end"
                type="date"
                lang="en-GB"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        <div className="voucher-checklist-form__filters">
          <div className="fas-field-group">
            <div className="fas-field-label">Voucher type</div>
            <div className="fas-field-input fas-select-wrap">
              <select id="vcl-vrtype" value={vrType} onChange={(e) => setVrType(e.target.value)}>
                <option value="">All</option>
                <option value="JV">JV (Journal)</option>
                <option value="BV">BV (Bank)</option>
                <option value="CV">CV (Cash)</option>
              </select>
            </div>
          </div>
          <div className="fas-field-group">
            <div className="fas-field-label">Entries</div>
            <div className="fas-field-input fas-select-wrap">
              <select id="vcl-drcr" value={drcrFlag} onChange={(e) => setDrcrFlag(e.target.value)}>
                <option value="">Both</option>
                <option value="D">Debit entries</option>
                <option value="C">Credit entries</option>
              </select>
            </div>
          </div>
          <div className="fas-field-group">
            <div className="fas-field-label">Specific party (DC_CODE)</div>
            <div className="fas-field-input">
              <input
                id="vcl-party"
                list="voucher-party-codes"
                value={partyCode}
                onChange={(e) => setPartyCode(e.target.value.toUpperCase())}
                placeholder="Blank = all"
                autoComplete="off"
              />
            </div>
          </div>
          <div className="fas-field-group">
            <div className="fas-field-label">Specific cash/bank code</div>
            <div className="fas-field-input">
              <input
                id="vcl-cashbank"
                list="voucher-cashbank-codes"
                value={cashBankCode}
                onChange={(e) => setCashBankCode(e.target.value.toUpperCase())}
                placeholder="Blank = all"
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        <datalist id="voucher-party-codes">
          {accounts.map((a) => (
            <option key={`p-${a.CODE ?? a.code}`} value={String(a.CODE ?? a.code ?? '')}>
              {String(a.NAME ?? a.name ?? '')}
            </option>
          ))}
        </datalist>
        <datalist id="voucher-cashbank-codes">
          {accounts.map((a) => (
            <option key={`c-${a.CODE ?? a.code}`} value={String(a.CODE ?? a.code ?? '')}>
              {String(a.NAME ?? a.name ?? '')}
            </option>
          ))}
        </datalist>

        <div className="fas-info-tip">
          Set filters and run the checklist. Click any row in the result to open voucher detail lines.
        </div>

        {error ? (
          <p className="form-api-error" role="alert">
            <strong>Could not load voucher list.</strong> {error}
          </p>
        ) : null}

        {!isDesktopView ? (
          <div className="fas-tb-form-footer">
            <button type="submit" className="fas-btn fas-btn-primary fas-tb-run-bottom" disabled={loading}>
              {loading ? 'Loading…' : '▶ Run Report'}
            </button>
          </div>
        ) : null}
      </form>
    </VoucherChecklistShell>
  );
}
