/** In-app and PDF user help for reports and modules. */

import { getDefaultAppName } from '../utils/gfasBrand';

export const APP_HELP_NAMES = {
  gfasorcl: getDefaultAppName(),
  grainfas: getDefaultAppName(),
};

function section(title, bullets) {
  return { title, bullets: bullets.filter(Boolean) };
}

export const REPORT_HELP = {
  'reports-menu': {
    title: 'Reports & Modules',
    summary: 'Main menu after you select company and financial year.',
    sections: [
      section('How to open a report', [
        'All modules start collapsed.',
        'Climage.png name to open it immediately (Next is optional).',
        'Use ↑ / ↓ to highlight a report, then Enter to open it.',
      ]),
      section('Modules', [
        '1 Final Accounts — Trial Balance, Trading A/C, P&L, Balance Sheet',
        '2 Ledger — Account ledger, interest, customer/supplier, overdue, broker, ageing',
        '3 Stock — Stock sum, stock lot wise, HSN sales/purchase',
        '4 Sales — Bill printing, sale list, sale chart, GSTR-1',
        '5 Purchase — Purchase list',
        '6 Voucher — Voucher list',
        '7 Master — Schedules, accounts, items, users, godown & more',
        '8 Production Records — Dharra and Dharra List',
        '9 Income Tax Reports — Party, item, monthly, cash movement & bill-wise payments',
        '10 Other Reports — Labour, brokerage, chant, ledgers and outstanding',
        '11 Utilities — Change year/company/user, transfers, installation (last on the menu)',
      ]),
    ],
  },

  'trial-balance-summary': {
    title: 'Trial Balance Summary',
    summary: 'Annexure (schedule) totals first; open detail and ledger from a row.',
    sections: [
      section('Parameters', ['Set as-of (ending) date.', 'Run Report.']),
      section('Summary screen', [
        'Shows one row per annexure / schedule with closing and period totals.',
        'Tap a row → account detail for that schedule.',
        'Pdf, Excel, Print, and WhatsApp on the toolbar.',
      ]),
      section('Detail & ledger', [
        'On detail, tap an account → ledger for the financial year.',
        'On ledger, tap a line → voucher; sale bill print where mapped.',
      ]),
    ],
  },

  'trial-date-wise': {
    title: 'Trial Balance Date Wise',
    summary: 'Opening, transactions, and closing balances for a date range.',
    sections: [
      section('Parameters', ['Starting date and ending date.', 'Run Report.']),
      section('Columns', [
        'Code, Name, City, Pan',
        'Opening Balance (Debit / Credit)',
        'Transactions (Debit / Credit)',
        'Closing Balance (Debit / Credit)',
      ]),
      section('Drill-down', [
        'Tap an account row → ledger for the same date range as the report.',
        'Export: Pdf, Excel, Print, WhatsApp.',
      ]),
    ],
  },

  'trial-balance': {
    title: 'Trial Balance',
    summary: 'Account balances as of a date, with optional schedule filter.',
    sections: [
      section('Parameters', [
        'Set As-of (ending) date — required.',
        'Schedule: 0 = all schedules; or enter a schedule number to filter.',
        'Run Report to load balances.',
      ]),
      section('On the report', [
        'Each row is an account with opening, debit, credit, and closing balances.',
        'Export: Pdf, Excel, or WhatsApp from the toolbar.',
      ]),
      section('Drill-down (important)', [
        'Click any account row → opens Ledger for that account (full financial year from company dates).',
        'On Ledger: click a transaction row → opens full Voucher (all ledger lines for that voucher).',
        'On some ledger lines: Sale Bill print may open when the voucher is mapped to a sale bill.',
        'Use ← Back to return: Voucher → Ledger → Trial Balance.',
      ]),
    ],
    views: {
      ledger: {
        title: 'Ledger (from Trial Balance)',
        bullets: [
          'Opened from a trial row; period is company FY start to end.',
          'Click a line to see voucher detail; sale bill icon/click where available.',
          '← Back to Trial Balance returns to the trial list.',
        ],
      },
      voucher: {
        title: 'Voucher detail',
        bullets: [
          'Shows all ledger lines for one voucher (type, date, number).',
          '← Back returns to the ledger you came from.',
        ],
      },
    },
  },

  'complete-ledger': {
    title: 'Complete Ledger',
    summary: 'Ledger for every account in a code range, with optional schedule filter.',
    sections: [
      section('Parameters', [
        'Starting and ending dates, optional specific schedule no. (help list from SCHEDULE), starting and ending account codes.',
        'Voucher wise total works like the single-account ledger report.',
      ]),
      section('On screen', [
        'One ledger section per account in the selected range.',
        'Click a row → Voucher detail; sale bill print on supported lines.',
        'Pdf / Excel / WhatsApp export the full multi-account report.',
      ]),
    ],
    views: {
      voucher: {
        title: 'Voucher (from Complete Ledger)',
        bullets: ['Full voucher lines. ← Back returns to complete ledger.'],
      },
    },
  },

  ledger: {
    title: 'Ledger Report',
    summary: 'Detailed transactions for one account over a date range.',
    sections: [
      section('Parameters', [
        'Pick account (code/name search), start and end dates, then Run.',
      ]),
      section('On screen', [
        'Running balance after each line; Dr/Cr amounts and voucher references.',
        'Click a row → Voucher detail for that voucher.',
        'Sale bill print on supported lines.',
        'Pdf / Excel / WhatsApp from toolbar.',
      ]),
    ],
    views: {
      voucher: {
        title: 'Voucher (from Ledger)',
        bullets: ['Full voucher lines. ← Back returns to ledger.'],
      },
    },
  },

  'ledger-dr-cr-date': {
    title: 'Ledger Dr/Cr Date',
    summary:
      'Account ledger with separate date ranges for debit lines and credit lines (VFP MYLEGER mode 1).',
    sections: [
      section('Parameters', [
        'Account code (required) — search by code or name.',
        'Debit (Dr) — Starting and ending dates apply to lines with a debit amount.',
        'Credit (Cr) — Starting and ending dates apply to lines with a credit amount only.',
      ]),
      section('On screen', [
        'Ledger lines sorted by date and voucher number.',
        'Debit and credit totals with grand total row.',
        'Tap a row to open the full account ledger (optional drill).',
        'Pdf / Excel / WhatsApp from toolbar.',
      ]),
    ],
  },

  'ledger-interest': {
    title: 'Ledger With Interest',
    summary: 'Same as ledger plus interest columns (rate, grace days, interest date).',
    sections: [
      section('Use', [
        'Set interest rate, grace days, and interest calculation date on the form.',
        'Dr/Cr interest columns appear on the ledger grid.',
        'Click rows for voucher detail like standard ledger.',
        'Pdf, Excel, Print, and WhatsApp are on the ⋮ menu on desktop and laptop.',
      ]),
    ],
  },

  'customer-ledger': {
    title: 'Customer Ledger',
    summary: 'Customer bills with balance per bill (DR − CR).',
    sections: [
      section('Use', [
        'Filter by customer, dates, and options on the form.',
        'Click a bill row where enabled → bill ledger / voucher / sale bill flows.',
        'Days on a pending bill run from the bill date to the payment cut-off. On a cleared bill they run from the bill date to the payment date. A payment line on a cleared bill shows the days taken to receive that payment. When interest is charged, interest days also show.',
        'Export from toolbar when the report is shown.',
      ]),
    ],
  },

  'sale-chart': {
    title: 'Sale Chart',
    summary: 'Month-wise sale weight and amount for the financial year (optional item filter).',
    sections: [
      section('Use', [
        'View bar chart by month; switch between weight and amount.',
        'Filter by item or browse top items when viewing all items.',
        'Click a month bar to open Sale List for that month (and item if selected).',
      ]),
    ],
  },

  'overdue-customers': {
    title: 'Overdue Customers',
    summary: 'Customers with sale bills still pending more than 30 days (bill-wise DR − CR).',
    sections: [
      section('Use', [
        'Lists customers (schedule 8.x) where at least one bill is overdue beyond the minimum days.',
        'Change as-of date, minimum days, or minimum overdue amount, then Refresh.',
        'Tap a customer row to open Customer Ledger; use Back to return to this list.',
      ]),
    ],
  },

  'month-wise-sales-collection': {
    title: 'Month Wise Sales Collection',
    summary: 'Month-wise sales, payments received against those months, balance, and collection-day status from BILLS.',
    sections: [
      section('Figures', [
        'Sales Amount is SL/SE debit minus CN credit for bills whose bill date falls in that month.',
        'Bills are grouped by party, bill date, bill number, and bill type.',
        'Total Pmt Recvd is CV/BV/JV (credit − debit) against those same bills, using payment voucher date.',
        'Balance is Sales Amount minus Total Pmt Recvd.',
        'Pmt Recvd Status splits each receipt by days from bill date to payment date: 0-15, 16-30, 31-60, 61-90, and 91 and above.',
      ]),
      section('Use', [
        'From and To dates choose the sale months. Payment as-of includes receipts up to that date, including later months.',
        'Party code is optional. Leave it blank for all parties, then Refresh.',
        'Tap a month to see every party of that month with party-wise sales, collection, balance, and day buckets.',
        'Tap a party to open that party bill-wise ledger for the month. Back returns to the party list, then to the month list.',
        'Pdf, Excel, and WhatsApp are on the ⋮ menu after the report loads.',
      ]),
    ],
  },

  'supplier-ledger': {
    title: 'Supplier Ledger',
    summary: 'Supplier bills with balance per bill (CR − DR).',
    sections: [
      section('Use', [
        'Similar to customer ledger for suppliers.',
        'Drill to detail rows where the screen allows clicks.',
      ]),
    ],
  },

  'broker-os': {
    title: 'Broker OS (Outstanding)',
    summary: 'Broker-wise outstanding from linked sale/purchase bills.',
    sections: [
      section('Use', [
        'Set broker range and as-on date.',
        'Review outstanding per broker; export Pdf/Excel/WhatsApp.',
      ]),
    ],
  },

  ageing: {
    title: 'Ageing Report',
    summary: 'Outstanding in ageing buckets by schedule and day ranges.',
    sections: [
      section('Use', [
        'Choose Ledger or Bills basis, schedules, and bucket days.',
        'Expand rows for party/detail where the grid allows.',
      ]),
    ],
  },

  'stock-sum': {
    title: 'Stock Sum',
    summary: 'Item-wise stock movement and totals.',
    sections: [
      section('Drill-down', [
        'Run with date, godown, and filters.',
        'Click an item row → item detail / lot movement (where implemented).',
        'Further clicks may open stock ledger or entry detail screens.',
      ]),
    ],
  },

  'stock-lot': {
    title: 'Stock Lot Wise',
    summary: 'LOTSTOCK lot-wise position with filters.',
    sections: [
      section('Use', [
        'Filter godown, item, supplier, lot, cost, Complete/Outstanding.',
        'Click rows for lot detail when available.',
      ]),
    ],
  },

  'hsn-sales': {
    title: 'HSN Sales',
    summary: 'HSN-wise GST sales in tabs (date wise, monthly, etc.).',
    sections: [
      section('Use', [
        'Set date range and run.',
        'Switch tabs for different HSN layouts; export from toolbar.',
      ]),
    ],
  },

  'hsn-purchase': {
    title: 'HSN Purchase',
    summary: 'HSN-wise purchase — same tab idea as HSN sales.',
    sections: [
      section('Use', ['Set dates, run report, use tabs and exports.']),
    ],
  },

  'state-wise-sales': {
    title: 'State Wise Sales',
    summary: 'Sales totals grouped by party state (MASTER) and combined GST%.',
    sections: [
      section('Parameters', [
        'Starting date and ending date (defaults from financial year).',
        'Specific state — optional; leave as All states for every state.',
      ]),
      section('Summary', [
        'Grouped by State Code, State, Gst% (CGST% + SGST% + IGST%).',
        'Totals: Qty, Weight, Taxable, CGST, SGST, IGST with GRAND TOTAL row.',
        'Click any state row to open all sale bills for that state and rate.',
      ]),
      section('Detail', [
        'Bill date, bill no, type, party code/name, city, state, qty, weight, taxable, GST amounts.',
        'Click any bill row to open the printable sale bill.',
      ]),
    ],
  },

  'state-wise-purchase': {
    title: 'State Wise Purchase',
    summary: 'Purchase totals grouped by supplier state (MASTER) and combined GST%.',
    sections: [
      section('Parameters', [
        'Starting date and ending date (defaults from financial year).',
        'Specific state — optional; leave as All states for every state.',
      ]),
      section('Summary', [
        'Grouped by State Code, State, Gst% (CGST% + SGST% + IGST%).',
        'Totals: Qty, Weight, Taxable, CGST, SGST, IGST with GRAND TOTAL row.',
        'Click any state row to open all purchase bills for that state and rate.',
      ]),
      section('Detail', [
        'R date, R no, bill date, bill no, type, party code/name, city, state, qty, weight, taxable, GST amounts.',
        'Click any row to open the printable purchase bill.',
      ]),
    ],
  },

  'purchase-tds-detail': {
    title: 'Party Wise Purchase Detail (TDS)',
    summary: 'Bill-wise purchase TDS from PURCHASE NTDS fields (VFP DO FORM tcs_rpt WITH 3).',
    sections: [
      section('Parameters', [
        'Starting date and ending date on R_DATE (defaults from financial year).',
        'Party code — optional F1 help filter; leave blank for all parties.',
      ]),
      section('Columns', [
        'Party code, name, PAN, R date, R no, type, amount, TDS on amount, TDS %, TDS amount, city, state.',
        'Debit notes (TYPE DN) show negative amount and TDS figures.',
      ]),
      section('Actions', [
        'Click a bill row to open purchase bill print.',
        'Export Pdf / Excel / WhatsApp from the toolbar.',
      ]),
    ],
  },

  'purchase-tds-summary': {
    title: 'Party Wise Purchase Summary (TDS)',
    summary: 'Party-wise totals of purchase amount and NTDS (VFP DO FORM tcs_rpt WITH 4).',
    sections: [
      section('Parameters', [
        'Starting date and ending date on R_DATE.',
        'Optional party filter — one supplier or all parties.',
      ]),
      section('Columns', [
        'Party code, name, PAN, address, city, state, total amount, TDS on amount, TDS %, TDS amount.',
        'Totals include debit note sign reversal per VFP logic.',
        'Click a party row to open bill-wise detail for that party.',
      ]),
    ],
  },

  'sale-tds-detail': {
    title: 'Party Wise Sale Detail (TDS)',
    summary: 'Bill-wise sale TDS from SALE TDS fields (VFP DO FORM tcs_rpt WITH 5).',
    sections: [
      section('Parameters', [
        'Starting date and ending date on BILL_DATE (defaults from financial year).',
        'Party code is optional; leave blank for all parties.',
      ]),
      section('Columns', [
        'Party code, name, PAN, bill date, bill no, type, btype, amount, TDS on amount, TDS %, TDS amount, city, state.',
        'Credit notes (TYPE CN) show negative amount and TDS figures.',
      ]),
      section('Actions', [
        'Click a bill row to open sale bill print preview.',
        'Export Pdf / Excel / WhatsApp from the toolbar.',
      ]),
    ],
  },

  'sale-tds-summary': {
    title: 'Party Wise Sale Summary (TDS)',
    summary: 'Party-wise totals of sale amount and TDS (VFP DO FORM tcs_rpt WITH 6).',
    sections: [
      section('Parameters', [
        'Starting date and ending date on BILL_DATE.',
        'Optional party filter — one customer or all parties.',
      ]),
      section('Columns', [
        'Party code, name, PAN, address, city, state, total amount, TDS on amount, TDS %, TDS amount.',
        'Totals include credit note sign reversal per VFP logic.',
        'Click a party row to open bill-wise detail for that party.',
      ]),
    ],
  },

  'sale-bill-printing': {
    title: 'Sale Bill Printing',
    summary: 'Find sale bills and open print layout.',
    sections: [
      section('Use', [
        'Search by bill no, party, type, or filters on the form.',
        'Click a row in the list → printable sale bill opens.',
      ]),
    ],
  },

  'sale-list': {
    title: 'Sale Bill List',
    summary: 'Filtered list of sale bills (VFP-style filters).',
    sections: [
      section('Use', [
        'Set TYPE, dates, party, broker, item, plant, etc.',
        'Run list; export Pdf/Excel/WhatsApp.',
        'Click rows only where drill-down is enabled on that screen.',
      ]),
    ],
  },

  gstr1: {
    title: 'GSTR-1',
    summary: 'GST return sheets B2B, B2CL, B2CS, CDNR, exports, HSN, DOCS.',
    sections: [
      section('Use', [
        'Enter period and generate.',
        'Use sheet tabs; export PDF and Excel from toolbar.',
      ]),
    ],
  },

  'sales-order-entry': {
    title: 'Sales Order Entry',
    summary: 'Add, edit, delete sales orders (SORDER type SO).',
    sections: [
      section('Use', [
        'F10 permissions: open/add/edit/delete from your user rights.',
        'Enter party, broker, D/E, lines (USD/Conv rate for export), GST totals; Save posts to SORDER.',
            'Toolbar: New, Edit, Delete, Save, List, CheckList, PndSum, PndDet, PndDate, SO/DO, Refresh, Print, Close. Enter moves field-to-field; F1 opens help.',
            'CheckList (SOCHK): filter by date/no. range, party, item, broker, Rake/Truck, D/E, loading location.',
            'Pending (SOPND): Summary / Detail / Date Wise / SO-DO-Sale — balance SORDER vs SALE (and INWARD for SO/DO/Sale).',
            'Print (SOPNT): bill no. range + D/E; export orders print in SORDER_EXPORT format with USD rate/amount.',
      ]),
    ],
  },

  'dispatch-challan-entry': {
    title: 'Dispatch Challan Entry',
    summary: 'Dispatch challans (ISSUE type S).',
    sections: [
      section('Use', [
        'Party schedule 11.20; pick pending SO on lines where shown.',
        'Manual challan number on add; save posts issue stock.',
        'List and print screens from action bar.',
      ]),
    ],
  },

  'sale-bill-entry': {
    title: 'Sale Bill Entry',
    summary: 'Sale bills posting SALE, LEDGER, STOCK, BILLS.',
    sections: [
      section('Use', [
        'Add/edit/delete per permissions.',
        'Manual bill no on add; print after save from entry or list.',
      ]),
    ],
  },

  'purchase-list': {
    title: 'Purchase List',
    summary: 'PU/DN purchase lines with filters.',
    sections: [
      section('Use', [
        'DN values show negative.',
        'Filter supplier, item, codes; export from report toolbar.',
        'Click purchase bill print where row action exists.',
      ]),
    ],
  },

  'voucher-list': {
    title: 'Voucher Checklist',
    summary: 'Cash, bank, and journal vouchers in a date range.',
    sections: [
      section('Use', [
        'Set dates, party, cash/bank code, Dr/Cr filter.',
        'Click a row → voucher detail lines.',
        '← Back returns to list.',
      ]),
    ],
    views: {
      voucher: {
        title: 'Voucher detail (from list)',
        bullets: ['All lines for selected voucher. ← Back to list.'],
      },
    },
  },

  'trading-ac': {
    title: 'Trading A/C',
    summary: 'Trading account with sales, purchases, shortages, closing stock.',
    sections: [
      section('Drill-down', [
        'Run with schedule, account, ending date, shortage/closing options.',
        'Click amounts or account rows where highlighted → ledger or detail.',
        'Use ← Back on each nested screen.',
      ]),
    ],
  },

  'pl-profit-loss': {
    title: 'Profit & Loss',
    summary: 'P&L from trading gross plus schedule ≥ 16 balances.',
    sections: [
      section('Use', [
        'Set as-on date and run.',
        'Click ledger-linked rows where enabled → account ledger.',
      ]),
    ],
  },

  'balance-sheet': {
    title: 'Balance Sheet',
    summary: 'Assets vs liabilities with P&L and stock adjustments.',
    sections: [
      section('Drill-down', [
        'Tree of schedules and accounts as on date.',
        'Click account rows → ledger for that account.',
        'From ledger → voucher on line click (same as trial flow).',
      ]),
    ],
  },

  'income-tax-module': {
    title: 'Income Tax Reports',
    summary:
      'Income tax and related analysis reports from the legacy VFP BW_MENU popup incometaxr (34 reports).',
    sections: [
      section('Source', [
        'Mapped from e:\\gfasorcl\\menu\\BW_MENU.MPR — Income Tax Reports popup.',
        'Forms in e:\\gfasorcl\\forms, report layouts in e:\\gfasorcl\\reports, programs in e:\\gfasorcl\\prg.',
        'Most reports use DO FORM ITAXRPT WITH a mode letter (A–Y); others use dedicated forms (loaner, lotpursale, ledger_dc_code, cashflow, expenses_monthly, cust_pmt, broksale).',
      ]),
      section('Categories', [
        'Party lists — Loaner list, Broker list.',
        'Party-wise — Purchase/sales, bill-wise, item-wise, monthly, trading/consignment.',
        'Item-wise — Purchase/sale, monthly, detail, Excel exports.',
        'Cash & expenses — Cash movement monthly, cash/non-cash expenses.',
        'Payments — Customer and supplier bill-wise payment detail/summary.',
        'Broker — Broker and station-wise sales.',
      ]),
      section('Web status', [
        'All 34 income tax menu reports open on the web (Slide 89) with Proceed and Back on the entry screen.',
        'Pdf, Excel, and WhatsApp are available after Proceed on the report screen.',
      ]),
    ],
  },

  'other-reports-module': {
    title: 'Other Reports',
    summary:
      'Miscellaneous reports from the legacy VFP BW_MENU popup otherreports (24 reports) — labour, brokerage, chant, and outstanding.',
    sections: [
      section('Source', [
        'Mapped from e:\\gfasorcl\\menu\\BW_MENU.MPR — Other Reports popup (pad ALT+O).',
        'Router: e:\\gfasorcl\\prg\\other_rpt.prg (DO OTHER_RPT WITH A–Z).',
        'Forms: e:\\gfasorcl\\forms · Reports: e:\\gfasorcl\\reports · Programs: e:\\gfasorcl\\prg.',
      ]),
      section('Categories', [
        'Labour — Labour report (lot stock labour/dalali).',
        'Brokerage — Date, item, category, purchase, scheme, dalali less freight, Excel dalali.',
        'Broker accounts — Summary, ledger, trial, paploo.',
        'Chant — Formats 1–3 and summary.',
        'Party ledgers — Freight and indent party ledgers.',
        'Outstanding — Month-wise purchase and sale outstanding.',
        'Export — Combined sale/purchase report.',
      ]),
      section('Web status', [
        'All 24 other reports open on the web (Slide 91) with date filters and Proceed.',
        'Pdf, Excel, and WhatsApp export available after Proceed.',
        'Logic ported from e:\\gfasorcl\\prg (labour.prg, broker.prg, insrpt.prg, ledger.prg, chant.prg, etc.).',
      ]),
    ],
  },

  'voucher-books-module': {
    title: 'Voucher Books',
    summary:
      'Cash book, cash flow, bank book, journal book, day book, bank statement and bank reconciliation — from VFP BW_MENU books popup.',
    sections: [
      section('Source', [
        'Mapped from e:\\gfasorcl\\menu\\BW_MENU.MPR — Books popup.',
        'Forms: rptcasbk, cashflow, rptbanbk, rptjoubk, daybook · Program: e:\\gfasorcl\\prg\\BOOKS.PRG.',
      ]),
      section('Reports', [
        'Cash Book / Bank Book — account ledger with opening balance (schedule 9.10 / 9.20).',
        'Cash Flow — fund flow of a cash account: opening, receipts, payments, schedule totals, closing.',
        'Cash Flow Monthly — month-wise cash in hand: opening, addition, bank deposit, expense, purchase, drawing, others, closing.',
        'CashBookSum / BankBookSum — date-wise debit/credit summary.',
        'Journal Book / JournalBookSum — journal voucher detail or grouped by date and number.',
        'DayBook — all voucher types for the period (cash account as base).',
        'BankStatement — bank ledger statement with opening balance.',
        'BankReconc — bank reconciliation from BANKSTMT cleared/uncleared entries.',
      ]),
      section('Filters', [
        'From / To date — financial year defaults on open.',
        'Cash or Bank A/c — required for cash/bank/day book and bank reports; use ? to pick account.',
        'Journal books need only the date range.',
      ]),
    ],
  },

  'cash-book': {
    title: 'Cash Book',
    summary: 'Cash account ledger — day-wise with CASH IN HAND, Day Total and Closing Balance (VFP CASHBK_1).',
    sections: [
      section('Filters', ['Cash A/c (schedule 9.10)', 'From date', 'To date']),
      section('Layout', [
        'Each day: CASH IN HAND (opening) → vouchers → Day Total → Closing Balance.',
        'Next day opening equals previous day closing balance.',
        'Tap a voucher line to open Cash / Bank / Journal entry; Back returns to this report.',
      ]),
    ],
  },

  'cash-flow': {
    title: 'Cash Flow',
    summary: 'Fund flow of a cash account (VFP DO FORM cashflow WITH 1, procedure CASHFLOW).',
    sections: [
      section('Filters', [
        'Cash A/c (schedule 9.10). The first cash account is filled in.',
        'From date and To date.',
        'Pan (Y/N) — Y shows City and Pan. N hides them.',
        'Specific Schedule — 0 prints every schedule. Help lists only schedule numbers with a decimal, such as 1.10 or 5.20. Any other number prints only that schedule and hides opening and closing.',
      ]),
      section('Layout', [
        'Op.Balance, then each schedule with its accounts, Schedule Total, TOTAL of receipts and payments, and CLOSING BALANCE.',
        'Receipts are debit amounts. Payments are credit amounts.',
        'Closing balance = opening + receipts − payments.',
        'Tap an account to open its ledger. Only entries whose other side is the cash account are shown.',
      ]),
    ],
  },

  'cash-flow-monthly': {
    title: 'Cash Flow Monthly',
    summary: 'Month-wise cash in hand (VFP DO FORM cashflow WITH 2, procedure CASHFLOW_MONTHLY).',
    sections: [
      section('Filters', ['Cash A/c (schedule 9.10)', 'From date', 'To date']),
      section('Columns', [
        'Month, Opening, Addition, Bank Dep. (schedule 9), Cash Exp. (schedule 15 and above), Cash Pur. (schedule 5), Cash Drawing (schedule 1–2), Cash Others, Closing Bal.',
        'Each month closing becomes the next month opening.',
        'TOTAL opening is the first month opening. TOTAL closing is the last month closing.',
        'Tap a month to see that month’s cash flow and the cash ledger. Tap an account in that cash flow to open its ledger for the month, limited to the cash account.',
      ]),
    ],
  },

  'bank-book': {
    title: 'Bank Book',
    summary: 'Bank account ledger — day-wise with opening balance, Day Total and Closing Balance (VFP BANBK_1).',
    sections: [
      section('Filters', ['Bank A/c (schedule 9.20)', 'From date', 'To date']),
      section('Layout', [
        'Each day: OPENING BALANCE → vouchers → Day Total → Closing Balance.',
        'Next day opening equals previous day closing balance.',
        'Tap a voucher line to open Cash / Bank / Journal entry; Back returns to this report.',
      ]),
    ],
  },

  'journal-book': {
    title: 'Journal Book',
    summary: 'Journal voucher lines (VFP DO FORM rptjoubk).',
    sections: [section('Filters', ['From date', 'To date']), section('Output', ['JV lines with account name and amounts.'])],
  },

  'day-book': {
    title: 'Day Book',
    summary: 'Day book for cash, bank and journal vouchers (VFP DO FORM DAYBOOK).',
    sections: [
      section('Filters', ['Cash A/c (schedule 9.10)', 'From date', 'To date']),
      section('Note', ['Includes CV, BV and JV by default (VFP DAYBOOK form defaults).']),
    ],
  },

  'bank-statement': {
    title: 'Bank Statement',
    summary: 'Bank statement with opening balance (VFP rptbanbk with A).',
    sections: [section('Filters', ['Bank A/c', 'From date', 'To date'])],
  },

  'bank-reconc': {
    title: 'Bank Reconciliation',
    summary: 'Bank reconciliation statement (VFP rptbanbk with B).',
    sections: [section('Filters', ['Bank A/c', 'From date', 'To date']), section('Data', ['Uses BANKSTMT cleared and uncleared entries.'])],
  },

  'production-module': {
    title: 'Production Records',
    summary: 'Dharra entry and the dharra checklist.',
    sections: [
      section('Screens', [
        'Dharra Records — issue and received lines, saved in PRODUCT with type D.',
        'Dharra Checklist — date, voucher, item, godown, and cost filters, with voucher totals and a grand total.',
      ]),
    ],
  },

  'dharra-list': {
    title: 'Dharra Checklist',
    summary: 'Dharra records checklist (VFP DO FORM dharrachk). One total for each date and voucher number, then a grand total.',
    sections: [
      section('How to use', [
        'Enter starting and ending date. Vr.No. can be left blank for every voucher in that period.',
        'Specific item, godown, and cost code are optional. ? opens the list.',
        'Show loads the checklist. Each voucher has a total, and the sheet ends with a grand total.',
        'Print, PDF, Excel, and WhatsApp use the checklist on screen.',
      ]),
    ],
  },

  'dharra-entry': {
    title: 'Dharra Records',
    summary: 'Production dharra entry (VFP DO FORM dharra WITH D). Issue lines use TRN 1–100. Received lines use TRN 101 and above.',
    sections: [
      section('How to use', [
        'New gives the next Vr.No. for the date.',
        'Enter item, godown, party, qty, weight, and rate on Issue and Received.',
        'F1 or ? opens item, account, godown, and cost help.',
        'Save writes PRODUCT, LOTSTOCK, and the labour / stitch / freight ledger.',
        'Edit needs a modification reason. Delete asks for a reason.',
        'List opens saved dharra vouchers. Click a row, then Open, Edit, Delete, or Print. Print shows the voucher on screen, then Print, PDF, Excel, or WhatsApp.',
      ]),
    ],
  },

  'transaction-module': {
    title: 'Transaction',
    summary:
      'Voucher, purchase, sale, production, bikri, TDS, bank reconciliation, and freight entry screens from the legacy VFP BW_MENU popup transactio (ALT+T).',
    sections: [
      section('Source', [
        'Mapped from e:\\gfasorcl\\menu\\BW_MENU.MPR — Transaction popup (pad ALT+T).',
        'Forms: e:\\gfasorcl\\forms · Programs: e:\\gfasorcl\\prg · Reports: e:\\gfasorcl\\reports.',
      ]),
      section('Categories', [
        'Cash / Bank / Journal vouchers — entry, checklist, printing, receipts.',
        'Purchase Records — orders, inward, consignment, purchase bill, debit/credit notes, import sauda.',
        'Sale Records — sales order, dispatch, sale bill, export, consignment, performa.',
        'Production — stock convert, jobwork, dharra, cold store.',
        'Supplier & Customer Bikri — bikri entry and lists.',
        'TDS Voucher — TDS/TCS vouchers, deposits, returns, brokerage.',
        'Bank Reconciliation & Freight Voucher — recon, freight entry and reports.',
        'Reverse Charge Invoice & Indent Voucher — direct form entry.',
      ]),
      section('Web status', [
        'Cash, bank, and journal voucher screens are under the Vouchers module.',
        'Purchase and sale entry screens are under Purchase and Sales modules.',
        'This Transaction module keeps production, bikri, TDS, bank reconciliation, freight, reverse charge, and indent.',
        'Implemented checklist/print screens link to existing voucher, purchase, and sale list pages.',
      ]),
    ],
  },

  'broker-ledger': {
    title: 'Broker Ledger',
    summary: 'Broker account ledger from LEDGER and BROKLEG for the selected date range (VFP DO FORM BROKLEG).',
    sections: [
      section('Parameters', [
        'From Date and To Date — voucher date range (required).',
        'Broker Code — required; tap ? to pick from broker master.',
      ]),
      section('Report layout', [
        'Voucher lines with date, number, type, detail, debit, credit, and broker name.',
        'GRAND TOTAL row at the end with total debit and credit.',
      ]),
      section('Export', [
        'Pdf, Excel, and WhatsApp from the toolbar after Proceed.',
        'Mobile shows voucher cards with grand total.',
      ]),
    ],
  },

  'trading-exp': {
    title: 'Trading Exp.',
    summary: 'Trading expense vouchers from ledger for schedules 12.10 and 14.10 (VFP DO FORM TDGEXP).',
    sections: [
      section('Parameters', [
        'From Date and To Date — voucher date range (required).',
        'Account Code — optional; tap ? to pick from account master. Leave blank for all trading expense accounts.',
      ]),
      section('Report layout', [
        'Grouped by account — account header once, then CV/BV/JV lines with type, date, voucher no., detail, debit and credit.',
        'ACCOUNT TOTAL after each account; GRAND TOTAL at the end.',
        'Tap a voucher line to view all ledger entries for that voucher only.',
      ]),
      section('Export', [
        'Pdf, Excel, and WhatsApp from the toolbar after Proceed.',
        'Mobile shows account headers and voucher cards.',
      ]),
    ],
  },

  'broker-summary': {
    title: 'Broker Summary',
    summary: 'Broker-wise sale brokerage totals with bill detail drill-down (VFP DO FORM BROKRPT WITH 5).',
    sections: [
      section('Date & broker range', [
        'From Date and To Date — bill date range (required).',
        'Broker From / Broker To — optional range; defaults B00000–B99999. Tap ? to pick from broker master.',
      ]),
      section('Optional filters', [
        'Supplier Code — tap ? to pick supplier; leave blank for all.',
        'Party Code — tap ? to pick customer/party; leave blank for all.',
        'Item Code — tap ? to pick item; leave blank for all.',
      ]),
      section('Report layout', [
        'One row per broker with bags, katta, weight, amount, brokerage, dane, P-amt, total, and freight.',
        'GRAND TOTAL at the end.',
        'Tap a broker row to view bill-wise detail for that broker.',
        'In detail, tap a bill line to open the sale bill.',
      ]),
      section('Mobile & export', [
        'Broker cards on mobile; bill detail as cards after drill.',
        'Pdf, Excel, and WhatsApp from the toolbar after Proceed.',
      ]),
    ],
  },

  'dalali-excel': {
    title: 'Bill Wise Dalali Report Excel',
    summary:
      'Bill-wise trading and consignment dalali (brokerage + dane) from sale bills for Excel export (VFP DO OTHER_RPT WITH \'Y\' / BROKRPT 9).',
    sections: [
      section('Date & broker range', [
        'From Date and To Date — bill date range (required).',
        'Broker From / Broker To — optional broker code range; defaults B00000–B99999. Tap ? / F1 on each field to search broker master.',
      ]),
      section('Optional filters', [
        'Supplier Code — tap ? / F1 to pick supplier; leave blank for all suppliers.',
        'Party Code — tap ? / F1 to pick customer/party; leave blank for all parties.',
        'Item Code — tap ? / F1 to pick item; leave blank for all items.',
      ]),
      section('Report columns', [
        'Date, Bill No, Customer, Supplier, Item, Tdg Brok, Consg Brok, Tdg Dane, Consg Dane, Broker.',
        'Trading dalali uses schedule 12.10; consignment dalali uses other supplier schedules.',
        'Only bills with brokerage or dane amount are listed.',
      ]),
      section('Export', [
        'GRAND TOTAL row is included on screen and in Excel for Tdg Brok, Consg Brok, Tdg Dane, and Consg Dane.',
        'Use Excel from the toolbar after Proceed.',
      ]),
    ],
  },

  'cash-voucher-entry': {
    title: 'Cash Voucher — Add/Edit/Delete',
    summary:
      'Web cash voucher entry (type CV) with New, Save, Load, and Delete. Hub shortcuts open checklist, printing, receipts, and cash discount.',
    sections: [
      section('Entry form', [
        'Toolbar: New, Edit, Delete, Save, Load — matches VFP voucher form.',
        'Header: Vr. Date, (R)eceipt type (N/R), Counter No., Vr. No., Pan, Cash A/c, A/c Bal., Tot.Cash.',
        'Grid columns: Sno, Code, Name, Val.Date, Lot No, Chq.No., Particulars, Bill Date, No., T, Dr/Cr, Int., C.D., Broker.',
        'Press Enter in any field to move to the next field (VFP-style).',
        'Receipt type R posts to HI_RECEIPT on save (new vouchers).',
      ]),
      section('Actions', [
        'Cash List — opens voucher checklist for type CV (live).',
        'Cash Print — print cash vouchers (VFP voupnt CV).',
        'Cash Receipt — receipt printing (VFP receipt CV).',
        'Receipt Upd — update cash receipts.',
        'Cash Rec List — cash receipt received list.',
        'Cash Disc — cash discount list.',
      ]),
      section('VFP', [
        'Entry form: DO FORM voucher WITH …,0,\'CV\' (F3).',
        'Submenu: BW_MENU.MPR popup cashvouche.',
      ]),
    ],
  },

  'brokerage-item-cat-wise': {
    title: 'Brokerage Report Item Cat Wise',
    summary:
      'Sale brokerage grouped by broker, then item category, with item category totals, broker totals, and grand total (VFP BROKRPT2 in broker.prg).',
    sections: [
      section('Date & broker range', [
        'From Date and To Date — bill date range (required).',
        'Broker From / Broker To — optional range; defaults B00000–B99999. Tap ? to pick from broker master.',
        'Detail/Sum. — Detail shows bill lines grouped by broker and category; Summary shows category totals per broker.',
      ]),
      section('Optional filters', [
        'Supplier Code — tap ? to pick supplier; leave blank for all.',
        'Party Code — tap ? to pick customer/party; leave blank for all.',
        'Item Code — tap ? to pick item; leave blank for all.',
        'Item Category — category code; leave blank for all categories.',
        'L / C — All, Local, or Central.',
      ]),
      section('Report layout', [
        'Detail: broker header, each item category with bill lines, ITEM CAT TOTAL, BROKER TOTAL, GRAND TOTAL.',
        'Summary: broker header, one row per category with totals, BROKER TOTAL, GRAND TOTAL.',
        'In summary, tap a category row to drill to bill detail for that broker and category.',
        'Tap a bill line in detail view to open the sale bill (when enabled).',
      ]),
      section('Mobile', [
        'Same grouping on mobile cards — broker header, category header, line cards, and total cards.',
        'Pdf, Excel, and WhatsApp export from the toolbar after Proceed.',
      ]),
    ],
  },

  'loaner-list': {
    title: 'Loaner List',
    summary: 'Loaner party balances from ledger (VFP DO FORM LOANER WITH A, prg/itaxrpt.prg LOANLST).',
    sections: [
      section('Parameters', [
        'Starting and ending dates default to the financial year (shown on screen; VFP LOANLST uses full ledger, not date-filtered).',
        'Specific Schedule — enter a schedule number or leave 0 for all loaner accounts.',
        'Proceed loads accounts whose code starts with L.',
      ]),
      section('Columns', [
        'Opening, credit amount, credit interest, total credit, debit amount, TDS debit, total debit, closing balance.',
        'Party name, PAN, and city are from MASTER.',
      ]),
      section('Export', [
        'Pdf, Excel, and WhatsApp on the report toolbar after Proceed.',
        'Excel matches VFP rptexcel / LOANLST export.',
      ]),
    ],
  },

  'utilities-module': {
    title: 'Utilities',
    summary: 'System utilities from the legacy VFP Utilities menu (VFP-IMPORT/UTILITIES.txt).',
    sections: [
      section('Live now', [
        'Change Year — opens year selection (Slide 2).',
        'Change Company — opens company selection (Slide 1).',
        'Change User — signs out and returns to login.',
        'New Year Books — prepare a new financial year (VFP DO FORM prepare).',
      ]),
      section('Coming next', [
        'Primary key, set function, multi utilities, transfer utilities, user reports, and installation tools.',
        'Each tile shows the original VFP DO FORM / DO command until the web screen is built.',
      ]),
    ],
  },

  'interest-transfer': {
    title: 'Interest Transfer',
    summary: 'Transfer bill interest balances into JV vouchers (VFP DO FORM INTTRF).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses Master Party (F4) rights — Add and Delete as per your user profile.',
        'Opens from Utilities → Multi Utilities → Interest Transfer.',
      ]),
      section('Header', [
        'Schedule 8.10 (customers) or 11.10 (suppliers), ending date, and voucher starting number (≥ 10000).',
        'Transfer debit/credit codes, minimum amount, code range, broker, L/C, and bill type filters.',
        '(D)ebit / (C)redit controls which side is transferred; minimum amount updates when D/C changes.',
      ]),
      section('Proceed & grid', [
        'Click Proceed to load bill balances from BILLS grouped by party and bill.',
        'Select rows with the checkbox column; Select All / Clear All match VFP.',
        'Filter Amount (Refresh) limits rows by absolute closing balance.',
      ]),
      section('Save & delete', [
        'Save writes JV vouchers to VOUCHER, LEDGER, and BILLS for selected rows, with party summary lines to transfer codes.',
        'Delete Prev.Vouchers removes JV rows for the ending date and voucher number range.',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'square-up-accounts': {
    title: 'SquareUp Accounts',
    summary: 'Square up small ledger balances into JV vouchers (VFP DO FORM SQUARE).',
    sections: [
      section('Access', [
        'Uses Master Party (F4) rights — Add and Delete as per your user profile.',
        'Opens from Utilities → Multi Utilities → SquareUp Accounts.',
      ]),
      section('Header', [
        'Schedule, ending date, minimum debit/credit amounts, and account code range.',
        'Transfer debit and credit codes (default round-off account).',
        '(D) / (C) / (B) is shown for VFP parity; proceed uses ledger balances and min amounts.',
      ]),
      section('Proceed & grid', [
        'Click Proceed to load ledger closing balances (excluding bikri lines).',
        'Dr_trf and Cr_trf are computed for balances within minimum amounts.',
        'Select rows with checkboxes; Select All / Clear All match VFP.',
      ]),
      section('Save & delete', [
        'Save creates one JV per selected account (two lines: transfer + party) in VOUCHER and LEDGER.',
        'Delete Prev.Starting Vr.No. removes JV vouchers for the ending date and voucher range.',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'trial-difference': {
    title: 'Trial Difference',
    summary: 'Ledger integrity checks (VFP DO trldif).',
    sections: [
      section('Access', [
        'Uses Master Party (F4) Open right.',
        'Opens from Utilities → Multi Utilities → Trial Difference.',
      ]),
      section('Checks', [
        'Missing Schedule — MASTER schedule not in SCHEDULE.',
        'Missing Code In Master — LEDGER codes without MASTER row.',
        'Double Code In Master — duplicate MASTER codes.',
        'Opening Diff — OP voucher Dr minus Cr (shown only when non-zero in VFP).',
        'Diff. In Vouchers — non-OP/SV vouchers where Dr minus Cr ≠ 0.',
        'Bikri Diff — bikri vs sale amount mismatch by B_NO.',
        'Trading Bikri — schedule 12.10 ledger lines with BIKRI = Y.',
      ]),
      section('Usage', [
        'Click Run to execute all checks (same as DO trldif).',
        'Use tabs to view each section; counts show issue rows.',
        'Missing Schedule — click row to open A/c Master and edit schedule.',
        'Missing Code / Missing Ledger Detail — click row to open Ledger.',
        'Double Code — click row to delete duplicate MASTER rows (keeps minimum ROWID).',
        'Excel exports the active tab.',
      ]),
    ],
  },

  'merging-of-accounts': {
    title: 'Merging Of Accounts',
    summary: 'Replace an old account code with a new one across transactions (VFP DO FORM amerge).',
    sections: [
      section('Access', [
        'Uses Master Party (F4) Open and Edit rights.',
        'Opens from Utilities → Multi Utilities → Merging Of Accounts.',
      ]),
      section('Fields', [
        'Old Ledger A/c — source code (must exist in MASTER).',
        'New Ledger A/c — target code (must exist in MASTER).',
        'Credit date range — for Cr. lines in LEDGER, VOUCHER, BILLS, BANKSTMT.',
        'Debit date range — for Dr. lines, SALE, PURCHASE, LOTSTOCK, and related tables.',
        'Specific Vr.Type — optional filter (blank = all types).',
      ]),
      section('Proceed', [
        'Click Proceed to run all UPDATE statements (same tables as VFP amerge).',
        'Updates SALE, LOTSTOCK, VOUCHER, LEDGER, BILLS, BANKSTMT, BIKRI, PURCHASE, TDS, etc.',
        'Does not delete the old MASTER row — only rewrites transaction references.',
        'Confirm before merge; operation cannot be undone from this screen.',
      ]),
    ],
  },

  'bikri-no-merging': {
    title: 'Bikri No. Merging',
    summary: 'Replace old bikri number (B.No.) and supplier with new values (VFP DO FORM bnotrf).',
    sections: [
      section('Access', [
        'Uses Master Party (F4) Open and Edit rights.',
        'Opens from Utilities → Multi Utilities → Bikri No. Merging.',
      ]),
      section('Fields', [
        'Old Supplier A/c — optional; code must start with S or T (SUBSTR(CODE,1,1)).',
        'New Supplier A/c — required; code must start with S or T.',
        'Old Bikri No. — source B_NO (must exist in LOTSTOCK).',
        'New Bikri No. — target B_NO after merge.',
      ]),
      section('Proceed', [
        'With old supplier: updates rows matching SUP_CODE/CODE and B_NO.',
        'Without old supplier: updates all rows for that B_NO (LEDGER/BIKRI limited to S/T codes per VFP).',
        'Tables updated: SALE, LOTSTOCK, VOUCHER, LEDGER, BIKRI, PRODUCT, PURCHASE, CPUR.',
        'Confirm before merge; operation cannot be undone from this screen.',
      ]),
    ],
  },

  'bikri-no-trf-to-lot': {
    title: 'Bikri No Trf To Lot',
    summary: 'Change bikri number and supplier for a specific item+lot (VFP DO FORM bnotrf_lot).',
    sections: [
      section('Access', [
        'Uses Master Party (F4) Open and Edit rights.',
        'Opens from Utilities → Multi Utilities → Bikri No Trf To Lot.',
      ]),
      section('Fields', [
        'Item Code — LOTSTOCK item (required).',
        'Lot — LOTSTOCK lot number (required).',
        'Load Lot — reads B_NO, supplier (S/T code), and name from LOTSTOCK.',
        'Supplier — target supplier (S or T code); defaults from lot.',
        'New Bikri No. — target B_NO after merge.',
      ]),
      section('Proceed', [
        'Updates SALE, LOTSTOCK, VOUCHER, LEDGER, PRODUCT, PURCHASE, CPUR for matching item+lot.',
        'LOTSTOCK/LEDGER/PRODUCT/CPUR filter by original supplier from lot; SALE/VOUCHER/PURCHASE by item+lot only.',
        'Confirm before merge; closes screen on success (same as VFP).',
      ]),
    ],
  },

  'shortage-transfer': {
    title: 'Shortage Transfer',
    summary: 'Transfer lot shortages to SHORTAGE vouchers (VFP DO FORM shortage).',
    sections: [
      section('Access', [
        'Uses Master Party (F4) rights — Add for Save, Delete for voucher removal.',
        'Opens from Utilities → Multi Utilities → Shortage Transfer.',
      ]),
      section('Proceed & grid', [
        'Proceed loads LOTSTOCK lots where balance qty = 0 and outstanding weight ≠ 0.',
        'Columns match VFP: item, lot, supplier, qty/weight/rate, balance qty/weight, amount.',
        'Click any row to open all LOTSTOCK transactions for that item+lot+supplier (running balances).',
        'Select rows with checkboxes; Select All / Clear All on the toolbar.',
      ]),
      section('Save', [
        'Save writes selected rows to SHORTAGE and LOTSTOCK (VR_TYPE SH), one voucher no. per row.',
        'Starting Vr.No. defaults to MAX(SHORTAGE)+1; increments after each saved line.',
        'Trf.To Ledger (Y/N) = Y posts matching LEDGER entries (supplier ↔ E00000).',
      ]),
      section('List & delete', [
        'List exports saved SHORTAGE vouchers to Excel.',
        'Delete removes SHORTAGE, LOTSTOCK, and LEDGER for VR_TYPE SH in the voucher range.',
      ]),
    ],
  },

  'unused-account-list': {
    title: 'Unused Account List',
    summary: 'List and delete MASTER accounts with no LEDGER rows (VFP DO FORM master_delete).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses Master Party (F4) Open and Delete rights.',
        'Administrator password required (VFP APW = GRAINFAS).',
      ]),
      section('Proceed', [
        'Schedule No. 0.00 = all schedules; otherwise filters MASTER by schedule.',
        'Lists accounts in MASTER that have no matching CODE in LEDGER.',
        'Columns: Schedule, Code, Name, City, Tel, PAN, GST.',
      ]),
      section('Delete Master', [
        'Select rows with checkboxes; Delete Master removes selected codes from MASTER.',
        'Confirm before delete — accounts must have no ledger transactions.',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'unused-cost-centre-codes': {
    title: 'Unused Cost Centre Codes',
    summary: 'List and delete COST codes unused in LEDGER, LOTSTOCK, and BILLS (VFP DO FORM cost_delete).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses Cost Centre Master (F5) Open and Delete rights.',
        'Administrator password required (VFP APW = GRAINFAS).',
      ]),
      section('Proceed', [
        'Lists cost centres in COST that do not appear in LEDGER, LOTSTOCK, or BILLS.',
        'Columns: Cost Code, Cost Name, linked A/c Code and A/c Name.',
      ]),
      section('Delete Cost', [
        'Select rows with checkboxes; Delete Cost removes selected codes from COST.',
        'Confirm before delete — codes must have no ledger, lot, or bill usage.',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'unused-godown-codes': {
    title: 'Unused Godown Codes',
    summary: 'List and delete GODOWN codes unused in LOTSTOCK (VFP DO FORM godown_delete).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses Godown Master (F4) Open and Delete rights.',
        'Administrator password required (VFP APW = GRAINFAS).',
      ]),
      section('Proceed', [
        'Lists godowns in GODOWN that do not appear in LOTSTOCK.',
        'Columns: Godown Code, Godown Name, Location.',
      ]),
      section('Delete Godown', [
        'Select rows with checkboxes; Delete Godown removes selected codes from GODOWN.',
        'Confirm before delete — codes must have no lot stock usage.',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'missing-codes': {
    title: 'Missing Codes',
    summary: 'Find and create missing MASTER account codes in a numeric range (VFP DO FORM master_missing_numbers).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open and Add rights.',
      ]),
      section('Schedule & range', [
        'Select Schedule No. — Starting Code and Ending Code load from MIN/MAX CODE in MASTER for that schedule.',
        'Edit the range if needed; codes must be 1 letter + 5 digits with the same prefix.',
      ]),
      section('Proceed & create', [
        'Proceed lists account codes in the range that do not exist in MASTER.',
        'Create Missing inserts placeholder MASTER rows for selected codes (VFP SHELL_EXECUTE MISSING_CODE).',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'brok-find': {
    title: 'Brok.Find',
    summary: 'Find sale bills with brokerage % but zero brokerage amount (VFP DO FORM brokchk WITH 1).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open rights.',
      ]),
      section('Date range', [
        'Starting Date and Ending Date default to the financial year; same as VFP G_SDATE / G_EDATE.',
        'Proceed lists TYPE SL sale lines where BROK_PER ≠ 0 and BROKERAGE = 0.',
      ]),
      section('Grid & export', [
        'Columns: Bill No, Bill Date, B.Type, party, qty, weight, rate, amount, dane, brok %, brokerage.',
        'Click any row to open the sale bill print view.',
        'Excel exports the current grid (VFP BROK.XLS).',
      ]),
      section('VFP note', [
        'VFP also offered Brokerage Trf. to open each bill in the SALE form for editing — use sale bill entry in VFP if brokerage must be posted from this list.',
      ]),
    ],
  },

  'dane-find': {
    title: 'Dane Find',
    summary: 'Find sale bills with DANE = D and non-zero dane amount (VFP DO FORM brokchk WITH 2).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open rights.',
      ]),
      section('Date range', [
        'Starting Date and Ending Date default to the financial year.',
        'Proceed lists TYPE SL sale lines where DANE = D and DANE_AMT ≠ 0.',
      ]),
      section('Grid & export', [
        'Columns include Bill No, party, qty, weight, dane weight/amount, brokerage fields.',
        'Click any row to open the sale bill print view (gross dane on print).',
        'Excel exports the current grid (VFP DANE.XLS).',
      ]),
    ],
  },

  'stock-transfer': {
    title: 'Stock Transfer',
    summary: 'Rebuild LOTSTOCK from source transaction tables (VFP DO FORM stktrf).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses Item Master (F5) Open and Add rights.',
      ]),
      section('Modules (Y/N)', [
        'Purchase (PU): deletes LOTSTOCK VR_TYPE PU, reloads from PURCHASE where STK = Y.',
        'Sale: deletes SL / .H / .C / CN rows, reloads from SALE with company weight preferences.',
        'Consignment Purchase (PC): deletes PC rows, reloads from CPUR (bags/katta/hkatta lines).',
        'Production: deletes R/I/JR/JI/D rows, reloads from PRODUCT with VFP type mapping.',
      ]),
      section('Warning', [
        'Proceed deletes existing LOTSTOCK rows for the selected VR types before inserting.',
        'Run only when stock figures need a full rebuild — same as VFP stktrf.',
      ]),
      section('Grid', [
        'Proceed loads all entries into the grid first (Date, No, Item Code, Qty, Weight, Lot, Status, B_No).',
        'After you confirm, transfer runs with Total and Completed counters and a progress bar.',
        'Completed rows are highlighted green as each LOTSTOCK line is written.',
      ]),
    ],
  },

  'sale-transfer': {
    title: 'Sale Transfer',
    summary: 'Re-post sale bills to LOTSTOCK for a date range (VFP DO FORM saletrf → SALE_GST transfer).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open and Add rights.',
      ]),
      section('Filters', [
        'Starting Date and Ending Date default to the financial year.',
        'Optional Specific B.Type, Specific Bill No., and Bikri / Lot No. (B_NO) narrow the list.',
        'Lists TYPE SL sale lines in the selected period.',
      ]),
      section('Transfer', [
        'Proceed loads all sale lines in the grid first, then transfers bill by bill.',
        'Each bill: deletes existing LOTSTOCK rows for that sale voucher and re-inserts from SALE.',
        'Progress shows bills and lines completed; use VFP SALE_GST for full ledger repost if needed.',
      ]),
    ],
  },

  'voucher-transfer': {
    title: 'Voucher Transfer',
    summary: 'Re-post cash/bank/journal vouchers to LEDGER (VFP DO FORM voutrf → VOUCHER transfer mode).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open and Add rights.',
      ]),
      section('Filters', [
        'Starting Date and Ending Date default to the financial year.',
        'Optional Specific Voucher Type (VR_TYPE) — e.g. CV, BV, BI, JV — narrows the list.',
        'Lists all VOUCHER lines in the selected VR_DATE range.',
      ]),
      section('Transfer', [
        'Proceed lists all voucher lines in the grid (no posting yet).',
        'Post asks whether to write to LEDGER — confirm Yes to start, No to cancel.',
        'Each voucher: deletes existing LEDGER rows and re-inserts from VOUCHER.',
        'Use VFP VOUCHER for full BILLS / bank / interest side-effects if needed.',
      ]),
    ],
  },

  'purchase-transfer': {
    title: 'Purchase Transfer',
    summary: 'Re-post PU purchase bills to LOTSTOCK for a date range (VFP DO FORM purtrf → PURCHASE_GST transfer).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open and Add rights.',
      ]),
      section('Filters', [
        'Starting Date and Ending Date default to the financial year.',
        'Lists TYPE PU purchase lines where R_DATE falls in the selected period.',
      ]),
      section('Transfer', [
        'Proceed lists all purchase lines in the grid (no posting yet).',
        'Post asks whether to write to LOTSTOCK — confirm Yes to start, No to cancel.',
        'Each bill: deletes existing LOTSTOCK rows for that purchase voucher and re-inserts from PURCHASE.',
        'Use VFP PURCHASE_GST for full ledger repost if needed.',
      ]),
    ],
  },

  'update-sale-inv-no': {
    title: 'Update SaleInvNo',
    summary: 'Rebuild SALE_INV_NO on sale bills for a date range (VFP DO FORM update_sale_inv_no).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open and Add rights.',
      ]),
      section('Filters', [
        'Starting Date and Ending Date default to the financial year.',
        'Lists distinct sale bills in the period with old and computed new invoice numbers.',
      ]),
      section('Update', [
        'Proceed lists bills with Old Inv No and New Inv No (from LOC_B_TYPE bill init + company DEFVALUE rules).',
        'Post asks to confirm before updating SALE and LEDGER SALE_INV_NO.',
        'Uses zero-padding, B.Type suffix, and /FY suffix per VFP G_ZERO_BEFORE_PRINTING, G_BTYPE_YN, and FIN_YEAR flags.',
      ]),
    ],
  },

  'update-pan-with-gstin': {
    title: 'Update Pan With GstIn',
    summary: 'Copy PAN from GSTIN on account master where PAN is blank (VFP DO pan_with_gstin).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses A/c Master (F4) Open and Add rights.',
      ]),
      section('Selection', [
        'Lists MASTER accounts for the current company where PAN is null and GST_NO is not null.',
        'New PAN is SUBSTR(GST_NO, 3, 10) — the 10-character PAN embedded in the 15-character GSTIN.',
      ]),
      section('Update', [
        'Proceed lists Code, Name, GSTIN, and computed New PAN.',
        'Post asks to confirm before updating MASTER.PAN for all listed accounts.',
      ]),
    ],
  },

  'user-report': {
    title: 'User Report',
    summary: 'User activity audit for add, edit, or delete operations (VFP DO FORM userrpt).',
    sections: [
      section('Report type', [
        'Add — records the user created (VFP DO FORM userrpt WITH 2 / USERRPT1).',
        'Edit — edit audit from HI_* history tables (VFP WITH 1 / USERRPT mode E).',
        'Delete — delete audit from HI_* history tables (VFP WITH 3 / USERRPT mode D).',
      ]),
      section('Filters', [
        'Starting Date and Ending Date default to the financial year.',
        'User Name — pick from GRAINFAS.USERS (F1 help in VFP).',
      ]),
      section('Output', [
        'Proceed loads a grid by module with entry date, reference, and detail.',
        'Excel exports the current grid.',
      ]),
    ],
  },

  'audit-trail-reports': {
    title: 'Audit Trail Reports',
    summary: 'Ledger audit trail from AUDIT_LEDGER (VFP DO FORM audit_report).',
    sections: [
      section('Filters', [
        'Entry date range — MOD_DEL_ENT_DATE (Starting / Ending Entry Date).',
        'Voucher date range and voucher number band (defaults 0–999999).',
        'Optional A/c code, voucher type, specific user, and entry type N/E/D/O.',
      ]),
      section('Entry type', [
        'N — new entries; E — edits; D — deletes.',
        'O — MOD_DEL_TYPE N where voucher date differs from mod/del entry date (VFP opening filter).',
      ]),
      section('Output', [
        'Proceed lists AUDIT_LEDGER rows with account, amounts, item/lot, and mod/del reason.',
        'Excel exports the grid.',
      ]),
    ],
  },

  'company-detail-edit': {
    title: 'Company Detail Edit',
    summary: 'Edit COMPDET for the logged-in company and financial year (VFP DO FORM compdet).',
    sections: [
      section('Access', [
        'Opens from Utilities → Installation → Company Detail Edit.',
        'Password required first — same as VFP compdet gate.',
        'NEWFAS — limited: cannot change company name or financial year start/end dates.',
        'VANYA99 — full access including company name and year dates.',
        'Wrong password does not open the screen.',
      ]),
      section('Tabs', [
        'Company — name, address, phones, GST, PAN/TAN, financial year dates, and print flags.',
        'Bank & IDs — bank accounts, CIN, Udyam, UPI, and IBL payment fields.',
        'Email / SMS / APIs — sale email, SMS, e-invoice file, FasInvoyz, and Dovesoft/WhatsApp settings.',
      ]),
      section('Save', [
        'Edit enables fields; Save updates COMPDET and COMPANY.COMP_NAME for the current year.',
        'Administrator password (COMP_P_D) and integration keys are stored in COMPDET as in VFP.',
      ]),
    ],
  },

  'gst-profile-setting': {
    title: 'Gst Profile Setting',
    summary: 'GST e-invoice / e-way profile in GST_PROFILE for the company (VFP DO FORM gst_profile).',
    sections: [
      section('Access', [
        'Opens from Utilities → Installation → Gst Profile Setting.',
        'Password required every time you open this screen: NEWFAS_EINV (same as VFP gst_profile APW field).',
        'Wrong password does not open the screen.',
      ]),
      section('Tabs', [
        'Company & GST — GSTIN, legal/trade name, address, state codes, contact, renewal date.',
        'E-Invoice API — API links, user, password, customer id, app id, and API secret.',
        'E-Way & Print Links — e-way credentials, environment, IRN/print URLs.',
      ]),
      section('Save', [
        'New creates a GST_PROFILE row for the current company code.',
        'Edit updates the existing row; one profile per COMP_CODE as in desktop VFP.',
      ]),
    ],
  },

  updation: {
    title: 'Updation',
    summary:
      'Transfer stock/account opening balances from current year schema to next year (VFP DO FORM update).',
    sections: [
      section('Access', [
        'Desktop only — open on a computer or switch to Desktop View in Settings.',
        'Not available on mobile phones or Mobile View.',
        'Opens from Utilities → Installation → Updation.',
      ]),
      section('Fields', [
        'Current Year Directory — logged-in comp_uid (read-only).',
        'Next Year Directory — target year schema from COMPDET (auto-filled when found).',
        'Ending Date — financial year end date for opening vouchers.',
        'Minimum Amount Ignore — skip bills at or below this balance (default 10).',
        'Bills Trf Supplier / Customer — Y/N to copy supplier/customer bills (default Y).',
      ]),
      section('Proceed', [
        'Rebuilds OP ledger and MASTER.OP_BALANCE in the next-year schema from current-year ledger balances.',
        'Optionally transfers matching BILLS rows above the minimum amount.',
        'Cannot run when next year is the same as ending date year.',
      ]),
    ],
  },

  'updation-stock': {
    title: 'Updation Stock',
    summary:
      'Transfer positive LOTSTOCK closing lots to next-year CPUR and LOTSTOCK opening (VFP DO FORM stkupdt).',
    sections: [
      section('Access', [
        'Desktop only — open on a computer or switch to Desktop View in Settings.',
        'Edit permission or supervisor required to run Proceed.',
        'Opens from Utilities → Installation → Updation Stock.',
      ]),
      section('Fields', [
        'Current Year Directory — logged-in comp_uid (read-only).',
        'Next Year Directory — target year schema from COMPDET (auto-filled when found).',
        'Ending Date — stock valued up to this date (financial year end).',
      ]),
      section('Proceed', [
        'Aggregates current-year LOTSTOCK by supplier, item, status, lot, and godown with positive net qty.',
        'Clears prior PC opening rows in target CPUR (R_DATE before ending date) and LOTSTOCK (VR_DATE on/before ending date), then re-inserts.',
        'Inserts new CPUR (TYPE PC) and B/K/H LOTSTOCK lines in the next-year schema.',
        'Cannot run when next year ending date equals the source ending date.',
      ]),
    ],
  },

  'new-company-addition': {
    title: 'New Company Addition',
    summary: 'Add a new company to COMPANY/COMPDET and clone master templates (VFP DO FORM newcomp).',
    sections: [
      section('Access', [
        'Desktop only — installation utility for supervisors or users with Add permission.',
        'Administrator password KOMVANYA99 required each time (VFP newcomp APW).',
        'Opens from Utilities → Installation → New Company Addition.',
      ]),
      section('Toolbar', [
        'Save — inserts COMPANY + COMPDET and clones master tables from current company code.',
        'Delete — opens company list from GRAINFAS.COMPANY; pick one to remove (logged-in company cannot be deleted).',
        'Exit — return to menu.',
      ]),
      section('Delete safety', [
        'Cannot delete the logged-in company — switch company first.',
        'If LEDGER, SALE, PURCHASE, or VOUCHER rows exist, a second confirmation lists counts before delete.',
        'Removes hub COMPANY and COMPDET rows plus every table with COMP_CODE in GRAIN2027 (or current schema).',
      ]),
      section('Master clone', [
        'Copies from current session schema (e.g. GRAIN2027) first, then hub — all rows for template COMP_CODE (VFP: no COMP_YEAR filter on source).',
        'Tables: BIKEXP, CAT, COST, DANE, GODOWN, GODRENT, HOLIDAY, ITEMMAST, ITEM_GRP, NATURE, NEWINT, MASTER, SCHEDULE, DEFVALUE.',
        'New rows use the new COMP_CODE and session COMP_YEAR; MASTER.OP_BALANCE set to 0.',
      ]),
    ],
  },

  'set-sale-exp': {
    title: 'Set Sale Exp.',
    summary: 'Configure Sale Invoice field visibility and order (VFP DO FORM saleform_Gst WITH \'SALE\').',
    sections: [
      section('Access', [
        'Desktop only — Utilities → Installation → Set Sale Exp.',
        'Uses Master F5 rights — Edit required to save.',
      ]),
      section('Grid columns', [
        'Field Name — SALEFORM_GST.F_NAME (read-only).',
        'Add (Y/N) — show field when adding a new sale bill.',
        'Edit (Y/N) — show field when editing a sale bill.',
        'Sr.No. — display order (S_NO); 0 = form-level field, non-zero = grid column order in Sale Invoice.',
        'Hide Y/N — hide column on sale grid; SUP_DATE cannot be hidden.',
      ]),
      section('Toolbar', [
        'Get Data — reload from SALEFORM_GST WHERE FORM_NAME = \'SALE\'.',
        'Proceed — save all rows (VFP Proceed button).',
      ]),
    ],
  },

  'default-setting': {
    title: 'Default Setting',
    summary: 'Company-wide defaults in DEFVALUE (VFP DO FORM default + default2 combined in tabs).',
    sections: [
      section('Access', [
        'Desktop only — Utilities → Installation → Default Setting.',
        'Uses Master F5 rights — Edit required to save.',
      ]),
      section('Tabs', [
        'General & Codes — arhat, dalali, broker, commission, labour, freight, dane codes.',
        'Purchase — purchase options and default2 purchase expense codes.',
        'Sale & Bikri — sale weight, bikri, order, stock rules; default2 sauda/ledger options.',
        'Printing — bill header, reports, logos (path), email/SMS print names.',
        'Voucher & Receipt — voucher repeat, CD, cash sale, challan link.',
        'Interest — G_DAYS, G_EDAYS, Bombay Dhara, auto interest transfer.',
        'GST / TCS / TDS — tax codes, HSN limits, TCS/TDS percentages and dates.',
        'Export — export stock type and e-invoice options.',
        'Folders & System — backup folders, FTP, audit trail, default2 Google Drive / ledger format.',
      ]),
      section('Toolbar', [
        'Get Data — reload DEFVALUE for current COMP_CODE.',
        'Edit — enable fields; Save — UPDATE DEFVALUE (same as VFP Proceed).',
        'Fields tagged default2 came from the second VFP form when default ran out of space.',
        'Code fields — press F1 or click ? to search MASTER (Name, City, Code).',
        'Printing tab image paths (Default Picture, Sale Bill Logo, Signature, Bank QR Logo, Logo 2) — F1 or ? browses \\\\GFASORCL\\\\LOGO; drive letters (D:/E:/F:) are removed on save.',
      ]),
    ],
  },

  'set-task-scheduler': {
    title: 'Set Task Scheduler',
    summary: 'VFP DO FORM schtask WITH 1 — register ORABACK hourly Windows backup task.',
    sections: [
      section('Access', [
        'Desktop only — Utilities → Installation → Set Task Scheduler.',
        'Uses Master F5 rights — Edit required to Proceed.',
        'API must run on Windows (uses schtasks.exe).',
      ]),
      section('Fields', [
        'Package Folder — drive letter saved to DEFVALUE.PKG_FOLDER.',
        'Backup Folder — drive letter saved to DEFVALUE.BACK_FOLDER; Proceed creates X:\\BACKUP if missing.',
        'Repeat Backup Every (hours) — ORABACK task interval (/SC HOURLY /MO n), start 10:30.',
      ]),
      section('Proceed', [
        'Deletes existing ORABACK task, creates new task running GFASORCL\\oraback.exe.',
        'Updates DEFVALUE in year schema and hub (GRAIN) when present.',
        'Shows TASK CREATED on success (same as VFP).',
      ]),
    ],
  },

  'opening-bills-detail': {
    title: 'Opening Bills Detail',
    summary: 'Enter opening bill headers and payment schedule lines (VFP DO FORM OPDET).',
    sections: [
      section('Access', [
        'Desktop only — not available on mobile phones or Mobile View.',
        'Uses Master Party (F4) rights — Add, Edit, Delete as per your user profile.',
        'Opens from Utilities → Multi Utilities → Opening Bills Detail.',
      ]),
      section('Header', [
        'Sr.No — auto on New; party from account master; broker from schedule 11.20 only.',
        'Bill Date, Bill No, Value Date, Days, and Bill Amount.',
        'Bill Date must be before financial year start (opening balance).',
        'Days auto-calculates from Bill Date and Value Date when both are set.',
      ]),
      section('Payment grid', [
        'Each line: S.No (Trn_No), Payment Date, Amount.',
        'Payment Date must be before financial year start.',
        'At least one payment line is required to save.',
        'New / Edit: Add row or Delete row; Enter moves to next line.',
      ]),
      section('BILLS table', [
        'On Save, entries are written to OPDET and BILLS (VR_TYPE = OP, VR_NO = Sr.No), same as VFP OPDET.',
        'Bill header and each payment line create BILLS rows; customer (schedule 8.x) uses CR for payments, supplier uses DR.',
      ]),
    ],
  },

  'takaja-query': {
    title: 'Takaja Query',
    summary: 'Rebuild TAKAJA view and run TAKAJAFUN.TXT (VFP DO TAKAJA_QUERY).',
    sections: [
      section('Access', [
        'Supervisor users only (USERS.SUPERVISOR = Y).',
        'Desktop only — not available on mobile phones or Mobile View.',
        'Opens from Utilities → New Year Creation → Takaja Query.',
      ]),
      section('Steps', [
        'Drop and recreate TAKAJA view on hub schema.',
        'Run TAKAJAFUN.TXT on current session comp_uid via SQL*Plus.',
        'TAKAJAFUN.TXT must be in oracle_scripts, VFP-IMPORT, or app root.',
      ]),
    ],
  },

  'set-function': {
    title: 'Set Function',
    summary: 'Run Oracle function scripts and rebuild TAKAJA view/indexes (VFP DO setFUNC).',
    sections: [
      section('Access', [
        'Supervisor users only (USERS.SUPERVISOR = Y).',
        'Desktop only — not available on mobile phones or Mobile View.',
        'Opens from Utilities → New Year Creation → Set Function.',
      ]),
      section('Steps', [
        'ORAFUN.TXT and TAKAJAFUN.TXT on each comp_uid from compdet.',
        'Drop and recreate TAKAJA view on hub schema.',
        'Drop and recreate standard indexes (BILLS, LEDGER, AUDIT_*, LOTSTOCK).',
        'SORAFUN.TXT on each comp_uid.',
        'SQL script files must be in oracle_scripts, VFP-IMPORT, or app root — skipped if missing.',
      ]),
    ],
  },

  'primary-key': {
    title: 'Primary Key',
    summary: 'Rebuild primary key constraints on the current company schema (VFP DO primary_key).',
    sections: [
      section('Access', [
        'Supervisor users only (USERS.SUPERVISOR = Y).',
        'Desktop only — same maintenance category as New Year Books.',
        'Opens from Utilities → New Year Creation → Primary Key.',
      ]),
      section('Action', [
        'Rebuild drops and recreates PK constraints on master and transaction tables.',
        'Matches VFP primary_key.prg which runs SQL*Plus with PRIMARY_KEY.TXT.',
        'Tables missing in the schema or with duplicate data may be skipped.',
      ]),
    ],
  },

  'new-year-books': {
    title: 'New Year Books',
    summary: 'Prepare books for the next financial year (VFP DO FORM prepare).',
    sections: [
      section('Access', [
        'Supervisor users only (USERS.SUPERVISOR = Y).',
        'Desktop only — not available on mobile phones or Mobile View.',
        'Opens from Utilities → New Year Books.',
      ]),
      section('Fields', [
        'Starting / ending date — next FY defaults from current compdet end date.',
        'Press Enter to move between fields (same as other reports).',
        'After ending date: directory = GRAIN + year of ending date; new year = year of ending date; focus moves to directory.',
        'Current year — read-only from session.',
        'Directory name — required Oracle user / comp_uid (e.g. GRAIN2027).',
      ]),
      section('Proceed', [
        'Validates year not already in compdet, inserts compdet row, creates Oracle user, clones tables, clears transactional data, sets primary keys, TAKAJA view and indexes (VFP prepare.prg).',
        'After success you can switch to the new year or use Change Year later.',
      ]),
    ],
  },
};

