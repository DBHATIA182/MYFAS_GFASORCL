import React from 'react';
import SessionInfoLine from '../components/SessionInfoLine';
import SessionToolbarChrome from '../components/SessionToolbarChrome';
import SaleBillEntryForm from '../components/SaleBillEntryForm';
import { findTransactionModuleItem } from '../data/transactionModuleConfig';

/** VFP sale bill (SL), sale return cnadd (CN), and export sale sale_exp (SE / ER). */
export default function Slide113SaleBill({ apiBase, formData, userName, onPrev, onNavigateSlide }) {
  const rawType = String(formData?.saleDocType || 'SL').trim().toUpperCase();
  const saleDocType = rawType === 'CN' || rawType === 'SE' || rawType === 'ER' ? rawType : 'SL';
  const isReturn = saleDocType === 'CN';
  const isExportReturn = saleDocType === 'ER';
  const isExport = saleDocType === 'SE' || isExportReturn;
  const entryMeta = findTransactionModuleItem(
    isExportReturn
      ? 'export-sale-return-entry'
      : isReturn
        ? 'sale-return'
        : isExport
          ? 'export-sale-bill-entry'
          : 'sale-bill-entry'
  );
  const screenTitle = entryMeta?.title || (
    isExportReturn ? 'Export Sale Return' : isReturn ? 'Sale Return' : isExport ? 'Export Sale Bill' : 'Sale Bill'
  );
  const titleSplit = screenTitle.split(' — ');
  const titleMain = titleSplit[0];
  const titleSub = titleSplit.slice(1).join(' — ');

  return (
    <div className="slide voucher-entry-hub voucher-entry-hub--sale">
      <div className="voucher-entry-hub__shell">
        <header className="voucher-entry-hub__head voucher-entry-hub__head--purchase-compact">
          <SessionInfoLine
            formData={formData}
            userName={userName}
            actions={
              <>
                <h2 className="voucher-entry-hub__screen-title">
                  <span>{titleMain}</span>
                  {titleSub ? <span className="voucher-entry-hub__screen-title-sub">{titleSub}</span> : null}
                </h2>
                <SessionToolbarChrome
                  helpReportId={
                    isExportReturn
                      ? 'export-sale-return-entry'
                      : isReturn
                        ? 'sale-return'
                        : isExport
                          ? 'export-sale-bill-entry'
                          : 'sale-bill-entry'
                  }
                />
              </>
            }
          />
        </header>
        <div className="voucher-entry-hub__body voucher-entry-hub__body--flush">
          <SaleBillEntryForm
            key={saleDocType}
            apiBase={apiBase}
            formData={formData}
            userName={userName}
            saleDocType={saleDocType}
            onBack={onPrev}
            onOpenChecklist={
              typeof onNavigateSlide === 'function'
                ? () => onNavigateSlide(8, {
                    saleChecklistType: isExportReturn ? 'ER' : isReturn ? 'CN' : isExport ? 'SE' : '',
                  })
                : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}