const PDF_ORDER = [
  'reports-menu',
  'trial-balance',
  'trial-balance-summary',
  'trial-date-wise',
  'ledger',
  'ledger-interest',
  'customer-ledger',
  'sale-chart',
  'overdue-customers',
  'month-wise-sales-collection',
  'supplier-ledger',
  'broker-os',
  'ageing',
  'stock-sum',
  'stock-lot',
  'hsn-sales',
  'hsn-purchase',
  'state-wise-sales',
  'state-wise-purchase',
  'purchase-tds-detail',
  'purchase-tds-summary',
  'sale-tds-detail',
  'sale-tds-summary',
  'sale-bill-printing',
  'sale-list',
  'gstr1',
  'sales-order-entry',
  'dispatch-challan-entry',
  'sale-bill-entry',
  'purchase-list',
  'voucher-list',
  'trading-ac',
  'pl-profit-loss',
  'balance-sheet',
];

export function getReportHelp(reportId, viewKey) {
  const base = REPORT_HELP[reportId] || {
    title: 'Report',
    summary: 'Use the form to set filters, then run the report.',
    sections: [section('Tips', ['Use toolbar ← Back to return.', 'Use 🏠 Home to return to the menu.'])],
  };
  const extra = viewKey && base.views?.[viewKey];
  if (!extra) return base;
  return {
    ...base,
    sections: [...base.sections, section(extra.title, extra.bullets)],
  };
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSectionsHtml(sections) {
  return (sections || [])
    .map(
      (sec) => `
      <div class="ug-section">
        <h3>${escapeHtml(sec.title)}</h3>
        <ul>${(sec.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
      </div>`
    )
    .join('');
}

export function buildUserGuideHtml({ companyName = '', appName = getDefaultAppName(), includeReportIds } = {}) {
  const ids = includeReportIds || PDF_ORDER;
  const blocks = ids
    .filter((id) => REPORT_HELP[id])
    .map((id) => {
      const h = REPORT_HELP[id];
      return `
        <div class="ug-report">
          <h2>${escapeHtml(h.title)}</h2>
          <p class="ug-summary">${escapeHtml(h.summary)}</p>
          ${renderSectionsHtml(h.sections)}
        </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>${escapeHtml(appName)} — User Guide</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #1e293b; margin: 0; padding: 16px 20px; }
    h1 { font-size: 18pt; color: #1e3a8a; margin: 0 0 8px; }
    .ug-meta { font-size: 9.5pt; color: #64748b; margin-bottom: 20px; }
    .ug-intro { background: #eff6ff; border: 1px solid #bfdbfe; padding: 12px 14px; border-radius: 8px; margin-bottom: 22px; }
    .ug-report { page-break-inside: avoid; margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0; }
    .ug-report h2 { font-size: 13pt; color: #3349d1; margin: 0 0 6px; }
    .ug-summary { margin: 0 0 8px; font-size: 10pt; color: #475569; }
    .ug-section h3 { font-size: 10.5pt; margin: 10px 0 4px; color: #0f172a; }
    .ug-section ul { margin: 0 0 8px; padding-left: 18px; }
    .ug-section li { margin-bottom: 4px; line-height: 1.35; }
    .ug-flow { font-weight: 600; color: #1d4ed8; }
  </style>
</head>
<body>
  <h1>${escapeHtml(appName)} — Reports User Guide</h1>
  <p class="ug-meta">${companyName ? escapeHtml(companyName) + ' · ' : ''}Generated ${escapeHtml(new Date().toLocaleString())}</p>
  <div class="ug-intro">
    <p><span class="ug-flow">Common navigation:</span> Trial Balance → click account → <strong>Ledger</strong> → click line → <strong>Voucher</strong>. Use ← Back on each screen. Many other reports use similar click-through where rows are highlighted.</p>
    <p>On each screen, tap the <strong>?</strong> help button for a short guide. This PDF lists all modules in depth.</p>
  </div>
  ${blocks}
</body>
</html>`;
}

export function getPdfReportIdsForApp({ includeSalesEntry = true, includeStockLot = false } = {}) {
  return PDF_ORDER.filter((id) => {
    if (!includeSalesEntry && (id === 'sales-order-entry' || id === 'dispatch-challan-entry' || id === 'sale-bill-entry')) {
      return false;
    }
    if (!includeStockLot && id === 'stock-lot') return false;
    return Boolean(REPORT_HELP[id]);
  });
}
